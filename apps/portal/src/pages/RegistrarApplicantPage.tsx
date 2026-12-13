import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, StatusBadge } from '@p7/design-system';
import { DocumentChecklist } from '../components/DocumentChecklist.js';
import {
  applicantName,
  formatTimestamp,
  getApplication,
  type Application,
} from '../lib/applications.js';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load the application.';
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="m-0 mt-1 text-sm text-slate-900">{value}</dd>
    </div>
  );
}

/**
 * Registrar applicant detail: the full submitted data plus the document
 * checklist with authenticated download links (Requirements 3.4, 4.5).
 */
export function RegistrarApplicantPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!applicationId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    getApplication(applicationId)
      .then((row) => {
        if (!cancelled) setApplication(row);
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
  }, [applicationId]);

  if (loading) {
    return (
      <Card title="Applicant detail">
        <p className="m-0 text-slate-500" role="status">
          Loading the application…
        </p>
      </Card>
    );
  }

  if (error || !application) {
    return (
      <Card title="Applicant detail">
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {error ?? 'Application not found.'}
        </div>
        <p className="mb-0 mt-4">
          <Link
            to="/registrar"
            className="text-sm font-semibold text-blue-700 underline-offset-2 hover:underline"
          >
            Back to the registrar queue
          </Link>
        </p>
      </Card>
    );
  }

  const personal = application.personal_data;

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={`Applicant: ${applicantName(application)}`}
        subtitle={`${application.department} · ${application.semester}`}
      >
        <p className="mt-0">
          <Link
            to="/registrar"
            className="text-sm font-semibold text-blue-700 underline-offset-2 hover:underline"
          >
            ← Back to the registrar queue
          </Link>
        </p>

        <div className="mb-5">
          <StatusBadge status={application.status} />
        </div>

        <dl className="m-0 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Student ID" value={application.student_id} />
          <Detail label="Department" value={application.department} />
          <Detail label="Semester" value={application.semester} />
          <Detail label="Submitted" value={formatTimestamp(application.submitted_at)} />
          <Detail label="Last updated" value={formatTimestamp(application.updated_at)} />
          <Detail label="Phone" value={String(personal.phone ?? '—')} />
          <Detail label="Address" value={String(personal.address ?? '—')} />
        </dl>

        {application.review_comment && (
          <div className="mt-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <strong className="block">Registrar comment</strong>
            {application.review_comment}
          </div>
        )}
      </Card>

      <DocumentChecklist applicationId={application.id} />
    </div>
  );
}
