import React, { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { AlertTriangle, Info, HelpCircle, AlertCircle } from 'lucide-react';

export interface ConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary' | 'warning' | 'neutral';
  isLoading?: boolean;
  error?: string | null;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  isLoading = false,
  error = null,
}) => {
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      if (variant === 'danger') {
        requestAnimationFrame(() => actionsRef.current?.querySelector('button')?.focus());
      }
    } else if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen, variant]);

  const isDanger = variant === 'danger';
  const isWarning = variant === 'warning';

  return (
    <Modal isOpen={isOpen} onClose={() => { if (!isLoading) onClose(); }} title={title} maxWidth="md">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isDanger
                ? 'bg-rose-50 text-rose-700'
                : isWarning
                  ? 'bg-amber-50 text-amber-800'
                  : 'bg-blue-50 text-[#244A70]'
            }`}
          >
            {isDanger ? (
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            ) : isWarning ? (
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Info className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <div className="text-sm text-[#17263A] leading-relaxed pt-0.5 flex-1">
            {message}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-700 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div ref={actionsRef} className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={isDanger ? 'danger' : 'primary'}
            size="sm"
            onClick={onConfirm}
            isLoading={isLoading}
            disabled={isLoading}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export const ConfirmDialog = ConfirmationDialog;

// ─── Imperative Confirm & Prompt Service ─────────────────────────────
export interface ConfirmOptions {
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary' | 'warning' | 'neutral';
}

export interface PromptOptions {
  title: string;
  description?: React.ReactNode;
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  required?: boolean;
  requiredMessage?: string;
  validate?: (value: string) => string | null;
}

type DialogRequest =
  | { kind: 'confirm'; options: ConfirmOptions; resolve: (result: boolean) => void }
  | { kind: 'prompt'; options: PromptOptions; resolve: (result: string | null) => void };

type DialogListener = (req: DialogRequest | null) => void;
let activeRequest: DialogRequest | null = null;
const dialogListeners = new Set<DialogListener>();

const emitDialog = (req: DialogRequest | null) => {
  activeRequest = req;
  dialogListeners.forEach((l) => l(req));
};

export const confirmDialog = (options: ConfirmOptions): Promise<boolean> => {
  return new Promise((resolve) => {
    emitDialog({ kind: 'confirm', options, resolve });
  });
};

export const promptDialog = (options: PromptOptions): Promise<string | null> => {
  return new Promise((resolve) => {
    emitDialog({ kind: 'prompt', options, resolve });
  });
};

export const GlobalConfirmHost: React.FC = () => {
  const [req, setReq] = useState<DialogRequest | null>(activeRequest);
  const [promptValue, setPromptValue] = useState('');
  const [promptError, setPromptError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handler: DialogListener = (next) => {
      setReq(next);
      if (next?.kind === 'prompt') {
        setPromptValue(next.options.defaultValue ?? '');
        setPromptError(null);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    dialogListeners.add(handler);
    return () => {
      dialogListeners.delete(handler);
    };
  }, []);

  if (!req) return null;

  if (req.kind === 'confirm') {
    return (
      <ConfirmationDialog
        isOpen
        title={req.options.title}
        message={req.options.description}
        confirmLabel={req.options.confirmLabel}
        cancelLabel={req.options.cancelLabel}
        variant={req.options.variant ?? 'neutral'}
        onClose={() => {
          const resolve = req.resolve;
          emitDialog(null);
          resolve(false);
        }}
        onConfirm={() => {
          const resolve = req.resolve;
          emitDialog(null);
          resolve(true);
        }}
      />
    );
  }

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptValue.trim();
    if (req.options.required && !trimmed) {
      setPromptError(req.options.requiredMessage || 'This field is required.');
      return;
    }
    if (req.options.validate) {
      const err = req.options.validate(promptValue);
      if (err) {
        setPromptError(err);
        return;
      }
    }
    const resolve = req.resolve;
    emitDialog(null);
    resolve(promptValue);
  };

  return (
    <Modal
      isOpen
      title={req.options.title}
      maxWidth="md"
      onClose={() => {
        const resolve = req.resolve;
        emitDialog(null);
        resolve(null);
      }}
    >
      <form onSubmit={handlePromptSubmit} noValidate className="space-y-4">
        {req.options.description && (
          <p className="text-sm text-slate-700 leading-relaxed">{req.options.description}</p>
        )}
        <div>
          {req.options.label && (
            <label htmlFor="global-prompt-input" className="block text-xs font-semibold text-[#17263A] mb-1.5">
              {req.options.label}
              {req.options.required && <span className="text-rose-600 ml-0.5">*</span>}
            </label>
          )}
          <input
            ref={inputRef}
            id="global-prompt-input"
            type="text"
            value={promptValue}
            onChange={(e) => {
              setPromptValue(e.target.value);
              if (promptError) setPromptError(null);
            }}
            placeholder={req.options.placeholder}
            aria-invalid={Boolean(promptError)}
            aria-describedby={promptError ? 'global-prompt-error' : undefined}
            className={`w-full px-3.5 py-2 text-sm bg-white border rounded-lg outline-none transition-colors ${
              promptError
                ? 'border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                : 'border-slate-300 focus:border-[#244A70] focus:ring-2 focus:ring-[#244A70]/20'
            }`}
          />
          {promptError && (
            <p id="global-prompt-error" role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-700">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{promptError}</span>
            </p>
          )}
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const resolve = req.resolve;
              emitDialog(null);
              resolve(null);
            }}
          >
            {req.options.cancelLabel || 'Cancel'}
          </Button>
          <Button type="submit" variant="primary" size="sm">
            {req.options.confirmLabel || 'Submit'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default ConfirmationDialog;
