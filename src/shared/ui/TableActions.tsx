import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  /** Optional fixed widths per visible action slot (e.g. ['128px'] or ['88px', '72px']) for vertical alignment across rows */
  slotWidths?: string[];
  /** Reserve the 32x32 More (...) slot even when a row has no overflow actions so primary/secondary buttons stay aligned */
  reserveOverflowSlot?: boolean;
  className?: string;
}

export const TableActions: React.FC<TableActionsProps> = ({
  actions,
  maxVisible = 2,
  slotWidths,
  reserveOverflowSlot = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number; openUp: boolean } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const portalMenuRef = useRef<HTMLDivElement>(null);

  const updateMenuPosition = useCallback(() => {
    if (!menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const estimatedHeight = Math.max(48, overflowCountRef.current * 36 + 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    setMenuPos({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      right: Math.max(8, window.innerWidth - rect.right),
      openUp,
    });
  }, []);

  const overflowCountRef = useRef(0);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        (!portalMenuRef.current || !portalMenuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleViewportChange = () => {
      updateMenuPosition();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open, updateMenuPosition]);

  if (actions.length === 0) return null;

  const shouldCollapse = actions.length > maxVisible;
  const visible = shouldCollapse
    ? actions.filter((a) => a.primary).slice(0, maxVisible)
    : actions;
  const effectiveVisible = visible.length > 0 ? visible : actions.slice(0, maxVisible);
  const overflow = shouldCollapse
    ? actions.filter((a) => !effectiveVisible.some((v) => v.key === a.key))
    : [];
  overflowCountRef.current = overflow.length;

  return (
    <div
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {effectiveVisible.map((action, idx) => {
        const slotWidth = slotWidths?.[idx];
        const widthStyle = slotWidth ? { width: slotWidth } : undefined;
        const widthClass = slotWidth ? 'w-full' : '';
        return (
          <div key={action.key} style={widthStyle} className="shrink-0 flex items-center justify-center">
            {action.to && !action.disabled ? (
              <Link
                to={action.to}
                title={action.title || action.label}
                aria-label={action.ariaLabel}
                className={`h-8 px-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md transition-colors shadow-xs ${widthClass} ${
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
                type="button"
                variant={action.variant ?? 'outline'}
                onClick={action.onClick}
                isLoading={action.loading}
                disabled={action.disabled || action.loading}
                title={action.title || action.label}
                aria-label={action.ariaLabel}
                className={`h-8 px-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md ${widthClass} ${action.className || ''}`}
              >
                {action.icon && <span className="inline-flex shrink-0">{action.icon}</span>}
                <span>{action.label}</span>
              </Button>
            )}
          </div>
        );
      })}

      {overflow.length > 0 ? (
        <div className="relative shrink-0" ref={menuRef}>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label="More actions"
            title="More actions"
            className="w-8 h-8 p-0 rounded-md border-[#DCE3EC] text-[#17263A]"
          >
            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
          </Button>
          {open &&
            menuPos &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={portalMenuRef}
                role="menu"
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'fixed',
                  top: menuPos.top,
                  right: menuPos.right,
                  transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
                  zIndex: 60,
                }}
                className="min-w-[168px] bg-white border border-[#DCE3EC] rounded-lg shadow-lg py-1"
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
              </div>,
              document.body,
            )}
        </div>
      ) : reserveOverflowSlot ? (
        <span aria-hidden="true" className="w-8 h-8 shrink-0 inline-block" />
      ) : null}
    </div>
  );
};

export default TableActions;
