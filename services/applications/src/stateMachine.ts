// The application status state machine (design.md §2.2). This module is pure:
// it has no database, network, clock or environment access. It is the only
// authority on whether a transition is legal (Requirement 4.7); controllers
// consult it and persist the result.

export const STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REJECTED',
  'RETURNED',
  'APPROVED',
  'AWAITING_PAYMENT',
  'REGISTERED',
] as const;

export type Status = (typeof STATUSES)[number];

export const EVENTS = [
  'submit',
  'startReview',
  'reject',
  'return',
  'approve',
  'feeCreated',
  'paymentCompleted',
] as const;

export type Event = (typeof EVENTS)[number];

/** The actor performing an event. `system` is internal code, never an HTTP user. */
export type MachineRole = 'student' | 'registrar' | 'system';

export interface TransitionRow {
  from: Status;
  event: Event;
  role: MachineRole;
  to: Status;
}

export type Decision =
  | { allowed: true; from: Status; event: Event; role: MachineRole; to: Status }
  | { allowed: false; from: Status; event: Event; role: MachineRole; reason: string };

/** Exactly the eight rows of the design.md §2.2 transition table. */
export const TRANSITION_TABLE: readonly TransitionRow[] = [
  { from: 'DRAFT', event: 'submit', role: 'student', to: 'SUBMITTED' },
  { from: 'RETURNED', event: 'submit', role: 'student', to: 'SUBMITTED' },
  { from: 'SUBMITTED', event: 'startReview', role: 'registrar', to: 'UNDER_REVIEW' },
  { from: 'UNDER_REVIEW', event: 'reject', role: 'registrar', to: 'REJECTED' },
  { from: 'UNDER_REVIEW', event: 'return', role: 'registrar', to: 'RETURNED' },
  { from: 'UNDER_REVIEW', event: 'approve', role: 'registrar', to: 'APPROVED' },
  { from: 'APPROVED', event: 'feeCreated', role: 'system', to: 'AWAITING_PAYMENT' },
  { from: 'AWAITING_PAYMENT', event: 'paymentCompleted', role: 'system', to: 'REGISTERED' },
];

const ROW_BY_PAIR = new Map<string, TransitionRow>(
  TRANSITION_TABLE.map((row) => [`${row.from}:${row.event}`, row]),
);

function pairKey(from: Status, event: Event): string {
  return `${from}:${event}`;
}

/**
 * Decide whether `role` may perform `event` on an application in `from`.
 * Every pair outside the transition table is rejected with a reason, including
 * a correct pair attempted by the wrong role.
 */
export function canTransition(from: Status, event: Event, role: MachineRole): Decision {
  const row = ROW_BY_PAIR.get(pairKey(from, event));

  if (!row) {
    return {
      allowed: false,
      from,
      event,
      role,
      reason: `Cannot ${event} an application in ${from} status`,
    };
  }

  if (row.role !== role) {
    return {
      allowed: false,
      from,
      event,
      role,
      reason: `Only a ${row.role} can ${event} an application in ${from} status`,
    };
  }

  return { allowed: true, from, event, role, to: row.to };
}

export class IllegalTransitionError extends Error {
  constructor(
    public readonly from: Status,
    public readonly event: Event,
  ) {
    super(`Cannot ${event} an application in ${from} status`);
    this.name = 'IllegalTransitionError';
  }
}

/**
 * Role-agnostic target lookup for the transition table. Use this only when the
 * role has already been established (for example an internal system event);
 * HTTP routes should call `canTransition`.
 */
export function transition(from: Status, event: Event): Status {
  const row = ROW_BY_PAIR.get(pairKey(from, event));
  if (!row) throw new IllegalTransitionError(from, event);
  return row.to;
}

/**
 * Students may edit only DRAFT or RETURNED applications (Requirements 2.2,
 * 2.3). Editing is not a status transition, so it has its own predicate here
 * to keep all lifecycle rules in one pure module.
 */
export function canEdit(status: Status): boolean {
  return status === 'DRAFT' || status === 'RETURNED';
}
