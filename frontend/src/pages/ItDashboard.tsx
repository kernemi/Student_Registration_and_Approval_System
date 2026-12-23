import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Input, Modal, Table, type TableColumn } from '../design-system/index.js';
import { ApiError } from '../lib/api.js';
import {
  getSystemHealth,
  listAuditLogs,
  listUsersForIt,
  resetUserPassword,
  type AdminUser,
  type AuditLogEntry,
  type ServiceHealthStatus,
  type SystemHealthResponse,
} from '../lib/admin.js';

type ItTab = 'health' | 'passwords' | 'audit';

const HEALTH_BADGE: Record<ServiceHealthStatus['status'], string> = {
  up: 'bg-green-100 text-green-800',
  down: 'bg-red-100 text-red-800',
  unconfigured: 'bg-slate-100 text-slate-600',
};

export function ItDashboard() {
  const [tab, setTab] = useState<ItTab>('health');
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[] | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setRefreshing(true);
    try {
      setHealth(await getSystemHealth());
      setError(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not load system health.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      setUsers(await listUsersForIt());
      setError(null);
    } catch (cause) {
      setUsers([]);
      setError(cause instanceof ApiError ? cause.message : 'Could not load users.');
    }
  }, []);

  const loadAudit = useCallback(async () => {
    try {
      setAuditLogs(await listAuditLogs(100));
      setError(null);
    } catch (cause) {
      setAuditLogs([]);
      setError(cause instanceof ApiError ? cause.message : 'Could not load audit log.');
    }
  }, []);

  useEffect(() => {
    void loadHealth();
    void loadUsers();
  }, [loadHealth, loadUsers]);

  useEffect(() => {
    if (tab === 'audit' && auditLogs === null) void loadAudit();
  }, [tab, auditLogs, loadAudit]);

  const onResetSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (newPassword.length < 8) {
      setResetError('Temporary password must be at least 8 characters.');
      return;
    }

    setResetting(true);
    try {
      await resetUserPassword(resetTarget.id, newPassword);
      setNotice(`Password reset for ${resetTarget.name} (${resetTarget.email}). Active session revoked.`);
      setResetTarget(null);
      setNewPassword('');
      setAuditLogs(null);
    } catch (cause) {
      setResetError(cause instanceof ApiError ? cause.message : 'Could not reset password.');
    } finally {
      setResetting(false);
    }
  };

  const filteredUsers = (users ?? []).filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.includes(q);
  });

  const userColumns: TableColumn<AdminUser>[] = [
    { key: 'name', header: 'Name', sortable: true },
    { key: 'email', header: 'Email', sortable: true },
    { key: 'role', header: 'Role', sortable: true },
    {
      key: 'active',
      header: 'Status',
      render: (u) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
            u.active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
          }`}
        >
          {u.active ? 'Active' : 'Disabled'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (u) => (
        <Button
          variant="secondary"
          onClick={() => {
            setResetTarget(u);
            setNewPassword('');
            setResetError(null);
          }}
        >
          Reset password
        </Button>
      ),
    },
  ];

  const auditColumns: TableColumn<AuditLogEntry>[] = [
    {
      key: 'created_at',
      header: 'Time',
      render: (row) => new Date(row.created_at).toLocaleString(),
    },
    { key: 'actor_role', header: 'Role' },
    { key: 'action', header: 'Action' },
    {
      key: 'details',
      header: 'Details',
      render: (row) => (
        <span className="text-xs text-slate-600">
          {Object.entries(row.details)
            .map(([k, v]) => `${k}: ${String(v)}`)
            .join(', ') || '—'}
        </span>
      ),
    },
  ];

  const tabClass = (active: boolean) =>
    [
      'rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
      active ? 'bg-[#134E4A] text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-[#F0FDFA]',
    ].join(' ');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2937]">IT Operations Console</h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor microservice health, reset user passwords, and review system audit activity.
          </p>
        </div>
        <Button variant="secondary" loading={refreshing} onClick={() => void loadHealth()}>
          Refresh health
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="IT sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'health'}
          className={tabClass(tab === 'health')}
          onClick={() => setTab('health')}
        >
          System Health
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'passwords'}
          className={tabClass(tab === 'passwords')}
          onClick={() => setTab('passwords')}
        >
          Password Reset
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'audit'}
          className={tabClass(tab === 'audit')}
          onClick={() => setTab('audit')}
        >
          Audit Log
        </button>
      </div>

      {notice && (
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {tab === 'health' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card title="Total users">
              <p className="text-3xl font-bold text-[#134E4A]">{health?.users.total ?? '—'}</p>
            </Card>
            <Card title="Active users">
              <p className="text-3xl font-bold text-[#134E4A]">{health?.users.active ?? '—'}</p>
            </Card>
            <Card title="Students">
              <p className="text-3xl font-bold text-[#134E4A]">{health?.users.students ?? '—'}</p>
            </Card>
            <Card title="Registrars / Staff">
              <p className="text-3xl font-bold text-[#134E4A]">
                {health ? health.users.registrars + health.users.admins + health.users.it : '—'}
              </p>
            </Card>
          </div>

          <Card
            title="Microservice Health"
            subtitle={
              health
                ? `Last checked: ${new Date(health.checkedAt).toLocaleTimeString()}`
                : 'Checking services…'
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(health?.services ?? []).map((svc) => (
                <div
                  key={svc.name}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-[#1F2937] capitalize">{svc.name}</p>
                    <p className="text-xs text-slate-500">
                      {svc.status === 'unconfigured'
                        ? 'Set env URL on Render'
                        : svc.latencyMs !== undefined
                          ? `${svc.latencyMs} ms`
                          : '—'}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${HEALTH_BADGE[svc.status]}`}>
                    {svc.status}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'passwords' && (
        <Card
          title="Reset user passwords"
          subtitle="Setting a new temporary password immediately revokes the user's current session."
        >
          <div className="mb-4 max-w-sm">
            <Input
              label="Search users"
              name="search"
              placeholder="Search by name, email, or role…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {users === null ? (
            <p className="text-sm text-slate-500">Loading users…</p>
          ) : (
            <Table
              columns={userColumns}
              rows={filteredUsers}
              rowKey={(u) => u.id}
              emptyMessage="No matching accounts."
            />
          )}
        </Card>
      )}

      {tab === 'audit' && (
        <Card title="Audit Log" subtitle="Recent account, password, settings, and announcement actions.">
          {auditLogs === null ? (
            <p className="text-sm text-slate-500">Loading audit log…</p>
          ) : (
            <Table
              columns={auditColumns}
              rows={auditLogs}
              rowKey={(r) => r.id}
              emptyMessage="No audit entries yet."
            />
          )}
        </Card>
      )}

      <Modal
        open={resetTarget !== null}
        title={resetTarget ? `Reset password — ${resetTarget.name}` : 'Reset password'}
        onClose={() => setResetTarget(null)}
      >
        <form className="space-y-4" onSubmit={onResetSubmit} noValidate>
          <p className="text-sm text-slate-600">
            Account: <strong>{resetTarget?.email}</strong>
          </p>
          <Input
            label="New temporary password"
            name="newPassword"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="Minimum 8 characters"
            required
          />
          {resetError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {resetError}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={resetting}>
              Save password
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
