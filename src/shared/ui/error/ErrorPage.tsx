import React, { useId } from 'react';
import { ErrorIllustration } from './ErrorIllustration';
import { ErrorActions } from './ErrorActions';
import type { ErrorIllustrationVariant, ErrorPageProps } from './types';

const TYPE_TO_ILLUSTRATION: Record<NonNullable<ErrorPageProps['type']>, ErrorIllustrationVariant> = {
  'access-denied': 'access-denied',
  'not-found': 'not-found',
  'server-error': 'server-error',
  'service-unavailable': 'service-unavailable',
  'session-expired': 'session-expired',
  'network-error': 'network-error',
  'render-error': 'server-error',
  generic: 'generic',
};

/**
 * Unified enterprise ErrorPage layout for ALSM.
 * Centers content within the available workspace area (accounting for sidebar when present)
 * or full viewport when `fullPage` is true.
 */
export const ErrorPage: React.FC<ErrorPageProps> = ({
  type = 'generic',
  statusCode,
  category,
  title,
  description,
  illustration,
  primaryAction,
  secondaryAction,
  assistance,
  referenceId,
  fullPage = false,
  className = '',
  children,
}) => {
  const headingId = useId();
  const descId = useId();

  const resolvedCategory =
    category ?? (statusCode ? `ERROR ${statusCode}` : undefined);

  const renderIllustration = () => {
    if (React.isValidElement(illustration)) {
      return (
        <div className="mx-auto flex items-center justify-center" aria-hidden="true">
          {illustration}
        </div>
      );
    }
    const variant: ErrorIllustrationVariant =
      typeof illustration === 'string'
        ? (illustration as ErrorIllustrationVariant)
        : TYPE_TO_ILLUSTRATION[type] ?? 'generic';
    return <ErrorIllustration variant={variant} />;
  };

  const containerClass = fullPage
    ? 'min-h-screen w-full bg-[#F6F8FB] flex items-center justify-center px-4 py-10 sm:px-6'
    : 'min-h-[calc(100vh-8rem)] w-full flex items-center justify-center px-4 py-8 sm:px-6 sm:py-12';

  return (
    <section
      aria-labelledby={headingId}
      aria-describedby={descId}
      className={`${containerClass} ${className}`}
    >
      <div className="w-full max-w-[520px] mx-auto flex flex-col items-center text-center">
        <div className="mb-6">{renderIllustration()}</div>

        {resolvedCategory && (
          <p className="font-mono text-[12px] sm:text-[13px] font-semibold uppercase tracking-[0.08em] text-[#244A70] mb-2.5">
            {resolvedCategory}
          </p>
        )}

        <h1
          id={headingId}
          className="text-[22px] sm:text-[28px] font-bold tracking-tight text-[#17263A] leading-tight mb-3"
        >
          {title}
        </h1>

        <p
          id={descId}
          className="text-[14px] sm:text-[16px] text-[#526071] leading-relaxed max-w-[460px] mb-7"
        >
          {description}
        </p>

        {(primaryAction || secondaryAction) && (
          <ErrorActions
            primaryAction={primaryAction}
            secondaryAction={secondaryAction}
            className="mb-6"
          />
        )}

        {children}

        {referenceId && (
          <div className="mt-2 inline-flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-[12px] text-[#64748B]">
            <span className="font-medium text-[#526071]">Reference ID:</span>
            <code className="font-mono text-[#17263A] select-all">{referenceId}</code>
          </div>
        )}

        {assistance && (
          <div className="mt-6 pt-5 border-t border-[#E2E8F0] w-full max-w-[440px]">
            <p className="text-[13px] sm:text-[14px] font-semibold text-[#17263A] mb-1">
              {assistance.title}
            </p>
            <p className="text-[13px] sm:text-[14px] text-[#64748B] leading-relaxed">
              {assistance.description}
            </p>
            {assistance.action && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={assistance.action.onClick}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#244A70] hover:text-[#14283F] underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#244A70]/30 rounded"
                >
                  {assistance.action.icon && <span aria-hidden="true">{assistance.action.icon}</span>}
                  <span>{assistance.action.label}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default ErrorPage;
