import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GlobalConfirmHost, confirmDialog, promptDialog } from '../ConfirmationDialog';

describe('GlobalConfirmHost (confirmDialog + promptDialog)', () => {
  it('resolves true on confirm and false on cancel', async () => {
    render(<GlobalConfirmHost />);
    let promise!: Promise<boolean>;
    act(() => {
      promise = confirmDialog({
        title: 'Delete Project',
        description: 'Are you sure?',
        confirmLabel: 'Delete',
        variant: 'danger',
      });
    });

    expect(screen.getByText('Delete Project')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await promise).toBe(false);

    let promise2!: Promise<boolean>;
    act(() => {
      promise2 = confirmDialog({
        title: 'Delete Project',
        description: 'Are you sure?',
        confirmLabel: 'Delete',
        variant: 'danger',
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await promise2).toBe(true);
  });

  it('validates required promptDialog input and resolves value on submit', async () => {
    render(<GlobalConfirmHost />);
    let promise!: Promise<string | null>;
    act(() => {
      promise = promptDialog({
        title: 'Reject Draft',
        label: 'Reason',
        required: true,
        requiredMessage: 'Reason is required.',
        confirmLabel: 'Submit',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText('Reason is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'Incomplete clauses' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(async () => {
      expect(await promise).toBe('Incomplete clauses');
    });
  });
});
