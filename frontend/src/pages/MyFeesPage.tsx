import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, Table, type TableColumn } from '../design-system/index.js';
import { ApiError } from '../lib/api.js';
import {
  formatMoney,
  listMyFees,
  startCheckout,
  verifyChapaPayment,
  type Fee,
  type FeeStatus,
} from '../lib/payments.js';

const FEE_TONES: Record<FeeStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  paid: 'bg-green-100 text-green-800',
};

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [fees, setFees] = useState<Fee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const txRef = searchParams.get('tx_ref');

    const load = async () => {
      if (txRef) {
        try {
          await verifyChapaPayment(txRef);
          if (active) setNotice('Payment verified — your registration is complete.');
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
    try {
      const { checkoutUrl } = await startCheckout(fee.id);
      if (/^https?:\/\//i.test(checkoutUrl)) {
        window.location.assign(checkoutUrl);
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
          <span className="text-xs text-slate-400">—</span>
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
          {notice}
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


