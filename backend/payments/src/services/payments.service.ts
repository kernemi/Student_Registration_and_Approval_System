import { randomBytes, randomUUID } from 'node:crypto';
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
import { ChapaProvider } from '../providers/chapaProvider.js';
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

const txRefSchema = z.string().trim().min(1, 'tx_ref is required').max(64);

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
  chapaReference?: string;
}

export interface FeesOverviewView {
  fees: Array<{
    id: string;
    student_id: string;
    application_id: string;
    amount: number;
    description: string;
    status: FeeRecord['status'];
    latest_reference: string | null;
    latest_provider: string | null;
    latest_payment_status: string | null;
    paid_at: string | null;
  }>;
  summary: {
    total_fees: number;
    paid_count: number;
    pending_count: number;
    total_collected: number;
    total_pending: number;
  };
}

export interface FeeReceiptView {
  feeId: string;
  applicationId: string;
  description: string;
  amount: number;
  status: FeeRecord['status'];
  reference: string | null;
  provider: string | null;
  paidAt: string | null;
  chapaReference?: string;
  paymentMethod?: string;
  processorReference?: string;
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

  async listMyFees(principal: AuthenticatedUser): Promise<FeeView[]> {
    this.assertStudent(principal);
    const fees = await this.payments.listFeesByStudent(principal.id);
    return fees.map(toFeeView);
  }

