import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Pagination } from '../Pagination';

describe('Pagination', () => {
  it('renders 0 records empty state without showing 1-10 of 0 and has no Go button', () => {
    render(<Pagination page={1} pageSize={10} total={0} onPageChange={vi.fn()} />);
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 0 of 0 records');
    expect(screen.getByTestId('pagination-summary').textContent).not.toContain('1–10');
    expect(screen.queryByRole('button', { name: /go/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'First page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Last page' })).toBeDisabled();
  });

  it('handles 1 record and boundary disables', () => {
    render(<Pagination page={1} pageSize={10} total={1} onPageChange={vi.fn()} />);
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 1–1 of 1 records');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Last page' })).toBeDisabled();
  });

  it('handles 10, 11, 100, and 1,000+ records accurately', () => {
    const { rerender } = render(<Pagination page={1} pageSize={10} total={10} onPageChange={vi.fn()} />);
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 1–10 of 10 records');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();

    rerender(<Pagination page={2} pageSize={10} total={11} onPageChange={vi.fn()} />);
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 11–11 of 11 records');

    rerender(<Pagination page={1} pageSize={25} total={1250} onPageChange={vi.fn()} />);
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 1–25 of 1,250 records');
  });

  it('allows clearing input, navigates only on Enter, validates range, and restores on blur', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={3} pageSize={10} total={247} onPageChange={onPageChange} />);
    const input = screen.getByLabelText('Current page number') as HTMLInputElement;

    // Clearing input should NOT force back to 1 or call API
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(onPageChange).not.toHaveBeenCalled();

    // Typing digits should NOT trigger navigation until Enter
    fireEvent.change(input, { target: { value: '5' } });
    expect(onPageChange).not.toHaveBeenCalled();

    // Blurring without Enter restores current page (3) and does not navigate
    fireEvent.blur(input);
    expect(input.value).toBe('3');
    expect(onPageChange).not.toHaveBeenCalled();

    // Enter commits valid page
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onPageChange).toHaveBeenCalledWith(5);

    // Invalid inputs on Enter: negative, decimal, letters, out of range, empty
    for (const bad of ['-2', '2.5', 'abc', '999', '']) {
      onPageChange.mockClear();
      fireEvent.change(input, { target: { value: bad } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onPageChange).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toBeInTheDocument();
    }

    // Blur clears error and restores page
    fireEvent.blur(input);
    expect(input.value).toBe('3');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('supports compact icon buttons with tooltips and Rows per page change', () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();
    render(
      <Pagination
        page={3}
        pageSize={10}
        total={100}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />,
    );

    const firstBtn = screen.getByRole('button', { name: 'First page' });
    const prevBtn = screen.getByRole('button', { name: 'Previous page' });
    const nextBtn = screen.getByRole('button', { name: 'Next page' });
    const lastBtn = screen.getByRole('button', { name: 'Last page' });

    expect(firstBtn).toHaveAttribute('title', 'First page');
    expect(prevBtn).toHaveAttribute('title', 'Previous page');
    expect(nextBtn).toHaveAttribute('title', 'Next page');
    expect(lastBtn).toHaveAttribute('title', 'Last page');

    fireEvent.click(firstBtn);
    expect(onPageChange).toHaveBeenLastCalledWith(1);

    fireEvent.click(prevBtn);
    expect(onPageChange).toHaveBeenLastCalledWith(2);

    fireEvent.click(nextBtn);
    expect(onPageChange).toHaveBeenLastCalledWith(4);

    fireEvent.click(lastBtn);
    expect(onPageChange).toHaveBeenLastCalledWith(10);

    fireEvent.change(screen.getByLabelText('Rows per page:'), { target: { value: '25' } });
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });
});
