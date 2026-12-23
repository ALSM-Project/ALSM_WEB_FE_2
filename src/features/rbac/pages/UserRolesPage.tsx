import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, Check, UserCheck, RefreshCw, UserPlus, 
  Lock, CheckCircle2, MinusCircle
} from 'lucide-react';
import { rbacApi, UserRbacDto, RoleDto } from '../api/rbac.api';
import { usersApi } from '../../users/api/users.api';
import { Modal, Input, Button, Pagination } from '@/shared/ui';
import { useAuth } from '@/features/auth/hooks/useAuth';

export const UserRolesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user: actor, hasPermission } = useAuth();
  const canLock = actor?.isPlatformAdmin === true && hasPermission('users.lock');
  const [users, setUsers] = useState<UserRbacDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED' | 'DEACTIVATED'>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [selectedUser, setSelectedUser] = useState<UserRbacDto | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Lock Account Modal State (Requirement G)
  const [lockTargetUser, setLockTargetUser] = useState<UserRbacDto | null>(null);
  const [lockReason, setLockReason] = useState('Security policy violation / Suspicious activity');
  const [lockDuration, setLockDuration] = useState('24_HOURS');
  const [confirmLock, setConfirmLock] = useState<boolean>(false);
  const [isLocking, setIsLocking] = useState<boolean>(false);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setErrorMsg(null);
      const [fetchedUsers, fetchedRoles] = await Promise.all([
        rbacApi.getAllUsers(),
        rbacApi.getRoles(),
      ]);
      setUsers(fetchedUsers);
      setRoles(fetchedRoles);
    } catch (err: any) {
      console.error('Failed to load users/roles from MongoDB:', err);
      setErrorMsg(err.message || 'Failed to load user roles from MongoDB');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const userStatus = (u: UserRbacDto): 'ACTIVE' | 'LOCKED' | 'DEACTIVATED' =>
    u.isLocked ? 'LOCKED' : (u.isActive ?? true) ? 'ACTIVE' : 'DEACTIVATED';

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (q && !u.fullName.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      if (statusFilter !== 'ALL' && userStatus(u) !== statusFilter) return false;
      if (roleFilter === 'UNASSIGNED') return u.roles.length === 0;
      if (roleFilter !== 'ALL' && !u.roles.includes(roleFilter)) return false;
      return true;
    });
  }, [users, search, statusFilter, roleFilter]);

  const hasActiveFilters = search.trim() !== '' || statusFilter !== 'ALL' || roleFilter !== 'ALL';

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredUsers.length);

  const paginatedUsers = useMemo(() => {
    return filteredUsers.slice(startIndex, endIndex);
  }, [filteredUsers, startIndex, endIndex]);

  const handleToggleUserRole = async (userId: string, roleId: string) => {
    const userTarget = users.find((u) => u.id === userId);
    if (!userTarget) return;

    const exists = userTarget.roles.includes(roleId);
    const updatedRoles = exists
      ? userTarget.roles.filter((r) => r !== roleId)
      : [...userTarget.roles, roleId];

    // Optimistic UI Update
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, roles: updatedRoles } : u))
    );
    if (selectedUser && selectedUser.id === userId) {
      setSelectedUser({ ...selectedUser, roles: updatedRoles });
    }

    try {
      setIsSaving(true);
      await rbacApi.updateUserRoles(userId, updatedRoles);
    } catch (err: any) {
      console.error('Failed to update user roles in MongoDB:', err);
      setErrorMsg(err.message || 'Failed to update user roles in MongoDB');
      loadData();
    } finally {
      setIsSaving(false);
    }
  };

  const handleLockAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockTargetUser || !canLock) return;
    if (!confirmLock) {
      setErrorMsg('Please confirm authorization to lock this account.');
      return;
    }
    try {
      setIsLocking(true);
      setErrorMsg(null);
      const formattedDuration = lockDuration.replace(/_/g, ' ');
      await usersApi.lockUser(lockTargetUser.id, `${lockReason} (Duration: ${formattedDuration})`);

      setUsers((prev) =>
        prev.map((u) =>
          u.id === lockTargetUser.id
            ? { ...u, isLocked: true, lockReason, lockDuration }
            : u
        )
      );
      setSuccessMsg(`User ${lockTargetUser.email} has been locked for ${formattedDuration}. Active sessions invalidated.`);
      setLockTargetUser(null);
      setConfirmLock(false);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to lock user account');
    } finally {
      setIsLocking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-96 w-full items-center justify-center space-x-2 text-xs text-[#526071]">
        <RefreshCw className="w-5 h-5 animate-spin text-[#244A70]" />
        <span>Loading registered users...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#DCE3EC] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17263A] tracking-tight">
            User Directory
          </h1>
        </div>
        <button
          onClick={() => navigate('/admin/users/onboard')}
          className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Onboard User
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800 text-xs font-bold">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800 text-xs font-bold">
            Dismiss
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 basis-full sm:basis-64 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
          <input
            type="text"
            name="user-directory-search"
            autoComplete="off"
            aria-label="Search staff users"
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
            className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-focus outline-none"
          />
        </div>
        <NativeSelect variant="compact"
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          wrapperClassName="w-full sm:w-36"
          className="h-9 pl-3"
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="LOCKED">Locked</option>
          <option value="DEACTIVATED">Deactivated</option>
        </NativeSelect>
        <NativeSelect variant="compact"
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          wrapperClassName="w-full sm:w-40"
          className="h-9 pl-3"
        >
          <option value="ALL">All roles</option>
          <option value="UNASSIGNED">Unassigned</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </NativeSelect>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => { setSearch(''); setStatusFilter('ALL'); setRoleFilter('ALL'); }}
            className="h-9 px-2 text-sm font-medium text-primary hover:text-primary-hover cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] table-fixed text-left text-sm">
            <colgroup>
              <col style={{ width: '38%' }} />
              <col style={{ width: '23%' }} />
              <col style={{ width: '27%' }} />
              <col style={{ width: '12%' }} />
            </colgroup>
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold text-xs tracking-wider">
              <tr>
                <th scope="col" className="h-10 px-4 text-left">User</th>
                <th scope="col" className="h-10 px-4 text-left">Account Status</th>
                <th scope="col" className="h-10 px-4 text-left">Assigned Roles</th>
                <th scope="col" className="h-10 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                    No users match your search.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((user) => (
                  <tr
                    key={user.id}
                    onClick={() => navigate(`/admin/users/${user.id}`)}
                    className="h-[60px] hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-2 align-middle">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-semibold flex items-center justify-center text-xs shrink-0">
                          {user.fullName.split(' ').filter(Boolean).map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate" title={user.fullName}>
                            {user.fullName}
                          </div>
                          <div className="text-xs text-slate-500 truncate" title={user.email}>{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2 align-middle">
                      {user.isLocked ? (
                        <div className="flex flex-col items-start gap-0.5 min-w-0">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            Locked
                          </span>
                          {user.lockReason && (
                            <span className="text-xs text-slate-500 truncate max-w-full" title={user.lockReason}>
                              {user.lockReason}
                            </span>
                          )}
                        </div>
                      ) : (user.isActive ?? true) ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                          <MinusCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          Deactivated
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 align-middle">
                      {user.roles.length === 0 ? (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {user.roles.map((rId) => {
                            const matchedRole = roles.find((r) => r.id === rId);
                            return (
                              <span
                                key={rId}
                                className="px-2 py-0.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 border border-slate-200"
                              >
                                {matchedRole ? matchedRole.name : rId}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2 align-middle text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/users/${user.id}`)}
                        className="h-8 px-2 rounded-md text-sm font-medium text-primary hover:bg-slate-100 hover:text-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                        aria-label={`View details for ${user.fullName}`}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <Pagination
          page={safeCurrentPage}
          pageSize={pageSize}
          total={filteredUsers.length}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setCurrentPage(1);
          }}
          itemLabel="staff users"
          className="border-slate-200"
        />
      </div>

      {/* Lock Account Modal (SRS 3.13.9 / Requirement G) */}
      <Modal
        isOpen={!!lockTargetUser}
        onClose={() => {
          setLockTargetUser(null);
          setConfirmLock(false);
        }}
        title="Lock Staff Account & Invalidate Sessions"
      >
        <form noValidate onSubmit={handleLockAccount} className="space-y-4 text-xs">
          <p className="text-xs text-[#526071]">
            Locking account for <strong className="text-[#17263A]">{lockTargetUser?.fullName}</strong> ({lockTargetUser?.email})
            will immediately invalidate all active web sessions and prevent authentication.
          </p>

          <div>
            <label className="block text-xs font-semibold text-[#17263A] mb-1">Lock Audit Reason *</label>
            <Input
              required
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
              placeholder="e.g. Suspected credential leak / Investigation"
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#17263A] mb-1">Lock Duration *</label>
            <NativeSelect variant="default"
              value={lockDuration}
              onChange={(e) => setLockDuration(e.target.value)}
              wrapperClassName="block w-full"
            >
              <option value="24_HOURS">24 Hours (Temporary Hold)</option>
              <option value="7_DAYS">7 Days (Security Audit)</option>
              <option value="30_DAYS">30 Days (Extended Review)</option>
              <option value="INDEFINITE">Permanent / Indefinite (Until Manual Unlock)</option>
            </NativeSelect>
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] leading-relaxed">
            <span className="font-bold block mb-1">Security Policy Authorization Confirmation:</span>
            <label className="flex items-center gap-2 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={confirmLock}
                onChange={(e) => setConfirmLock(e.target.checked)}
                className="rounded text-amber-600 focus:ring-amber-500"
              />
              <span>I confirm that locking this account is authorized under platform security governance.</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLockTargetUser(null);
                setConfirmLock(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isLocking || !confirmLock || !lockReason.trim()}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs"
            >
              {isLocking ? 'Locking...' : 'Confirm Account Lock'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manage User Roles Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#17263A]/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-xl border border-[#DCE3EC] space-y-4">
            <div className="flex items-center justify-between border-b border-[#DCE3EC] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#17263A]">Assign Roles for {selectedUser.fullName}</h3>
                <p className="text-xs text-[#526071]">{selectedUser.email}</p>
              </div>
              <UserCheck className="w-5 h-5 text-[#244A70]" />
            </div>

            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
              {roles.map((role) => {
                const isAssigned = selectedUser.roles.includes(role.id);
                return (
                  <label
                    key={role.id}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                      isAssigned
                        ? 'border-[#244A70] bg-[#EEF1F6]/40'
                        : 'border-[#DCE3EC] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={isAssigned}
                        onChange={() => handleToggleUserRole(selectedUser.id, role.id)}
                        className="rounded text-[#244A70] focus:ring-focus"
                      />
                      <div>
                        <span className="font-bold text-[#17263A]">{role.name}</span>
                        <span className="text-[10px] text-[#526071] ml-2 font-mono">({role.id})</span>
                        <p className="text-[11px] text-[#526071] mt-0.5">{role.description}</p>
                      </div>
                    </div>
                    {isAssigned && <Check className="w-4 h-4 text-[#244A70]" />}
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#DCE3EC]">
              <span className="text-xs text-[#526071]">
                {isSaving ? 'Saving changes to MongoDB...' : 'Changes save automatically.'}
              </span>
              <button
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary-hover"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserRolesPage;
