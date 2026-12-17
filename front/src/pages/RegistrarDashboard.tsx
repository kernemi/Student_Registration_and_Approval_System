import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  StatusBadge,
  Table,
  statusLabel,
  type TableColumn,
} from '../design-system/index.js';
import { useAuth } from '../state/AuthContext.js';
import {
  applicantName,
  formatTimestamp,
  listApplications,
  startReviewApplication,
  type Application,
  type ApplicationStatus,
} from '../lib/applications.js';
import { statusCounts } from '../lib/dashboard.js';

const FILTER_OPTIONS: Array<{ value: ApplicationStatus | 'ALL'; label: string }> = [
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'RETURNED', label: 'Returned' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'AWAITING_PAYMENT', label: 'Awaiting payment' },
  { value: 'REGISTERED', label: 'Registered' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ALL', label: 'All statuses' },
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load the registrar queue.';
}

export function RegistrarDashboard() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'ALL'>('SUBMITTED');
  const [applications, setApplications] = useState<Application[]>([]);
  const [allApplications, setAllApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const filters = statusFilter === 'ALL' ? {} : { status: statusFilter };
    Promise.all([listApplications(filters), listApplications()])
      .then(([filtered, all]) => {
        if (!cancelled) {
          setApplications(filtered);
          setAllApplications(all);
        }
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
  }, [statusFilter]);

  const counts = useMemo(() => statusCounts(allApplications), [allApplications]);
  const submittedCount = counts.find((row) => row.status === 'SUBMITTED')?.count ?? 0;

  const onStartReview = async (application: Application) => {
    setBusyId(application.id);
    setError(null);
    try {
      const updated = await startReviewApplication(application.id);
      setApplications((current) =>
        current.map((row) => (row.id === updated.id ? updated : row)),
      );
      setAllApplications((current) =>
        current.map((row) => (row.id === updated.id ? updated : row)),
      );
    } catch (cause: unknown) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  };

  const columns: TableColumn<Application>[] = [
    {
      key: 'applicant',
      header: 'Applicant',
      sortable: true,
      render: (row) => (
        <Link
          to={`/registrar/applications/${row.id}`}
          className="font-semibold text-[#134E4A] underline-offset-2 hover:underline"
        >
          {applicantName(row)}
        </Link>
      ),
      sortValue: (row) => applicantName(row),
    },
    { key: 'department', header: 'Department', sortable: true },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />,
      sortValue: (row) => row.status,
    },
    {
      key: 'submitted_at',
      header: 'Submitted',
      sortable: true,
      render: (row) => formatTimestamp(row.submitted_at),
      sortValue: (row) => row.submitted_at ?? '',
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/registrar/applications/${row.id}`}
            className="text-sm font-semibold text-[#134E4A] underline-offset-2 hover:underline"
            aria-label={`Open ${applicantName(row)} application`}
          >
            Open
          </Link>
          {row.status === 'SUBMITTED' && (
            <Button
              variant="secondary"
              loading={busyId === row.id}
              onClick={() => void onStartReview(row)}
            >
              Start review
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Registrar workspace"
        subtitle={`Signed in as ${user?.name ?? 'registrar'}`}
        actions={
          <Link
            to="/registrar/reports"
            className="rounded-md bg-[#134E4A] px-3 py-2 text-sm font-semibold text-white no-underline hover:bg-[#0f3f3c]"
          >
            Open reports
          </Link>
        }
      >
        <div className="flex flex-wrap gap-2" aria-label="Queue status counts">
          <span className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-[#134E4A]">
            <strong>{submittedCount}</strong> submitted
          </span>
          {counts
            .filter((row) => row.status !== 'SUBMITTED')
            .map((row) => (
              <span
                key={row.status}
                className="rounded-lg border border-teal-100/80 bg-[#F0FDFA] px-3 py-2 text-sm text-slate-700"
              >
                <strong>{row.count}</strong> {statusLabel(row.status).toLowerCase()}
              </span>
            ))}
          {!loading && counts.length === 0 && (
            <span className="text-sm text-slate-500">No applications in the system yet.</span>
          )}
        </div>
      </Card>

      <Card title="Registrar queue" subtitle="Open an applicant to see documents and review history.">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
            Filter by status
            <select
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1F2937] shadow-sm focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as ApplicationStatus | 'ALL')
              }
            >
              {FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {!loading && (
            <p className="m-0 pb-2 text-sm text-slate-500" role="status">
              {applications.length} application{applications.length === 1 ? '' : 's'}
            </p>
          )}
        </div>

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
            Loading the queue…
          </p>
        ) : (
          <Table
            columns={columns}
            rows={applications}
            rowKey={(row) => row.id}
            emptyMessage="No applications match this filter."
          />
        )}
      </Card>
    </div>
  );
}


