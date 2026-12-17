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
  DRAFT: 'bg-slate-100 text-slate-700',
  SUBMITTED: 'bg-teal-50 text-[#134E4A] ring-1 ring-inset ring-teal-200',
  UNDER_REVIEW: 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200',
  REJECTED: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
  RETURNED: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  AWAITING_PAYMENT: 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200',
  REGISTERED: 'bg-[#134E4A] text-white',
};

export function statusLabel(status: string): string {
  return LABELS[status] ?? status;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const tone = TONES[status] ?? 'bg-slate-100 text-slate-700';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
      data-status={status}
    >
      {statusLabel(status)}
    </span>
  );
}
