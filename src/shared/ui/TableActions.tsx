import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { Button } from './Button';

export interface TableActionItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  to?: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  title?: string;
  ariaLabel?: string;
  primary?: boolean;
  className?: string;
}

export interface TableActionsProps {
  actions: TableActionItem[];
  maxVisible?: number;
  className?: string;
}

export const TableActions: React.FC<TableActionsProps> = ({
  actions,
  maxVisible = 2,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (actions.length === 0) return null;

  const shouldCollapse = actions.length > maxVisible;
  const visible = shouldCollapse
    ? actions.filter((a) => a.primary).slice(0, maxVisible)
    : actions;
  const effectiveVisible = visible.length > 0 ? visible : actions.slice(0, maxVisible);
  const overflow = shouldCollapse
    ? actions.filter((a) => !effectiveVisible.some((v) => v.key === a.key))
    : [];

  return (
    <div
      className={`flex w-full items-center justify-center gap-2 whitespace-nowrap ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {effectiveVisible.map((action) =>
        action.to && !action.disabled ? (
          <Link
            key={action.key}
            to={action.to}
            title={action.title || action.label}
            aria-label={action.ariaLabel}
            className={`h-8 px-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md transition-colors shadow-xs ${
              action.variant === 'primary'
                ? 'bg-primary text-white hover:bg-primary-hover'
                : action.variant === 'danger'
                ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border border-[#DCE3EC] bg-white text-[#17263A] hover:bg-slate-50'
            } ${action.className || ''}`}
          >
            {action.icon && <span className="inline-flex shrink-0">{action.icon}</span>}
            <span>{action.label}</span>
          </Link>
        ) : (
          <Button
            key={action.key}
            type="button"
            variant={action.variant ?? 'outline'}
            onClick={action.onClick}
            isLoading={action.loading}
            disabled={action.disabled || action.loading}
            title={action.title || action.label}
            aria-label={action.ariaLabel}
            className={`h-8 px-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md ${action.className || ''}`}
          >
            {action.icon && <span className="inline-flex shrink-0">{action.icon}</span>}
            <span>{action.label}</span>
          </Button>
        )
      )}

      {overflow.length > 0 && (
        <div className="relative" ref={menuRef}>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label="More actions"
            className="h-8 px-2 rounded-md border-[#DCE3EC] text-[#17263A]"
          >
            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
          </Button>
          {open && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1 z-30 min-w-[160px] bg-white border border-[#DCE3EC] rounded-lg shadow-lg py-1"
            >
              {overflow.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  role="menuitem"
                  disabled={action.disabled || action.loading}
                  onClick={() => {
                    setOpen(false);
                    action.onClick();
                  }}
                  title={action.title || action.label}
                  className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                    action.variant === 'danger'
                      ? 'text-rose-700 hover:bg-rose-50'
                      : 'text-[#17263A] hover:bg-slate-50'
                  }`}
                >
                  {action.icon}
                  <span>{action.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TableActions;
