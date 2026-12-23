import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Input, Modal, Table, type TableColumn } from '../design-system/index.js';
import { ApiError } from '../lib/api.js';
import {
  createUser,
  listUsers,
  updateUserRole,
  updateUserStatus,
  type AdminUser,
} from '../lib/admin.js';
import { useAuth, type Role } from '../state/AuthContext.js';

const ROLES: Role[] = ['student', 'registrar', 'admin'];

export function AdminDashboard() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('student');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await listUsers();
      setUsers(result);
      setError(null);
    } catch (cause) {
      setUsers([]);
      setError(cause instanceof ApiError ? cause.message : 'Could not load users.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onRoleChange = async (target: AdminUser, nextRole: Role) => {
    if (target.role === nextRole) return;
    setBusyId(target.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateUserRole(target.id, nextRole);
      setUsers((prev) => prev?.map((u) => (u.id === updated.id ? updated : u)) ?? [updated]);
      setNotice(`Updated role for ${updated.name} to ${updated.role}.`);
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
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : 'Could not create account.');
    } finally {
      setCreating(false);
    }
  };

  const total = users?.length ?? 0;
  const students = users?.filter((u) => u.role === 'student').length ?? 0;
  const registrars = users?.filter((u) => u.role === 'registrar').length ?? 0;
  const activeCount = users?.filter((u) => u.active).length ?? 0;

  const columns: TableColumn<AdminUser>[] = [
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2937]">Admin console</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage student, registrar, and admin accounts, roles, and access status.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>Create user</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card title="Total users">
          <p className="text-3xl font-bold text-[#134E4A]">{total}</p>
        </Card>
        <Card title="Students">
          <p className="text-3xl font-bold text-[#134E4A]">{students}</p>
        </Card>
        <Card title="Registrars">
          <p className="text-3xl font-bold text-[#134E4A]">{registrars}</p>
        </Card>
        <Card title="Active accounts">
          <p className="text-3xl font-bold text-[#134E4A]">{activeCount}</p>
        </Card>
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
        title="Accounts"
        subtitle="Deactivating a user immediately revokes their active session and blocks sign-in."
      >
        {users === null ? (
          <p className="text-sm text-slate-500">Loading users…</p>
        ) : (
          <Table
            columns={columns}
            rows={users}
            rowKey={(row) => row.id}
            emptyMessage="No user accounts found."
          />
        )}
      </Card>

      <Modal open={createOpen} title="Create user account" onClose={() => setCreateOpen(false)}>
        <form className="space-y-4" onSubmit={onCreateSubmit} noValidate>
          <Input
            label="Full name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Doe"
            required
          />
          <Input
            label="Email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@example.com"
            required
          />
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
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#1F2937] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              <option value="student">student</option>
              <option value="registrar">registrar</option>
              <option value="admin">admin</option>
            </select>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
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
