import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl';
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl' | string;
  className?: string;
}

let openModals = 0;
let previousBodyOverflow = '';

const maxWidths = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  maxWidth = '2xl',
  size,
  className = '',
}) => {
  const titleId = useId();
  const overlay = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const overlays = document.querySelectorAll('[data-fe2-modal]');
      if (e.key === 'Escape' && overlay.current === overlays[overlays.length - 1]) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    if (openModals++ === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (--openModals === 0) document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const effectiveMaxWidth = (size && size in maxWidths ? size : maxWidth) as keyof typeof maxWidths;

  const modalContent = (
    <div
      ref={overlay}
      data-fe2-modal=""
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-[#14263F]/70 backdrop-blur-xs animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidths[effectiveMaxWidth] || 'max-w-2xl'} max-w-[calc(100vw-1.5rem)] bg-white border border-[#DCE3EC] rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[90dvh] ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#DCE3EC] shrink-0">
            <h2 id={titleId} className="text-sm sm:text-base font-bold text-[#17263A] tracking-tight min-w-0">{title}</h2>
            <button
              onClick={onClose}
              className="text-slate-600 hover:text-[#17263A] p-1.5 rounded-md hover:bg-[#EEF1F6] transition-colors cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="p-4 sm:p-6 overflow-y-auto">{children}</div>
        {footer && <div className="shrink-0 border-t border-[#DCE3EC] px-4 py-3 sm:px-6">{footer}</div>}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};

export default Modal;
