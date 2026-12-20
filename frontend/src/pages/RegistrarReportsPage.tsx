import { useState } from 'react';
import { Button, Card, Input } from '../design-system/index.js';
import { ApiError } from '../lib/api.js';
import { downloadApplicationsReport, type ReportFormat } from '../lib/reports.js';

const STATUS_OPTIONS = [
  '',
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REJECTED',
  'RETURNED',
  'APPROVED',
  'AWAITING_PAYMENT',
  'REGISTERED',
] as const;

export function RegistrarReportsPage() {
  const [status, setStatus] = useState('');
  const [department, setDepartment] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [format, setFormat] = useState<ReportFormat>('pdf');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const onDownload = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await downloadApplicationsReport({
        status: status || undefined,
        department: department.trim() || undefined,
        from: from || undefined,
        to: to || undefined,
        format,
      });
      setNotice(`Downloaded the ${format.toUpperCase()} report.`);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not generate the report. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2937]">Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          Filter applications and payments, then export a PDF or Excel file.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {notice && !error && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {notice}
        </div>
      )}

      <Card title="Application report" subtitle="Registrar-only export">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
            Status
            <select
              aria-label="Status filter"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-[#1F2937] shadow-sm focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.filter(Boolean).map((value) => (
                <option key={value} value={value}>
                  {value.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </label>

          <div className="text-sm font-semibold text-slate-700">
            <span className="mb-1.5 block">Department</span>
            <Input
              label="Department"
              aria-label="Department filter"
              placeholder="e.g. Software Engineering"
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
            />
          </div>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
            From
            <input
              aria-label="From date"
              type="date"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-[#1F2937] shadow-sm focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
            To
            <input
              aria-label="To date"
              type="date"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-[#1F2937] shadow-sm focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
            Format
            <select
              aria-label="Export format"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-[#1F2937] shadow-sm focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              value={format}
              onChange={(event) => setFormat(event.target.value as ReportFormat)}
            >
              <option value="pdf">PDF</option>
              <option value="xlsx">Excel (XLSX)</option>
            </select>
          </label>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <Button onClick={() => void onDownload()} loading={busy} aria-label="Download report">
            Download report
          </Button>
          <p className="text-xs text-slate-500">
            Empty filters return every application. No matches returns an empty file.
          </p>
        </div>
      </Card>
    </div>
  );
}


