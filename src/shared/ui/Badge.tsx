import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'neutral' | 'ai' | 'success' | 'warning' | 'danger' | 'info';
  title?: string;
  className?: string;
}

export function formatBadgeLabel(raw: string): string {
  const upper = raw.trim().toUpperCase();
  const map: Record<string, string> = {
    'PLATFORM-BASED': 'Platform-Based',
    PLATFORM_BASED: 'Platform-Based',
    CUSTOMER_SELF_SERVICE: 'Self-Service',
    'SELF-SERVICE': 'Self-Service',
    ALSM_MANAGED: 'Managed Services',
    MANAGED_SERVICES: 'Managed Services',
    ENTERPRISE: 'Enterprise',
    STANDARD: 'Standard',
    PARTNER: 'Partner',
    ACTIVE: 'Active',
    TRIAL: 'Trial',
    SUSPENDED: 'Suspended',
    INACTIVE: 'Inactive',
    PENDING: 'Pending',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
    COMPLETED: 'Completed',
    PROCESSING: 'Processing',
    IN_PROGRESS: 'In Progress',
    SUBMITTED: 'Submitted',
    AWAITING_CUSTOMER_REVIEW: 'Awaiting Review',
    PENDING_REVIEW: 'Pending Review',
    PENDING_APPROVAL: 'Pending Approval',
    READY_FOR_REVIEW: 'Ready for Review',
    READY_FOR_ASSIGNMENT: 'Ready for Assignment',
    NEEDS_INFO: 'Needs Info',
    CANCELLED: 'Cancelled',
    EXPIRED: 'Expired',
    NEW_REQUEST: 'New Request',
    PENDING_SCHEDULING: 'Pending Scheduling',
    CONFIRMED: 'Confirmed',
    SCHEDULED: 'Scheduled',
    NOT_STARTED: 'Not Started',
    FAILED: 'Failed',
    DEAD_LETTER: 'Dead Letter',
    REVIEW_REQUIRED: 'Review Required',
    UNASSIGNED: 'Unassigned',
  };
  if (map[upper]) return map[upper];
  return raw
    .trim()
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'primary', title, className = '' }) => {
  const styles = {
    primary: 'bg-brand-subtle text-link border-brand-border',
    secondary: 'bg-brand-surface text-text-primary border-brand-border',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    ai: 'bg-purple-50 text-purple-800 border-purple-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-rose-50 text-rose-800 border-rose-200',
    info: 'bg-info-subtle text-info border-info-border',
  };

  return (
    <span
      title={title}
      className={`inline-flex items-center justify-center shrink-0 w-max h-6 gap-1 px-2.5 rounded-md text-xs font-semibold border leading-none whitespace-nowrap ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string; className?: string }> = ({ status, className = '' }) => {
  let variant: BadgeProps['variant'] = 'neutral';
  const upper = status.trim().toUpperCase();
  const lower = status.toLowerCase();

  if (['COMPLETED', 'PASSED', 'ACTIVE', 'APPROVED', 'CONFIRMED', 'SCHEDULED', 'SUCCESS', 'CONVERTED'].includes(upper) || ['completed', 'passed', 'active', 'success', 'converted', 'approved'].some((s) => lower.includes(s))) {
    variant = 'success';
  } else if (['IN_PROGRESS', 'PROCESSING', 'QUEUED', 'CONVERTING', 'ANALYZING', 'VALIDATING', 'UPLOADING'].includes(upper) || ['processing', 'uploading', 'converting', 'analyzing', 'validating', 'queued', 'in_progress', 'in progress'].some((s) => lower.includes(s))) {
    variant = 'info';
  } else if (['AWAITING_CUSTOMER_REVIEW', 'PENDING_REVIEW', 'PENDING_APPROVAL', 'READY_FOR_REVIEW', 'READY_FOR_ASSIGNMENT', 'PENDING', 'NEEDS_INFO', 'REVIEW_REQUIRED', 'TRIAL'].includes(upper) || ['review', 'required', 'warning', 'pending', 'attention', 'trial'].some((s) => lower.includes(s))) {
    variant = 'warning';
  } else if (['FAILED', 'ERROR', 'FATAL', 'DEAD_LETTER', 'SUSPENDED', 'REJECTED'].includes(upper) || ['failed', 'error', 'danger', 'fatal', 'dead_letter', 'suspended', 'rejected'].some((s) => lower.includes(s))) {
    variant = 'danger';
  } else if (['SUBMITTED', 'CANCELLED', 'EXPIRED', 'DRAFT', 'NOT_STARTED', 'UNASSIGNED'].includes(upper)) {
    variant = 'neutral';
  }

  const label = formatBadgeLabel(status);
  const fullLabel = status.trim().replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <Badge variant={variant} title={fullLabel} className={className}>
      {label}
    </Badge>
  );
};

export default Badge;
