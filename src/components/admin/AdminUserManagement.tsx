import { useEffect, useState, type FormEvent } from 'react';
import { Search, Eye, Edit3, Trash2, KeyRound, UserCheck, UserX, Check, X } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { Department } from '../../types.ts';
import { StatusIndicator } from '../StatusIndicator.tsx';
import { ConfirmDialog } from '../ConfirmDialog.tsx';

interface AdminUserRow {
  id: number;
  full_name: string;
  username: string;
  email: string;
  phone: string;
  role: 'admin' | 'faculty' | 'student';
  department_id: number | null;
  department_code: string | null;
  department_name: string | null;
  status: 'active' | 'pending' | 'inactive' | 'rejected';
  created_at: string;
  employee_id?: string | null;
  designation?: string | null;
  approval_status?: string | null;
  registration_number?: string | null;
  year_of_study?: number | null;
  semester?: number | null;
  section?: string | null;
}

export function AdminUserManagement({
  departments,
  onToast,
}: {
  departments: Department[];
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'faculty' | 'admin'>('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedProfile, setSelectedProfile] = useState<{
    user: AdminUserRow;
    studentProfile?: Record<string, unknown> | null;
    facultyProfile?: Record<string, unknown> | null;
    history: Array<{ id: number; action: string; details: string; created_at: string; actor_name: string | null }>;
  } | null>(null);

  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'student',
    departmentId: '',
    status: 'active',
  });

  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);

  const loadUsers = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (roleFilter !== 'all') params.set('role', roleFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);

    apiRequest<{ users: AdminUserRow[] }>(`/api/admin/users?${params.toString()}`)
      .then((res) => setUsers(res.users))
      .catch((err) => onToast('error', 'Load Error', err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUsers();
  }, [roleFilter, statusFilter]);

  const openProfile = async (id: number) => {
    try {
      const data = await apiRequest<{
        user: AdminUserRow;
        studentProfile?: Record<string, unknown> | null;
        facultyProfile?: Record<string, unknown> | null;
        history: Array<{ id: number; action: string; details: string; created_at: string; actor_name: string | null }>;
      }>(`/api/admin/users/${id}`);
      setSelectedProfile(data);
    } catch (err) {
      onToast('error', 'Failed to load profile', err instanceof Error ? err.message : '');
    }
  };

  const openEdit = (u: AdminUserRow) => {
    setEditingUser(u);
    setEditForm({
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      departmentId: u.department_id ? String(u.department_id) : '',
      status: u.status,
    });
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      await apiRequest(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      onToast('success', 'User Updated', `Saved changes for ${editForm.fullName}.`);
      setEditingUser(null);
      loadUsers();
    } catch (err) {
      onToast('error', 'Update Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleToggleStatus = async (u: AdminUserRow) => {
    const nextStatus = u.status === 'active' ? 'inactive' : 'active';
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      onToast('success', nextStatus === 'active' ? 'Account Activated' : 'Account Deactivated', u.full_name);
      loadUsers();
    } catch (err) {
      onToast('error', 'Action Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleFacultyDecision = async (u: AdminUserRow, decision: 'approve' | 'reject') => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/users/${u.id}/approve-faculty`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      onToast('success', decision === 'approve' ? 'Faculty Approved' : 'Faculty Declined', res.message);
      loadUsers();
    } catch (err) {
      onToast('error', 'Action Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      onToast('success', 'Password Reset', res.message);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      onToast('error', 'Reset Failed', err instanceof Error ? err.message : '');
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      onToast('success', 'Account Deleted', res.message);
      setDeleteTarget(null);
      loadUsers();
    } catch (err) {
      onToast('error', 'Delete Failed', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2557]">User Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            View, search, filter, edit, approve faculty, activate/deactivate, and manage all registered users.
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          Showing <span className="font-semibold text-slate-900">{users.length}</span> registered accounts
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {(['all', 'student', 'faculty', 'admin'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors whitespace-nowrap ${
                  roleFilter === r ? 'bg-white text-[#0F2557] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r === 'all' ? 'All Roles' : r}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending Approval</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadUsers();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, username..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap"
          >
            Search
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">User ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Email &amp; Phone</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Loading user registry...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    No users match your current search or filter criteria.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">#{u.id}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{u.full_name}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {u.registration_number || u.employee_id || `@${u.username}`}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs text-slate-800">{u.email}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{u.phone}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold capitalize text-slate-700">{u.role}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{u.department_code || 'Administration'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">{u.created_at.slice(0, 10)}</td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={u.status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        {u.role === 'faculty' && u.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleFacultyDecision(u, 'approve')}
                              title="Approve Faculty"
                              className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFacultyDecision(u, 'reject')}
                              title="Reject Faculty"
                              className="p-1.5 rounded text-rose-600 hover:bg-rose-50"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openProfile(u.id)}
                          title="View Profile & History"
                          className="p-1.5 rounded text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8]"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          title="Edit User"
                          className="p-1.5 rounded text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u)}
                          title={u.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
                          className="p-1.5 rounded text-slate-600 hover:bg-slate-100"
                        >
                          {u.status === 'active' ? <UserX className="w-4 h-4 text-amber-600" /> : <UserCheck className="w-4 h-4 text-emerald-600" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword('');
                          }}
                          title="Reset Password"
                          className="p-1.5 rounded text-slate-600 hover:bg-slate-100"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          title="Delete Account"
                          className="p-1.5 rounded text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Profile & Registration History Modal */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-[#0F2557]">{selectedProfile.user.full_name}</h3>
                <p className="text-xs text-slate-500">
                  {selectedProfile.user.email} · {selectedProfile.user.phone} · Role: {selectedProfile.user.role}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedProfile(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Username</p>
                <p className="font-mono text-slate-900">{selectedProfile.user.username}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Department</p>
                <p className="font-medium text-slate-900">{selectedProfile.user.department_name || 'Central Admin'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Account Status</p>
                <StatusIndicator status={selectedProfile.user.status} />
              </div>
              {selectedProfile.studentProfile && (
                <>
                  <div>
                    <p className="text-xs text-slate-500">Registration No</p>
                    <p className="font-mono font-semibold text-[#0F2557]">
                      {String(selectedProfile.studentProfile.registration_number)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Year / Sem / Section</p>
                    <p className="text-slate-900">
                      Year {String(selectedProfile.studentProfile.year_of_study)} · Sem {String(selectedProfile.studentProfile.semester)} · Sec {String(selectedProfile.studentProfile.section)}
                    </p>
                  </div>
                </>
              )}
              {selectedProfile.facultyProfile && (
                <>
                  <div>
                    <p className="text-xs text-slate-500">Employee ID</p>
                    <p className="font-mono font-semibold text-[#0F2557]">
                      {String(selectedProfile.facultyProfile.employee_id)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Designation</p>
                    <p className="text-slate-900">{String(selectedProfile.facultyProfile.designation)}</p>
                  </div>
                </>
              )}
            </div>

            <div className="border-t border-slate-200 pt-4">
              <h4 className="text-xs font-bold text-slate-700 mb-2">Registration &amp; Account Activity History</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedProfile.history.length === 0 ? (
                  <p className="text-xs text-slate-500">No recorded history events.</p>
                ) : (
                  selectedProfile.history.map((h) => (
                    <div key={h.id} className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-800">{h.action}</span>
                        {h.details && <span className="text-slate-600 ml-2">{h.details}</span>}
                      </div>
                      <span className="text-slate-400 tabular-nums shrink-0">{h.created_at}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveEdit} className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-[#0F2557]">Edit User Account</h3>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role (Admin Authorized)</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Account Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                <select
                  value={editForm.departmentId}
                  onChange={(e) => setEditForm({ ...editForm, departmentId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Central Administration</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleResetPassword} className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0F2557]">Reset Password for {resetTarget.full_name}</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Temporary Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg">
                Reset Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User Account"
        message={`Are you sure you want to permanently delete ${deleteTarget?.full_name} (${deleteTarget?.email})? This removes linked profile records.`}
        confirmLabel="Delete Account"
        destructive
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
