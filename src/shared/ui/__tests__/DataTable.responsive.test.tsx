import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { DataTable, type Column } from '../DataTable';

interface SampleRow {
  id: string;
  name: string;
  secondary: string;
}

const columns: Column<SampleRow>[] = [
  { key: 'name', header: 'Name' },
  { key: 'secondary', header: 'Secondary', hideBelow: 'lg' },
];

const rows: SampleRow[] = [
  { id: '1', name: 'Acme Corp', secondary: 'Internal Note' },
];

describe('DataTable responsive behavior', () => {
  it('applies hideBelow responsive classes to prioritized columns', () => {
    render(
      <DataTable
        columns={columns}
        data={rows}
        keyExtractor={(row) => row.id}
      />
    );

    const secondaryHeader = screen.getByRole('columnheader', { name: 'Secondary' });
    expect(secondaryHeader.className).toContain('hidden @[960px]:table-cell');
  });

  it('renders mobileCardRender container for small screens alongside desktop table', () => {
    render(
      <DataTable
        columns={columns}
        data={rows}
        keyExtractor={(row) => row.id}
        mobileCardRender={(row) => <div data-testid="mobile-card">{row.name}</div>}
      />
    );

    expect(screen.getByTestId('mobile-card')).toHaveTextContent('Acme Corp');
  });
});
