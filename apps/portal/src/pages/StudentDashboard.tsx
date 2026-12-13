import { Card, StatusBadge } from '@p7/design-system';
import { useAuth } from '../state/AuthContext.js';

const ROADMAP = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'AWAITING_PAYMENT', 'REGISTERED'];

export function StudentDashboard() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={`Welcome back${user ? `, ${user.name}` : ''}`}
        subtitle="Your registration at a glance"
      >
        <p className="mt-0 text-slate-500">
          Your applications, documents, fees and notifications will appear here. The
          application workflow lands in the next task.
        </p>

        <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Registration lifecycle">
          {ROADMAP.map((status) => (
            <li key={status}>
              <StatusBadge status={status} />
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
