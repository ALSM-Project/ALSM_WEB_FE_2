import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Globe, Mail, Edit3, Cpu, CheckCircle2, Users, Receipt, BarChart3, Eye, AlertCircle, RefreshCw, FolderGit2, Trash2
} from 'lucide-react';
import { adminApi, OrganizationDto } from '../api/admin.api';
import { Button, Input, Modal, NumericInput, type NumericDraft } from '@/shared/ui';
import { SUPPORT_VIEW_UNAVAILABLE_MESSAGE } from '../context/SupportViewContext';
import { formatVnd } from '@/shared/utils/currency';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useBreadcrumbEntity } from '@/hooks/useBreadcrumb';

export const OrganizationDetailPage: React.FC = () => {
  const { orgId } = useParams<{ orgId: string }>();
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const canImpersonate = Boolean(user) && hasPermission('organizations.impersonate');
  const canManageOrganizations = Boolean(user) && hasPermission('organizations.manage');
  const canCreateDemoProjects = Boolean(user) && hasPermission('projects.demo.create');

  const [org, setOrg] = useState<OrganizationDto | null>(null);
  useBreadcrumbEntity(org?.name, orgId);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit Engagement Modal State
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'TRIAL' | 'SUSPENDED'>('ACTIVE');
  const [editEngagement, setEditEngagement] = useState('ENTERPRISE_T1');
  const [editTrialExpiresAt, setEditTrialExpiresAt] = useState('');
  const [engagementError, setEngagementError] = useState<string | null>(null);

  // Trial Limits (Section 3.13.4)
  const [trialScreens, setTrialScreens] = useState<NumericDraft>(15);
  const [trialPrograms, setTrialPrograms] = useState<NumericDraft>(8);
  const [trialStorageGb, setTrialStorageGb] = useState<NumericDraft>(5);

  // Post-Upgrade Usage Limits (Section 3.13.4)
  const [maxProjects, setMaxProjects] = useState<NumericDraft>(10);
  const [maxConversions, setMaxConversions] = useState<NumericDraft>(100);
  const [maxStorageGb, setMaxStorageGb] = useState<NumericDraft>(50);
  const [aiEnabled, setAiEnabled] = useState<boolean>(false);
  const [aiSuggestedFixEnabled, setAiSuggestedFixEnabled] = useState<boolean>(false);
  const [aiPrivacyPolicy, setAiPrivacyPolicy] = useState<'RULE_BASED_ONLY' | 'EXTERNAL_AI_ALLOWED'>(
    'RULE_BASED_ONLY'
  );

  // Demo Project Modal
  const [showDemoModal, setShowDemoModal] = useState<boolean>(false);
  const [demoProjectName, setDemoProjectName] = useState('BMS Oracle Forms Modernization Demo');
  const [sourcePlatform, setSourcePlatform] = useState('Oracle Forms 11g');
  const [targetPlatform, setTargetPlatform] = useState('React + NestJS');

  // Delete Organisation State
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleDeleteConfirm = async () => {
    if (!org) return;
    try {
      setIsDeleting(true);
      setDeleteError(null);
      await adminApi.deleteOrganization(org.id);
      navigate('/admin/organizations');
    } catch (err: any) {
      console.error('Failed to delete organisation:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to delete organisation.';
      setDeleteError(Array.isArray(msg) ? msg.join(' ') : msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const hydrateEngagementForm = (organization: OrganizationDto) => {
    setEditStatus(organization.status);
    setEditEngagement(organization.engagementType || 'ENTERPRISE_T1');
    setEditTrialExpiresAt(organization.trialExpiresAt?.slice(0, 10) || '');
    setMaxProjects(organization.limits?.maxProjects ?? 10);
    setMaxConversions(organization.limits?.maxConversionsPerMonth ?? 100);
    setMaxStorageGb(organization.limits?.maxStorageGb ?? 50);
    setAiEnabled(organization.limits?.aiValidationEnabled === true);
    setAiSuggestedFixEnabled(organization.limits?.aiSuggestedFixEnabled === true);
    setAiPrivacyPolicy(
      organization.aiPrivacyPolicy === 'EXTERNAL_AI_ALLOWED'
        ? 'EXTERNAL_AI_ALLOWED'
        : 'RULE_BASED_ONLY'
    );
    setTrialScreens(organization.limits?.trialScreens ?? organization.limits?.maxScreens ?? 15);
    setTrialPrograms(organization.limits?.trialPrograms ?? organization.limits?.maxPrograms ?? 8);
    setTrialStorageGb(organization.limits?.trialStorageGb ?? 5);
  };

  const fetchOrg = async () => {
    if (!orgId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const merged = await adminApi.getOrganizationById(orgId);
      setOrg(merged);
      hydrateEngagementForm(merged);
    } catch {
      setOrg(null);
      setErrorMsg('Unable to load organisation details. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrg();
  }, [orgId]);

  const handleUpdateEngagement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org || !canManageOrganizations || submitting) return;
    if (editEngagement.trim().length === 0) {
      setEngagementError('Select an engagement type.');
      return;
    }
    if ([trialScreens, trialPrograms, maxProjects, maxConversions].some((value) =>
      typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 1_000_000,
    ) || [trialStorageGb, maxStorageGb].some((value) =>
      typeof value !== 'number' || !Number.isFinite(value) || value < 0.1 || value > 1_000_000,
    )) {
      setEngagementError('Enter positive limits within the supported range.');
      return;
    }
    try {
      setSubmitting(true);
      setEngagementError(null);

      const effectiveValidation = aiPrivacyPolicy === 'EXTERNAL_AI_ALLOWED' && aiEnabled;
      const effectiveSuggestedFix = effectiveValidation && aiSuggestedFixEnabled;
      const updatedLimits = {
        maxProjects: maxProjects as number,
        maxConversionsPerMonth: maxConversions as number,
        maxStorageGb: maxStorageGb as number,
        aiValidationEnabled: effectiveValidation,
        aiSuggestedFixEnabled: effectiveSuggestedFix,
        trialScreens: trialScreens as number,
        trialPrograms: trialPrograms as number,
        trialStorageGb: trialStorageGb as number,
      };

      const updated = await adminApi.updateEngagement(org.id, {
        status: editStatus,
        engagementType: editEngagement.trim(),
        aiPrivacyPolicy,
        ...(editTrialExpiresAt ? { trialExpiresAt: new Date(`${editTrialExpiresAt}T00:00:00.000Z`).toISOString() } : {}),
        limits: updatedLimits,
      });

      setOrg(updated);
      hydrateEngagementForm(updated);
      setShowEditModal(false);
      setSuccessMsg('Engagement settings were saved successfully.');
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      const message = status === 400
        ? 'Some engagement values are invalid. Review the fields and try again.'
        : status === 403
          ? 'You do not have permission to update this organisation.'
          : status === 404
            ? 'This organisation no longer exists. Reload the page.'
            : status === 409
              ? 'The organisation changed while you were editing. Reload it and try again.'
              : status === 503
                ? 'The update could not be confirmed. Reload the organisation before retrying.'
                : 'Unable to save engagement settings. Please try again.';
      setEngagementError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const openEngagementEditor = () => {
    if (!org || !canManageOrganizations) return;
    hydrateEngagementForm(org);
    setEngagementError(null);
    setShowEditModal(true);
  };

  const handleCreateDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      await adminApi.createDemoProject({
        name: demoProjectName,
        organizationId: org.id,
        sourcePlatform,
        targetPlatform,
      });
      setShowDemoModal(false);
      setSuccessMsg(`Pre-configured demo project "${demoProjectName}" created with sample screens!`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create demo project');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-[#8491A3]">
        <div className="w-8 h-8 border-2 border-[#244A70] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        Loading organisation details...
      </div>
    );
  }

  if (!org) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-[#DCE3EC] max-w-md mx-auto mt-12 shadow-xs">
        <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-[#17263A]">Organisation Unavailable</h2>
        <p role="alert" className="text-xs text-[#8491A3] mt-1">{errorMsg || 'The requested organisation is unavailable.'}</p>
        <div className="flex items-center justify-center gap-3 mt-5">
          <Button variant="outline" size="sm" onClick={() => fetchOrg()} className="cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5 mr-1" />
            Try Again
          </Button>
          <Button variant="primary" size="sm" onClick={() => navigate('/admin/organizations')} className="cursor-pointer">
            Back to Directory
          </Button>
        </div>
      </div>
    );
  }

  const usageStats = {
    totalScreensConverted: org.usageStats?.totalScreensConverted,
    activeProjects: org.usageStats?.activeProjects,
    storageUsedGb: org.usageStats?.storageUsedGb,
    conversionsThisMonth: org.usageStats?.conversionsThisMonth,
  };

  const billingHistory = org.billingHistory || [];
  const members = org.members || [];

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div className="flex items-center gap-3">

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#17263A]">{org.name}</h1>
      
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {org.type || 'ENTERPRISE'}
              </span>
            </div>
            <p className="text-xs text-[#8491A3] mt-1 font-mono">Tenant ID: {org.id}</p>
          </div>
        </div>

        {/* Visible Admin Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {canImpersonate && (
            <Button
              variant="outline"
              size="sm"
              disabled
              aria-describedby="support-view-unavailable"
              title={SUPPORT_VIEW_UNAVAILABLE_MESSAGE}
              className="text-xs border-[#DCE3EC] text-[#17263A]"
            >
              <Eye className="w-3.5 h-3.5 text-[#244A70] shrink-0" />
              <span>Support View</span>
            </Button>
          )}

          {canCreateDemoProjects && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDemoModal(true)}
              className="text-xs border-[#DCE3EC] text-[#17263A] hover:bg-[#F8FAFC]"
            >
              <Cpu className="w-3.5 h-3.5 mr-1 text-[#244A70]" />
              Create Demo Project
            </Button>
          )}

          {canManageOrganizations && (
            <>
              <Button
                variant="primary"
                size="sm"
                onClick={openEngagementEditor}
                className="text-xs bg-primary hover:bg-primary-hover text-white"
              >
                <Edit3 className="w-3.5 h-3.5 mr-1" />
                Edit Engagement
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={org.domain === 'alsm.internal' || org.name.toLowerCase().includes('internal operations')}
                onClick={() => {
                  setDeleteError(null);
                  setShowDeleteModal(true);
                }}
                className={`text-xs ${
                  org.domain === 'alsm.internal' || org.name.toLowerCase().includes('internal operations')
                    ? 'border-slate-100 text-slate-300 opacity-50 cursor-not-allowed'
                    : 'border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300'
                }`}
                title={
                  org.domain === 'alsm.internal' || org.name.toLowerCase().includes('internal operations')
                    ? 'Internal ALSM operations organisation cannot be deleted'
                    : 'Delete this organisation'
                }
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 font-bold">&times;</button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 font-bold">&times;</button>
        </div>
      )}

      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Profile & Domain */}
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-5 shadow-xs">
          <span className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider">
            Organisation Profile
          </span>
          <div className="mt-3.5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-[#17263A]">
              <Globe className="w-4 h-4 text-[#244A70]" />
              <span className="font-semibold">{org.domain || 'No custom domain'}</span>
            </div>
            <div className="flex items-center gap-2 text-[#8491A3]">
              <Mail className="w-4 h-4 text-[#8491A3]" />
              <span>{org.contactEmail || 'No contact email'}</span>
            </div>
            <div className="flex items-center gap-2 text-[#17263A]">
              <Users className="w-4 h-4 text-[#8491A3]" />
              <span>{org.memberCount || members.length} registered members</span>
            </div>
            <div className="text-[11px] text-[#8491A3] pt-2 border-t border-[#DCE3EC]">
              Provisioned: {new Date(org.createdAt).toLocaleDateString()}
            </div>
          </div>
        </div>

        {/* Contract & SLA */}
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-5 shadow-xs">
          <span className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider">
            Engagement & Commercial Plan
          </span>
          <div className="mt-3.5 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#8491A3]">Current Plan:</span>
              <span className="font-semibold text-[#17263A]">{org.engagementType || 'STANDARD'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8491A3]">Tenant Classification:</span>
              <span className="font-semibold text-indigo-700">{org.type || 'ENTERPRISE'}</span>
            </div>
            {org.trialExpiresAt && (
              <div className="flex justify-between text-amber-700 font-semibold">
                <span className="text-amber-600 font-normal">Trial Expiry:</span>
                <span>{new Date(org.trialExpiresAt).toLocaleDateString()}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#DCE3EC]">
              <span className="text-[#8491A3]">AI Engine Modernizer:</span>
              <span className="font-semibold text-emerald-700">
                {org.limits?.aiValidationEnabled ? 'Active (Cobol & Forms)' : 'Disabled'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8491A3]">AI Processing Policy:</span>
              <span className="font-semibold text-[#17263A]">
                {org.aiPrivacyPolicy === 'EXTERNAL_AI_ALLOWED'
                  ? 'EXTERNAL_AI_ALLOWED'
                  : 'RULE_BASED_ONLY'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8491A3]">AI Suggested Fix:</span>
              <span className="font-semibold text-[#17263A]">
                {org.limits?.aiSuggestedFixEnabled ? 'Enabled (Gated)' : 'Disabled'}
              </span>
            </div>
            {org.aiPolicyUpdatedAt && (
              <div className="flex justify-between text-[11px] text-[#8491A3]">
                <span>Policy Updated:</span>
                <span>{new Date(org.aiPolicyUpdatedAt).toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {/* Configured Limits Summary */}
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-5 shadow-xs">
          <span className="text-[11px] font-bold text-[#8491A3] uppercase tracking-wider">
            Configured Limits Summary
          </span>
          <div className="mt-3.5 space-y-2 text-xs">
            <div className="p-2 rounded-lg bg-amber-50/60 border border-amber-200">
              <span className="text-[10px] uppercase font-bold text-amber-800 block">Trial Sandbox Limits</span>
              <div className="text-[11px] text-amber-950 mt-0.5 font-medium">
                {org.limits?.trialScreens ?? 15} screens · {org.limits?.trialPrograms ?? 8} progs · {org.limits?.trialStorageGb ?? 5} GB
              </div>
            </div>
            <div className="p-2 rounded-lg bg-blue-50/60 border border-blue-200">
              <span className="text-[10px] uppercase font-bold text-[#244A70] block">Post-Upgrade Production Quotas</span>
              <div className="text-[11px] text-[#17263A] mt-0.5 font-medium">
                {org.limits?.maxProjects ?? '—'} projects · {org.limits?.maxConversionsPerMonth ?? '—'} conv/mo · {org.limits?.maxStorageGb != null ? `${org.limits.maxStorageGb} GB` : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Usage Statistics Section (Requirement A) */}
      <div className="bg-white rounded-2xl border border-[#DCE3EC] p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EC]">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#244A70]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#17263A]">
              Resource & Platform Usage Statistics
            </h3>
          </div>
          <span className="text-[11px] text-[#8491A3]">Reported usage</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE3EC]">
            <span className="text-[10px] uppercase font-bold text-[#8491A3]">Total Screens Converted</span>
            <div className="text-2xl font-bold text-[#17263A] mt-1">{usageStats.totalScreensConverted ?? '—'}</div>
            <p className="text-[11px] text-emerald-700 mt-1">Across all modernizations</p>
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE3EC]">
            <span className="text-[10px] uppercase font-bold text-[#8491A3]">Active Projects</span>
            <div className="text-2xl font-bold text-[#17263A] mt-1">
              {usageStats.activeProjects ?? '—'} <span className="text-xs font-normal text-[#8491A3]">/ {org.limits?.maxProjects ?? 10}</span>
            </div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div
                className="bg-[#244A70] h-full rounded-full"
                style={{ width: `${usageStats.activeProjects != null && org.limits?.maxProjects ? Math.min(100, (usageStats.activeProjects / org.limits.maxProjects) * 100) : 0}%` }}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE3EC]">
            <span className="text-[10px] uppercase font-bold text-[#8491A3]">Conversions This Month</span>
            <div className="text-2xl font-bold text-[#17263A] mt-1">
              {usageStats.conversionsThisMonth ?? '—'} <span className="text-xs font-normal text-[#8491A3]">/ {org.limits?.maxConversionsPerMonth ?? 100}</span>
            </div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div
                className="bg-emerald-600 h-full rounded-full"
                style={{ width: `${usageStats.conversionsThisMonth != null && org.limits?.maxConversionsPerMonth ? Math.min(100, (usageStats.conversionsThisMonth / org.limits.maxConversionsPerMonth) * 100) : 0}%` }}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE3EC]">
            <span className="text-[10px] uppercase font-bold text-[#8491A3]">Storage Consumed</span>
            <div className="text-2xl font-bold text-[#17263A] mt-1">
              {usageStats.storageUsedGb != null ? `${usageStats.storageUsedGb} GB` : '—'} <span className="text-xs font-normal text-[#8491A3]">/ {org.limits?.maxStorageGb ?? 50} GB</span>
            </div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div
                className="bg-purple-600 h-full rounded-full"
                style={{ width: `${usageStats.storageUsedGb != null && org.limits?.maxStorageGb ? Math.min(100, (usageStats.storageUsedGb / org.limits.maxStorageGb) * 100) : 0}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Billing History & Members (Requirement A) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Billing History */}
        <div className="bg-white rounded-2xl border border-[#DCE3EC] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#DCE3EC] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#244A70]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#17263A]">
                Commercial Billing & Invoices
              </h3>
            </div>
            <span className="text-[11px] text-[#8491A3] font-mono">{billingHistory.length} recorded</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[10px] font-bold text-[#8491A3] uppercase">
                <tr>
                  <th className="py-2.5 px-3">Invoice</th>
                  <th className="py-2.5 px-3">Plan / Item</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Payment Method</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC]">
                {billingHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#8491A3]">
                      No billing records recorded for this organisation.
                    </td>
                  </tr>
                ) : (
                  billingHistory.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-3 font-mono font-semibold text-[#17263A]">
                        {inv.invoiceNumber}
                        <div className="text-[10px] text-[#8491A3] font-normal">{inv.date}</div>
                      </td>
                      <td className="py-3 px-3 text-[#17263A]">{inv.plan}</td>
                      <td className="py-3 px-3 font-bold text-emerald-700">
                        {formatVnd(inv.amount)}
                      </td>
                      <td className="py-3 px-3 text-[#8491A3]">{inv.paymentMethod}</td>
                      <td className="py-3 px-3 text-right">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Organisation Members */}
        <div className="bg-white rounded-2xl border border-[#DCE3EC] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#DCE3EC] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#244A70]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#17263A]">
                Organisation Members
              </h3>
            </div>
            <span className="text-[11px] text-[#8491A3] font-mono">{members.length} members</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[10px] font-bold text-[#8491A3] uppercase">
                <tr>
                  <th className="py-2.5 px-3">Member</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Joined Date</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC]">
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#8491A3]">
                      No active members found.
                    </td>
                  </tr>
                ) : (
                  members.map((m) => (
                    <tr key={m.userId} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#17263A]">{m.fullName || m.email.split('@')[0]}</div>
                        <div className="text-[10px] text-[#8491A3]">{m.email}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-[#244A70]">
                          {m.role}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#8491A3]">
                        {m.joinedDate || '2026-08-01'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          m.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {m.status || 'ACTIVE'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modernization Projects (Associated Projects) */}
      {org.projects && org.projects.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#DCE3EC] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#DCE3EC] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-[#244A70]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#17263A]">
                Modernization Projects
              </h3>
            </div>
            <span className="text-[11px] text-[#8491A3] font-mono">{org.projects.length} projects</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#DCE3EC] text-[10px] font-bold text-[#8491A3] uppercase">
                <tr>
                  <th className="py-2.5 px-3">Project Name</th>
                  <th className="py-2.5 px-3">Conversion Type</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Created</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC]">
                {org.projects.map((proj) => (
                  <tr key={proj.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-3 font-semibold text-[#17263A]">
                      {proj.name}
                    </td>
                    <td className="py-3 px-3 text-[#8491A3]">
                      {proj.conversionType}
                    </td>
                    <td className="py-3 px-3">
                      {proj.isDemo ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          Demo
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-[#244A70] border border-blue-200">
                          Production
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[#8491A3]">
                      {new Date(proj.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {proj.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Engagement Modal (Requirement D) */}
      <Modal
        isOpen={showEditModal}
        onClose={() => { if (!submitting) setShowEditModal(false); }}
        title="Edit Organisation Engagement & Limits"
      >
        <form noValidate onSubmit={handleUpdateEngagement} className="space-y-4 text-xs">
          {engagementError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-700">{engagementError}</p>}
          <p className="text-xs text-[#8491A3]">
            Configure commercial engagement tier, Trial sandbox constraints, and post-upgrade production usage limits.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="engagement-status" className="block text-xs font-semibold text-[#17263A] mb-1">Status</label>
              <NativeSelect
                id="engagement-status"
                wrapperClassName="block w-full"
                className="text-xs p-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
                value={editStatus}
                disabled={submitting}
                onChange={(e) => setEditStatus(e.target.value as 'ACTIVE' | 'TRIAL' | 'SUSPENDED')}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="TRIAL">TRIAL</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </NativeSelect>
            </div>
            <div>
              <label htmlFor="engagement-type" className="block text-xs font-semibold text-[#17263A] mb-1">Engagement Type</label>
              <NativeSelect
                id="engagement-type"
                wrapperClassName="block w-full"
                className="text-xs p-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
                value={editEngagement}
                onChange={(e) => setEditEngagement(e.target.value)}
                disabled={submitting}
              >
                <option value="ENTERPRISE_T1">ENTERPRISE_T1 (Tier 1 Premium)</option>
                <option value="ENTERPRISE_T2">ENTERPRISE_T2 (Tier 2 Standard)</option>
                <option value="MANAGED_PARTNER">MANAGED_PARTNER</option>
                <option value="STANDARD">STANDARD (Platform-Based Modernization)</option>
                <option value="Trial">Trial</option>
                <option value="Enterprise Pilot">Enterprise Pilot</option>
                <option value="Enterprise Production">Enterprise Production</option>
              </NativeSelect>
            </div>
          </div>

          <div>
            <label htmlFor="engagement-trial-expiry" className="block text-xs font-semibold text-[#17263A] mb-1">Trial Expiry Date</label>
            <Input
              id="engagement-trial-expiry"
              type="date"
              value={editTrialExpiresAt}
              onChange={(e) => setEditTrialExpiresAt(e.target.value)}
              disabled={submitting}
              className="text-xs bg-white"
            />
          </div>

          {/* Section 1: Trial Limits Group (Clearly Distinguished) */}
          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-600" />
              <h4 className="text-[11px] font-bold text-amber-900 uppercase tracking-wider">
                1. Trial Limits (Pre-Upgrade Sandbox Caps)
              </h4>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="trial-screens-limit" className="block text-[11px] font-medium text-amber-900 mb-1">Trial Screen Limit</label>
                <NumericInput
                  id="trial-screens-limit"
                  integer
                  min={1}
                  max={1_000_000}
                  required
                  validateOnBlur
                  value={trialScreens}
                  onValueChange={setTrialScreens}
                  disabled={submitting}
                  className="text-xs bg-white"
                />
              </div>
              <div>
                <label htmlFor="trial-programs-limit" className="block text-[11px] font-medium text-amber-900 mb-1">Trial Program Limit</label>
                <NumericInput
                  id="trial-programs-limit"
                  integer
                  min={1}
                  max={1_000_000}
                  required
                  validateOnBlur
                  value={trialPrograms}
                  onValueChange={setTrialPrograms}
                  disabled={submitting}
                  className="text-xs bg-white"
                />
              </div>
              <div>
                <label htmlFor="trial-storage-limit" className="block text-[11px] font-medium text-amber-900 mb-1">Trial Storage (GB)</label>
                <NumericInput
                  id="trial-storage-limit"
                  allowDecimal
                  min={0.1}
                  max={1_000_000}
                  required
                  validateOnBlur
                  value={trialStorageGb}
                  onValueChange={setTrialStorageGb}
                  disabled={submitting}
                  className="text-xs bg-white"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Post-Upgrade Usage Limits Group (Clearly Distinguished) */}
          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#244A70]" />
              <h4 className="text-[11px] font-bold text-[#244A70] uppercase tracking-wider">
                2. Post-Upgrade Production Usage Limits
              </h4>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="projects-limit" className="block text-[11px] font-medium text-[#17263A] mb-1">Max Projects</label>
                <NumericInput
                  id="projects-limit"
                  integer
                  min={1}
                  max={1_000_000}
                  required
                  validateOnBlur
                  value={maxProjects}
                  onValueChange={setMaxProjects}
                  disabled={submitting}
                  className="text-xs bg-white"
                />
              </div>
              <div>
                <label htmlFor="conversions-limit" className="block text-[11px] font-medium text-[#17263A] mb-1">Max Conv/Month</label>
                <NumericInput
                  id="conversions-limit"
                  integer
                  min={1}
                  max={1_000_000}
                  required
                  validateOnBlur
                  value={maxConversions}
                  onValueChange={setMaxConversions}
                  disabled={submitting}
                  className="text-xs bg-white"
                />
              </div>
              <div>
                <label htmlFor="storage-quota-limit" className="block text-[11px] font-medium text-[#17263A] mb-1">Storage Quota (GB)</label>
                <NumericInput
                  id="storage-quota-limit"
                  allowDecimal
                  min={0.1}
                  max={1_000_000}
                  required
                  validateOnBlur
                  value={maxStorageGb}
                  onValueChange={setMaxStorageGb}
                  disabled={submitting}
                  className="text-xs bg-white"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-blue-200/70">
              <div>
                <label htmlFor="aiPrivacyPolicy" className="block text-[11px] font-semibold text-[#17263A] mb-1">
                  AI Processing Policy
                </label>
                <NativeSelect
                  id="aiPrivacyPolicy"
                  value={aiPrivacyPolicy}
                  onChange={(e) => {
                    const next = e.target.value as 'RULE_BASED_ONLY' | 'EXTERNAL_AI_ALLOWED';
                    setAiPrivacyPolicy(next);
                    if (next === 'RULE_BASED_ONLY') {
                      setAiEnabled(false);
                      setAiSuggestedFixEnabled(false);
                    }
                  }}
                  disabled={submitting}
                  wrapperClassName="block w-full"
                  className="text-xs p-2 rounded-xl border border-[#DCE3EC] bg-white text-[#17263A] focus:ring-2 focus:ring-focus outline-none"
                >
                  <option value="RULE_BASED_ONLY">RULE_BASED_ONLY (Zero external AI transmission)</option>
                  <option value="EXTERNAL_AI_ALLOWED">EXTERNAL_AI_ALLOWED (Sanitized & policy-gated)</option>
                </NativeSelect>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="aiCheck"
                  checked={aiPrivacyPolicy === 'EXTERNAL_AI_ALLOWED' && aiEnabled}
                  onChange={(e) => setAiEnabled(e.target.checked)}
                  disabled={submitting || aiPrivacyPolicy === 'RULE_BASED_ONLY'}
                  className="rounded text-[#244A70] focus:ring-focus"
                />
                <label htmlFor="aiCheck" className="text-xs font-semibold text-[#17263A] cursor-pointer">
                  Enable External AI Validation (COBOL & BMS/DSPF Semantic Review)
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="aiSuggestedFixCheck"
                  checked={aiPrivacyPolicy === 'EXTERNAL_AI_ALLOWED' && aiEnabled && aiSuggestedFixEnabled}
                  onChange={(e) => setAiSuggestedFixEnabled(e.target.checked)}
                  disabled={submitting || aiPrivacyPolicy === 'RULE_BASED_ONLY' || !aiEnabled}
                  className="rounded text-[#244A70] focus:ring-focus"
                />
                <label htmlFor="aiSuggestedFixCheck" className="text-xs font-semibold text-[#17263A] cursor-pointer">
                  Enable Human-Approved AI Suggested Fix (Diff Preview + Build Gate)
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowEditModal(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={submitting}
              className="bg-primary hover:bg-primary-hover text-white"
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
              {submitting ? 'Saving...' : 'Save Engagement Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Demo Project Modal */}
      <Modal isOpen={showDemoModal} onClose={() => setShowDemoModal(false)} title="Create Pre-Configured Demo Project">
        <form noValidate onSubmit={handleCreateDemo} className="space-y-4 text-xs">
          <p className="text-xs text-[#8491A3]">
            Initializes an enterprise demonstration project populated with standard BMS Oracle Forms screens and ready-to-test conversions.
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#17263A] mb-1">Project Name *</label>
            <Input
              required
              value={demoProjectName}
              onChange={(e) => setDemoProjectName(e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17263A] mb-1">Source Platform</label>
              <Input
                value={sourcePlatform}
                onChange={(e) => setSourcePlatform(e.target.value)}
                className="text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17263A] mb-1">Target Platform</label>
              <Input
                value={targetPlatform}
                onChange={(e) => setTargetPlatform(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3EC]">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowDemoModal(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={submitting}
              className="bg-primary hover:bg-primary-hover text-white"
            >
              {submitting ? 'Creating...' : 'Create Demo Project'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => {
          if (!isDeleting) {
            setShowDeleteModal(false);
            setDeleteError(null);
          }
        }}
        title="Delete Organisation"
      >
        {org && (
          <div className="space-y-4">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-rose-900">Are you sure you want to delete this organisation?</p>
                <p className="mt-1 text-rose-700">
                  This action will permanently delete the organisation tenant and archive any associated projects. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Organisation Name:</span>
                <span className="font-semibold text-slate-800">{org.name}</span>
              </div>
              {org.domain && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Domain:</span>
                  <span className="font-mono text-slate-700">{org.domain}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Engagement Type:</span>
                <span className="font-medium text-slate-700">{org.engagementType || 'Trial'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Active Projects:</span>
                <span className="font-medium text-slate-700">{org.projectCount ?? 0} projects</span>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteError(null);
                }}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete Organisation</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default OrganizationDetailPage;