  async checkout(principal: AuthenticatedUser, input: unknown): Promise<CheckoutResult> {
    this.assertStudent(principal);
    const body = checkoutSchema.parse(input);

    const fee = await this.payments.findFeeById(body.feeId);
    if (!fee) throw notFound('Fee not found');
    if (fee.studentId !== principal.id) throw forbidden();
    if (fee.status === 'paid') {
      throw conflict('FEE_ALREADY_PAID', 'This fee has already been paid');
    }

    const reference =
      this.provider.name === 'chapa'
        ? `CHAPA-${randomBytes(7).toString('hex').toUpperCase()}`
        : `${this.provider.name.toUpperCase()}-${randomUUID()}`;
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

  async callback(input: unknown): Promise<PaymentResult> {
    const body = callbackSchema.parse(input);

    const payment = await this.payments.findPaymentByReference(body.reference);
    if (!payment) {
      throw badRequest('UNKNOWN_REFERENCE', 'Unknown payment reference');
    }

    const fee = await this.payments.findFeeById(payment.feeId);
    if (!fee) {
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

    return this.finalizeVerifiedPayment(payment, fee);
  }

  async handleChapaWebhook(
    body: unknown,
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
  ): Promise<PaymentResult> {
    if (!(this.provider instanceof ChapaProvider)) {
      throw badRequest('PROVIDER_MISMATCH', 'Chapa webhook is only enabled when PAYMENT_PROVIDER=chapa');
    }

    const bodyToVerify = rawBody ?? Buffer.from(JSON.stringify(body ?? {}));
    if (!this.provider.verifyWebhookSignature(bodyToVerify, signatureHeader)) {
      throw badRequest('INVALID_SIGNATURE', 'Invalid Chapa webhook signature');
    }

    const payload = (body ?? {}) as { tx_ref?: unknown; trx_ref?: unknown; reference?: unknown };
    const rawRef = payload.tx_ref ?? payload.trx_ref ?? payload.reference;
    const reference = txRefSchema.parse(rawRef);

    return this.verifyByReference(reference, signatureHeader ?? 'chapa-webhook');
  }

  async verifyChapaForStudent(
    principal: AuthenticatedUser,
    txRef: unknown,
  ): Promise<PaymentResult> {
    this.assertStudent(principal);
    if (!(this.provider instanceof ChapaProvider)) {
      throw badRequest('PROVIDER_MISMATCH', 'Chapa verification is only enabled when PAYMENT_PROVIDER=chapa');
    }

    const reference = txRefSchema.parse(txRef);
    const payment = await this.payments.findPaymentByReference(reference);
    if (!payment) {
      throw notFound('Payment reference not found');
    }
    const fee = await this.payments.findFeeById(payment.feeId);
    if (!fee) {
      throw notFound('Fee not found');
    }
    if (fee.studentId !== principal.id) {
      throw forbidden();
    }

    return this.verifyByReference(reference, 'chapa-verify');
  }

  async listFeesOverview(): Promise<FeesOverviewView> {
    const rows = this.payments.listFeesOverview ? await this.payments.listFeesOverview() : [];
    const fees = rows.map((row) => ({
      id: row.id,
      student_id: row.studentId,
      application_id: row.applicationId,
      amount: row.amount,
      description: row.description,
      status: row.status,
      latest_reference: row.latestReference,
      latest_provider: row.latestProvider,
      latest_payment_status: row.latestPaymentStatus,
      paid_at: row.paidAt ? row.paidAt.toISOString() : null,
    }));

    let paidCount = 0;
    let pendingCount = 0;
    let totalCollected = 0;
    let totalPending = 0;
    for (const f of fees) {
      if (f.status === 'paid') {
        paidCount += 1;
        totalCollected += f.amount;
      } else {
        pendingCount += 1;
        totalPending += f.amount;
      }
    }

    return {
      fees,
      summary: {
        total_fees: fees.length,
        paid_count: paidCount,
        pending_count: pendingCount,
        total_collected: Number(totalCollected.toFixed(2)),
        total_pending: Number(totalPending.toFixed(2)),
      },
    };
  }

  async verifyChapaForAdmin(txRef: unknown): Promise<PaymentResult> {
    if (!(this.provider instanceof ChapaProvider)) {
      throw badRequest('PROVIDER_MISMATCH', 'Manual Chapa verify is only enabled when PAYMENT_PROVIDER=chapa');
    }
    const reference = txRefSchema.parse(txRef);
    return this.verifyByReference(reference, 'chapa-admin-verify');
  }

  async getFeeReceipt(principal: AuthenticatedUser, feeId: string): Promise<FeeReceiptView> {
    const parsedId = z.string().uuid().parse(feeId);
    const fee = await this.payments.findFeeById(parsedId);
    if (!fee) throw notFound('Fee not found');
    if (principal.role !== 'registrar' && principal.role !== 'admin' && fee.studentId !== principal.id) {
      throw forbidden();
    }
    if (fee.status !== 'paid') {
      throw badRequest('FEE_NOT_PAID', 'Receipt is only available for paid fees');
    }

    const payment = await this.payments.findVerifiedPaymentByFeeId(fee.id);
    const receipt: FeeReceiptView = {
      feeId: fee.id,
      applicationId: fee.applicationId,
      description: fee.description,
      amount: fee.amount,
      status: fee.status,
      reference: payment?.reference ?? null,
      provider: payment?.provider ?? null,
      paidAt: payment?.paidAt ? payment.paidAt.toISOString() : null,
    };

    if (payment?.provider === 'chapa' && this.provider instanceof ChapaProvider) {
      try {
        const verified = await this.provider.verifyCallback({
          reference: payment.reference,
          signature: 'chapa-receipt',
          amount: fee.amount,
          feeAmount: fee.amount,
        });
        if (verified.ok) {
          if (verified.chapaReference) receipt.chapaReference = verified.chapaReference;
          if (verified.paymentMethod) receipt.paymentMethod = verified.paymentMethod;
          if (verified.processorReference) receipt.processorReference = verified.processorReference;
        }
      } catch {
        // Return local receipt data even if Chapa verify API is temporarily unreachable.
      }
    }

    return receipt;
  }

  private async verifyByReference(reference: string, signature: string): Promise<PaymentResult> {
    const payment = await this.payments.findPaymentByReference(reference);
    if (!payment) {
      throw badRequest('UNKNOWN_REFERENCE', 'Unknown payment reference');
    }
    const fee = await this.payments.findFeeById(payment.feeId);
    if (!fee) {
      throw badRequest('UNKNOWN_REFERENCE', 'The fee for this payment no longer exists');
    }

    const verification = await this.provider.verifyCallback({
      reference,
      signature,
      amount: fee.amount,
      feeAmount: fee.amount,
    });

    if (payment.status === 'verified') {
      return {
        ok: true,
        reference: payment.reference,
        ...(verification.chapaReference ? { chapaReference: verification.chapaReference } : {}),
      };
    }

    if (!verification.ok) {
      throw badRequest(
        'INVALID_PAYMENT',
        verification.reason ?? 'Payment verification failed',
      );
    }

    const result = await this.finalizeVerifiedPayment(payment, fee);
    return {
      ...result,
      ...(verification.chapaReference ? { chapaReference: verification.chapaReference } : {}),
    };
  }

  private async finalizeVerifiedPayment(
    payment: PaymentRecord,
    fee: FeeRecord,
  ): Promise<PaymentResult> {
    void fee;
    if (payment.status === 'verified') {
      return { ok: true, reference: payment.reference };
    }
    if (payment.status === 'rejected') {
      throw badRequest('PAYMENT_REJECTED', 'This payment reference was already rejected');
    }

    const completed = await this.payments.completePayment(payment.reference, this.now());

    if (!completed) {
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

