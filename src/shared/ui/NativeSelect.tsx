import React from 'react';
import { twMerge } from 'tailwind-merge';
import { DropdownChevron } from './DropdownChevron';
import './NativeSelect.css';

export interface NativeSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  /** Width, margin and flex/grid placement of the control. */
  wrapperClassName?: string;
}

export const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, wrapperClassName, multiple, size, children, ...props }, ref) => {
    // A native listbox has no dropdown indicator.
    if (multiple || (size !== undefined && size > 1)) {
      return (
        <select
          {...props}
          ref={ref}
          multiple={multiple}
          size={size}
          className={twMerge(wrapperClassName, className)}
        >
          {children}
        </select>
      );
    }

    return (
      <span className={twMerge('alsm-native-select relative inline-grid min-w-0 max-w-full align-middle', wrapperClassName)}>
        <select
          {...props}
          ref={ref}
          multiple={multiple}
          size={size}
          className={twMerge('block w-full min-w-0', className)}
        >
          {children}
        </select>
        <DropdownChevron className="absolute right-3 top-1/2 -translate-y-1/2" />
      </span>
    );
  }
);

NativeSelect.displayName = 'NativeSelect';
