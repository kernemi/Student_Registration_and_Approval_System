import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, Table, type TableColumn } from '../design-system/index.js';
import { ApiError } from '../lib/api.js';
import { useAuth } from '../state/AuthContext.js';
import {
  formatMoney,
  getFeeReceipt,
  listMyFees,
  startCheckout,
  verifyChapaPayment,
  type Fee,
  type FeeReceipt,
  type FeeStatus,
} from '../lib/payments.js';

const FEE_TONES: Record<FeeStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  paid: 'bg-green-100 text-green-800',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadReceipt(fee: Fee, studentName: string, receipt?: FeeReceipt): void {
  const paidDate = receipt?.paidAt
    ? new Date(receipt.paidAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  const extraRows = [
    receipt?.reference ? `<tr><td>Merchant Reference</td><td>${escapeHtml(receipt.reference)}</td></tr>` : '',
    receipt?.chapaReference ? `<tr><td>Chapa Reference</td><td>${escapeHtml(receipt.chapaReference)}</td></tr>` : '',
    receipt?.paymentMethod ? `<tr><td>Payment Method</td><td>${escapeHtml(receipt.paymentMethod)}</td></tr>` : '',
    receipt?.processorReference ? `<tr><td>Processor Reference</td><td>${escapeHtml(receipt.processorReference)}</td></tr>` : '',
  ].join('\n      ');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>UniFlow Receipt — ${escapeHtml(fee.id.slice(0, 8))}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f0fdfa; color: #1f2937; padding: 32px; }
    .card { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #ccfbf1; border-radius: 16px; padding: 32px; box-shadow: 0 12px 32px rgba(19, 78, 74, 0.08); }
    .brand { color: #134e4a; font-weight: 700; font-size: 20px; margin: 0; }
    .badge { display: inline-block; background: #dcfce7; color: #166534; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 999px; margin-top: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 24px; }
    td { padding: 10px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    td:first-child { color: #64748b; width: 40%; }
    td:last-child { font-weight: 600; text-align: right; }
    .total td { font-size: 18px; color: #134e4a; border-bottom: none; padding-top: 16px; }
    .actions { margin-top: 24px; display: flex; gap: 12px; justify-content: flex-end; flex-wrap: wrap; }
    button { font-size: 14px; border-radius: 8px; padding: 10px 18px; font-weight: 600; cursor: pointer; background: #134e4a; color: #fff; border: none; }
    @media print { body { background: #fff; padding: 0; } .card { box-shadow: none; border: none; } .actions { display: none; } }
  </style>
</head>
<body>
  <div class="card">
    <h1 class="brand">UniFlow Payment Receipt</h1>
    <span class="badge">PAID</span>
    <table>
      <tr><td>Student</td><td>${escapeHtml(studentName)}</td></tr>
      <tr><td>Description</td><td>${escapeHtml(fee.description)}</td></tr>
      <tr><td>Fee ID</td><td>${escapeHtml(fee.id)}</td></tr>
      <tr><td>Application ID</td><td>${escapeHtml(fee.application_id)}</td></tr>
      ${extraRows}
      <tr><td>Status</td><td>Paid</td></tr>
      <tr><td>Paid At</td><td>${escapeHtml(paidDate)}</td></tr>
      <tr class="total"><td>Amount Paid</td><td>${escapeHtml(formatMoney(fee.amount))}</td></tr>
    </table>
    <div class="actions">
      <button onclick="window.print()">Print / Save as PDF</button>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `uniflow-receipt-${fee.id.slice(0, 8)}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function FeeStatusBadge({ status }: { status: FeeStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${FEE_TONES[status]}`}
      data-status={status}
    >
      {status === 'pending' ? 'Pending' : 'Paid'}
    </span>
  );
}

export function MyFeesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [fees, setFees] = useState<Fee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkoutLink, setCheckoutLink] = useState<string | null>(null);
  const [downloadingReceipt, setDownloadingReceipt] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const txRef = searchParams.get('tx_ref');

    const load = async () => {
      if (txRef) {
        try {
          await verifyChapaPayment(txRef);
          if (active) {
            setNotice('Payment verified — your registration is complete.');
          }
        } catch (cause) {
          if (active) {
            setError(
              cause instanceof ApiError
                ? cause.message
                : 'Could not verify your payment. Please try again.',
            );
          }
        } finally {
          if (active) {
            const next = new URLSearchParams(searchParams);
            next.delete('tx_ref');
            setSearchParams(next, { replace: true });
          }
        }
      }

      try {
        const result = await listMyFees();
        if (active) setFees(result);
      } catch (cause) {
        if (!active) return;
        setFees([]);
        setError(
          cause instanceof ApiError ? cause.message : 'Could not load your fees. Please try again.',
        );
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [searchParams, setSearchParams]);

  const onPay = async (fee: Fee) => {
    setPaying(fee.id);
    setError(null);
    setNotice(null);
    setCheckoutLink(null);
    try {
      const { checkoutUrl } = await startCheckout(fee.id);
      if (/^https?:\/\//i.test(checkoutUrl)) {
        const opened = window.open(checkoutUrl, '_blank', 'noopener,noreferrer');
        setCheckoutLink(checkoutUrl);
        setNotice(
          opened
            ? 'Checkout opened in a new tab. Complete the payment there, or use the link below if it did not open.'
            : 'Your browser blocked the new tab. Click the link below to open Chapa checkout.',
        );
      } else {
        navigate(checkoutUrl);
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : 'Could not start checkout. Please try again.',
      );
    } finally {
      setPaying(null);
    }
  };

  const onReceipt = async (fee: Fee) => {
    setDownloadingReceipt(fee.id);
    setError(null);
    try {
      const receipt = await getFeeReceipt(fee.id);
      downloadReceipt(fee, user?.name ?? 'Student', receipt);
    } catch {
      downloadReceipt(fee, user?.name ?? 'Student');
    } finally {
      setDownloadingReceipt(null);
    }
  };

  const columns: TableColumn<Fee>[] = [
    {
      key: 'description',
      header: 'Description',
      sortable: true,
    },
    {
      key: 'amount',
      header: 'Amount',
      sortable: true,
      sortValue: (fee) => fee.amount,
      render: (fee) => formatMoney(fee.amount),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (fee) => <FeeStatusBadge status={fee.status} />,
    },
    {
      key: 'action',
      header: '',
      render: (fee) =>
        fee.status === 'pending' ? (
          <Button
            onClick={() => void onPay(fee)}
            loading={paying === fee.id}
            aria-label={`Pay ${fee.description}`}
          >
            Pay
          </Button>
        ) : (
          <Button
            variant="secondary"
            loading={downloadingReceipt === fee.id}
            onClick={() => void onReceipt(fee)}
            aria-label={`Download receipt for ${fee.description}`}
          >
            Receipt
          </Button>
        ),
    },
  ];

  const pending = fees?.filter((fee) => fee.status === 'pending').length ?? 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#1F2937]">My fees</h1>
        <p className="mt-1 text-sm text-slate-500">
          Pay your registration fee in the sandbox checkout. No real money is exchanged.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          <span>{notice}</span>
          {checkoutLink && (
            <a
              href={checkoutLink}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-2 font-semibold underline hover:text-green-900"
            >
              Open Chapa checkout
            </a>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <Card
        title="Registration fees"
        subtitle={
          fees === null
            ? 'Loading fees…'
            : pending > 0
              ? `${pending} pending payment${pending === 1 ? '' : 's'}`
              : 'You have no pending fees.'
        }
      >
        {fees === null ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <Table
            columns={columns}
            rows={fees}
            rowKey={(fee) => fee.id}
            emptyMessage="No fees yet. A fee appears after the registrar approves your application."
          />
        )}
      </Card>
    </div>
  );
}


