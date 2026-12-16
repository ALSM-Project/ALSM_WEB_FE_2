import React, { useEffect, useId, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export type NumericDraft = number | '';

export interface NumericValidationRules {
  required?: boolean;
  min?: number;
  max?: number;
  integer?: boolean;
  allowNegative?: boolean;
  decimalPlaces?: number;
  label?: string;
}

/** Format a numeric draft value to its editable string representation. */
export function formatNumericDraft(value: number | '' | null | undefined): string {
  if (value === '' || value === null || value === undefined) return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  return String(value);
}

/** Parse a raw string into a finite number, empty string '', or null when incomplete/invalid. */
export function parseNumericDraft(
  raw: string,
  options: { allowDecimal?: boolean; allowNegative?: boolean } = {},
): number | '' | null {
  const { allowDecimal = false, allowNegative = false } = options;
  const trimmed = raw.replace(/,/g, '').trim();
  if (trimmed === '') return '';
  if (allowNegative && trimmed === '-') return null;
  if (allowDecimal && (trimmed === '.' || trimmed === '-.')) return null;

  const pattern = allowNegative
    ? allowDecimal
      ? /^-?\d+(\.\d*)?$/
      : /^-?\d+$/
    : allowDecimal
      ? /^\d+(\.\d*)?$/
      : /^\d+$/;

  if (!pattern.test(trimmed)) return null;
  if (allowDecimal && trimmed.endsWith('.')) {
    const num = Number(trimmed.slice(0, -1));
    return Number.isFinite(num) ? num : null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/** Validate a numeric draft against business rules at blur or submit time. */
export function validateNumericDraft(
  value: string | number | '' | null | undefined,
  rules: NumericValidationRules = {},
): string | null {
  const label = rules.label || 'Value';
  const raw = typeof value === 'number' ? String(value) : (value ?? '').toString().replace(/,/g, '').trim();

  if (raw === '') {
    return rules.required ? `${label} is required.` : null;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return `${label} must be a valid number.`;
  }

  if (!rules.allowNegative && parsed < 0) {
    return `${label} cannot be negative.`;
  }

  if (rules.integer && !Number.isInteger(parsed)) {
    return `${label} must be a whole number.`;
  }

  if (rules.decimalPlaces !== undefined) {
    const [, frac = ''] = raw.split('.');
    if (frac.length > rules.decimalPlaces) {
      return `${label} supports at most ${rules.decimalPlaces} decimal place(s).`;
    }
  }

  if (rules.min !== undefined && parsed < rules.min) {
    return `${label} must be at least ${rules.min}.`;
  }

  if (rules.max !== undefined && parsed > rules.max) {
    return `${label} cannot exceed ${rules.max}.`;
  }

  return null;
}

/** Convert a validated NumericDraft to a finite number for API submission, or undefined if empty. */
export function commitNumericDraft(value: number | '' | null | undefined): number | undefined {
  if (value === '' || value === null || value === undefined) return undefined;
  return Number.isFinite(value) ? value : undefined;
}

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  label?: string;
  error?: string;
  helperText?: string;
  value: number | '' | null | undefined;
  onValueChange: (value: NumericDraft) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  integer?: boolean;
  min?: number;
  max?: number;
  decimalPlaces?: number;
  formatThousandsOnBlur?: boolean;
  validateOnBlur?: boolean;
  wrapperClassName?: string;
}

export const NumericInput = React.forwardRef<HTMLInputElement, NumericInputProps>(
  (
    {
      label,
      error: externalError,
      helperText,
      value,
      onValueChange,
      allowDecimal = false,
      allowNegative = false,
      integer = !allowDecimal,
      min,
      max,
      decimalPlaces,
      formatThousandsOnBlur = false,
      validateOnBlur = false,
      required,
      disabled,
      readOnly,
      className,
      wrapperClassName,
      id,
      onFocus,
      onBlur,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const isFocusedRef = useRef(false);

    const formatForDisplay = (val: number | '' | null | undefined, focused: boolean): string => {
      const base = formatNumericDraft(val);
      if (!base || focused || !formatThousandsOnBlur) return base;
      const num = Number(base);
      if (!Number.isFinite(num)) return base;
      const [intPart, decPart] = base.split('.');
      const formattedInt = Number(intPart).toLocaleString('en-US');
      return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
    };

    const [draft, setDraft] = useState<string>(() => formatForDisplay(value, false));
    const [blurError, setBlurError] = useState<string | null>(null);

    useEffect(() => {
      if (isFocusedRef.current) return;
      setDraft(formatForDisplay(value, false));
      setBlurError(null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, formatThousandsOnBlur]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextRaw = e.target.value;
      const sanitized = nextRaw.replace(/,/g, '');

      // Allow empty string and natural intermediate numeric states
      if (sanitized === '') {
        setDraft('');
        setBlurError(null);
        onValueChange('');
        return;
      }

      const allowedChars = allowNegative
        ? allowDecimal
          ? /^-?\d*\.?\d*$/
          : /^-?\d*$/
        : allowDecimal
          ? /^\d*\.?\d*$/
          : /^\d*$/;

      if (!allowedChars.test(sanitized)) {
        return;
      }

      setDraft(nextRaw);
      setBlurError(null);

      const parsed = parseNumericDraft(sanitized, { allowDecimal, allowNegative });
      if (parsed !== null) {
        onValueChange(parsed);
      }
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = true;
      if (formatThousandsOnBlur) {
        setDraft((prev) => prev.replace(/,/g, ''));
      }
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = false;
      const rawClean = draft.replace(/,/g, '').trim();

      if (validateOnBlur) {
        const msg = validateNumericDraft(rawClean, {
          required,
          min,
          max,
          integer,
          allowNegative,
          decimalPlaces,
          label,
        });
        setBlurError(msg);
      }

      if (rawClean === '') {
        setDraft('');
        onValueChange('');
      } else {
        const parsed = parseNumericDraft(rawClean, { allowDecimal, allowNegative });
        if (typeof parsed === 'number') {
          onValueChange(parsed);
          setDraft(formatForDisplay(parsed, false));
        }
      }

      onBlur?.(e);
    };

    const displayError = externalError ?? blurError;

    return (
      <div className={twMerge('w-full flex flex-col space-y-1.5', wrapperClassName)}>
        {label && (
          <label htmlFor={inputId} className="text-xs font-semibold text-text-primary tracking-tight">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          type="text"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          value={draft}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          aria-invalid={Boolean(displayError)}
          className={twMerge(
            clsx(
              'w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#DCE3EC] rounded-md text-[#17263A] placeholder-[#8491A3] shadow-2xs transition-all focus:outline-none focus:ring-1 focus:ring-focus focus:border-focus disabled:bg-[#EEF1F6] disabled:text-[#8491A3] disabled:cursor-not-allowed',
              displayError && 'border-rose-500 focus:ring-rose-500 focus:border-rose-500',
              className,
            ),
          )}
          {...props}
        />
        {displayError ? (
          <span className="text-xs text-rose-700 font-medium">{displayError}</span>
        ) : helperText ? (
          <span className="text-xs text-slate-600">{helperText}</span>
        ) : null}
      </div>
    );
  },
);

NumericInput.displayName = 'NumericInput';
export default NumericInput;
