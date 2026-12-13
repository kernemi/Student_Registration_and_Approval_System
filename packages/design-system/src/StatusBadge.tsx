export const APPLICATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REJECTED',
  'RETURNED',
  'APPROVED',
  'AWAITING_PAYMENT',
  'REGISTERED',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type StatusBadgeProps = {
  status: ApplicationStatus | string;
};

const LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  REJECTED: 'Rejected',
  RETURNED: 'Returned',
  APPROVED: 'Approved',
  AWAITING_PAYMENT: 'Awaiting payment',
  REGISTERED: 'Registered',
};

const TONES: Record<string, string> = {
  DRAFT: 'bg-slate-200 text-slate-700',
  SUBMITTED: 'bg-blue-100 text-blue-800',
  UNDER_REVIEW: 'bg-violet-100 text-violet-800',
  REJECTED: 'bg-red-100 text-red-800',
  RETURNED: 'bg-orange-100 text-orange-800',
  APPROVED: 'bg-green-100 text-green-800',
  AWAITING_PAYMENT: 'bg-amber-100 text-amber-800',
  REGISTERED: 'bg-cyan-100 text-cyan-800',
};

export function statusLabel(status: string): string {
  return LABELS[status] ?? status;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const tone = TONES[status] ?? 'bg-slate-200 text-slate-700';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${tone}`}
      data-status={status}
    >
      {statusLabel(status)}
    </span>
  );
}
