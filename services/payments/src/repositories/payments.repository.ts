// Data access for the Payment service. The service owns the `payments` schema:
// fees are created pending on approval and flipped to paid exactly once when a
// callback verifies; `payments.reference` is the unique idempotency key
// (Requirements 5.1, 5.4).
import type { Pool } from 'pg';
import type { ProviderName } from '../providers/types.js';

export type FeeStatus = 'pending' | 'paid';
export type PaymentStatus = 'initiated' | 'verified' | 'rejected';

export interface FeeRecord {
  id: string;
  studentId: string;
  applicationId: string;
  amount: number;
  description: string;
  status: FeeStatus;
}

export interface PaymentRecord {
  id: string;
  feeId: string;
  reference: string;
  status: PaymentStatus;
  amount: number;
  provider: ProviderName;
  paidAt: Date | null;
}

export interface CreateFeeData {
  studentId: string;
  applicationId: string;
  amount: number;
  description: string;
}

export interface CreatePaymentData {
  feeId: string;
  reference: string;
  amount: number;
  provider: ProviderName;
}

export interface CompletePaymentResult {
  fee: FeeRecord;
  payment: PaymentRecord;
  /** True when another callback already verified this reference. */
  alreadyCompleted: boolean;
}

export class DuplicateFeeError extends Error {
  constructor() {
    super('A fee already exists for this application');
    this.name = 'DuplicateFeeError';
  }
}

export interface PaymentsRepository {
  createFee(data: CreateFeeData): Promise<FeeRecord>;
  findFeeById(id: string): Promise<FeeRecord | null>;
  findFeeByApplicationId(applicationId: string): Promise<FeeRecord | null>;
  listFeesByStudent(studentId: string): Promise<FeeRecord[]>;
  createPayment(data: CreatePaymentData): Promise<PaymentRecord>;
  findPaymentByReference(reference: string): Promise<PaymentRecord | null>;
  markPaymentRejected(reference: string): Promise<PaymentRecord | null>;
  /** Atomically verify a payment and mark its fee paid. */
  completePayment(reference: string, paidAt: Date): Promise<CompletePaymentResult | null>;
}

interface FeeRow {
  id: string;
  student_id: string;
  application_id: string;
  amount: string;
  description: string;
  status: FeeStatus;
}

interface PaymentRow {
  id: string;
  fee_id: string;
  reference: string;
  status: PaymentStatus;
  amount: string;
  provider: ProviderName;
  paid_at: Date | string | null;
}

const FEE_COLUMNS = 'id, student_id, application_id, amount, description, status';
const PAYMENT_COLUMNS = 'id, fee_id, reference, status, amount, provider, paid_at';

function toFee(row: FeeRow): FeeRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    applicationId: row.application_id,
    amount: Number(row.amount),
    description: row.description,
    status: row.status,
  };
}

function toPayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    feeId: row.fee_id,
    reference: row.reference,
    status: row.status,
    amount: Number(row.amount),
    provider: row.provider,
    paidAt: row.paid_at === null ? null : new Date(row.paid_at),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}

export class PgPaymentsRepository implements PaymentsRepository {
  constructor(private readonly pool: Pool) {}

  async createFee(data: CreateFeeData): Promise<FeeRecord> {
    try {
      const { rows } = await this.pool.query<FeeRow>(
        `INSERT INTO payments.fees (student_id, application_id, amount, description)
         VALUES ($1, $2, $3, $4)
         RETURNING ${FEE_COLUMNS}`,
        [data.studentId, data.applicationId, data.amount, data.description],
      );
      return toFee(rows[0]!);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateFeeError();
      throw error;
    }
  }

  async findFeeById(id: string): Promise<FeeRecord | null> {
    const { rows } = await this.pool.query<FeeRow>(
      `SELECT ${FEE_COLUMNS} FROM payments.fees WHERE id = $1`,
      [id],
    );
    return rows[0] ? toFee(rows[0]) : null;
  }

  async findFeeByApplicationId(applicationId: string): Promise<FeeRecord | null> {
    const { rows } = await this.pool.query<FeeRow>(
      `SELECT ${FEE_COLUMNS} FROM payments.fees WHERE application_id = $1`,
      [applicationId],
    );
    return rows[0] ? toFee(rows[0]) : null;
  }

  async listFeesByStudent(studentId: string): Promise<FeeRecord[]> {
    const { rows } = await this.pool.query<FeeRow>(
      `SELECT ${FEE_COLUMNS} FROM payments.fees
       WHERE student_id = $1
       ORDER BY status ASC, description ASC`,
      [studentId],
    );
    return rows.map(toFee);
  }

  async createPayment(data: CreatePaymentData): Promise<PaymentRecord> {
    const { rows } = await this.pool.query<PaymentRow>(
      `INSERT INTO payments.payments (fee_id, reference, amount, provider)
       VALUES ($1, $2, $3, $4)
       RETURNING ${PAYMENT_COLUMNS}`,
      [data.feeId, data.reference, data.amount, data.provider],
    );
    return toPayment(rows[0]!);
  }

  async findPaymentByReference(reference: string): Promise<PaymentRecord | null> {
    const { rows } = await this.pool.query<PaymentRow>(
      `SELECT ${PAYMENT_COLUMNS} FROM payments.payments WHERE reference = $1`,
      [reference],
    );
    return rows[0] ? toPayment(rows[0]) : null;
  }

  async markPaymentRejected(reference: string): Promise<PaymentRecord | null> {
    const { rows } = await this.pool.query<PaymentRow>(
      `UPDATE payments.payments
       SET status = 'rejected'
       WHERE reference = $1 AND status = 'initiated'
       RETURNING ${PAYMENT_COLUMNS}`,
      [reference],
    );
    return rows[0] ? toPayment(rows[0]) : null;
  }

  async completePayment(
    reference: string,
    paidAt: Date,
  ): Promise<CompletePaymentResult | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const paymentResult = await client.query<PaymentRow>(
        `SELECT ${PAYMENT_COLUMNS} FROM payments.payments
         WHERE reference = $1
         FOR UPDATE`,
        [reference],
      );
      const existing = paymentResult.rows[0];
      if (!existing) {
        await client.query('ROLLBACK');
        return null;
      }

      const payment = toPayment(existing);

      // Another callback already verified this reference: return the stored
      // result without side effects (Requirements 5.4).
      if (payment.status === 'verified') {
        const feeResult = await client.query<FeeRow>(
          `SELECT ${FEE_COLUMNS} FROM payments.fees WHERE id = $1`,
          [payment.feeId],
        );
        await client.query('COMMIT');
        return feeResult.rows[0]
          ? { fee: toFee(feeResult.rows[0]), payment, alreadyCompleted: true }
          : null;
      }

      if (payment.status !== 'initiated') {
        await client.query('ROLLBACK');
        return null;
      }

      const updatedPayment = await client.query<PaymentRow>(
        `UPDATE payments.payments
         SET status = 'verified', paid_at = $2
         WHERE reference = $1
         RETURNING ${PAYMENT_COLUMNS}`,
        [reference, paidAt],
      );
      const updatedFee = await client.query<FeeRow>(
        `UPDATE payments.fees
         SET status = 'paid'
         WHERE id = $1
         RETURNING ${FEE_COLUMNS}`,
        [payment.feeId],
      );

      await client.query('COMMIT');
      return {
        fee: toFee(updatedFee.rows[0]!),
        payment: toPayment(updatedPayment.rows[0]!),
        alreadyCompleted: false,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
