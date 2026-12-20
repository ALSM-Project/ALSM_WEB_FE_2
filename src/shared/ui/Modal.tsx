import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export type ModalSize =
  | 'xs'
  | 'sm'
  | 'md'
  | 'lg'
  | 'xl'
  | '2xl'
  | 'full'
  | '3xl'
  | '4xl'
  | '5xl'
  | '6xl';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: ModalSize;
  size?: ModalSize | string;
  className?: string;
}

let openModals = 0;
let previousBodyOverflow = '';

const MODAL_MAX_WIDTHS: Record<ModalSize, string> = {
  xs: '360px',
  sm: '480px',
  md: '640px',
  lg: '800px',
  xl: '960px',
  '2xl': '1200px',
  full: 'calc(100dvw - 32px)',
  // Legacy Tailwind-token aliases preserved for backward compatibility
  '3xl': '768px',
  '4xl': '896px',
  '5xl': '1024px',
  '6xl': '1152px',
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  maxWidth = 'md',
  size,
  className = '',
}) => {
  const titleId = useId();
  const overlay = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const handleKeyDown = (e: KeyboardEvent) => {
      const overlays = document.querySelectorAll('[data-fe2-modal]');
      if (e.key === 'Escape' && overlay.current === overlays[overlays.length - 1]) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    if (openModals++ === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (--openModals === 0) document.body.style.overflow = previousBodyOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedSize = (
    size && size in MODAL_MAX_WIDTHS ? size : maxWidth in MODAL_MAX_WIDTHS ? maxWidth : 'md'
  ) as ModalSize;
  const maxWidthValue = MODAL_MAX_WIDTHS[resolvedSize];
  const constrainedMaxWidth =
    resolvedSize === 'full'
      ? maxWidthValue
      : `min(${maxWidthValue}, calc(100dvw - 32px))`;

  const modalContent = (
    <div
      ref={overlay}
      data-fe2-modal=""
      data-modal-size={resolvedSize}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-[#14263F]/70 backdrop-blur-xs animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        style={{ maxWidth: constrainedMaxWidth }}
        className={`w-full min-w-0 bg-white border border-[#DCE3EC] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90dvh] ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#DCE3EC] shrink-0">
            <h2 id={titleId} className="text-sm sm:text-base font-bold text-[#17263A] tracking-tight min-w-0 truncate">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-600 hover:text-[#17263A] p-1.5 rounded-md hover:bg-[#EEF1F6] transition-colors cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="flex-1 min-h-0 min-w-0 p-4 sm:p-5 overflow-y-auto overflow-x-hidden">
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-[#DCE3EC] px-4 py-3 sm:px-5 bg-white">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};

export default Modal;
