import { useEffect, useMemo, useState } from 'react';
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
import { buildStudentOverview, type RegistrationStage } from '../lib/dashboard.js';
import { DOC_TYPE_LABELS, listOwnDocuments, type DocumentRecord } from '../lib/documents.js';
import { listNotifications, type Notification } from '../lib/notifications.js';
import { listMyFees, type Fee } from '../lib/payments.js';

const STAGE_LABELS: Record<RegistrationStage, string> = {
  not_started: 'Not started',
  in_review: 'In review',
  awaiting_payment: 'Payment required',
  registered: 'Registered',
};

const STAGE_HINTS: Record<RegistrationStage, string> = {
  not_started: 'Create an application to begin.',
  in_review: 'Your application is with the registrar.',
  awaiting_payment: 'Open Fees to complete the sandbox payment.',
  registered: 'Registration is complete.',
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load your dashboard.';
}

function asArray<T>(result: PromiseSettledResult<T[]>): T[] {
  return result.status === 'fulfilled' ? result.value : [];
}

export function StudentDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const initialNotice = (location.state as { notice?: string } | null)?.notice ?? null;

  const [applications, setApplications] = useState<Application[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [fees, setFees] = useState<Fee[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function loadDashboard() {
      const [appsResult, feesResult, notificationsResult] = await Promise.allSettled([
        listMyApplications(),
        listMyFees(),
        listNotifications(),
      ]);

      if (appsResult.status === 'rejected') {
        if (!cancelled) {
          setError(errorMessage(appsResult.reason));
          setLoading(false);
        }
        return;
      }

      const apps = appsResult.value;
      const docsResult = await listOwnDocuments(apps.map((application) => application.id)).then(
        (value) => ({ status: 'fulfilled' as const, value }),
        (reason: unknown) => ({ status: 'rejected' as const, reason }),
      );

      if (cancelled) return;
      setApplications(apps);
      setFees(asArray(feesResult));
      setNotifications(asArray(notificationsResult));
      setDocuments(asArray(docsResult));
      setLoading(false);
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  const overview = useMemo(
    () =>
      buildStudentOverview({
        applications,
        documents,
        fees,
        unreadNotifications: notifications.filter((notification) => !notification.read).length,
      }),
    [applications, documents, fees, notifications],
  );

  const documentsByApplication = useMemo(() => {
    const counts = new Map<string, number>();
    for (const document of documents) {
      counts.set(document.application_id, (counts.get(document.application_id) ?? 0) + 1);
    }
    return counts;
  }, [documents]);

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
      key: 'documents',
      header: 'Documents',
      render: (row) => {
        const count = documentsByApplication.get(row.id) ?? 0;
        return count > 0 ? `${count} attached` : 'None yet';
      },
    },
    {
      key: 'fee',
      header: 'Fee',
      render: (row) => {
        const fee = fees.find((item) => item.application_id === row.id);
        return fee ? (fee.status === 'paid' ? 'Paid' : 'Pending') : 'No fee';
      },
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
          {row.status === 'AWAITING_PAYMENT' && (
            <Link
              to="/student/fees"
              className="text-sm font-semibold text-blue-700 underline-offset-2 hover:underline"
              aria-label={`Pay fee for ${row.department}`}
            >
              Pay fee
            </Link>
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
        <div className="mt-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div
            className="rounded-lg border border-slate-200 bg-slate-50 p-3"
            data-stage={overview.registrationStage}
          >
            <p className="m-0 text-xs font-bold uppercase tracking-wide text-slate-500">
              Registration
            </p>
            <p className="mb-0 mt-1 text-base font-bold text-slate-900">
              {STAGE_LABELS[overview.registrationStage]}
            </p>
            <p className="mb-0 mt-1 text-xs text-slate-500">
              {STAGE_HINTS[overview.registrationStage]}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="m-0 text-xs font-bold uppercase tracking-wide text-slate-500">
              Applications
            </p>
            <p className="mb-0 mt-1 text-2xl font-bold text-slate-900">{overview.applications}</p>
            <p className="mb-0 mt-1 text-xs text-slate-500">
              Checklist: {DOC_TYPE_LABELS.transcript} {overview.documentCounts.transcript} ·{' '}
              {DOC_TYPE_LABELS.id_card} {overview.documentCounts.id_card} ·{' '}
              {DOC_TYPE_LABELS.other} {overview.documentCounts.other}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="m-0 text-xs font-bold uppercase tracking-wide text-slate-500">Fees</p>
            <p className="mb-0 mt-1 text-2xl font-bold text-slate-900">
              {overview.pendingFees} pending
            </p>
            <p className="mb-0 mt-1 text-xs text-slate-500">
              {overview.paidFees} paid
            </p>
            <Link
              to="/student/fees"
              className="text-xs font-semibold text-blue-700 underline-offset-2 hover:underline"
            >
              Open my fees
            </Link>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="m-0 text-xs font-bold uppercase tracking-wide text-slate-500">
              Notifications
            </p>
            <p className="mb-0 mt-1 text-2xl font-bold text-slate-900">
              {overview.unreadNotifications} unread
            </p>
            <Link
              to="/notifications"
              className="text-xs font-semibold text-blue-700 underline-offset-2 hover:underline"
            >
              Open notification centre
            </Link>
          </div>
        </div>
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
