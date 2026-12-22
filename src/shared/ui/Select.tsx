import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { NativeSelect } from './NativeSelect';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string;
  options: SelectOption[];
  error?: string;
  helperText?: string;
  size?: 'sm' | 'md';
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, options, error, helperText, size = 'md', className, disabled, ...props }, ref) => {
    const sizeStyles = {
      sm: 'h-8 px-3 py-0 text-xs',
      md: 'px-3 py-2 text-xs sm:text-sm',
    };

    return (
      <div className="w-full flex flex-col space-y-1.5">
        {label && (
          <label className="text-xs font-semibold text-[#17263A] tracking-tight">
            {label}
          </label>
        )}
        <NativeSelect
          wrapperClassName="block w-full"
          ref={ref}
          disabled={disabled}
          className={twMerge(
            clsx(
              'w-full bg-white border border-[#DCE3EC] rounded-md text-[#17263A] shadow-2xs transition-all focus:outline-none focus:ring-1 focus:ring-focus focus:border-focus disabled:bg-[#EEF1F6] disabled:text-[#8491A3] disabled:cursor-not-allowed',
              sizeStyles[size],
              error && 'border-rose-500 focus:ring-rose-500 focus:border-rose-500',
              className
            )
          )}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </NativeSelect>
        {error ? (
          <span className="text-xs text-rose-700 font-medium">{error}</span>
        ) : helperText ? (
          <span className="text-xs text-slate-600">{helperText}</span>
        ) : null}
      </div>
    );
  }
);

Select.displayName = 'Select';
export default Select;
