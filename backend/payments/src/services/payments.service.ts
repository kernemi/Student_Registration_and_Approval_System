// Fee and payment orchestration (Requirements 5.1–5.7). Verification happens
// through the configured PaymentProvider; the signature and the server-side fee
// amount are both required before a payment is accepted. Idempotency is
// enforced by the unique payments.reference key plus an atomic completion.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AuthenticatedUser } from '@uniflow/auth-middleware';
import { badRequest, conflict, forbidden, notFound } from '../lib/httpError.js';
import type {
  FeeRecord,
  PaymentRecord,
  PaymentsRepository,
} from '../repositories/payments.repository.js';
import { DuplicateFeeError } from '../repositories/payments.repository.js';
import type { PaymentProvider } from '../providers/types.js';
import {
  assertPaymentCompletedEvent,
  buildPaymentCompletedEvent,
  type PaymentEventPublisher,
} from '../events/paymentCompletedEvent.js';

const amountSchema = z
  .number()
  .positive('Amount must be greater than zero')
  .max(1_000_000)
  .refine((value) => Number(value.toFixed(2)) === value, {
    message: 'Amount must have at most two decimal places',
  });

const createFeeSchema = z.object({
  student_id: z.string().uuid(),
  application_id: z.string().uuid(),
  amount: amountSchema,
  description: z.string().trim().min(1, 'Description is required').max(200),
});

const checkoutSchema = z.object({
  feeId: z.string().uuid(),
});

const callbackSchema = z.object({
  reference: z.string().trim().min(1).max(64),
  signature: z.string().trim().min(1).max(256),
  amount: z.number().positive('Amount must be greater than zero'),
});

/** Snake_case representation from contracts/openapi/openapi.yaml. */
export interface FeeView {
  id: string;
  student_id: string;
  application_id: string;
  amount: number;
  description: string;
  status: FeeRecord['status'];
}

export interface CheckoutResult {
  reference: string;
  checkoutUrl: string;
}

export interface PaymentResult {
  ok: boolean;
  reference: string;
  reason?: string;
}

export function toFeeView(fee: FeeRecord): FeeView {
  return {
    id: fee.id,
    student_id: fee.studentId,
    application_id: fee.applicationId,
    amount: fee.amount,
    description: fee.description,
    status: fee.status,
  };
}

export class PaymentsService {
  constructor(
    private readonly payments: PaymentsRepository,
    private readonly provider: PaymentProvider,
    private readonly now: () => Date = () => new Date(),
    private readonly eventPublisher?: PaymentEventPublisher,
    private readonly callbackUrl = '/api/payments/callback',
  ) {}

  /** Registrar (or the later approval hook) creates a pending fee. */
  async createFee(principal: AuthenticatedUser, input: unknown): Promise<FeeView> {
    this.assertRegistrar(principal);
    const body = createFeeSchema.parse(input);

    const existing = await this.payments.findFeeByApplicationId(body.application_id);
    if (existing) {
      throw conflict('FEE_EXISTS', 'A fee already exists for this application');
    }

    try {
      const fee = await this.payments.createFee({
        studentId: body.student_id,
        applicationId: body.application_id,
        amount: body.amount,
        description: body.description,
      });
      return toFeeView(fee);
    } catch (error) {
      if (error instanceof DuplicateFeeError) {
        throw conflict('FEE_EXISTS', 'A fee already exists for this application');
      }
      throw error;
    }
  }

  /**
   * Approval hook (called by the Application service, never by a browser).
   * Idempotent on `application_id`: a retried approval returns the existing
   * fee instead of a 409 (Requirements 5.1, 7.3).
   */
  async createFeeForApproval(input: unknown): Promise<FeeView> {
    const body = createFeeSchema.parse(input);

    const existing = await this.payments.findFeeByApplicationId(body.application_id);
    if (existing) return toFeeView(existing);

    try {
      const fee = await this.payments.createFee({
        studentId: body.student_id,
        applicationId: body.application_id,
        amount: body.amount,
        description: body.description,
      });
      return toFeeView(fee);
    } catch (error) {
      if (error instanceof DuplicateFeeError) {
        const raced = await this.payments.findFeeByApplicationId(body.application_id);
        if (raced) return toFeeView(raced);
      }
      throw error;
    }
  }

