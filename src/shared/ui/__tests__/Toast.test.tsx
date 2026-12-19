import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GlobalToaster, notify } from '../Toast';

describe('Global Notification System (notify + GlobalToaster)', () => {
  beforeEach(() => {
    notify.dismiss();
    vi.useRealTimers();
  });

  it('renders success, error, warning, and info notifications', () => {
    render(<GlobalToaster />);
    act(() => {
      notify.success('Project created successfully.');
      notify.error('Unable to save changes.', { title: 'Save Failed' });
      notify.warning('Approaching quota limit.');
    });

    expect(screen.getByText('Project created successfully.')).toBeInTheDocument();
    expect(screen.getByText('Save Failed')).toBeInTheDocument();
    expect(screen.getByText('Unable to save changes.')).toBeInTheDocument();
    expect(screen.getByText('Approaching quota limit.')).toBeInTheDocument();
  });

  it('prevents duplicate consecutive notifications within dedupe window', () => {
    render(<GlobalToaster />);
    act(() => {
      notify.error('Network connection lost.');
      notify.error('Network connection lost.');
    });

    expect(screen.getAllByText('Network connection lost.')).toHaveLength(1);
  });

  it('limits simultaneously visible toasts to 3', () => {
    render(<GlobalToaster />);
    act(() => {
      notify.info('First');
      notify.info('Second');
      notify.info('Third');
      notify.info('Fourth');
    });

    expect(screen.queryByText('First')).not.toBeInTheDocument();
    expect(screen.getByText('Second')).toBeInTheDocument();
    expect(screen.getByText('Third')).toBeInTheDocument();
    expect(screen.getByText('Fourth')).toBeInTheDocument();
  });

  it('transitions loading toast to success and error via notify.promise', async () => {
    render(<GlobalToaster />);
    await act(async () => {
      await notify.promise(Promise.resolve('ok'), {
        loading: 'Uploading...',
        success: 'Upload complete.',
        error: 'Upload failed.',
      });
    });
    expect(screen.getByText('Upload complete.')).toBeInTheDocument();

    await act(async () => {
      await expect(
        notify.promise(Promise.reject(new Error('boom')), {
          loading: 'Exporting...',
          success: 'Exported.',
          error: 'Export failed.',
        }),
      ).rejects.toThrow('boom');
    });
    expect(screen.getByText('Export failed.')).toBeInTheDocument();
  });

  it('dismisses notification when close button is clicked', async () => {
    render(<GlobalToaster />);
    act(() => {
      notify.info('Dismiss me');
    });
    const closeBtn = screen.getByRole('button', { name: /close notification/i });
    fireEvent.click(closeBtn);
    await waitFor(() => {
      expect(screen.queryByText('Dismiss me')).not.toBeInTheDocument();
    });
  });
});
