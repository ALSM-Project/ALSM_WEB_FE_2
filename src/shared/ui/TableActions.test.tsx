import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { TableActions, type TableActionItem } from './TableActions';

describe('TableActions', () => {
  const buildActions = (onDetail = vi.fn(), onTransfer = vi.fn()): TableActionItem[] => [
    {
      key: 'allocate',
      label: 'Allocate Staff',
      variant: 'primary',
      primary: true,
      className: 'min-w-[126px]',
      to: '/team-lead/projects/1/allocate',
      onClick: vi.fn(),
    },
    {
      key: 'detail',
      label: 'Detail',
      ariaLabel: 'View project detail',
      variant: 'outline',
      onClick: onDetail,
    },
    {
      key: 'transfer',
      label: 'Transfer',
      variant: 'outline',
      onClick: onTransfer,
    },
  ];

  it('centers the action group horizontally and vertically and applies consistent primary className', () => {
    const { container } = render(
      <MemoryRouter>
        <TableActions actions={buildActions()} maxVisible={1} />
      </MemoryRouter>,
    );

    const group = container.firstElementChild as HTMLElement;
    expect(group.className).toContain('justify-center');
    expect(group.className).toContain('items-center');
    expect(group.className).not.toContain('justify-end');

    const primaryLink = screen.getByRole('link', { name: 'Allocate Staff' });
    expect(primaryLink.className).toContain('min-w-[126px]');
  });

  it('collapses secondary actions into the overflow menu and invokes callbacks cleanly', () => {
    const onDetail = vi.fn();
    render(
      <MemoryRouter>
        <TableActions actions={buildActions(onDetail)} maxVisible={1} />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Detail')).not.toBeInTheDocument();
    const moreBtn = screen.getByRole('button', { name: 'More actions' });
    fireEvent.click(moreBtn);

    const detailBtn = screen.getByRole('menuitem', { name: 'Detail' });
    fireEvent.click(detailBtn);
    expect(onDetail).toHaveBeenCalledTimes(1);
  });
});
