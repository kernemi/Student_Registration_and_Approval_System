import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Input, Timeline, statusLabel, type TimelineItem } from '../design-system/index.js';
import { DocumentChecklist } from '../components/DocumentChecklist.js';
import { applicationTimelineItems } from '../lib/timeline.js';
import {
  createApplication,
  getApplication,
  isEditable,
  updateApplication,
  type ApplicationStatus,
  type PersonalData,
} from '../lib/applications.js';

interface FormState {
  department: string;
  semester: string;
  firstName: string;
  lastName: string;
  phone: string;
  address: string;
}

const EMPTY_FORM: FormState = {
  department: 'Software Engineering',
  semester: '2026-Fall',
  firstName: '',
  lastName: '',
  phone: '',
  address: '',
};

function toFormState(personal: PersonalData, department: string, semester: string): FormState {
  return {
    department,
    semester,
    firstName: String(personal.first_name ?? ''),
    lastName: String(personal.last_name ?? ''),
    phone: String(personal.phone ?? ''),
    address: String(personal.address ?? ''),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not save the application.';
}

export function ApplicationFormPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const navigate = useNavigate();
  const isNew = !applicationId;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [status, setStatus] = useState<ApplicationStatus | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [reviewComment, setReviewComment] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!applicationId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    getApplication(applicationId)
      .then((application) => {
        if (cancelled) return;
        setStatus(application.status);
        setReviewComment(application.review_comment ?? null);
        setTimeline(applicationTimelineItems(application));
        setForm(
          toFormState(application.personal_data, application.department, application.semester),
        );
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

  const update = (field: keyof FormState) => (value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const department = form.department.trim();
    const semester = form.semester.trim();
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();

    if (!department || !semester || !firstName || !lastName) {
      setError('Fill in department, semester, first name, and last name.');
      return;
    }

    const personalData: PersonalData = { first_name: firstName, last_name: lastName };
    if (form.phone.trim()) personalData.phone = form.phone.trim();
    if (form.address.trim()) personalData.address = form.address.trim();

    setSaving(true);
    try {
      if (applicationId) {
        await updateApplication(applicationId, { department, semester, personal_data: personalData });
      } else {
        await createApplication({ department, semester, personal_data: personalData });
      }
      navigate('/student', {
        replace: true,
        state: { notice: isNew ? 'Application saved as draft.' : 'Application updated.' },
      });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={isNew ? 'New application' : 'Edit application'}
        subtitle={
          isNew
            ? 'Save a draft now; submit it when your details are complete.'
            : 'Changes are saved to this application.'
        }
      >
        {loading ? (
          <p className="mt-0 text-slate-500" role="status">
            Loading application…
          </p>
        ) : (
          <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
            {error && (
              <div
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                role="alert"
              >
                {error}
              </div>
            )}

            {status && !isEditable(status) && (
              <div
                className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
                role="status"
              >
                This application is {statusLabel(status)} and can no longer be edited. The
                application service will reject any save attempt.
              </div>
            )}

            <fieldset className="m-0 flex flex-col gap-4 border-0 p-0">
              <legend className="mb-1 text-sm font-bold uppercase tracking-wide text-slate-500">
                Programme
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Department"
                  name="department"
                  value={form.department}
                  onChange={(event) => update('department')(event.target.value)}
                  required
                />
                <Input
                  label="Semester"
                  name="semester"
                  value={form.semester}
                  onChange={(event) => update('semester')(event.target.value)}
                  placeholder="2026-Fall"
                  required
                />
              </div>
            </fieldset>

            <fieldset className="m-0 flex flex-col gap-4 border-0 p-0">
              <legend className="mb-1 text-sm font-bold uppercase tracking-wide text-slate-500">
                Personal details
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="First name"
                  name="first_name"
                  value={form.firstName}
                  onChange={(event) => update('firstName')(event.target.value)}
                  autoComplete="given-name"
                  required
                />
                <Input
                  label="Last name"
                  name="last_name"
                  value={form.lastName}
                  onChange={(event) => update('lastName')(event.target.value)}
                  autoComplete="family-name"
                  required
                />
                <Input
                  label="Phone"
                  name="phone"
                  value={form.phone}
                  onChange={(event) => update('phone')(event.target.value)}
                  autoComplete="tel"
                />
                <Input
                  label="Address"
                  name="address"
                  value={form.address}
                  onChange={(event) => update('address')(event.target.value)}
                  autoComplete="street-address"
                />
              </div>
            </fieldset>

            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={saving}>
                Save draft
              </Button>
              <Button variant="secondary" onClick={() => navigate('/student')}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Card>

      {applicationId ? (
        <DocumentChecklist
          applicationId={applicationId}
          canEdit={status !== null && isEditable(status)}
        />
      ) : (
        <Card
          title="Supporting documents"
          subtitle="The checklist becomes available once the draft exists."
        >
          <p className="m-0 text-sm text-slate-500">
            Save this application as a draft, then reopen it to attach a PDF, JPG or PNG
            transcript (up to 5 MB).
          </p>
        </Card>
      )}

      {applicationId && (
        <Card
          title="Status timeline"
          subtitle="The application's status history (Requirement 4.5)"
        >
          <Timeline items={timeline} emptyMessage="No timeline yet." />
        </Card>
      )}

      {reviewComment && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong className="block">Registrar comment</strong>
          {reviewComment}
        </div>
      )}
    </div>
  );
}

