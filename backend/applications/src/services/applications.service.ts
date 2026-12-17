// Application lifecycle rules and persistence orchestration (Requirements
// 2.1–2.7, 4.1, 4.7). The state machine decides legality; this service reads
// the current record, asks the machine, and persists the result.
import { z } from 'zod';
import type { AuthenticatedUser } from '@uniflow/auth-middleware';
import {
  canEdit,
  canTransition,
  STATUSES,
  type Event,
  type Status,
} from '../stateMachine.js';
import { forbidden, HttpError, illegalTransition, notFound } from '../lib/httpError.js';
import type {
  ApplicationFilters,
  ApplicationRecord,
  ApplicationsRepository,
  StatusUpdateOptions,
  UpdateApplicationData,
} from '../repositories/applications.repository.js';
import {
  type EventPublisher,
  type ReviewDecision,
  buildApplicationReviewedEvent,
} from '../events/applicationReviewedEvent.js';
import type { FeeCreateClient } from '../clients/feeClient.js';

const personalDataSchema = z.object({
  first_name: z.string().trim().min(1, 'First name is required').max(60),
  last_name: z.string().trim().min(1, 'Last name is required').max(60),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(200).optional(),
});

const createApplicationSchema = z.object({
  department: z.string().trim().min(1, 'Department is required').max(80),
  semester: z.string().trim().min(1, 'Semester is required').max(20),
  personal_data: personalDataSchema,
});

const updateApplicationSchema = createApplicationSchema.partial();

const listQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
  department: z.string().trim().min(1).max(80).optional(),
});

const reviewRequestSchema = z
  .object({
    decision: z.enum(['approve', 'reject', 'return']),
    comment: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision !== 'approve' && !value.comment) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['comment'],
        message: 'A comment is required for reject and return decisions',
      });
    }
  });

const REVIEW_EVENT_BY_DECISION: Record<ReviewDecision, Event> = {
  approve: 'approve',
  reject: 'reject',
  return: 'return',
};

/** Injected dependencies; every field is optional for unit tests. */
export interface ApplicationsServiceOptions {
  now?: () => Date;
  eventPublisher?: EventPublisher;
  /** IFeeCreateAPI: creates the pending fee on approval. */
  feeClient?: FeeCreateClient;
  /** Standard registration fee used by the approval hook. */
  feeAmount?: number;
  feeDescription?: string;
  logger?: { info(message: string): void; warn(message: string): void };
}

/** The snake_case representation defined by contracts/openapi/openapi.yaml. */
export interface ApplicationView {
  id: string;
  student_id: string;
  status: Status;
  department: string;
  semester: string;
  personal_data: Record<string, unknown>;
  submitted_at: string | null;
  updated_at: string;
  review_comment: string | null;
}

export function toApplicationView(record: ApplicationRecord): ApplicationView {
  return {
    id: record.id,
    student_id: record.studentId,
    status: record.status,
    department: record.department,
    semester: record.semester,
    personal_data: record.personalData,
    submitted_at: record.submittedAt ? record.submittedAt.toISOString() : null,
    updated_at: record.updatedAt.toISOString(),
    review_comment: record.reviewComment,
  };
}

export class ApplicationsService {
  private readonly now: () => Date;
  private readonly logger: { info(message: string): void; warn(message: string): void };

  constructor(
    private readonly applications: ApplicationsRepository,
    private readonly options: ApplicationsServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.logger = options.logger ?? console;
  }

  async create(principal: AuthenticatedUser, input: unknown): Promise<ApplicationView> {
    if (principal.role !== 'student') throw forbidden('Only students can create applications');
    const body = createApplicationSchema.parse(input);

    const record = await this.applications.create(principal.id, {
      department: body.department,
      semester: body.semester,
      personalData: body.personal_data,
    });
    return toApplicationView(record);
  }

  async listMine(principal: AuthenticatedUser): Promise<ApplicationView[]> {
    const records = await this.applications.findByStudent(principal.id);
    return records.map(toApplicationView);
  }

  async listForRegistrar(query: unknown): Promise<ApplicationView[]> {
    const filters = listQuerySchema.parse(query) as ApplicationFilters;
    const records = await this.applications.list(filters);
    return records.map(toApplicationView);
  }

  async get(principal: AuthenticatedUser, id: string): Promise<ApplicationView> {
    const record = await this.findAccessible(principal, id);
    return toApplicationView(record);
  }

  async update(
    principal: AuthenticatedUser,
    id: string,
    input: unknown,
  ): Promise<ApplicationView> {
    const record = await this.findOwned(principal, id);

    if (!canEdit(record.status)) {
      throw illegalTransition(
        record.status,
        'update',
        `An application in ${record.status} status can no longer be edited`,
      );
    }

    const body = updateApplicationSchema.parse(input);
    const changes: UpdateApplicationData = {
      department: body.department,
      semester: body.semester,
      personalData: body.personal_data,
    };

    const updated = await this.applications.update(record.id, changes);
    if (!updated) throw notFound();
    return toApplicationView(updated);
  }

  async submit(principal: AuthenticatedUser, id: string): Promise<ApplicationView> {
    const record = await this.findOwned(principal, id);
    const decision = canTransition(record.status, 'submit', 'student');

    if (!decision.allowed) {
      throw illegalTransition(record.status, 'submit', decision.reason);
    }

    const updated = await this.applications.updateStatus(record.id, decision.to, {
      submittedAt: this.now(),
    });
    if (!updated) throw notFound();
    return toApplicationView(updated);
  }

