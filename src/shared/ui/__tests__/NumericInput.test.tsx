import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  NumericInput,
  commitNumericDraft,
  parseNumericDraft,
  validateNumericDraft,
  type NumericDraft,
} from '../NumericInput';

function ControlledHost({
  initial = 1000 as NumericDraft,
  ...props
}: {
  initial?: NumericDraft;
  min?: number;
  max?: number;
  integer?: boolean;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  required?: boolean;
  validateOnBlur?: boolean;
  formatThousandsOnBlur?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}) {
  const [val, setVal] = useState<NumericDraft>(initial);
  return (
    <div>
      <NumericInput label="Quota" value={val} onValueChange={setVal} {...props} />
      <span data-testid="committed">{val === '' ? 'EMPTY' : String(val)}</span>
    </div>
  );
}

describe('NumericInput regression suite', () => {
  it('NI-001/004/005: allows deleting digits down to empty without inserting 0 or 1 and typing new number', () => {
    render(<ControlledHost initial={1000} min={1} integer required validateOnBlur />);
    const input = screen.getByLabelText('Quota') as HTMLInputElement;

    fireEvent.focus(input);
    expect(input.value).toBe('1000');

    for (const next of ['100', '10', '1', '']) {
      fireEvent.change(input, { target: { value: next } });
      expect(input.value).toBe(next);
    }
    expect(screen.getByTestId('committed').textContent).toBe('EMPTY');

    fireEvent.change(input, { target: { value: '250' } });
    expect(input.value).toBe('250');
    expect(screen.getByTestId('committed').textContent).toBe('250');
  });

  it('NI-002/003: supports clearing full value and replacing with a new value', () => {
    render(<ControlledHost initial={500} min={1} />);
    const input = screen.getByLabelText('Quota') as HTMLInputElement;

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');

    fireEvent.change(input, { target: { value: '3000' } });
    expect(input.value).toBe('3000');

    fireEvent.change(input, { target: { value: '42' } });
    expect(input.value).toBe('42');
  });

  it('NI-006/007/008/025: preserves valid 0, validates min/max on blur, and clears error on valid input', () => {
    render(<ControlledHost initial={10} min={1} max={100} integer required validateOnBlur />);
    const input = screen.getByLabelText('Quota') as HTMLInputElement;

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '0' } });
    expect(input.value).toBe('0');
    fireEvent.blur(input);
    expect(screen.getByText('Quota must be at least 1.')).toBeTruthy();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '200' } });
    fireEvent.blur(input);
    expect(screen.getByText('Quota cannot exceed 100.')).toBeTruthy();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '50' } });
    expect(screen.queryByText(/must be|cannot exceed/)).toBeNull();
  });

  it('NI-012/013/021: supports decimals, negative values when enabled, and thousand formatting on blur', () => {
    render(<ControlledHost initial={1000} allowDecimal allowNegative formatThousandsOnBlur />);
    const input = screen.getByLabelText('Quota') as HTMLInputElement;

    expect(input.value).toBe('1,000');
    fireEvent.focus(input);
    expect(input.value).toBe('1000');

    fireEvent.change(input, { target: { value: '-12.5' } });
    expect(input.value).toBe('-12.5');
    expect(screen.getByTestId('committed').textContent).toBe('-12.5');
  });

  it('NI-014/015/016/024: validates empty, NaN, and Infinity safely before submit', () => {
    expect(validateNumericDraft('', { required: true, label: 'Screens' })).toBe('Screens is required.');
    expect(validateNumericDraft('', { required: false, label: 'Optional' })).toBeNull();
    expect(validateNumericDraft(Number.NaN, { label: 'Screens' })).toBe('Screens must be a valid number.');
    expect(validateNumericDraft(Number.POSITIVE_INFINITY, { label: 'Screens' })).toBe('Screens must be a valid number.');
    expect(commitNumericDraft('')).toBeUndefined();
    expect(commitNumericDraft(Number.NaN)).toBeUndefined();
    expect(commitNumericDraft(500)).toBe(500);
    expect(parseNumericDraft('12.', { allowDecimal: true })).toBe(12);
  });

  it('NI-023: respects disabled state', () => {
    const onValueChange = vi.fn();
    render(<NumericInput label="Locked" value={100} onValueChange={onValueChange} disabled />);
    const input = screen.getByLabelText('Locked') as HTMLInputElement;
    expect(input.disabled).toBe(true);
  });
});
