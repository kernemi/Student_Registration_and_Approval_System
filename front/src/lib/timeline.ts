// The student-side status timeline (design.md §4: "Timeline - status
// history for the application detail view"). The database records the
// submitted_at timestamp and the review comment; the timeline is therefore
// derived from the application record (DRAFT -> SUBMITTED -> current status).
import { statusLabel, type TimelineItem } from '../design-system/index.js';
import type { Application } from './applications.js';

export function applicationTimelineItems(application: Application): TimelineItem[] {
  const items: TimelineItem[] = [{ label: statusLabel('DRAFT') }];
  if (application.submitted_at) {
    items.push({ label: statusLabel('SUBMITTED'), at: application.submitted_at });
  }
  items.push({
    label: statusLabel(application.status),
    description: application.review_comment ?? undefined,
  });
  return items;
}

