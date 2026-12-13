import { Card, Table } from '@p7/design-system';
import { useAuth } from '../state/AuthContext.js';

type QueueRow = { id: string; applicant: string; status: string; submitted: string };

const PLACEHOLDER_ROWS: QueueRow[] = [
  { id: 'demo-1', applicant: 'Awaiting live data', status: 'SUBMITTED', submitted: '—' },
];

const COLUMNS = [
  { key: 'applicant', header: 'Applicant', sortable: true },
  { key: 'status', header: 'Status', sortable: true },
  { key: 'submitted', header: 'Submitted', sortable: true },
];

export function RegistrarDashboard() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-4">
      <Card title="Registrar queue" subtitle={`Signed in as ${user?.name ?? 'registrar'}`}>
        <p className="mt-0 text-slate-500">
          Applications submitted by students will be reviewed from here. Live queue data
          arrives with the application service.
        </p>
        <Table
          columns={COLUMNS}
          rows={PLACEHOLDER_ROWS}
          rowKey={(row) => row.id}
          emptyMessage="No applications in the queue yet."
        />
      </Card>
    </div>
  );
}
