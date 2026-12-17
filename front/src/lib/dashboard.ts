// Pure dashboard derivations. Keeping these out of the page components makes the
// student overview and registrar counts easy to test without a DOM.
import type { Application, ApplicationStatus } from './applications.js';
import type { DocType, DocumentRecord } from './documents.js';
import type { Fee } from './payments.js';

export type RegistrationStage = 'not_started' | 'in_review' | 'awaiting_payment' | 'registered';

export type DocumentChecklistCounts = Record<DocType, number>;

export interface StudentOverview {
  applications: number;
  documents: number;
  documentCounts: DocumentChecklistCounts;
  pendingFees: number;
  paidFees: number;
  unreadNotifications: number;
  registrationStage: RegistrationStage;
}

export interface StudentOverviewInput {
  applications: Application[];
  documents: DocumentRecord[];
  fees: Fee[];
  unreadNotifications: number;
}

const IN_REVIEW_STATUSES: ApplicationStatus[] = ['SUBMITTED', 'UNDER_REVIEW'];

export function registrationStageFor(
  applications: Application[],
  fees: Fee[],
): RegistrationStage {
  if (applications.some((application) => application.status === 'REGISTERED')) {
    return 'registered';
  }
  if (
    applications.some((application) =>
      ['APPROVED', 'AWAITING_PAYMENT'].includes(application.status),
    ) ||
    fees.some((fee) => fee.status === 'pending' || fee.status === 'paid')
  ) {
    return 'awaiting_payment';
  }
  if (applications.some((application) => IN_REVIEW_STATUSES.includes(application.status))) {
    return 'in_review';
  }
  return 'not_started';
}

export function documentChecklistCounts(documents: DocumentRecord[]): DocumentChecklistCounts {
  return documents.reduce<DocumentChecklistCounts>(
    (counts, document) => {
      counts[document.doc_type] += 1;
      return counts;
    },
    { transcript: 0, id_card: 0, other: 0 },
  );
}

export function buildStudentOverview(input: StudentOverviewInput): StudentOverview {
  return {
    applications: input.applications.length,
    documents: input.documents.length,
    documentCounts: documentChecklistCounts(input.documents),
    pendingFees: input.fees.filter((fee) => fee.status === 'pending').length,
    paidFees: input.fees.filter((fee) => fee.status === 'paid').length,
    unreadNotifications: input.unreadNotifications,
    registrationStage: registrationStageFor(input.applications, input.fees),
  };
}

export function statusCounts(applications: Application[]): Array<{
  status: ApplicationStatus;
  count: number;
}> {
  const counts = new Map<ApplicationStatus, number>();
  for (const application of applications) {
    counts.set(application.status, (counts.get(application.status) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status));
}
