import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Button,
  Card,
  Input,
  Modal,
  StatusBadge,
  Table,
  type TableColumn,
} from '../design-system/index.js';
import { ApiError } from '../lib/api.js';
import type { Application } from '../lib/applications.js';
import { formatMoney } from '../lib/payments.js';
import {
  adminVerifyPayment,
  broadcastAnnouncement,
  createUser,
  getPaymentsOverview,
  getSystemSettings,
  listAllApplications,
  listAuditLogs,
  listUsers,
  recordAudit,
  updateSystemSettings,
  updateUserRole,
  updateUserStatus,
  type AdminUser,
  type AuditLogEntry,
  type FeeOverviewRow,
  type PaymentsOverviewResponse,
} from '../lib/admin.js';
import { useAuth, type Role } from '../state/AuthContext.js';

const ROLES: Role[] = ['student', 'registrar', 'admin', 'it'];
type AdminTab = 'users' | 'applications' | 'payments' | 'settings' | 'announcements' | 'audit';

export function AdminDashboard() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState<AdminTab>('users');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('student');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [applications, setApplications] = useState<Application[] | null>(null);
  const [appStatusFilter, setAppStatusFilter] = useState('all');

  const [payments, setPayments] = useState<PaymentsOverviewResponse | null>(null);

  const [feeAmount, setFeeAmount] = useState('1500');
  const [activeSemester, setActiveSemester] = useState('2026-Fall');
  const [departmentsText, setDepartmentsText] = useState('');
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [audience, setAudience] = useState<'students' | 'registrars' | 'all'>('students');
  const [announcement, setAnnouncement] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[] | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      setUsers(await listUsers());
      setError(null);
    } catch (cause) {
      setUsers([]);
      setError(cause instanceof ApiError ? cause.message : 'Could not load users.');
    }
  }, []);

  const loadApplications = useCallback(async () => {
    try {
      setApplications(await listAllApplications());
    } catch (cause) {
      setApplications([]);
      setError(cause instanceof ApiError ? cause.message : 'Could not load applications.');
    }
  }, []);

  const loadPayments = useCallback(async () => {
    try {
      setPayments(await getPaymentsOverview());
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not load payments overview.');
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const s = await getSystemSettings();
      setFeeAmount(String(s.registration_fee_amount));
      setActiveSemester(s.active_semester);
      setDepartmentsText(s.departments.join(', '));
      setSettingsLoaded(true);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not load settings.');
    }
  }, []);

  const loadAudit = useCallback(async () => {
    try {
      setAuditLogs(await listAuditLogs(100));
    } catch (cause) {
      setAuditLogs([]);
      setError(cause instanceof ApiError ? cause.message : 'Could not load audit log.');
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (tab === 'applications' && applications === null) void loadApplications();
    if (tab === 'payments' && payments === null) void loadPayments();
    if (tab === 'settings' && !settingsLoaded) void loadSettings();
    if (tab === 'audit' && auditLogs === null) void loadAudit();
  }, [tab, applications, payments, settingsLoaded, auditLogs, loadApplications, loadPayments, loadSettings, loadAudit]);

  const onRoleChange = async (target: AdminUser, nextRole: Role) => {
    if (target.role === nextRole) return;
    setBusyId(target.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateUserRole(target.id, nextRole);
      setUsers((prev) => prev?.map((u) => (u.id === updated.id ? updated : u)) ?? [updated]);
      setNotice(`Updated role for ${updated.name} to ${updated.role}.`);
      setAuditLogs(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not update role.');
    } finally {
      setBusyId(null);
    }
  };

  const onToggleActive = async (target: AdminUser) => {
    setBusyId(target.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateUserStatus(target.id, !target.active);
      setUsers((prev) => prev?.map((u) => (u.id === updated.id ? updated : u)) ?? [updated]);
      setNotice(
        updated.active
          ? `Reactivated ${updated.name}.`
          : `Deactivated ${updated.name} and revoked active sessions.`,
      );
      setAuditLogs(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not update account status.');
    } finally {
      setBusyId(null);
    }
  };

  const onCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!name.trim() || !email.trim() || password.length < 8) {
      setFormError('Enter a name, valid email, and password (min 8 characters).');
      return;
    }

    setCreating(true);
    try {
      const created = await createUser({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      setUsers((prev) => [...(prev ?? []), created]);
      setNotice(`Created ${created.role} account for ${created.name}.`);
      setCreateOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      setRole('student');
      setAuditLogs(null);
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : 'Could not create account.');
    } finally {
      setCreating(false);
    }
  };

  const onVerifyPayment = async (reference: string) => {
    setBusyId(reference);
    setError(null);
    setNotice(null);
    try {
      await adminVerifyPayment(reference);
      await recordAudit({
        action: 'payment.manual_verify',
        targetType: 'payment',
        targetId: reference,
      }).catch(() => undefined);
      setNotice(`Verified payment ${reference}.`);
      await loadPayments();
      setAuditLogs(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const onSaveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const amount = Number(feeAmount);
    const departments = departmentsText
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);
    if (!Number.isFinite(amount) || amount <= 0 || !activeSemester.trim() || departments.length === 0) {
      setError('Enter a positive fee amount, semester name, and at least one department.');
      return;
    }

    setSavingSettings(true);
    try {
      await updateSystemSettings({
        registration_fee_amount: amount,
        active_semester: activeSemester.trim(),
        departments,
      });
      await recordAudit({
        action: 'settings.updated',
        targetType: 'settings',
        targetId: 'global',
        details: { registration_fee_amount: amount, active_semester: activeSemester.trim() },
      }).catch(() => undefined);
      setNotice('System settings saved.');
      setAuditLogs(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const onSendBroadcast = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!announcement.trim()) {
      setError('Enter an announcement message.');
      return;
    }
    const targets = (users ?? []).filter((u) => {
      if (!u.active) return false;
      if (audience === 'students') return u.role === 'student';
      if (audience === 'registrars') return u.role === 'registrar';
      return true;
    });
    if (targets.length === 0) {
      setError('No active recipients match the selected audience.');
      return;
    }

    setSendingBroadcast(true);
    try {
      const result = await broadcastAnnouncement({
        userIds: targets.map((t) => t.id),
        message: announcement.trim(),
      });
      await recordAudit({
        action: 'announcement.sent',
        targetType: 'notification',
        targetId: audience,
        details: { audience, sent: result.sent },
      }).catch(() => undefined);
      setNotice(`Announcement sent to ${result.sent} recipient(s).`);
      setAnnouncement('');
      setAuditLogs(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not send announcement.');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const filteredUsers = (users ?? []).filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (statusFilter === 'active' && !u.active) return false;
    if (statusFilter === 'disabled' && u.active) return false;
    return true;
  });

  const filteredApps = (applications ?? []).filter(
    (a) => appStatusFilter === 'all' || a.status === appStatusFilter,
  );

  const userColumns: TableColumn<AdminUser>[] = [
    { key: 'name', header: 'Name', sortable: true },
    { key: 'email', header: 'Email', sortable: true },
    {
      key: 'role',
      header: 'Role',
      sortable: true,
      render: (row) => (
        <select
          aria-label={`Role for ${row.name}`}
          value={row.role}
          disabled={busyId === row.id || row.id === currentUser?.id}
          onChange={(e) => void onRoleChange(row, e.target.value as Role)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100 disabled:opacity-60"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: 'active',
      header: 'Status',
      sortable: true,
      sortValue: (row) => (row.active ? 1 : 0),
      render: (row) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
            row.active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
          }`}
        >
          {row.active ? 'Active' : 'Disabled'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (row) =>
        row.id === currentUser?.id ? (
          <span className="text-xs font-medium text-slate-400">You</span>
        ) : (
          <Button
            variant={row.active ? 'danger' : 'secondary'}
            loading={busyId === row.id}
            onClick={() => void onToggleActive(row)}
          >
            {row.active ? 'Deactivate' : 'Reactivate'}
          </Button>
        ),
    },
  ];

  const appColumns: TableColumn<Application>[] = [
    { key: 'department', header: 'Department', sortable: true },
    { key: 'semester', header: 'Semester', sortable: true },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'submitted_at',
      header: 'Submitted',
      render: (row) => (row.submitted_at ? new Date(row.submitted_at).toLocaleDateString() : '—'),
    },
    {
      key: 'student_id',
      header: 'Student ID',
      render: (row) => <span className="font-mono text-xs">{row.student_id.slice(0, 8)}…</span>,
    },
  ];

  const paymentColumns: TableColumn<FeeOverviewRow>[] = [
    { key: 'description', header: 'Description', sortable: true },
    {
      key: 'amount',
      header: 'Amount',
      sortable: true,
      render: (row) => formatMoney(row.amount),
    },
    {
      key: 'status',
      header: 'Fee Status',
      sortable: true,
      render: (row) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
            row.status === 'paid' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {row.status}
        </span>
      ),
    },
    {
      key: 'latest_reference',
      header: 'Reference',
      render: (row) => <span className="font-mono text-xs">{row.latest_reference ?? '—'}</span>,
    },
    {
      key: 'latest_provider',
      header: 'Provider',
      render: (row) => row.latest_provider ?? '—',
    },
    {
      key: 'actions',
      header: '',
      render: (row) =>
        row.status === 'pending' && row.latest_reference && row.latest_provider === 'chapa' ? (
          <Button
            variant="secondary"
            loading={busyId === row.latest_reference}
            onClick={() => void onVerifyPayment(row.latest_reference!)}
          >
            Verify Chapa
          </Button>
        ) : (
          <span className="text-xs text-slate-400">
            {row.paid_at ? new Date(row.paid_at).toLocaleDateString() : '—'}
          </span>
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
    { key: 'target_type', header: 'Target' },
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
          <h1 className="text-2xl font-bold text-[#1F2937]">Admin console</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage accounts, monitor applications and payments, configure fees, send announcements, and inspect audit logs.
          </p>
        </div>
        {tab === 'users' && <Button onClick={() => setCreateOpen(true)}>Create user</Button>}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
        {(
          [
            ['users', 'Users'],
            ['applications', 'Applications'],
            ['payments', 'Payments'],
            ['settings', 'Settings'],
            ['announcements', 'Announcements'],
            ['audit', 'Audit Log'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tabClass(tab === key)}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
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

      {tab === 'users' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card title="Total users">
              <p className="text-3xl font-bold text-[#134E4A]">{users?.length ?? 0}</p>
            </Card>
            <Card title="Students">
              <p className="text-3xl font-bold text-[#134E4A]">
                {users?.filter((u) => u.role === 'student').length ?? 0}
              </p>
            </Card>
            <Card title="Registrars">
              <p className="text-3xl font-bold text-[#134E4A]">
                {users?.filter((u) => u.role === 'registrar').length ?? 0}
              </p>
            </Card>
            <Card title="Active accounts">
              <p className="text-3xl font-bold text-[#134E4A]">
                {users?.filter((u) => u.active).length ?? 0}
              </p>
            </Card>
          </div>

          <Card title="Accounts" subtitle="Search and filter users, change roles, or deactivate accounts.">
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <Input
                label="Search"
                name="userSearch"
                placeholder="Name or email…"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold text-slate-700" htmlFor="filter-role">
                  Role
                </label>
                <select
                  id="filter-role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | Role)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#1F2937]"
                >
                  <option value="all">All roles</option>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold text-slate-700" htmlFor="filter-status">
                  Status
                </label>
                <select
                  id="filter-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#1F2937]"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            </div>

            {users === null ? (
              <p className="text-sm text-slate-500">Loading users…</p>
            ) : (
              <Table
                columns={userColumns}
                rows={filteredUsers}
                rowKey={(row) => row.id}
                emptyMessage="No matching user accounts."
              />
            )}
          </Card>
        </div>
      )}

      {tab === 'applications' && (
        <Card title="All applications (read-only)" subtitle="Monitor progress across all departments and students.">
          <div className="mb-4 max-w-xs">
            <select
              aria-label="Filter applications by status"
              value={appStatusFilter}
              onChange={(e) => setAppStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#1F2937]"
            >
              <option value="all">All statuses</option>
              {['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'RETURNED', 'REJECTED', 'APPROVED', 'AWAITING_PAYMENT', 'REGISTERED'].map(
                (s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ),
              )}
            </select>
          </div>
          {applications === null ? (
            <p className="text-sm text-slate-500">Loading applications…</p>
          ) : (
            <Table
              columns={appColumns}
              rows={filteredApps}
              rowKey={(row) => row.id}
              emptyMessage="No applications found."
            />
          )}
        </Card>
      )}

      {tab === 'payments' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card title="Collected">
              <p className="text-2xl font-bold text-[#134E4A]">
                {formatMoney(payments?.summary.total_collected ?? 0)}
              </p>
            </Card>
            <Card title="Pending">
              <p className="text-2xl font-bold text-[#134E4A]">
                {formatMoney(payments?.summary.total_pending ?? 0)}
              </p>
            </Card>
            <Card title="Paid fees">
              <p className="text-3xl font-bold text-[#134E4A]">{payments?.summary.paid_count ?? 0}</p>
            </Card>
            <Card title="Pending fees">
              <p className="text-3xl font-bold text-[#134E4A]">{payments?.summary.pending_count ?? 0}</p>
            </Card>
          </div>
          <Card title="Fees & Payments Oversight" subtitle="Monitor all student fees and manually verify stuck Chapa payments.">
            {payments === null ? (
              <p className="text-sm text-slate-500">Loading payments…</p>
            ) : (
              <Table
                columns={paymentColumns}
                rows={payments.fees}
                rowKey={(row) => row.id}
                emptyMessage="No fees recorded yet."
              />
            )}
          </Card>
        </div>
      )}

      {tab === 'settings' && (
        <Card title="Registration & Fee Settings" subtitle="Changes apply automatically to newly approved applications.">
          <form className="max-w-lg space-y-4" onSubmit={onSaveSettings} noValidate>
            <Input
              label="Registration fee amount (ETB)"
              name="feeAmount"
              type="number"
              min="1"
              step="0.01"
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.target.value)}
              required
            />
            <Input
              label="Active semester"
              name="activeSemester"
              value={activeSemester}
              onChange={(e) => setActiveSemester(e.target.value)}
              placeholder="2026-Fall"
              required
            />
            <Input
              label="Departments (comma-separated)"
              name="departments"
              value={departmentsText}
              onChange={(e) => setDepartmentsText(e.target.value)}
              placeholder="Software Engineering, Computer Science, Electrical Engineering"
              required
            />
            <Button type="submit" loading={savingSettings}>
              Save settings
            </Button>
          </form>
        </Card>
      )}

      {tab === 'announcements' && (
        <Card title="Broadcast Announcement" subtitle="Send an in-app notification to active students, registrars, or everyone.">
          <form className="max-w-lg space-y-4" onSubmit={onSendBroadcast} noValidate>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-slate-700" htmlFor="broadcast-audience">
                Audience
              </label>
              <select
                id="broadcast-audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value as 'students' | 'registrars' | 'all')}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#1F2937]"
              >
                <option value="students">All active students</option>
                <option value="registrars">All active registrars</option>
                <option value="all">All active users</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-slate-700" htmlFor="broadcast-message">
                Message
              </label>
              <textarea
                id="broadcast-message"
                rows={4}
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                placeholder="Registration deadline extended by 3 days."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#1F2937] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                required
              />
            </div>
            <Button type="submit" loading={sendingBroadcast}>
              Send announcement
            </Button>
          </form>
        </Card>
      )}

      {tab === 'audit' && (
        <Card title="Audit Log" subtitle="History of user, role, password, payment verification, settings, and broadcast actions.">
          {auditLogs === null ? (
            <p className="text-sm text-slate-500">Loading audit log…</p>
          ) : (
            <Table
              columns={auditColumns}
              rows={auditLogs}
              rowKey={(row) => row.id}
              emptyMessage="No audit entries recorded yet."
            />
          )}
        </Card>
      )}

      <Modal open={createOpen} title="Create user account" onClose={() => setCreateOpen(false)}>
        <form className="space-y-4" onSubmit={onCreateSubmit} noValidate>
          <Input label="Full name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input
            label="Temporary password"
            name="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="Minimum 8 characters"
            required
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-slate-700" htmlFor="admin-create-role">
              Role
            </label>
            <select
              id="admin-create-role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#1F2937]"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          {formError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
