import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Card, Input, Modal, StatusBadge, Timeline } from '../design-system/index.js';
import { DocumentChecklist } from '../components/DocumentChecklist.js';
import { applicationTimelineItems } from '../lib/timeline.js';
import {
  applicantName,
  formatTimestamp,
  getApplication,
  reviewApplication,
  startReviewApplication,
  type Application,
  type ReviewDecision,
} from '../lib/applications.js';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load the application.';
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="m-0 mt-1 text-sm text-[#1F2937]">{value}</dd>
    </div>
  );
}

/**
 * Registrar applicant detail: the full application data, the document
 * checklist with download links, the status timeline, and the review
 * workflow (start review for SUBMITTED, review modal from UNDER_REVIEW)
 * (Requirements 3.4, 4.1-4.5).
 */
export function RegistrarApplicantPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [decision, setDecision] = useState<ReviewDecision>('approve');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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
            className="text-sm font-semibold text-[#134E4A] underline-offset-2 hover:underline"
          >
            Back to the registrar queue
          </Link>
        </p>
      </Card>
    );
  }

  const personal = application.personal_data;

  const reload = async () => {
    try {
      const row = await getApplication(applicationId!);
      setApplication(row);
    } catch (cause: unknown) {
      setActionError(errorMessage(cause));
    }
  };

  const onStartReview = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await startReviewApplication(application.id);
      await reload();
    } catch (cause: unknown) {
      setActionError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const onApplyReview = async () => {
    if ((decision === 'reject' || decision === 'return') && !comment.trim()) {
      setActionError('A comment is required for reject and return decisions.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await reviewApplication(application.id, decision, comment.trim() || undefined);
      setReviewOpen(false);
      setComment('');
      await reload();
    } catch (cause: unknown) {
      setActionError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={`Applicant: ${applicantName(application)}`}
        subtitle={`${application.department} · ${application.semester}`}
      >
        <p className="mt-0">
          <Link
            to="/registrar"
            className="text-sm font-semibold text-[#134E4A] underline-offset-2 hover:underline"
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

        <div className="mt-5 flex flex-wrap gap-2">
          {application.status === 'SUBMITTED' && (
            <Button loading={busy} onClick={() => void onStartReview()}>
              Start review
            </Button>
          )}
          {application.status === 'UNDER_REVIEW' && (
            <Button loading={busy} onClick={() => setReviewOpen(true)}>
              Review
            </Button>
          )}
        </div>

        {actionError && (
          <div
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {actionError}
          </div>
        )}
      </Card>

      <Card title="Status timeline" subtitle="The application's status history (Requirement 4.5)">
        <Timeline items={applicationTimelineItems(application)} emptyMessage="No history yet." />
      </Card>

      <DocumentChecklist applicationId={application.id} />

      <Modal
        open={reviewOpen}
        title="Review application"
        onClose={() => setReviewOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReviewOpen(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => void onApplyReview()}>
              Apply decision
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {(['approve', 'reject', 'return'] as ReviewDecision[]).map((option) => (
              <Button
                key={option}
                variant={decision === option ? 'primary' : 'secondary'}
                onClick={() => setDecision(option)}
              >
                {option === 'approve' ? 'Approve' : option === 'reject' ? 'Reject' : 'Return'}
              </Button>
            ))}
          </div>
          <Input
            label="Comment"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Required for reject and return"
          />
          <p className="m-0 text-xs text-slate-500">
            Reject and return require a comment; approve may leave it empty.
          </p>
        </div>
      </Modal>
    </div>
  );
}


