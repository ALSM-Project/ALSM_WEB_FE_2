import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Modal, type ModalSize } from '../Modal';
import { AuditDetailModal } from '@/features/admin/components/AuditDetailModal';

describe('Modal standardized sizing system', () => {
  it('defaults to md (640px) instead of stretching to 100vw', () => {
    render(
      <Modal isOpen onClose={vi.fn()} title="Default Modal">
        <p>Body content</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.style.maxWidth).toBe('min(640px, calc(100dvw - 32px))');
    expect(dialog.className).not.toContain('max-w-[calc(100vw-1.5rem)]');
  });

  it.each<[ModalSize, string]>([
    ['xs', 'min(360px, calc(100dvw - 32px))'],
    ['sm', 'min(480px, calc(100dvw - 32px))'],
    ['md', 'min(640px, calc(100dvw - 32px))'],
    ['lg', 'min(800px, calc(100dvw - 32px))'],
    ['xl', 'min(960px, calc(100dvw - 32px))'],
    ['2xl', 'min(1200px, calc(100dvw - 32px))'],
    ['full', 'calc(100dvw - 32px)'],
  ])('applies standardized maxWidth for size=%s', (size, expected) => {
    render(
      <Modal isOpen onClose={vi.fn()} title={`Modal ${size}`} size={size}>
        <p>Body</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.style.maxWidth).toBe(expected);
  });
});

describe('AuditDetailModal', () => {
  it('renders at xl (960px) with key-value metadata layout and sticky footer actions', () => {
    const onClose = vi.fn();
    render(
      <AuditDetailModal
        isOpen
        onClose={onClose}
        log={{
          id: '69c9a1234567890abcdef123',
          action: 'AUTH_LOGIN',
          actor: 'admin@alsm.dev',
          resourceType: 'AUTH',
          resourceId: '69c9a1234567890abcdef456',
          ipAddress: '::1',
          timestamp: '2026-12-16T16:00:00.000Z',
          metadata: {
            email: 'admin@alsm.dev',
            method: 'POST',
            userAgent:
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36',
          },
        }}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.style.maxWidth).toBe('min(960px, calc(100dvw - 32px))');
    expect(screen.getByText('Audit Log Entry Details')).toBeInTheDocument();
    expect(screen.getByText('email:')).toBeInTheDocument();
    expect(screen.getByText('method:')).toBeInTheDocument();
    expect(screen.getByText('userAgent:')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Raw JSON/i }));
    expect(screen.getByText(/Copy JSON/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
