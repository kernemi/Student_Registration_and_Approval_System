import { Link } from 'react-router-dom';
import { Card, StatusBadge, type ApplicationStatus } from '../design-system/index.js';

const STEPS = [
  {
    number: '1',
    title: 'Create or edit your application',
    description:
      'Open Dashboard and click New application (or edit an existing Draft/Returned application). Enter your department, semester, and personal information, then save your draft.',
  },
  {
    number: '2',
    title: 'Upload required documents',
    description:
      'Inside your application form, use the Document Checklist to attach your Transcript, ID Card, and any supporting files before submitting.',
  },
  {
    number: '3',
    title: 'Submit for registrar review',
    description:
      'Once your details and documents are complete, click Submit. Your application moves to Submitted and can no longer be edited unless returned by the registrar.',
  },
  {
    number: '4',
    title: 'Follow review updates',
    description:
      'Check your Dashboard and the Notifications bell for updates. If returned, read the registrar comment, update your application or documents, and resubmit.',
  },
  {
    number: '5',
    title: 'Pay the registration fee',
    description:
      'After approval, a pending fee appears under Fees. Click Pay to open Chapa checkout in a new tab. Complete the payment and return to verify.',
  },
  {
    number: '6',
    title: 'Download your receipt & finish',
    description:
      'Once verified, your application status updates to Registered and you receive a notification/email. Click Receipt on your paid fee to download your UniFlow payment receipt.',
  },
];

const STATUS_GUIDE: { status: ApplicationStatus; meaning: string }[] = [
  { status: 'DRAFT', meaning: 'Saved locally — you can edit details, upload/delete documents, and submit.' },
  { status: 'SUBMITTED', meaning: 'Sent to the registrar queue. Waiting for review to start.' },
  { status: 'UNDER_REVIEW', meaning: 'The registrar is currently checking your application and files.' },
  { status: 'RETURNED', meaning: 'Sent back for changes. Read the registrar comment, fix it, and resubmit.' },
  { status: 'REJECTED', meaning: 'Application was declined. See the registrar comment for details.' },
  { status: 'APPROVED', meaning: 'Approved by the registrar. Fee creation is in progress.' },
  { status: 'AWAITING_PAYMENT', meaning: 'Go to Fees and pay your registration fee to complete registration.' },
  { status: 'REGISTERED', meaning: 'All done — payment is verified and you are officially registered.' },
];

const FAQ = [
  {
    question: 'Why was my document upload rejected?',
    answer:
      'Only real PDF, JPG/JPEG, and PNG files up to 5 MB are accepted. Empty files, duplicate files, and renamed executables (e.g. .exe renamed to .pdf) are automatically blocked.',
  },
  {
    question: 'I do not see a fee under Fees yet.',
    answer:
      'Fees are generated automatically only after the registrar approves your application. Check your application status on Dashboard first.',
  },
  {
    question: 'The Chapa checkout tab did not open.',
    answer:
      'Your browser popup blocker may have stopped it. Click the "Open Chapa checkout" link shown in the green banner right after clicking Pay.',
  },
  {
    question: 'Where do I get my payment receipt?',
    answer:
      'After payment is verified and the status changes to Paid, click the Receipt button next to the fee under Fees to download it (you can also print or save as PDF).',
  },
];

export function StudentHelpPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2937]">Help &amp; Guidelines</h1>
          <p className="mt-1 text-sm text-slate-500">
            Step-by-step guide to completing your application, uploading documents, and paying your fee.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/student/applications/new"
            className="inline-flex items-center justify-center rounded-lg bg-[#134E4A] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0F3F3C]"
          >
            New application
          </Link>
          <Link
            to="/student/fees"
            className="inline-flex items-center justify-center rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm font-semibold text-[#134E4A] shadow-sm transition-colors hover:bg-[#F0FDFA]"
          >
            My fees
          </Link>
        </div>
      </div>

      <Card
        title="How to register (6 steps)"
        subtitle="Follow these steps in order from application draft to confirmed registration."
      >
        <ol className="grid gap-4 md:grid-cols-2">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="flex gap-3 rounded-xl border border-teal-100 bg-[#F0FDFA]/60 p-4"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#134E4A] text-xs font-bold text-white">
                {step.number}
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#1F2937]">{step.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Document upload rules"
          subtitle="Make sure your files match these requirements before uploading."
        >
          <ul className="space-y-2.5 text-sm text-slate-700">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
              <span>
                <strong>Accepted formats:</strong> PDF (<code>.pdf</code>), JPEG (<code>.jpg</code>, <code>.jpeg</code>), and PNG (<code>.png</code>).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
              <span>
                <strong>Maximum size:</strong> 5 MB per file (empty files are rejected).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
              <span>
                <strong>Document categories:</strong> Transcript, ID Card, or Other supporting document.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
              <span>
                <strong>No duplicates:</strong> Uploading the exact same file twice is rejected automatically.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]" />
              <span>
                <strong>Genuine files only:</strong> Files are checked by content signature, not just file extension.
              </span>
            </li>
          </ul>
        </Card>

        <Card
          title="Application status guide"
          subtitle="What each status badge means on your dashboard."
        >
          <ul className="space-y-2.5">
            {STATUS_GUIDE.map((item) => (
              <li key={item.status} className="flex flex-col gap-1 text-sm sm:flex-row sm:items-start sm:gap-3">
                <div className="sm:w-36 sm:shrink-0 sm:pt-0.5">
                  <StatusBadge status={item.status} />
                </div>
                <span className="text-slate-600">{item.meaning}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card
        title="Common questions"
        subtitle="Need more help? Contact your registrar office."
      >
        <div className="grid gap-4 md:grid-cols-2">
          {FAQ.map((item) => (
            <div key={item.question} className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold text-[#1F2937]">{item.question}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.answer}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
