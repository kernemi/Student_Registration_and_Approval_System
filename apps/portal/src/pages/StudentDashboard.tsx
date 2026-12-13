import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Card, StatusBadge, Table, type TableColumn } from '@p7/design-system';
import { useAuth } from '../state/AuthContext.js';
import {
  formatTimestamp,
  isEditable,
  listMyApplications,
  submitApplication,
  type Application,
} from '../lib/applications.js';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load your applications.';
}

export function StudentDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const initialNotice = (location.state as { notice?: string } | null)?.notice ?? null;

  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    listMyApplications()
      .then((rows) => {
        if (!cancelled) setApplications(rows);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (application: Application) => {
    setBusyId(application.id);
    setError(null);
    setNotice(null);

    try {
      const updated = await submitApplication(application.id);
      setApplications((current) =>
        current.map((row) => (row.id === updated.id ? updated : row)),
      );
      setNotice(`${updated.department} was submitted for review.`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  };

  const columns: TableColumn<Application>[] = [
    { key: 'department', header: 'Department', sortable: true },
    { key: 'semester', header: 'Semester', sortable: true },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />,
      sortValue: (row) => row.status,
    },
    {
      key: 'updated_at',
      header: 'Updated',
      sortable: true,
      render: (row) => formatTimestamp(row.updated_at),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/student/applications/${row.id}/edit`}
            className="text-sm font-semibold text-blue-700 underline-offset-2 hover:underline"
            aria-label={`Edit ${row.department} application`}
          >
            Edit
          </Link>
          {isEditable(row.status) && (
            <Button
              variant="secondary"
              loading={busyId === row.id}
              onClick={() => void onSubmit(row)}
              aria-label={`Submit ${row.department} application`}
            >
              Submit
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={`Welcome back${user ? `, ${user.name}` : ''}`}
        subtitle="Your registration at a glance"
      >
        <p className="mt-0 text-slate-500">
          Track each application here. Draft and returned applications can be edited and
          submitted for registrar review.
        </p>
      </Card>

      <Card
        title="My applications"
        subtitle="Only applications owned by your account are shown."
        actions={
          <Button onClick={() => navigate('/student/applications/new')}>New application</Button>
        }
      >
        {notice && (
          <div
            className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
            role="status"
          >
            {notice}
          </div>
        )}

        {error && (
          <div
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {error}
          </div>
        )}

        {loading ? (
          <p className="m-0 text-slate-500" role="status">
            Loading your applications…
          </p>
        ) : (
          <Table
            columns={columns}
            rows={applications}
            rowKey={(row) => row.id}
            emptyMessage="You have not created an application yet."
          />
        )}
      </Card>
    </div>
  );
}
