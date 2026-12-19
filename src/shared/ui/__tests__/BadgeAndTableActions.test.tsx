import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Eye, Trash2 } from 'lucide-react';
import { Badge, formatBadgeLabel } from '../Badge';
import { TableActions } from '../TableActions';
import { DataTable, type Column } from '../DataTable';

describe('Badge wrapping & label normalization', () => {
  it('enforces single-line non-shrinking classes on compact badges', () => {
    render(<Badge variant="warning">Platform-Based</Badge>);
    const badge = screen.getByText('Platform-Based');
    expect(badge.className).toContain('inline-flex');
    expect(badge.className).toContain('items-center');
    expect(badge.className).toContain('justify-center');
    expect(badge.className).toContain('whitespace-nowrap');
    expect(badge.className).toContain('shrink-0');
    expect(badge.className).toContain('w-max');
  });

  it('normalizes business enum labels to concise presentation text', () => {
    expect(formatBadgeLabel('PLATFORM-BASED')).toBe('Platform-Based');
    expect(formatBadgeLabel('ENTERPRISE')).toBe('Enterprise');
    expect(formatBadgeLabel('ALSM_MANAGED')).toBe('Managed Services');
    expect(formatBadgeLabel('CUSTOMER_SELF_SERVICE')).toBe('Self-Service');
  });
});

describe('TableActions responsive overflow & link support', () => {
  it('renders semantic links when `to` is provided and collapses overflow into More actions', () => {
    const onDelete = vi.fn();
    render(
      <MemoryRouter>
        <TableActions
          maxVisible={2}
          actions={[
            {
              key: 'details',
              label: 'Details',
              to: '/admin/organizations/org-1',
              icon: <Eye className="w-3.5 h-3.5" />,
              onClick: vi.fn(),
            },
            {
              key: 'support',
              label: 'Support View',
              onClick: vi.fn(),
            },
            {
              key: 'delete',
              label: 'Delete Organisation',
              variant: 'danger',
              icon: <Trash2 className="w-3.5 h-3.5" />,
              onClick: onDelete,
            },
          ]}
        />
      </MemoryRouter>
    );

    const detailsLink = screen.getByRole('link', { name: 'Details' });
    expect(detailsLink).toHaveAttribute('href', '/admin/organizations/org-1');
    expect(detailsLink.className).toContain('whitespace-nowrap');
    expect(detailsLink.className).toContain('shrink-0');

    expect(screen.queryByText('Delete Organisation')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    const deleteItem = screen.getByRole('menuitem', { name: 'Delete Organisation' });
    fireEvent.click(deleteItem);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

describe('DataTable container sizing & alignment', () => {
  it('configures inline-size container query and aligns numeric columns right with tabular-nums', () => {
    interface OrgRow {
      id: string;
      name: string;
      members: number;
    }
    const cols: Column<OrgRow>[] = [
      { key: 'name', header: 'Organisation Name', minWidth: '220px' },
      { key: 'members', header: 'Members', numeric: true, minWidth: '80px', render: (r) => r.members },
    ];
    render(
      <DataTable
        columns={cols}
        data={[{ id: '1', name: 'Acme Corp', members: 24 }]}
        keyExtractor={(r) => r.id}
      />
    );

    const membersHeader = screen.getByRole('columnheader', { name: 'Members' });
    expect(membersHeader.className).toContain('text-right');
    expect(membersHeader.style.minWidth).toBe('80px');

    const membersCell = screen.getByText('24').closest('td');
    expect(membersCell?.className).toContain('text-right');
    expect(membersCell?.className).toContain('tabular-nums');

    const scrollWrapper = membersHeader.closest('div.overflow-x-auto') as HTMLElement | null;
    expect(scrollWrapper?.style.containerType).toBe('inline-size');
  });
});
