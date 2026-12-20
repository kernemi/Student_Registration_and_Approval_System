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

