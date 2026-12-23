import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NativeSelect } from './NativeSelect';

const Harness = () => {
  const [v, setV] = useState('ALL');
  return (
    <NativeSelect aria-label="Type" variant="compact" value={v} onChange={(e) => setV(e.target.value)}>
      <option value="ALL">All Types</option>
      <option value="SS">Platform-Based Modernization</option>
      <option value="X" disabled>Disabled</option>
    </NativeSelect>
  );
};

describe('NativeSelect custom menu', () => {
  it('opens an independent listbox, selects an option and closes', () => {
    render(<Harness />);
    const select = screen.getByRole('combobox', { name: 'Type' });
    fireEvent.mouseDown(select);
    const list = screen.getByRole('listbox');
    expect(list).toBeInTheDocument();
    fireEvent.click(screen.getByText('Platform-Based Modernization', { selector: '[role="option"]' }));
    expect(select).toHaveValue('SS');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard open, navigate, choose and Escape', () => {
    render(<Harness />);
    const select = screen.getByRole('combobox', { name: 'Type' });
    fireEvent.keyDown(select, { key: 'Enter' });
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(select).toHaveValue('SS');
    fireEvent.keyDown(select, { key: ' ' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
