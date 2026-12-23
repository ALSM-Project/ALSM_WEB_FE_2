import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { twMerge } from 'tailwind-merge';
import { DropdownChevron } from './DropdownChevron';
import './NativeSelect.css';

/**
 * compact: filters, pagination and table cells (32px).
 * default: standard form fields (40px).
 * Omit it to keep the caller's own control classes.
 */
export type NativeSelectVariant = 'compact' | 'default';

export interface NativeSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  /** Width, margin and flex/grid placement of the control. */
  wrapperClassName?: string;
  /** Shared ALSM control styling and height. */
  variant?: NativeSelectVariant;
  /** Stretch to the container (form layouts that explicitly want a full-width field). */
  fullWidth?: boolean;
}

const CONTROL_CLASSES =
  'bg-white border border-[#DCE3EC] rounded-lg text-[#17263A] focus:outline-none focus:ring-2 focus:ring-focus focus:border-focus disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

const VARIANT_CLASSES: Record<NativeSelectVariant, string> = {
  compact: 'h-8 pl-2.5 text-[13px]',
  default: 'h-10 pl-3 text-sm',
};

/** A caller that sets any width utility on the wrapper or the select keeps full control of the width. */
const WIDTH_UTILITY = /(^|\s)(?:[\w-]+:)*(?:w-|min-w-|max-w-|basis-|size-|flex-1(?:\s|$)|flex-auto(?:\s|$)|grow(?:\s|$))/;

