import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';

export function DropdownChevron({ className, ...props }: ComponentProps<typeof ChevronDown>) {
  return (
    <ChevronDown
      {...props}
      className={twMerge('w-4 h-4 shrink-0 pointer-events-none text-[color:var(--color-text-secondary)]', className)}
      strokeWidth={1.75}
      aria-hidden="true"
      focusable="false"
    />
  );
}
