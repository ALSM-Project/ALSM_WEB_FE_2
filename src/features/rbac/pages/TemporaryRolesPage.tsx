import { NativeSelect } from '@/shared/ui/NativeSelect';
import { GrantTemporaryRoleView } from '../components/GrantTemporaryRoleView';
import { RequestTemporaryRoleView } from '../components/RequestTemporaryRoleView';
import {
  ProjectOption,
  formatProjectFramework,
  formatProjectOrganization,
} from '../components/TargetProjectSelector';
import { useLocation, useNavigate } from 'react-router-dom';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Clock, UserPlus, XCircle, Download, 
  CheckCircle2, AlertCircle, History, KeyRound, 
  Search, Check, X, ShieldAlert, FileDown,
  Calendar, } from 'lucide-react';
import { temporaryRolesApi, TemporaryRoleDto } from '../api/temporary-roles.api';
import { rbacApi, RoleDto, UserRbacDto } from '../api/rbac.api';
import { partnersApi } from '@/features/partners/api/partners.api';
import { workforceApi, WorkforceEmployee } from '@/shared/api/workforce.api';
import { useAuth } from '@/features/auth/hooks/useAuth';

/** Roles that must never be handed out through a temporary elevation. */
const PLATFORM_ADMIN_ROLE_IDS = new Set(['platform_admin', 'system_admin', 'admin']);
import { Button, Modal, Input, Pagination } from '@/shared/ui';
import { ResponsiveOptionFilter } from '@/shared/ui/FilterToolbar';

const PREDEFINED_DURATIONS = [1, 4, 8, 12, 24];

export interface TemporaryRolesPageProps {
  initialView?: 'list' | 'grant' | 'request';
}

