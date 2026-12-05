import type { NotificationCategory, UserNotification } from '../api/notifications.api';

export interface CategoryDisplayMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
}

export const NOTIFICATION_CATEGORY_META: Record<NotificationCategory, CategoryDisplayMeta> = {
  ORGANIZATION: {
    label: 'Organization',
    shortLabel: 'Org',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  TEAM_MANAGEMENT: {
    label: 'Team Management',
    shortLabel: 'Team',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  PROJECT: {
    label: 'Project',
    shortLabel: 'Project',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  MODERNIZATION: {
    label: 'Modernization',
    shortLabel: 'Modernization',
    badgeClass: 'bg-blue-50 text-[#244A70] border-blue-200',
  },
  DOWNLOAD: {
    label: 'Download',
    shortLabel: 'Downloads',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  CONTRACT_BILLING: {
    label: 'Contract & Billing',
    shortLabel: 'Billing',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  SYSTEM: {
    label: 'System',
    shortLabel: 'System',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export function formatRelativeTime(dateInput: string): string {
  const timeMs = new Date(dateInput).getTime();
  if (Number.isNaN(timeMs)) return dateInput;

  const diffSec = Math.max(0, Math.floor((Date.now() - timeMs) / 1000));
  if (diffSec < 45) return 'Just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return '1 minute ago';
  if (diffMin < 60) return `${diffMin} minutes ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours === 1) return '1 hour ago';
  if (diffHours < 24) return `${diffHours} hours ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;

  return new Date(timeMs).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface Fe2NotificationNavContext {
  hasPermission: (permission: string) => boolean;
  isPlatformAdmin?: boolean;
}

export function resolveFe2NotificationTarget(
  item: UserNotification,
  ctx: Fe2NotificationNavContext,
): { allowed: boolean; targetPath: string | null; reason?: string } {
  const canAccess = (perm: string) => Boolean(ctx.isPlatformAdmin || ctx.hasPermission(perm));
  const rawUrl = (item.actionUrl || item.link || '').trim();
  const resType = (item.resourceType || '').toUpperCase();
  const typeUpper = (item.type || '').toUpperCase();
  const meta = item.metadata || {};
  const projectId =
    typeof meta.projectId === 'string' && meta.projectId ? meta.projectId : undefined;

  if (typeUpper.includes('TEMPORARY_ROLE')) {
    if (!canAccess('roles.temporary.view') && !canAccess('roles.temporary.request')) {
      return { allowed: false, targetPath: null, reason: 'Missing permission to access Temporary Roles.' };
    }
    return { allowed: true, targetPath: '/admin/temporary-roles' };
  }

  if (typeUpper.includes('OFFBOARDING')) {
    if (!canAccess('users.offboard') && !canAccess('users.manage')) {
      return { allowed: false, targetPath: null, reason: 'Missing permission to view offboarding requests.' };
    }
    return { allowed: true, targetPath: '/admin/users' };
  }

  if (resType === 'CONTRACT' || rawUrl.includes('/contracts')) {
    if (!canAccess('sales.leads.view') && !canAccess('contracts.view') && !canAccess('sales.contracts.view')) {
      return { allowed: false, targetPath: null, reason: 'Missing permission to view Sales Contracts.' };
    }
    if (item.resourceId) {
      return { allowed: true, targetPath: `/sales/contracts/${item.resourceId}` };
    }
    return { allowed: true, targetPath: '/sales/contracts' };
  }

  if (resType === 'INVOICE' || rawUrl.startsWith('/billing/invoices')) {
    if (!canAccess('billing.invoices.view')) {
      return { allowed: false, targetPath: null, reason: 'Missing permission to view Invoices.' };
    }
    return { allowed: true, targetPath: '/billing/invoices' };
  }

  if (resType === 'DELIVERABLE' || item.category === 'DOWNLOAD') {
    if (projectId) {
      return { allowed: true, targetPath: `/partners/projects/${projectId}/workspace` };
    }
    return { allowed: true, targetPath: '/partners/projects' };
  }

  if (resType === 'TEAM') {
    if (!canAccess('teams.manage') && !canAccess('users.manage')) {
      return { allowed: false, targetPath: null, reason: 'Missing permission to access Teams.' };
    }
    return { allowed: true, targetPath: '/organisations/teams' };
  }

  if (resType === 'PROJECT' || item.category === 'PROJECT') {
    const targetProject = item.resourceId || projectId;
    if (rawUrl.startsWith('/team-lead/')) {
      return { allowed: true, targetPath: '/team-lead/projects' };
    }
    if (targetProject) {
      return { allowed: true, targetPath: `/partners/projects/${targetProject}/workspace` };
    }
    return { allowed: true, targetPath: '/partners/projects' };
  }

  if (resType === 'CONVERSION_JOB' || resType === 'VALIDATION_RUN' || item.category === 'MODERNIZATION') {
    if (!canAccess('conversions.queue.view') && !canAccess('quality-review.manage')) {
      return { allowed: true, targetPath: projectId ? `/partners/projects/${projectId}/workspace` : null };
    }
    return { allowed: true, targetPath: '/queue' };
  }

  if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    return { allowed: true, targetPath: null };
  }

  // Avoid redirecting FE2 staff to FE3-only customer routes
  if (
    rawUrl === '/downloads' ||
    rawUrl === '/settings/organization' ||
    rawUrl === '/settings/team' ||
    rawUrl === '/organisation/projects' ||
    rawUrl.startsWith('/managed-projects') ||
    rawUrl.startsWith('/conversion-requests')
  ) {
    return { allowed: true, targetPath: null };
  }

  return { allowed: true, targetPath: rawUrl };
}