  /** Students see only their own pending and paid fees (Requirements 5.2). */
  async listMyFees(principal: AuthenticatedUser): Promise<FeeView[]> {
    this.assertStudent(principal);
    const fees = await this.payments.listFeesByStudent(principal.id);
    return fees.map(toFeeView);
  }

  /**
   * Start checkout for one of the caller's pending fees. The amount is taken
   * from the fee row, never from the request (Requirements 5.2, 5.3).
   */
  async checkout(principal: AuthenticatedUser, input: unknown): Promise<CheckoutResult> {
    this.assertStudent(principal);
    const body = checkoutSchema.parse(input);

    const fee = await this.payments.findFeeById(body.feeId);
    if (!fee) throw notFound('Fee not found');
    if (fee.studentId !== principal.id) throw forbidden();
    if (fee.status === 'paid') {
      throw conflict('FEE_ALREADY_PAID', 'This fee has already been paid');
    }

    const reference = `${this.provider.name.toUpperCase()}-${randomUUID()}`;
    const { checkoutUrl } = await this.provider.initCheckout({
      reference,
      amount: fee.amount,
      description: fee.description,
      callbackUrl: this.callbackUrl,
    });

    await this.payments.createPayment({
      feeId: fee.id,
      reference,
      amount: fee.amount,
      provider: this.provider.name,
    });

    return { reference, checkoutUrl };
  }

  /**
   * Provider-facing callback. A payment is accepted only when the signature is
   * valid AND the payload amount equals the server-side fee amount. Replaying a
   * verified reference returns the original result without side effects
   * (Requirements 5.3, 5.4).
   */
  async callback(input: unknown): Promise<PaymentResult> {
    const body = callbackSchema.parse(input);

    const payment = await this.payments.findPaymentByReference(body.reference);
    if (!payment) {
      throw badRequest('UNKNOWN_REFERENCE', 'Unknown payment reference');
    }

    const fee = await this.payments.findFeeById(payment.feeId);
    if (!fee) {
      // Data-integrity failure: the payment row outlived its fee.
      throw badRequest('UNKNOWN_REFERENCE', 'The fee for this payment no longer exists');
    }

    const verification = await this.provider.verifyCallback({
      reference: body.reference,
      signature: body.signature,
      amount: body.amount,
      feeAmount: fee.amount,
    });

    if (!verification.ok) {
      if (payment.status === 'initiated') {
        await this.payments.markPaymentRejected(payment.reference);
      }
      throw badRequest(
        'INVALID_PAYMENT',
        verification.reason ?? 'Payment verification failed',
      );
    }

    if (payment.status === 'verified') {
      return { ok: true, reference: payment.reference };
    }
    if (payment.status === 'rejected') {
      throw badRequest('PAYMENT_REJECTED', 'This payment reference was already rejected');
    }

    const completed = await this.payments.completePayment(payment.reference, this.now());

    if (!completed) {
      // A concurrent callback may have completed the reference between the read
      // and the atomic update. Return the stored result if so.
      const current = await this.payments.findPaymentByReference(payment.reference);
      if (current?.status === 'verified') {
        return { ok: true, reference: current.reference };
      }
      throw badRequest('PAYMENT_NOT_COMPLETED', 'Payment could not be completed');
    }

    if (!completed.alreadyCompleted) {
      await this.publishCompleted(completed.fee, completed.payment);
    }
    return { ok: true, reference: completed.payment.reference };
  }

  private async publishCompleted(
    fee: FeeRecord,
    payment: PaymentRecord,
  ): Promise<void> {
    if (!this.eventPublisher) return;
    const event = buildPaymentCompletedEvent(fee, payment, this.now);
    assertPaymentCompletedEvent(event);
    await this.eventPublisher.publish(event);
  }

  private assertRegistrar(principal: AuthenticatedUser): void {
    if (principal.role !== 'registrar') {
      throw forbidden('Only the registrar can create fees');
    }
  }

  private assertStudent(principal: AuthenticatedUser): void {
    if (principal.role !== 'student') {
      throw forbidden('Only students can access their fees and checkout');
    }
  }
}