export const TemporaryRolesPage: React.FC<TemporaryRolesPageProps> = ({ initialView }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const isGrantPath = location.pathname.endsWith('/grant') || initialView === 'grant';
  const isRequestPath = location.pathname.endsWith('/request') || initialView === 'request';
  const [viewMode, setViewMode] = useState<'list' | 'grant' | 'request'>(
    isGrantPath ? 'grant' : isRequestPath ? 'request' : 'list',
  );

  useEffect(() => {
    if (location.pathname.endsWith('/grant') || initialView === 'grant') {
      setViewMode('grant');
    } else if (location.pathname.endsWith('/request') || initialView === 'request') {
      setViewMode('request');
    } else {
      setViewMode('list');
    }
  }, [location.pathname, initialView]);
  const { user, hasPermission } = useAuth();
  const canGrant = hasPermission('roles.temporary.grant') || !!user?.isPlatformAdmin;
  const canRequest = hasPermission('roles.temporary.request') || !!user?.isPlatformAdmin;
  const canReview = hasPermission('roles.temporary.requests.review') || hasPermission('roles.temporary.requests.approve') || !!user?.isPlatformAdmin;
  const canRevoke = hasPermission('roles.temporary.revoke') || !!user?.isPlatformAdmin;
  const canViewHistory = hasPermission('roles.temporary.history.view') || !!user?.isPlatformAdmin;

  const [activeTab, setActiveTab] = useState<'active' | 'requests' | 'history'>('active');
  const [activeRoles, setActiveRoles] = useState<TemporaryRoleDto[]>([]);
  const [pendingRequests, setPendingRequests] = useState<TemporaryRoleDto[]>([]);
  const [historyRoles, setHistoryRoles] = useState<TemporaryRoleDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [users, setUsers] = useState<UserRbacDto[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active Tab Search, Filter & Sort
  const [activeSearch, setActiveSearch] = useState('');
  const [activeStatusFilter, setActiveStatusFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED'>('ALL');
  const [activeSortOrder, setActiveSortOrder] = useState<'asc' | 'desc'>('asc');
  const [activePage, setActivePage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // History Tab Filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'ALL' | 'EXPIRED' | 'REVOKED' | 'REJECTED'>('ALL');
  const [historyRoleFilter, setHistoryRoleFilter] = useState<string>('ALL');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [requestsPage, setRequestsPage] = useState(1);

  // Grant Modal
    
  // grant state handled by wizard modal
  
  
  
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  
  

  // Request Modal
  const [showRequestModal, setShowRequestModal] = useState<boolean>(false);
  const [requestRole, setRequestRole] = useState('conversion_staff');
  const [requestDuration, setRequestDuration] = useState(4);
  const [requestReason, setRequestReason] = useState('');
  const [requestProject, setRequestProject] = useState('');
  const [requesting, setRequesting] = useState<boolean>(false);

  // Revoke Modal
  const [revokeTarget, setRevokeTarget] = useState<TemporaryRoleDto | null>(null);
  const [revokeReason, setRevokeReason] = useState('Task completed ahead of schedule');
  const [revokeConfirmed, setRevokeConfirmed] = useState(false);
  const [revoking, setRevoking] = useState<boolean>(false);

  // Approver Action Modals (Approve / Reject)
  const [approveTarget, setApproveTarget] = useState<TemporaryRoleDto | null>(null);
  const [approveDuration, setApproveDuration] = useState(4);
  const [approving, setApproving] = useState(false);

  const [rejectTarget, setRejectTarget] = useState<TemporaryRoleDto | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // View Details Modal
  const [viewDetailsTarget, setViewDetailsTarget] = useState<TemporaryRoleDto | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [actives, history, allRoles, allUsers, projects, internalStaffRes] = await Promise.all([
        temporaryRolesApi.getActiveRoles().catch(() => []),
        (canViewHistory ? temporaryRolesApi.getHistory() : temporaryRolesApi.getMyRequests()).catch(() => []),
        rbacApi.getRoles().catch(() => [] as RoleDto[]),
        (canGrant ? rbacApi.getAllUsers() : Promise.resolve([])).catch(() => [] as UserRbacDto[]),
        partnersApi.getProjects().catch(() => []),
        workforceApi.getInternalStaff().catch(() => [] as WorkforceEmployee[]),
      ]);
      const safeActives = Array.isArray(actives) ? actives : [];
      const safeHistory = Array.isArray(history) ? history : [];
      const safeRoles = Array.isArray(allRoles) ? allRoles : [];
      const safeUsers = Array.isArray(allUsers) ? allUsers : [];
      const safeProjects = Array.isArray(projects) ? projects : [];
      setActiveRoles(safeActives);
      setPendingRequests(safeHistory.filter((r) => r.status === 'PENDING'));
      setHistoryRoles(safeHistory.filter((r) => r.status !== 'PENDING' && r.status !== 'ACTIVE'));
      setRoles(
        safeRoles.filter(
          (r) => !PLATFORM_ADMIN_ROLE_IDS.has(String(r.id).toLowerCase()) && !PLATFORM_ADMIN_ROLE_IDS.has(String(r.key ?? '').toLowerCase()),
        ),
      );
      // Filter to only internal employees / staff for elevation workflows
      const internalIds = new Set(
        (Array.isArray(internalStaffRes) ? internalStaffRes : []).map((s) => s.userId || s.id)
      );
      const internalRoles = new Set([
        'ADMIN',
        'PLATFORM_ADMIN',
        'TEAM_LEAD',
        'STAFF',
        'CONVERSION_STAFF',
        'ENGINEER',
        'SUPPORT',
        'INTERNAL_SALES',
        'INTERNAL_SUPPORT',
        'SALES_MANAGER',
        'VP_OF_SALES',
        'SYSTEM_ADMIN',
      ]);
      const internalUsers = safeUsers.filter((u) => {
        if (u.isPlatformAdmin) return true;
        if (internalIds.has(u.id)) return true;
        const roles = (u.roles || []).map((r) => r.toUpperCase());
        return roles.some((r) => internalRoles.has(r));
      });

      // Merge any workforce internal employees not already present in allUsers
      for (const emp of Array.isArray(internalStaffRes) ? internalStaffRes : []) {
        const eid = emp.userId || emp.id;
        if (eid && !internalUsers.some((u) => u.id === eid)) {
          internalUsers.push({
            id: eid,
            fullName: emp.fullName || emp.email,
            email: emp.email,
            isPlatformAdmin: (emp.roles || []).includes('PLATFORM_ADMIN') || emp.role === 'PLATFORM_ADMIN',
            roles: emp.roles || [emp.role || 'CONVERSION_STAFF'],
            isActive: emp.status === 'ACTIVE',
            isLocked: false,
          });
        }
      }
      setUsers(internalUsers);
      setProjectOptions(safeProjects);
    } catch (err: any) {
      console.error('Failed to load temporary roles:', err);
      setErrorMsg(err.message || 'Failed to load temporary role records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user?.id, canViewHistory]);

  // Compute countdown & status label (format >= 24h as Xd Yh remaining)
  const formatRoleDisplay = (roleCode?: string) => {
    if (!roleCode) return '—';
    const key = roleCode.trim().toUpperCase();
    const map: Record<string, string> = {
      TEAM_LEAD: 'Team Lead',
      CONVERSION_STAFF: 'Conversion Staff',
      INTERNAL_SUPPORT: 'Internal Support',
      INTERNAL_SALES: 'Internal Sales',
      SALES_MANAGER: 'Sales Manager',
      ADMIN: 'Platform Admin',
    };
    return map[key] || roleCode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const computeTimeRemaining = (expiresAtStr: string) => {
    const diff = new Date(expiresAtStr).getTime() - Date.now();
    if (diff <= 0) return { label: 'Expired', isExpired: true, isExpiringSoon: false, minutes: 0 };
    const totalHours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const remHours = totalHours % 24;
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const isExpiringSoon = diff < 60 * 60 * 1000; // < 1 hour
    const label =
      days > 0
        ? `${days}d ${remHours}h remaining`
        : totalHours > 0
        ? `${totalHours}h ${minutes}m remaining`
        : `${minutes}m remaining`;
    return {
      label,
      isExpired: false,
      isExpiringSoon,
      minutes: Math.floor(diff / 60000),
    };
  };

  

  const resolveProjectLabel = (targetProject?: string): string | null => {
    if (!targetProject) return null;
    const matched = projectOptions.find((p) => p.id === targetProject);
    if (!matched) return targetProject;
    const details = [formatProjectFramework(matched), formatProjectOrganization(matched)]
      .filter(Boolean)
      .join(' — ');
    return details ? `${matched.name} [${details}]` : matched.name;
  };

  // Current logged in user's active elevation & pending requests (UC-95)
  const myActiveRole = useMemo(() => {
    if (!user) return null;
    return activeRoles.find(
      (a) => (user.id && a.userId === user.id) || (user.email && a.userEmail === user.email)
    );
  }, [activeRoles, user]);

  const userHasPendingRequest = useMemo(() => {
    if (!user) return false;
    return pendingRequests.some(
      (p) => (user.id && p.userId === user.id) || (user.email && p.userEmail === user.email)
    );
  }, [pendingRequests, user]);

  

  // Handle Request Submit (Self-service)
  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requestReason.trim().length < 10) {
      setErrorMsg('A detailed justification of at least 10 characters is required.');
      return;
    }
    if (requestDuration < 1 || requestDuration > 24) {
      setErrorMsg('Requested duration must be between 1 and 24 hours.');
      return;
    }

    try {
      setRequesting(true);
      setErrorMsg(null);
      await temporaryRolesApi.requestRole({
        role: requestRole,
        durationHours: requestDuration,
        reason: requestReason.trim(),
      });
      await fetchData();
      setShowRequestModal(false);
      setRequestReason('');
      setRequestProject('');
      setSuccessMsg('Temporary elevation request dispatched for Team Lead & Administrator approval.');
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to submit request');
    } finally {
      setRequesting(false);
    }
  };

  // Handle Revoke Submit
  const handleRevokeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    if (!revokeReason.trim()) {
      setErrorMsg('A reason for early revocation is required.');
      return;
    }
    if (!revokeConfirmed) {
      setErrorMsg('Please confirm revocation of temporary privileges.');
      return;
    }

    try {
      setRevoking(true);
      setErrorMsg(null);
      await temporaryRolesApi.revokeRole({
        assignmentId: revokeTarget.id,
        reason: revokeReason.trim(),
      });
      await fetchData();
      const revoked = revokeTarget;
      setRevokeTarget(null);
      setRevokeConfirmed(false);
      setSuccessMsg(
        `Temporary elevation for ${revoked.userFullName || revoked.userEmail} revoked immediately. User reverted to baseline roles.`
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err as Error)?.message ||
        'Failed to revoke temporary role';
      setErrorMsg(msg);
    } finally {
      setRevoking(false);
    }
  };

  // Handle Approver: Approve Request
  const handleApproveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;

    try {
      setApproving(true);
      setErrorMsg(null);
      // The elevation runs for the approved duration, starting now (UC-91 & UC-95 integration).
      await temporaryRolesApi.approveRequest({
        requestId: approveTarget.id,
        approved: true,
        ...(approveDuration && approveDuration !== approveTarget.durationHours
          ? { durationHours: approveDuration }
          : {}),
      });
      await fetchData();
      setSuccessMsg(`Elevation request approved. ${approveTarget.userFullName} is now granted "${approveTarget.role}" for ${approveDuration} hours.`);
      setApproveTarget(null);
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to approve request');
    } finally {
      setApproving(false);
    }
  };

  // Handle Approver: Reject Request
  const handleRejectRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setErrorMsg('A rejection reason is mandatory.');
      return;
    }

    try {
      setRejecting(true);
      setErrorMsg(null);
      await temporaryRolesApi.approveRequest({
        requestId: rejectTarget.id,
        approved: false,
        rejectionReason: rejectReason.trim(),
      });
      await fetchData();
      setRejectTarget(null);
      setRejectReason('');
      setSuccessMsg('Elevation request rejected with audit note.');
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to reject request');
    } finally {
      setRejecting(false);
    }
  };

  // Export to CSV
  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const headers = ['Record ID', 'User Name', 'Email', 'Role', 'Status', 'Duration (Hours)', 'Granted At', 'Expires At', 'Ended At', 'Reason', 'Revoke/Reject Reason'];
      const rows = historyRoles.map((h) => [
        h.id,
        h.userFullName || 'Staff',
        h.userEmail,
        h.role,
        h.status,
        h.durationHours,
        h.createdAt,
        h.expiresAt || 'N/A',
        h.revokedAt || h.expiresAt || 'N/A',
        `"${(h.reason || '').replace(/"/g, '""')}"`,
        `"${(h.revokeReason || '').replace(/"/g, '""')}"`,
      ]);
      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `alsm-temporary-roles-audit-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      console.error('Export CSV failed:', err);
    } finally {
      setExporting(false);
    }
  };

  // Export to PDF / Formatted Report
  const handleExportPdf = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const rowsHtml = historyRoles.map((h) => `
      <tr>
        <td style="padding: 8px; border: 1px solid #ddd;">${h.userFullName || h.userEmail}</td>
        <td style="padding: 8px; border: 1px solid #ddd;"><strong>${h.role}</strong></td>
        <td style="padding: 8px; border: 1px solid #ddd;">${h.status}</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${new Date(h.createdAt).toLocaleString()}</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${h.durationHours}h</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${h.reason}${h.revokeReason ? `<br/><small style="color:red">Note: ${h.revokeReason}</small>` : ''}</td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>ALSM Temporary Roles Audit Log</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #17263A; }
            h1 { font-size: 20px; border-bottom: 2px solid #244A70; padding-bottom: 8px; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
            th { background-color: #F8FAFC; text-align: left; padding: 8px; border: 1px solid #ddd; }
          </style>
        </head>
        <body>
          <h1>ALSM Platform — Temporary Role Elevations & Audit History</h1>
          <p>Export Date: ${new Date().toLocaleString()} | Generated by Enterprise RBAC</p>
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Elevated Role</th>
                <th>Status</th>
                <th>Granted At</th>
                <th>Duration</th>
                <th>Audit Justification</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  // Filter Active Roles
  const filteredActiveRoles = useMemo(() => {
    return activeRoles
      .filter((item) => {
        const matchesSearch =
          (item.userFullName || '').toLowerCase().includes(activeSearch.toLowerCase()) ||
          item.userEmail.toLowerCase().includes(activeSearch.toLowerCase()) ||
          item.role.toLowerCase().includes(activeSearch.toLowerCase());

        const { isExpired, isExpiringSoon } = computeTimeRemaining(item.expiresAt);
        let matchesStatus = true;
        if (activeStatusFilter === 'ACTIVE') matchesStatus = !isExpired && !isExpiringSoon;
        if (activeStatusFilter === 'EXPIRING_SOON') matchesStatus = isExpiringSoon && !isExpired;
        if (activeStatusFilter === 'EXPIRED') matchesStatus = isExpired;

        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        const diffA = new Date(a.expiresAt).getTime();
        const diffB = new Date(b.expiresAt).getTime();
        return activeSortOrder === 'asc' ? diffA - diffB : diffB - diffA;
      });
  }, [activeRoles, activeSearch, activeStatusFilter, activeSortOrder]);

  const paginatedActiveRoles = useMemo(() => {
    const start = (activePage - 1) * itemsPerPage;
    return filteredActiveRoles.slice(start, start + itemsPerPage);
  }, [filteredActiveRoles, activePage]);

  const totalActivePages = Math.max(1, Math.ceil(filteredActiveRoles.length / itemsPerPage));

  // Filter History Roles
  const filteredHistoryRoles = useMemo(() => {
    return historyRoles.filter((item) => {
      const matchesSearch =
        (item.userFullName || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        item.userEmail.toLowerCase().includes(historySearch.toLowerCase()) ||
        item.role.toLowerCase().includes(historySearch.toLowerCase());

      const matchesType =
        historyTypeFilter === 'ALL' || item.status === historyTypeFilter;

      const matchesRole =
        historyRoleFilter === 'ALL' || item.role === historyRoleFilter;

      let matchesDate = true;
      if (historyStartDate) {
        matchesDate = matchesDate && new Date(item.createdAt) >= new Date(historyStartDate);
      }
      if (historyEndDate) {
        matchesDate = matchesDate && new Date(item.createdAt) <= new Date(`${historyEndDate}T23:59:59`);
      }

      return matchesSearch && matchesType && matchesRole && matchesDate;
    });
  }, [historyRoles, historySearch, historyTypeFilter, historyRoleFilter, historyStartDate, historyEndDate]);

  const paginatedHistoryRoles = useMemo(() => {
    const start = (historyPage - 1) * itemsPerPage;
    return filteredHistoryRoles.slice(start, start + itemsPerPage);
  }, [filteredHistoryRoles, historyPage]);

  const totalHistoryPages = Math.max(1, Math.ceil(filteredHistoryRoles.length / itemsPerPage));

  if (viewMode === 'grant') {
    return (
      <GrantTemporaryRoleView
        onBack={() => {
          setViewMode('list');
          if (location.pathname.endsWith('/grant')) {
            navigate('/admin/temporary-roles');
          }
        }}
        onSuccess={(msg) => {
          setSuccessMsg(msg || 'Temporary elevation granted successfully.');
          setViewMode('list');
          if (location.pathname.endsWith('/grant')) {
            navigate('/admin/temporary-roles');
          }
          fetchData();
        }}
        projectOptions={projectOptions}
        existingUsers={users}
        currentAdminEmail={user?.email || 'admin@alsm.io'}
        activeElevations={activeRoles.map((r) => ({
          userId: r.userId,
          role: r.role,
          expiresAt: r.expiresAt,
        }))}
      />
    );
  }

  if (viewMode === 'request') {
    return (
      <RequestTemporaryRoleView
        onBack={() => {
          setViewMode('list');
          if (location.pathname.endsWith('/request')) {
            navigate('/admin/temporary-roles');
          }
        }}
        onSuccess={(msg) => {
          setSuccessMsg(msg || 'Temporary elevation request dispatched for Team Lead & Administrator approval.');
          setViewMode('list');
          if (location.pathname.endsWith('/request')) {
            navigate('/admin/temporary-roles');
          }
          fetchData();
        }}
        projectOptions={projectOptions}
        myActiveRole={myActiveRole}
        userHasPendingRequest={userHasPendingRequest}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="text-2xl font-bold text-[#17263A] tracking-tight">
            Temporary Roles
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {canRequest && (
            <button
              onClick={() => {
                setViewMode('request');
                navigate('/admin/temporary-roles/request');
              }}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] text-[#17263A] rounded-xl text-xs font-semibold hover:bg-[#F8FAFC] transition-colors shadow-2xs cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-indigo-600" />
              Request Elevation
            </button>
          )}
          {canGrant && (
            <button
              onClick={() => {
                setViewMode('grant');
                navigate('/admin/temporary-roles/grant');
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary-hover transition-colors shadow-2xs cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Grant Temporary Role
            </button>
          )}
        </div>
      </div>

      {/* Active User Elevation Notice (UC-95) */}
      {myActiveRole && (
        <div className="p-4 rounded-lg bg-[#EEF1F6] border border-[#DCE3EC] text-[#17263A] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#244A70] text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-[#17263A] flex flex-wrap items-center gap-2">
                <span>Active Temporary Elevation:</span>
                <span className="font-mono text-[#244A70] bg-white px-2 py-0.5 rounded-md border border-[#DCE3EC] text-xs font-bold">
                  {myActiveRole.role}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#244A70] border border-blue-200">
                  {computeTimeRemaining(myActiveRole.expiresAt).label}
                </span>
              </div>
              <p className="text-xs text-[#8491A3] mt-0.5">
                Elevated privileges expire at {new Date(myActiveRole.expiresAt).toLocaleTimeString()} ({new Date(myActiveRole.expiresAt).toLocaleDateString()}). Reason: {myActiveRole.reason}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Notifications */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 font-bold">&times;</button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 font-bold">&times;</button>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-[#DCE3EC] flex items-center justify-between gap-4">
        <div className="flex gap-6">
          <button
            onClick={() => setActiveTab('active')}
            className={`py-2.5 px-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'active'
                ? 'border-brand-accent text-link'
                : 'border-transparent text-slate-600 hover:text-[#17263A]'
            }`}
          >
            <Clock className="w-4 h-4" />
            Active Roles ({activeRoles.length})
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`py-2.5 px-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'requests'
                ? 'border-brand-accent text-link'
                : 'border-transparent text-slate-600 hover:text-[#17263A]'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            Pending Requests ({pendingRequests.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2.5 px-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'history'
                ? 'border-brand-accent text-link'
                : 'border-transparent text-slate-600 hover:text-[#17263A]'
            }`}
          >
            <History className="w-4 h-4" />
            History ({historyRoles.length})
          </button>
        </div>

        {activeTab === 'history' && (
          <div className="flex items-center gap-2 mb-2">
            {canViewHistory && (
              <Button
                variant="outline"
                size="sm"
                disabled={exporting}
                className="text-xs border-[#DCE3EC] text-link"
                onClick={handleExportCsv}
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>CSV Export</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="text-xs border-[#DCE3EC] text-[#17263A]"
              onClick={handleExportPdf}
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span>PDF Audit Report</span>
            </Button>
          </div>
        )}
      </div>

      {/* 3.A Active Elevations Tab */}
      {activeTab === 'active' && (
        <div className="space-y-4">
          {/* Search, Filter & Sort Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#DCE3EC]">
            <div className="relative flex-1 min-w-64 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8491A3] pointer-events-none shrink-0" />
              <Input
                placeholder="Search active elevations by staff name or email..."
                value={activeSearch}
                onChange={(e) => {
                  setActiveSearch(e.target.value);
                  setActivePage(1);
                }}
                className="h-8 py-0 pl-9 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ResponsiveOptionFilter
                label="Status"
                ariaLabel="Active elevation status filter"
                collapseBelow={880}
                showIcon={false}
                value={activeStatusFilter}
                onChange={(st) => {
                  setActiveStatusFilter(st as 'ALL' | 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED');
                  setActivePage(1);
                }}
                options={[
                  { value: 'ALL', label: 'All', dropdownLabel: 'All statuses' },
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'EXPIRING_SOON', label: 'Expiring Soon (<1h)' },
                  { value: 'EXPIRED', label: 'Expired' },
                ]}
              />

              <button
                type="button"
                onClick={() => setActiveSortOrder(activeSortOrder === 'asc' ? 'desc' : 'asc')}
                className="h-8 px-2.5 rounded-xl border border-[#DCE3EC] text-xs font-semibold text-[#17263A] bg-white hover:bg-slate-50 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Sort by expiration countdown"
              >
                <span>Expiry: {activeSortOrder === 'asc' ? 'Soonest First' : 'Latest First'}</span>
              </button>
            </div>
          </div>

          {/* Active Elevations Table */}
          <div className="bg-white rounded-2xl border border-[#DCE3EC] overflow-hidden shadow-2xs">
            <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Elevated Staff User</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Temporary Role</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1120px]:table-cell">Granted By</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1280px]:table-cell">Granted Date</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Expires At & Remaining</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[960px]:table-cell">Justification</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EC]">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-12 text-center text-[#8491A3]">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <div className="w-6 h-6 border-2 border-[#244A70] border-t-transparent rounded-full animate-spin" />
                          <span>Loading active elevations...</span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedActiveRoles.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-12 text-center text-[#8491A3]">
                        <Clock className="w-8 h-8 mx-auto text-[#8491A3]/40 mb-2" />
                        No active temporary elevations matching criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedActiveRoles.map((item) => {
                      const countdown = computeTimeRemaining(item.expiresAt);
                      return (
                        <tr key={item.id} className="hover:bg-blue-50/30 transition-colors">
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 max-w-[180px]">
                            <div className="font-semibold text-[#17263A] truncate">{item.userFullName || item.userEmail}</div>
                            <div className="text-[11px] text-[#8491A3] truncate">{item.userEmail}</div>
                          </td>
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 max-w-[200px]">
                            <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-[#EEF1F6] text-[#244A70] border border-[#244A70]/20 inline-block">
                              {formatRoleDisplay(item.role)}
                            </span>
                            {item.targetProject && (
                              <div
                                className="text-[11px] text-[#8491A3] mt-0.5 truncate"
                                title={resolveProjectLabel(item.targetProject) || item.targetProject}
                              >
                                {resolveProjectLabel(item.targetProject)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] text-[11px] hidden @[1120px]:table-cell whitespace-nowrap">
                            {item.grantedBy}
                          </td>
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] hidden @[1280px]:table-cell whitespace-nowrap">
                            {new Date(item.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 whitespace-nowrap">
                            <div className="font-semibold text-[#17263A]">
                              {new Date(item.expiresAt).toLocaleDateString()} {new Date(item.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            <div className="mt-0.5">
                              {countdown.isExpired ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                                  <AlertCircle className="w-3 h-3" /> Expired
                                </span>
                              ) : countdown.isExpiringSoon ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800 animate-pulse">
                                  <Clock className="w-3 h-3" /> {countdown.label} (Expiring Soon)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  <Clock className="w-3 h-3" /> {countdown.label}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] max-w-[180px] truncate hidden @[960px]:table-cell" title={item.reason}>
                            {item.reason}
                          </td>
                          <td className="align-middle py-2.5 px-2.5 @[1120px]:px-3.5 text-center whitespace-nowrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setViewDetailsTarget(item)}
                              className="w-[116px] h-8 justify-center text-xs font-medium"
                              title="View elevation details"
                            >
                              View Details
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <Pagination
              page={activePage}
              pageSize={itemsPerPage}
              total={filteredActiveRoles.length}
              totalPages={totalActivePages}
              onPageChange={setActivePage}
              onPageSizeChange={(next) => {
                setItemsPerPage(next);
                setActivePage(1);
                setHistoryPage(1);
              }}
              itemLabel="active elevations"
              className="border-[#DCE3EC]"
            />
          </div>
        </div>
      )}

      {/* 3.E Pending Requests Tab (Approver View for Team Lead / Admin) */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div className="bg-amber-50/60 border border-amber-200/80 p-3.5 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Team Lead & Administrator Review:</strong> Inspect incoming elevation requests, verify business justification and project context, then approve or reject with a formal audit justification.
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE3EC] overflow-hidden shadow-2xs">
            <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Requester</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Role</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Duration</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1120px]:table-cell">Target Project</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[960px]:table-cell">Justification</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1280px]:table-cell">Requested Date</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EC]">
                  {pendingRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-12 text-center text-[#8491A3]">
                        <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                        No pending temporary elevation requests awaiting review.
                      </td>
                    </tr>
                  ) : (
                    pendingRequests
                      .slice((requestsPage - 1) * itemsPerPage, requestsPage * itemsPerPage)
                      .map((req) => (
                      <tr key={req.id} className="hover:bg-amber-50/20 transition-colors">
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 max-w-[180px]">
                          <div className="font-semibold text-[#17263A] truncate">{req.userFullName}</div>
                          <div className="text-[11px] text-[#8491A3] truncate">{req.userEmail}</div>
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-block">
                            {formatRoleDisplay(req.role)}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 font-semibold text-[#17263A] whitespace-nowrap">
                          {req.durationHours >= 24 ? `${Math.floor(req.durationHours / 24)}d ${req.durationHours % 24}h` : `${req.durationHours}h`}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#17263A] font-medium hidden @[1120px]:table-cell max-w-[180px] truncate">
                          {resolveProjectLabel(req.targetProject) || 'Workspace Operations'}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] max-w-[180px] truncate hidden @[960px]:table-cell" title={req.reason}>
                          {req.reason}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] hidden @[1280px]:table-cell whitespace-nowrap">
                          {new Date(req.createdAt).toLocaleDateString()}
                        </td>
                        <td className="align-middle py-2.5 px-2.5 @[1120px]:px-3.5 text-center whitespace-nowrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setViewDetailsTarget(req)}
                            className="w-[116px] h-8 justify-center text-xs font-medium"
                            title="Review request details"
                          >
                            View Details
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={Math.min(requestsPage, Math.max(1, Math.ceil(pendingRequests.length / itemsPerPage)))}
              pageSize={itemsPerPage}
              total={pendingRequests.length}
              onPageChange={setRequestsPage}
              onPageSizeChange={(next) => {
                setItemsPerPage(next);
                setActivePage(1);
                setRequestsPage(1);
                setHistoryPage(1);
              }}
              itemLabel="pending requests"
              className="border-[#DCE3EC]"
            />
          </div>
        </div>
      )}

      {/* 3.D History Tab */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {/* History Filters */}
          <div className="bg-white p-3.5 rounded-xl border border-[#DCE3EC] space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-64 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8491A3] pointer-events-none shrink-0" />
                <Input
                  placeholder="Search history by staff name, email, or role..."
                  value={historySearch}
                  onChange={(e) => {
                    setHistorySearch(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="h-8 py-0 pl-9 text-xs"
                />
              </div>

              {/* Status Segment (Responsive: buttons on wide, dropdown on narrow) */}
              <ResponsiveOptionFilter
                label="Status"
                ariaLabel="History status filter"
                collapseBelow={820}
                showIcon={false}
                value={historyTypeFilter}
                onChange={(st) => {
                  setHistoryTypeFilter(st as 'ALL' | 'EXPIRED' | 'REVOKED' | 'REJECTED');
                  setHistoryPage(1);
                }}
                options={[
                  { value: 'ALL', label: 'All History' },
                  { value: 'EXPIRED', label: 'Expired' },
                  { value: 'REVOKED', label: 'Revoked' },
                  { value: 'REJECTED', label: 'Rejected' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#DCE3EC] text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#8491A3]">Role Filter:</span>
                <NativeSelect
                  value={historyRoleFilter}
                  onChange={(e) => {
                    setHistoryRoleFilter(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#DCE3EC] bg-white text-xs text-[#17263A]"
                >
                  <option value="ALL">All Roles</option>
                  <option value="CONVERSION_STAFF">Conversion Staff</option>
                  <option value="TEAM_LEAD">Team Lead</option>
                  <option value="INTERNAL_SUPPORT">Internal Support</option>
                </NativeSelect>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-[#8491A3]" />
                <span className="font-semibold text-[#8491A3]">Date Range:</span>
                <input
                  type="date"
                  value={historyStartDate}
                  onChange={(e) => {
                    setHistoryStartDate(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="px-2 py-1 rounded-lg border border-[#DCE3EC] bg-white text-xs text-[#17263A]"
                />
                <span className="text-[#8491A3]">to</span>
                <input
                  type="date"
                  value={historyEndDate}
                  onChange={(e) => {
                    setHistoryEndDate(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="px-2 py-1 rounded-lg border border-[#DCE3EC] bg-white text-xs text-[#17263A]"
                />
              </div>
            </div>
          </div>

          {/* History Table */}
          <div className="bg-white rounded-2xl border border-[#DCE3EC] overflow-hidden shadow-2xs">
            <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Staff User</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Role Elevated</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1120px]:table-cell">Granted By</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1280px]:table-cell">Granted Date</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Status</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[960px]:table-cell">End Date</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1280px]:table-cell">Justification</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-right">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EC]">
                  {paginatedHistoryRoles.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-[#8491A3]">
                        No historical elevations recorded matching criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedHistoryRoles.map((h) => (
                      <tr key={h.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 max-w-[180px]">
                          <div className="font-semibold text-[#17263A] truncate">{h.userFullName || h.userEmail}</div>
                          <div className="text-[11px] text-[#8491A3] truncate">{h.userEmail}</div>
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 font-semibold text-[#244A70] whitespace-nowrap">
                          {formatRoleDisplay(h.role)}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] text-[11px] hidden @[1120px]:table-cell whitespace-nowrap">
                          {h.grantedBy}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] hidden @[1280px]:table-cell whitespace-nowrap">
                          {new Date(h.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 whitespace-nowrap">
                          {h.status === 'ACTIVE' ? (
                            <span className="inline-flex items-center h-6 px-2.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Active
                            </span>
                          ) : h.status === 'EXPIRED' ? (
                            <span className="inline-flex items-center h-6 px-2.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              Expired
                            </span>
                          ) : h.status === 'REJECTED' ? (
                            <span className="inline-flex items-center h-6 px-2.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                              Rejected
                            </span>
                          ) : (
                            <span className="inline-flex items-center h-6 px-2.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                              Revoked Early
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] hidden @[960px]:table-cell whitespace-nowrap">
                          {h.revokedAt
                            ? new Date(h.revokedAt).toLocaleDateString()
                            : h.expiresAt
                            ? new Date(h.expiresAt).toLocaleDateString()
                            : 'N/A'}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-[#8491A3] max-w-[190px] hidden @[1280px]:table-cell">
                          <div className="truncate" title={h.reason}>Reason: {h.reason}</div>
                          {h.revokeReason && (
                            <div className="text-[11px] text-rose-600 truncate mt-0.5">
                              Termination: {h.revokeReason} (by {h.revokedBy || 'Admin'})
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-center whitespace-nowrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setViewDetailsTarget(h)}
                            className="w-[116px] h-8 justify-center text-xs font-medium"
                            title="View Full Audit Dossier"
                          >
                            View Details
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <Pagination
              page={historyPage}
              pageSize={itemsPerPage}
              total={filteredHistoryRoles.length}
              totalPages={totalHistoryPages}
              onPageChange={setHistoryPage}
              onPageSizeChange={(next) => {
                setItemsPerPage(next);
                setActivePage(1);
                setHistoryPage(1);
              }}
              itemLabel="audit records"
              className="border-[#DCE3EC]"
            />
          </div>
        </div>
      )}

      {/* 3.B Grant Temporary Role Page View is rendered when viewMode === 'grant' */}

      {/* 3.E Request Temporary Role Modal (Self-Service - UC-95) */}
      <Modal isOpen={showRequestModal} onClose={() => setShowRequestModal(false)} title="Request Temporary Role Elevation">
        <form noValidate onSubmit={handleRequestSubmit} className="space-y-4 text-xs">


          {myActiveRole && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 space-y-1">
              <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                Active Role Conflict
              </div>
              <p className="text-[11px] leading-relaxed">
                You already hold an active temporary role (<strong className="font-mono">{myActiveRole.role}</strong>). Under platform security policy, only 1 active temporary role is permitted per user.
              </p>
            </div>
          )}

          {userHasPendingRequest && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 space-y-1">
              <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                Pending Request Awaiting Review
              </div>
              <p className="text-[11px] leading-relaxed">
                You already have a pending elevation request awaiting Team Lead review. You cannot submit another request until the current request is reviewed.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block mb-1">
                Requested Role *
              </label>
              <NativeSelect
                wrapperClassName="block w-full"
                className="px-3 py-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A]"
                value={requestRole}
                onChange={(e) => setRequestRole(e.target.value)}
                disabled={!!myActiveRole || userHasPendingRequest}
              >
                {roles.length > 0 ? (
                  roles
                    .filter((r) => !PLATFORM_ADMIN_ROLE_IDS.has(String(r.id).toLowerCase()))
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name || r.id}
                      </option>
                    ))
                ) : (
                  <>
                    <option value="conversion_staff">Conversion Staff</option>
                    <option value="team_lead">Team Lead</option>
                    <option value="internal_support">Internal Support</option>
                  </>
                )}
              </NativeSelect>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block mb-1">
                Requested Duration (Max 24h) *
              </label>
              <NativeSelect
                wrapperClassName="block w-full"
                className="px-3 py-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A]"
                value={requestDuration}
                onChange={(e) => setRequestDuration(parseInt(e.target.value))}
                disabled={!!myActiveRole || userHasPendingRequest}
              >
                {PREDEFINED_DURATIONS.map((h) => (
                  <option key={h} value={h}>{h} hours</option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block mb-1">
              Target Project or Workflow *
            </label>
            <input
              required
              value={requestProject}
              onChange={(e) => setRequestProject(e.target.value)}
              disabled={!!myActiveRole || userHasPendingRequest}
              placeholder="e.g. Core Banking Modernization AST Inspection"
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block">
                Business Need & Justification (Min 10 chars) *
              </label>
              <span
                className={`text-[10px] font-medium ${
                  requestReason.trim().length >= 10 ? 'text-emerald-600' : 'text-[#8491A3]'
                }`}
              >
                {requestReason.trim().length >= 10
                  ? '✓ Justification valid'
                  : `${requestReason.trim().length}/10 chars min`}
              </span>
            </div>
            <textarea
              required
              rows={3}
              value={requestReason}
              onChange={(e) => setRequestReason(e.target.value)}
              disabled={!!myActiveRole || userHasPendingRequest}
              placeholder="Explain why temporary elevated permissions are necessary for this task..."
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowRequestModal(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={
                requesting ||
                !!myActiveRole ||
                userHasPendingRequest ||
                requestReason.trim().length < 10
              }
              className="bg-primary hover:bg-primary-hover text-white disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {requesting ? 'Submitting...' : 'Submit Elevation Request'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 3.C Revoke Modal */}
      <Modal 
        isOpen={!!revokeTarget} 
        onClose={() => setRevokeTarget(null)} 
        title="Revoke Temporary Role"
      >
        <form noValidate onSubmit={handleRevokeSubmit} className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 space-y-1">
            <div className="font-semibold text-rose-900">
              Immediate Early Revocation Alert
            </div>
            <p className="text-[11px]">
              Revoking temporary role <strong className="font-mono text-rose-950">{revokeTarget?.role}</strong> from{' '}
              <strong>{revokeTarget?.userFullName || revokeTarget?.userEmail}</strong> will immediately terminate all elevated access tokens. The user will revert to baseline roles.
            </p>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-[#DCE3EC] space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#8491A3]">User:</span>
              <strong className="text-[#17263A]">{revokeTarget?.userFullName} ({revokeTarget?.userEmail})</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8491A3]">Active Temporary Role:</span>
              <span className="font-mono font-bold text-[#244A70]">{revokeTarget?.role}</span>
            </div>
            {revokeTarget?.createdAt && (
              <div className="flex justify-between">
                <span className="text-[#8491A3]">Granted At:</span>
                <span className="font-semibold text-[#17263A]">
                  {new Date(revokeTarget.createdAt).toLocaleString()}
                </span>
              </div>
            )}
            {revokeTarget?.expiresAt && (
              <div className="flex justify-between">
                <span className="text-[#8491A3]">Scheduled Expiration:</span>
                <span className="font-semibold text-[#17263A]">
                  {new Date(revokeTarget.expiresAt).toLocaleString()}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#8491A3]">Remaining Time:</span>
              <span className="font-semibold text-[#17263A]">
                {revokeTarget ? computeTimeRemaining(revokeTarget.expiresAt).label : ''}
              </span>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block mb-1">
              Revocation Reason (Mandatory) *
            </label>
            <textarea
              required
              rows={2}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="e.g. Work completed early, Security incident, Reassignment"
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A] text-xs resize-none focus:outline-none focus:ring-1 focus:ring-focus"
            />
          </div>

          <div className="p-3 bg-rose-50/50 border border-rose-200 rounded-xl">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={revokeConfirmed}
                onChange={(e) => setRevokeConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-600"
              />
              <span className="text-xs text-rose-900 font-semibold leading-relaxed">
                I confirm the immediate revocation of this temporary elevation.
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRevokeTarget(null);
                setRevokeConfirmed(false);
                setRevokeReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={revoking || !revokeConfirmed || !revokeReason.trim()}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {revoking ? 'Revoking Privileges...' : 'Confirm Revoke Elevation'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Approver Approve Modal */}
      <Modal
        isOpen={!!approveTarget}
        onClose={() => setApproveTarget(null)}
        title="Approve Temporary Elevation Request"
      >
        <form noValidate onSubmit={handleApproveRequest} className="space-y-4 text-xs">
          <p className="text-xs text-[#8491A3]">
            Granting elevated permissions to <strong className="text-[#17263A]">{approveTarget?.userFullName}</strong>.
          </p>
          <div className="p-3 bg-slate-50 rounded-xl border border-[#DCE3EC] space-y-1">
            <div><strong>Role:</strong> <span className="font-mono text-[#244A70]">{approveTarget?.role}</span></div>
            <div><strong>Project:</strong> {resolveProjectLabel(approveTarget?.targetProject) || 'Workspace'}</div>
            <div><strong>Justification:</strong> {approveTarget?.reason}</div>
          </div>
          <div>
            <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block mb-1">
              Approve Duration (Hours, Max 24h) *
            </label>
            <NativeSelect
              value={approveDuration}
              onChange={(e) => setApproveDuration(parseInt(e.target.value))}
              wrapperClassName="block w-full"
              className="px-3 py-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A]"
            >
              {PREDEFINED_DURATIONS.map((h) => (
                <option key={h} value={h}>{h} hours</option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
            <Button type="button" variant="outline" size="sm" onClick={() => setApproveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={approving} className="bg-primary hover:bg-primary-hover text-white">
              {approving ? 'Approving...' : 'Authorize Elevation'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Approver Reject Modal */}
      <Modal
        isOpen={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        title="Reject Temporary Elevation Request"
      >
        <form noValidate onSubmit={handleRejectRequest} className="space-y-4 text-xs">
          <p className="text-xs text-[#8491A3]">
            Rejecting elevation request for <strong className="text-[#17263A]">{rejectTarget?.userFullName}</strong>.
          </p>
          <div>
            <label className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider block mb-1">
              Mandatory Rejection Justification *
            </label>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide reason for denial (e.g. Insufficient project context, Policy violation)..."
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
            <Button type="button" variant="outline" size="sm" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={rejecting} className="bg-rose-600 hover:bg-rose-700 text-white">
              {rejecting ? 'Rejecting...' : 'Confirm Rejection'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Details Audit Trail Modal */}
      <Modal
        isOpen={!!viewDetailsTarget}
        onClose={() => setViewDetailsTarget(null)}
        title="Elevation Record Audit Dossier"
        size="md"
      >
        {viewDetailsTarget && (
          <div className="space-y-3.5 text-xs">
            <div className="p-3 bg-[#F8FAFC] border border-[#DCE3EC] rounded-xl flex items-center justify-between">
              <div>
                <div className="font-bold text-[#17263A] text-sm">{viewDetailsTarget.userFullName}</div>
                <div className="text-[11px] text-[#8491A3]">{viewDetailsTarget.userEmail}</div>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                viewDetailsTarget.status === 'ACTIVE'
                  ? 'bg-emerald-100 text-emerald-800'
                  : viewDetailsTarget.status === 'EXPIRED'
                  ? 'bg-gray-100 text-gray-700'
                  : viewDetailsTarget.status === 'REJECTED'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-rose-100 text-rose-800'
              }`}>
                {viewDetailsTarget.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3 bg-white border border-[#DCE3EC] rounded-xl">
              <div>
                <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Record ID</span>
                <span className="font-mono text-[#17263A]">{viewDetailsTarget.id}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Elevated Role</span>
                <span className="font-mono font-bold text-[#244A70]">{viewDetailsTarget.role}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Duration</span>
                <span className="text-[#17263A] font-semibold">{viewDetailsTarget.durationHours} hours</span>
              </div>
              <div>
                <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Granted By</span>
                <span className="text-[#17263A]">{viewDetailsTarget.grantedBy}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Granted Timestamp</span>
                <span className="text-[#17263A]">{new Date(viewDetailsTarget.createdAt).toLocaleString()}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Expiration Timestamp</span>
                <span className="text-[#17263A]">
                  {viewDetailsTarget.expiresAt ? new Date(viewDetailsTarget.expiresAt).toLocaleString() : 'N/A'}
                </span>
              </div>
              {viewDetailsTarget.targetProject && (
                <div className="col-span-2">
                  <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Target Project</span>
                  <span className="text-[#17263A] font-medium">
                    {resolveProjectLabel(viewDetailsTarget.targetProject)}
                  </span>
                </div>
              )}
            </div>

            <div className="p-3 bg-white border border-[#DCE3EC] rounded-xl space-y-1">
              <span className="text-[10px] text-[#8491A3] uppercase font-bold block">Operational Justification</span>
              <p className="text-xs text-[#17263A]">{viewDetailsTarget.reason}</p>
            </div>

            {viewDetailsTarget.revokeReason && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
                <span className="text-[10px] text-rose-800 uppercase font-bold block">Termination Notes</span>
                <p className="text-xs text-rose-900">
                  {viewDetailsTarget.revokeReason} (Authorized by {viewDetailsTarget.revokedBy || 'System'}) at{' '}
                  {viewDetailsTarget.revokedAt ? new Date(viewDetailsTarget.revokedAt).toLocaleString() : 'N/A'}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#DCE3EC]">
              <Button variant="outline" size="sm" onClick={() => setViewDetailsTarget(null)}>
                Close Dossier
              </Button>

              {viewDetailsTarget.status === 'PENDING' && canReview && !(
                user &&
                ((user.id && viewDetailsTarget.userId === user.id) ||
                  (user.email && viewDetailsTarget.userEmail === user.email))
              ) && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-rose-600 border-rose-200 hover:bg-rose-50"
                    onClick={() => {
                      const target = viewDetailsTarget;
                      setViewDetailsTarget(null);
                      setRejectTarget(target);
                      setRejectReason('');
                    }}
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>Reject</span>
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const target = viewDetailsTarget;
                      setViewDetailsTarget(null);
                      setApproveTarget(target);
                      setApproveDuration(target.durationHours);
                    }}
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>Approve</span>
                  </Button>
                </div>
              )}

              {viewDetailsTarget.status === 'ACTIVE' && canRevoke && !computeTimeRemaining(viewDetailsTarget.expiresAt).isExpired && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-rose-600 border-rose-200 hover:bg-rose-50"
                  onClick={() => {
                    const target = viewDetailsTarget;
                    setViewDetailsTarget(null);
                    setRevokeTarget(target);
                    setRevokeConfirmed(false);
                    setRevokeReason('Task completed ahead of schedule');
                  }}
                >
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Revoke</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

// Simple internal icon helper for the alert


export default TemporaryRolesPage;