interface MenuItem {
  index: number;
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

interface MenuState {
  items: MenuItem[];
  rect: { left: number; right: number; top: number; bottom: number; width: number };
}

const setNativeValue = (el: HTMLSelectElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  setter ? setter.call(el, value) : (el.value = value);
};

export const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, wrapperClassName, variant, fullWidth, multiple, size, title, children, ...props }, forwardedRef) => {
    const innerRef = useRef<HTMLSelectElement | null>(null);
    useImperativeHandle(forwardedRef, () => innerRef.current as HTMLSelectElement);
    const wrapperRef = useRef<HTMLSpanElement | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);
    const [selectedLabel, setSelectedLabel] = useState<string | undefined>();
    const [menu, setMenu] = useState<MenuState | null>(null);
    const [active, setActive] = useState(0);
    const [menuPos, setMenuPos] = useState<{ left: number; top: number; maxHeight: number; openUp: boolean } | null>(null);

    const openMenu = useCallback(() => {
      const el = innerRef.current;
      const wrapper = wrapperRef.current;
      if (!el || !wrapper || el.disabled) return;
      const items: MenuItem[] = Array.from(el.options).map((o, index) => ({
        index,
        value: o.value,
        label: o.text,
        disabled: o.disabled || (o.parentElement as HTMLOptGroupElement | null)?.disabled === true,
        group: o.parentElement?.tagName === 'OPTGROUP' ? (o.parentElement as HTMLOptGroupElement).label : undefined,
      }));
      const r = wrapper.getBoundingClientRect();
      setActive(Math.max(0, el.selectedIndex));
      setMenuPos(null);
      setMenu({ items, rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width } });
    }, []);

    const closeMenu = useCallback(() => setMenu(null), []);

    const choose = useCallback((item: MenuItem) => {
      const el = innerRef.current;
      setMenu(null);
      if (!el || item.disabled) return;
      if (el.value !== item.value) {
        setNativeValue(el, item.value);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      el.focus();
    }, []);

    // Position the menu independently of the trigger: at least as wide as it, capped by the viewport,
    // shifted left when it would overflow, and flipped upward when there is no room below.
    useLayoutEffect(() => {
      if (!menu || !menuRef.current) return;
      const margin = 8;
      const menuWidth = menuRef.current.offsetWidth;
      const menuHeight = menuRef.current.scrollHeight;
      const below = window.innerHeight - menu.rect.bottom - margin;
      const above = menu.rect.top - margin;
      const openUp = below < Math.min(menuHeight, 220) && above > below;
      const maxHeight = Math.max(120, Math.min(320, openUp ? above : below));
      const left = Math.max(margin, Math.min(menu.rect.left, window.innerWidth - margin - menuWidth));
      const shown = Math.min(menuHeight, maxHeight);
      setMenuPos({ left, top: openUp ? menu.rect.top - 4 - shown : menu.rect.bottom + 4, maxHeight, openUp });
    }, [menu]);

    useEffect(() => {
      if (!menu) return;
      const onPointerDown = (e: MouseEvent) => {
        const target = e.target as Node;
        if (menuRef.current?.contains(target) || wrapperRef.current?.contains(target)) return;
        setMenu(null);
      };
      const onScrollOrResize = (e: Event) => {
        if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
        setMenu(null);
      };
      const onKey = (e: KeyboardEvent) => {
        const enabled = menu.items.filter((i) => !i.disabled);
        if (e.key === 'Escape' || e.key === 'Tab') {
          setMenu(null);
          if (e.key === 'Escape') {
            e.preventDefault();
            innerRef.current?.focus();
          }
          return;
        }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          if (enabled.length === 0) return;
          const pos = enabled.findIndex((i) => i.index === active);
          const next =
            e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1 : e.key === 'ArrowDown' ? Math.min(enabled.length - 1, pos + 1) : Math.max(0, pos - 1);
          setActive(enabled[next].index);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const item = menu.items.find((i) => i.index === active);
          if (item) choose(item);
        }
      };
      document.addEventListener('mousedown', onPointerDown);
      document.addEventListener('keydown', onKey);
      window.addEventListener('scroll', onScrollOrResize, true);
      window.addEventListener('resize', onScrollOrResize);
      return () => {
        document.removeEventListener('mousedown', onPointerDown);
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onScrollOrResize);
      };
    }, [menu, active, choose]);

    useEffect(() => {
      if (!menu || !menuRef.current) return;
      menuRef.current.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
    }, [menu, active, menuPos]);

    // Full text of the selected option, so a truncated trigger still has an accessible tooltip.
    useEffect(() => {
      const label = innerRef.current?.selectedOptions?.[0]?.text?.trim();
      setSelectedLabel((prev) => (prev === label ? prev : label));
    });

    // A native listbox has no dropdown indicator.
    if (multiple || (size !== undefined && size > 1)) {
      return (
        <select
          {...props}
          ref={innerRef}
          multiple={multiple}
          size={size}
          title={title}
          className={twMerge(wrapperClassName, className)}
        >
          {children}
        </select>
      );
    }

    const hasExplicitWidth =
      Boolean(fullWidth) || WIDTH_UTILITY.test(wrapperClassName ?? '') || WIDTH_UTILITY.test(className ?? '');

    return (
      <span
        ref={wrapperRef}
        data-select-sizing={hasExplicitWidth ? 'fixed' : 'content'}
        data-select-variant={variant}
        className={twMerge(
          'alsm-native-select relative inline-grid min-w-0 max-w-full align-middle',
          fullWidth && 'w-full',
          wrapperClassName,
        )}
      >
        <select
          {...props}
          ref={innerRef}
          multiple={multiple}
          size={size}
          title={title ?? selectedLabel}
          aria-expanded={menu ? true : undefined}
          onChange={(e) => {
            setMenu(null);
            props.onChange?.(e);
          }}
          onMouseDown={(e) => {
            props.onMouseDown?.(e);
            if (e.defaultPrevented || e.button !== 0 || props.disabled) return;
            // Replace the browser's popup (whose width follows the longest option) with the ALSM menu.
            e.preventDefault();
            e.currentTarget.focus();
            menu ? closeMenu() : openMenu();
          }}
          onKeyDown={(e) => {
            props.onKeyDown?.(e);
            if (e.defaultPrevented || props.disabled) return;
            if (e.key === ' ' || e.key === 'Enter' || (e.altKey && e.key === 'ArrowDown')) {
              e.preventDefault();
              openMenu();
            }
          }}
          className={twMerge('block w-full min-w-0', variant && CONTROL_CLASSES, variant && VARIANT_CLASSES[variant], className)}
        >
          {children}
        </select>
        <DropdownChevron className="absolute right-3 top-1/2 -translate-y-1/2" />
        {menu &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={menuRef}
              role="listbox"
              aria-label={props['aria-label']}
              onMouseDown={(e) => e.preventDefault()}
              style={{
                position: 'fixed',
                left: menuPos?.left ?? menu.rect.left,
                top: menuPos?.top ?? menu.rect.bottom + 4,
                width: menu.rect.width,
                maxHeight: menuPos?.maxHeight ?? 320,
                visibility: menuPos ? 'visible' : 'hidden',
                zIndex: 1000,
              }}
              className="overflow-y-auto overscroll-contain rounded-lg border border-[#DCE3EC] bg-white py-1 shadow-lg"
            >
              {menu.items.map((item, i) => {
                const selected = innerRef.current?.selectedIndex === item.index;
                const showGroup = item.group && item.group !== menu.items[i - 1]?.group;
                return (
                  <React.Fragment key={item.index}>
                    {showGroup && (
                      <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#8491A3]">{item.group}</div>
                    )}
                    <div
                      role="option"
                      data-idx={item.index}
                      aria-selected={selected}
                      aria-disabled={item.disabled || undefined}
                      title={item.label}
                      onMouseEnter={() => !item.disabled && setActive(item.index)}
                      onClick={() => choose(item)}
                      className={`cursor-pointer whitespace-normal break-words px-3 py-1.5 text-[13px] leading-5 ${
                        item.disabled
                          ? 'cursor-not-allowed text-slate-400'
                          : selected
                            ? 'font-semibold text-primary'
                            : 'text-[#17263A]'
                      } ${active === item.index && !item.disabled ? 'bg-slate-100' : selected ? 'bg-primary/5' : ''}`}
                    >
                      {item.label}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>,
            document.body,
          )}
      </span>
    );
  }
);

NativeSelect.displayName = 'NativeSelect';
