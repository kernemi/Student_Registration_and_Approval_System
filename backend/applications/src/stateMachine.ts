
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

export function transition(from: Status, event: Event): Status {
  const row = ROW_BY_PAIR.get(pairKey(from, event));
  if (!row) throw new IllegalTransitionError(from, event);
  return row.to;
}

export function canEdit(status: Status): boolean {
  return status === 'DRAFT' || status === 'RETURNED';
}
