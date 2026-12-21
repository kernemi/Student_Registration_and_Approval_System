import { randomUUID } from 'node:crypto';
import {
  DuplicateFeeError,
  type CompletePaymentResult,
  type CreateFeeData,
  type CreatePaymentData,
  type FeeRecord,
  type FeeStatus,
  type PaymentRecord,
  type PaymentStatus,
  type PaymentsRepository,
} from '../../src/repositories/payments.repository.js';
import type { ProviderName } from '../../src/providers/types.js';

export interface SeedFeeInput {
  id?: string;
  studentId: string;
  applicationId?: string;
  amount?: number;
  description?: string;
  status?: FeeStatus;
}

export interface SeedPaymentInput {
  id?: string;
  feeId: string;
  reference?: string;
  amount?: number;
  provider?: ProviderName;
  status?: PaymentStatus;
  paidAt?: Date | null;
}

/** In-memory repository so API/property tests need no PostgreSQL. */
export class InMemoryPaymentsRepository implements PaymentsRepository {
  private readonly fees = new Map<string, FeeRecord>();
  private readonly payments = new Map<string, PaymentRecord>();

  seedFee(input: SeedFeeInput): FeeRecord {
    const fee: FeeRecord = {
      id: input.id ?? randomUUID(),
      studentId: input.studentId,
      applicationId: input.applicationId ?? randomUUID(),
      amount: input.amount ?? 1500,
      description: input.description ?? 'Registration fee - 2026 Fall',
      status: input.status ?? 'pending',
    };
    this.fees.set(fee.id, fee);
    return fee;
  }

  seedPayment(input: SeedPaymentInput): PaymentRecord {
    const payment: PaymentRecord = {
      id: input.id ?? randomUUID(),
      feeId: input.feeId,
      reference: input.reference ?? `MOCK-${randomUUID()}`,
      amount: input.amount ?? 1500,
      provider: input.provider ?? 'mock',
      status: input.status ?? 'initiated',
      paidAt: input.paidAt ?? null,
    };
    this.payments.set(payment.reference, payment);
    return payment;
  }

  getFee(id: string): FeeRecord | undefined {
    return this.fees.get(id);
  }

  getPayment(reference: string): PaymentRecord | undefined {
    return this.payments.get(reference);
  }

  get paymentsList(): PaymentRecord[] {
    return [...this.payments.values()];
  }

  async createFee(data: CreateFeeData): Promise<FeeRecord> {
    if ([...this.fees.values()].some((fee) => fee.applicationId === data.applicationId)) {
      throw new DuplicateFeeError();
    }
    const fee: FeeRecord = {
      id: randomUUID(),
      studentId: data.studentId,
      applicationId: data.applicationId,
      amount: data.amount,
      description: data.description,
      status: 'pending',
    };
    this.fees.set(fee.id, fee);
    return fee;
  }

  async findFeeById(id: string): Promise<FeeRecord | null> {
    return this.fees.get(id) ?? null;
  }

  async findFeeByApplicationId(applicationId: string): Promise<FeeRecord | null> {
    return [...this.fees.values()].find((fee) => fee.applicationId === applicationId) ?? null;
  }

  async listFeesByStudent(studentId: string): Promise<FeeRecord[]> {
    return [...this.fees.values()].filter((fee) => fee.studentId === studentId);
  }

  async createPayment(data: CreatePaymentData): Promise<PaymentRecord> {
    if (this.payments.has(data.reference)) {
      throw new Error('duplicate payment reference');
    }
    const payment: PaymentRecord = {
      id: randomUUID(),
      feeId: data.feeId,
      reference: data.reference,
      amount: data.amount,
      provider: data.provider,
      status: 'initiated',
      paidAt: null,
    };
    this.payments.set(payment.reference, payment);
    return payment;
  }

  async findPaymentByReference(reference: string): Promise<PaymentRecord | null> {
    return this.payments.get(reference) ?? null;
  }

  async findVerifiedPaymentByFeeId(feeId: string): Promise<PaymentRecord | null> {
    const verified = [...this.payments.values()]
      .filter((payment) => payment.feeId === feeId && payment.status === 'verified')
      .sort((a, b) => (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0));
    return verified[0] ?? null;
  }

  async markPaymentRejected(reference: string): Promise<PaymentRecord | null> {
    const payment = this.payments.get(reference);
    if (!payment || payment.status !== 'initiated') return null;
    payment.status = 'rejected';
    return payment;
  }

  async completePayment(
    reference: string,
    paidAt: Date,
  ): Promise<CompletePaymentResult | null> {
    const payment = this.payments.get(reference);
    if (!payment) return null;
    const fee = this.fees.get(payment.feeId);
    if (!fee) return null;

    if (payment.status === 'verified') {
      return { fee, payment, alreadyCompleted: true };
    }
    if (payment.status !== 'initiated') return null;

    payment.status = 'verified';
    payment.paidAt = paidAt;
    fee.status = 'paid';
    return { fee, payment, alreadyCompleted: false };
  }
}
