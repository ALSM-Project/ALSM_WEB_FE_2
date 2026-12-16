import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Info,
  MoreHorizontal,
  Package,
  Play,
  UploadCloud,
  X,
} from 'lucide-react';
import { Button } from './Button';

export type WorkspaceStatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface WorkspaceHeaderAction {
  key: 'upload' | 'convert' | 'export';
  label: string;
  fullLabel: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export interface WorkspaceDetailItem {
  label: string;
  value: string;
}

export interface WorkspaceHeaderProps {
  title: 'Screens Workspace' | 'Programs Workspace';
  statusLabel: string;
  statusTone?: WorkspaceStatusTone;
  isBundleReleased?: boolean;
  organizationName?: string;
  serviceModelShort: 'Self-Service' | 'Managed Services';
  serviceModelFull: string;
  conversionFlow: 'BMS/DSPF → React' | 'COBOL → Java';
  projectName?: string;
  details?: WorkspaceDetailItem[];
  actions: WorkspaceHeaderAction[];
  primaryActionKey?: 'upload' | 'convert' | 'export' | null;
  className?: string;
}

const STATUS_BADGE_STYLES: Record<WorkspaceStatusTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-blue-50 text-[#244A70] border-blue-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
};

const ACTION_ICONS: Record<WorkspaceHeaderAction['key'], React.ReactNode> = {
  upload: <UploadCloud className="w-4 h-4 shrink-0" aria-hidden="true" />,
  convert: <Play className="w-4 h-4 shrink-0" aria-hidden="true" />,
  export: <Package className="w-4 h-4 shrink-0" aria-hidden="true" />,
};

export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  title,
  statusLabel,
  statusTone = 'neutral',
  isBundleReleased = false,
  organizationName,
  serviceModelShort,
  serviceModelFull,
  conversionFlow,
  projectName,
  details = [],
  actions,
  primaryActionKey,
  className = '',
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const detailsRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!detailsOpen && !overflowOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (detailsOpen && detailsRef.current && !detailsRef.current.contains(e.target as Node)) {
        setDetailsOpen(false);
      }
      if (overflowOpen && overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailsOpen(false);
        setOverflowOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [detailsOpen, overflowOpen]);

  const resolvedPrimaryKey = primaryActionKey ?? actions[actions.length - 1]?.key;
  const primaryAction = primaryActionKey === null ? undefined : actions.find((a) => a.key === resolvedPrimaryKey) ?? actions[0];
  const secondaryActions = actions.filter((a) => a.key !== primaryAction?.key);

  const visibleDetails = details.filter((d) => Boolean(d.value && d.value.trim()));

  return (
    <section
      aria-label={title}
      className={`bg-white border border-[#DCE3EC] rounded-xl p-4 sm:p-5 shadow-2xs ${className}`}
    >
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-3 sm:gap-4">
        {/* Left: Primary Title + Status + Secondary Metadata */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Primary Section */}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#17263A] tracking-tight leading-tight">
              {title}
            </h1>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${STATUS_BADGE_STYLES[statusTone]}`}
            >
              {statusLabel}
            </span>
            {isBundleReleased && (
              <span
                title="Export Bundle Released"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>Bundle Released</span>
              </span>
            )}
          </div>

          {/* Secondary Metadata Section */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] sm:text-sm text-[#526071]">
            {organizationName && (
              <>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#17263A] min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[220px] sm:max-w-xs" title={organizationName}>
                    {organizationName}
                  </span>
                </span>
                <span className="text-slate-300 select-none" aria-hidden="true">|</span>
              </>
            )}

            <span title={serviceModelFull} className="whitespace-nowrap">
              {serviceModelShort}
            </span>

            <span className="text-slate-300 select-none" aria-hidden="true">|</span>

            <span className="font-medium text-[#334155] whitespace-nowrap">{conversionFlow}</span>

            {projectName && (
              <>
                <span className="text-slate-300 select-none" aria-hidden="true">|</span>
                <span className="text-slate-600 truncate max-w-[180px] sm:max-w-xs" title={projectName}>
                  {projectName}
                </span>
              </>
            )}

            {visibleDetails.length > 0 && (
              <div className="relative inline-flex items-center" ref={detailsRef}>
                <span className="text-slate-300 select-none mr-2.5" aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => setDetailsOpen((prev) => !prev)}
                  aria-expanded={detailsOpen}
                  aria-haspopup="dialog"
                  className="inline-flex items-center gap-1 text-xs font-medium text-link hover:text-link-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/30 rounded cursor-pointer whitespace-nowrap"
                >
                  <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Workspace Details</span>
                </button>

                {detailsOpen && (
                  <div
                    role="dialog"
                    aria-label="Workspace Details"
                    className="absolute left-0 top-full mt-2 z-30 w-72 sm:w-80 bg-white border border-[#DCE3EC] rounded-lg shadow-lg p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="font-semibold text-[#17263A]">Workspace Details</span>
                      <button
                        type="button"
                        onClick={() => setDetailsOpen(false)}
                        aria-label="Close workspace details"
                        className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <dl className="space-y-2">
                      {visibleDetails.map((item) => (
                        <div key={item.label} className="flex items-start justify-between gap-3">
                          <dt className="text-slate-500 shrink-0">{item.label}</dt>
                          <dd className="text-[#17263A] font-medium text-right break-words">
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Compact Action Buttons */}
        {actions.length > 0 && (
          <div className="flex items-center justify-start xl:justify-end gap-2 shrink-0">
            {primaryActionKey !== null && <div className="hidden sm:flex flex-wrap items-center gap-2">
              {actions.map((action) => {
                const isPrimary = action.key === primaryAction?.key;
                return (
                  <Button
                    key={action.key}
                    variant={isPrimary ? 'primary' : 'outline'}
                    onClick={action.onClick}
                    isLoading={action.loading}
                    disabled={action.disabled || action.loading}
                    title={action.fullLabel}
                    aria-label={action.fullLabel}
                    className={`h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isPrimary
                        ? 'bg-primary hover:bg-primary-hover text-white'
                        : 'border-[#DCE3EC] text-[#17263A] hover:bg-slate-50'
                    }`}
                  >
                    {ACTION_ICONS[action.key]}
                    <span>{action.label}</span>
                  </Button>
                );
              })}
            </div>}

            <div className={`flex items-center gap-2 w-full justify-between ${primaryActionKey === null ? '' : 'sm:hidden'}`}>
              {primaryAction && (
                <Button
                  variant="primary"
                  onClick={primaryAction.onClick}
                  isLoading={primaryAction.loading}
                  disabled={primaryAction.disabled || primaryAction.loading}
                  title={primaryAction.fullLabel}
                  aria-label={primaryAction.fullLabel}
                  className="h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white whitespace-nowrap flex-1 justify-center"
                >
                  {ACTION_ICONS[primaryAction.key]}
                  <span>{primaryAction.label}</span>
                </Button>
              )}

              {secondaryActions.length > 0 && (
                <div className="relative" ref={overflowRef}>
                  <Button
                    variant="outline"
                    onClick={() => setOverflowOpen((prev) => !prev)}
                    aria-expanded={overflowOpen}
                    aria-haspopup="menu"
                    aria-label="More workspace actions"
                    className="h-9 px-2.5 border-[#DCE3EC] text-[#17263A]"
                  >
                    <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                  </Button>
                  {overflowOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 z-30 w-48 bg-white border border-[#DCE3EC] rounded-lg shadow-lg py-1"
                    >
                      {secondaryActions.map((action) => (
                        <button
                          key={action.key}
                          type="button"
                          role="menuitem"
                          disabled={action.disabled || action.loading}
                          onClick={() => {
                            setOverflowOpen(false);
                            action.onClick();
                          }}
                          title={action.fullLabel}
                          className="w-full px-3 py-2 text-left text-xs font-medium text-[#17263A] hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                        >
                          {ACTION_ICONS[action.key]}
                          <span>{action.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default WorkspaceHeader;