  /**
   * Registrar action: pull a SUBMITTED application into review
   * (SUBMITTED -> UNDER_REVIEW). Any other status is rejected with 400 and
   * the status is left unchanged (Requirements 4.1, 4.3).
   */
  async startReview(
    principal: AuthenticatedUser,
    id: string,
  ): Promise<ApplicationView> {
    this.assertRegistrar(principal);

    const record = await this.findAccessible(principal, id);
    const decision = canTransition(record.status, 'startReview', 'registrar');
    if (!decision.allowed) {
      throw illegalTransition(record.status, 'startReview', decision.reason);
    }

    const updated = await this.applications.updateStatus(record.id, decision.to);
    if (!updated) throw notFound();
    return toApplicationView(updated);
  }

  /**
   * Registrar review decision: approve | reject | return. The decision is
   * dispatched through the state machine; reject/return require a comment
   * and store it on the application (Requirements 4.2, 4.4). A successful
   * decision also publishes the application.reviewed event. On approval the
   * service first creates the pending fee through IFeeCreateAPI, then records
   * APPROVED and completes the system transition APPROVED -> AWAITING_PAYMENT
   * via feeCreated (Requirements 4.1 transition 7, 5.1).
   */
  async review(
    principal: AuthenticatedUser,
    id: string,
    input: unknown,
  ): Promise<ApplicationView> {
    this.assertRegistrar(principal);
    const body = reviewRequestSchema.parse(input);
    const record = await this.findAccessible(principal, id);

    const event = REVIEW_EVENT_BY_DECISION[body.decision];
    const decision = canTransition(record.status, event, 'registrar');
    if (!decision.allowed) {
      throw illegalTransition(record.status, event, decision.reason);
    }

    // Create the fee before persisting the approval: a payment outage must
    // leave the application in UNDER_REVIEW so the registrar can retry, and
    // must not publish a review event for an approval that has no fee.
    if (body.decision === 'approve') {
      await this.createApprovalFee(record);
    }

    // reject/return store the comment; approve may carry an optional one.
    const options: StatusUpdateOptions = {};
    if (body.comment !== undefined) options.reviewComment = body.comment;

    const updated = await this.applications.updateStatus(record.id, decision.to, options);
    if (!updated) throw notFound();

    if (this.options.eventPublisher) {
      const eventPayload = buildApplicationReviewedEvent(
        updated,
        body.decision,
        body.comment,
      );
      await this.options.eventPublisher.publish(eventPayload);
    }

    if (body.decision === 'approve') {
      return toApplicationView(await this.completeFeeCreated(updated));
    }
    return toApplicationView(updated);
  }

  /**
   * Create the one pending fee for an approved application. The Payment
   * service's internal endpoint is idempotent on application_id, so a retried
   * approval never duplicates a fee.
   */
  private async createApprovalFee(record: ApplicationRecord): Promise<void> {
    const { feeClient, feeAmount = 1500, feeDescription = 'Registration fee' } =
      this.options;
    if (!feeClient) return;

    try {
      await feeClient.createFee({
        studentId: record.studentId,
        applicationId: record.id,
        amount: feeAmount,
        description: feeDescription,
      });
    } catch (error) {
      this.logger.warn(
        `[applications] fee creation failed for application ${record.id}: ${(error as Error).message}`,
      );
      throw new HttpError(
        502,
        'FEE_CREATION_FAILED',
        'The registration fee could not be created, so the approval was not recorded. Please retry.',
      );
    }
  }

  /** Apply the system transition APPROVED -> AWAITING_PAYMENT (feeCreated). */
  private async completeFeeCreated(updated: ApplicationRecord): Promise<ApplicationRecord> {
    const transition = canTransition(updated.status, 'feeCreated', 'system');
    if (!transition.allowed) {
      // The fee exists; leave the recorded status and surface the mismatch.
      this.logger.warn(
        `[applications] approved application ${updated.id} stayed in ${updated.status}: ${transition.reason}`,
      );
      return updated;
    }

    const awaiting = await this.applications.updateStatus(updated.id, transition.to);
    if (!awaiting) throw notFound();
    return awaiting;
  }

  /**
   * Dispatch an internal/system event (used by the fee-created hook and the
   * payment.completed consumer in later tasks). No HTTP route may call this
   * with a system role (Requirement 4.7).
   */
  async transitionAsSystem(id: string, event: Event): Promise<ApplicationView> {
    const record = await this.applications.findById(id);
    if (!record) throw notFound();

    const decision = canTransition(record.status, event, 'system');
    if (!decision.allowed) throw illegalTransition(record.status, event, decision.reason);

    const updated = await this.applications.updateStatus(record.id, decision.to);
    if (!updated) throw notFound();
    return toApplicationView(updated);
  }

  /** Owner or registrar may read (Requirements 2.5, 2.6, 4.5). */
  private async findAccessible(
    principal: AuthenticatedUser,
    id: string,
  ): Promise<ApplicationRecord> {
    const record = await this.applications.findById(id);
    if (!record) throw notFound();
    if (principal.role !== 'registrar' && record.studentId !== principal.id) {
      throw forbidden();
    }
    return record;
  }

  /** Only the owning student may edit or submit. */
  private async findOwned(
    principal: AuthenticatedUser,
    id: string,
  ): Promise<ApplicationRecord> {
    const record = await this.findAccessible(principal, id);
    if (record.studentId !== principal.id) throw forbidden();
    return record;
  }

  /** Review actions are registrar-only (Requirement 1.4). */
  private assertRegistrar(principal: AuthenticatedUser): void {
    if (principal.role !== 'registrar') {
      throw forbidden('Only the registrar can perform review actions');
    }
  }
}

