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
import {
  type SubmittedEventPublisher,
  buildApplicationSubmittedEvent,
} from '../events/applicationSubmittedEvent.js';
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

const updateSettingsSchema = z.object({
  registration_fee_amount: z.number().positive().max(1_000_000).optional(),
  active_semester: z.string().trim().min(1).max(40).optional(),
  departments: z.array(z.string().trim().min(1).max(80)).min(1).max(50).optional(),
});

export interface SystemSettingsView {
  registration_fee_amount: number;
  active_semester: string;
  departments: string[];
  updated_at: string;
}

const DEFAULT_SETTINGS: SystemSettingsView = {
  registration_fee_amount: 1500,
  active_semester: '2026-Fall',
  departments: ['Software Engineering', 'Computer Science', 'Electrical Engineering'],
  updated_at: new Date().toISOString(),
};

export interface ApplicationsServiceOptions {
  now?: () => Date;
  eventPublisher?: EventPublisher;
  submittedEventPublisher?: SubmittedEventPublisher;
  feeClient?: FeeCreateClient;
  feeAmount?: number;
  feeDescription?: string;
  logger?: { info(message: string): void; warn(message: string): void };
}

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

    if (this.options.submittedEventPublisher) {
      const submittedPayload = buildApplicationSubmittedEvent(updated, this.now);
      try {
        await this.options.submittedEventPublisher.publish(submittedPayload);
      } catch (error) {
        this.logger.warn(
          `[applications] failed to publish application.submitted for ${updated.id}: ${(error as Error).message}`,
        );
      }
    }

    return toApplicationView(updated);
  }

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

    if (body.decision === 'approve') {
      await this.createApprovalFee(record);
    }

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

  async getSettings(): Promise<SystemSettingsView> {
    if (!this.applications.getSettings) {
      return {
        ...DEFAULT_SETTINGS,
        registration_fee_amount: this.options.feeAmount ?? DEFAULT_SETTINGS.registration_fee_amount,
      };
    }
    const s = await this.applications.getSettings();
    return {
      registration_fee_amount: s.registrationFeeAmount,
      active_semester: s.activeSemester,
      departments: s.departments,
      updated_at: s.updatedAt.toISOString(),
    };
  }

  async updateSettings(input: unknown): Promise<SystemSettingsView> {
    if (!this.applications.updateSettings) {
      throw new HttpError(500, 'SETTINGS_UNAVAILABLE', 'Settings storage is not configured');
    }
    const body = updateSettingsSchema.parse(input);
    const updated = await this.applications.updateSettings({
      registrationFeeAmount: body.registration_fee_amount,
      activeSemester: body.active_semester,
      departments: body.departments,
    });
    return {
      registration_fee_amount: updated.registrationFeeAmount,
      active_semester: updated.activeSemester,
      departments: updated.departments,
      updated_at: updated.updatedAt.toISOString(),
    };
  }

  private async createApprovalFee(record: ApplicationRecord): Promise<void> {
    const { feeClient, feeAmount = 1500, feeDescription = 'Registration fee' } =
      this.options;
    if (!feeClient) return;

    let amount = feeAmount;
    if (this.applications.getSettings) {
      try {
        const settings = await this.applications.getSettings();
        amount = settings.registrationFeeAmount;
      } catch {
        amount = feeAmount;
      }
    }

    try {
      await feeClient.createFee({
        studentId: record.studentId,
        applicationId: record.id,
        amount,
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

  private async completeFeeCreated(updated: ApplicationRecord): Promise<ApplicationRecord> {
    const transition = canTransition(updated.status, 'feeCreated', 'system');
    if (!transition.allowed) {
      this.logger.warn(
        `[applications] approved application ${updated.id} stayed in ${updated.status}: ${transition.reason}`,
      );
      return updated;
    }

    const awaiting = await this.applications.updateStatus(updated.id, transition.to);
    if (!awaiting) throw notFound();
    return awaiting;
  }

  async transitionAsSystem(id: string, event: Event): Promise<ApplicationView> {
    const record = await this.applications.findById(id);
    if (!record) throw notFound();

    const decision = canTransition(record.status, event, 'system');
    if (!decision.allowed) throw illegalTransition(record.status, event, decision.reason);

    const updated = await this.applications.updateStatus(record.id, decision.to);
    if (!updated) throw notFound();
    return toApplicationView(updated);
  }

  private async findAccessible(
    principal: AuthenticatedUser,
    id: string,
  ): Promise<ApplicationRecord> {
    const record = await this.applications.findById(id);
    if (!record) throw notFound();
    if (
      principal.role !== 'registrar' &&
      principal.role !== 'admin' &&
      record.studentId !== principal.id
    ) {
      throw forbidden();
    }
    return record;
  }

  private async findOwned(
    principal: AuthenticatedUser,
    id: string,
  ): Promise<ApplicationRecord> {
    const record = await this.findAccessible(principal, id);
    if (record.studentId !== principal.id) throw forbidden();
    return record;
  }

  private assertRegistrar(principal: AuthenticatedUser): void {
    if (principal.role !== 'registrar') {
      throw forbidden('Only the registrar can perform review actions');
    }
  }
}

