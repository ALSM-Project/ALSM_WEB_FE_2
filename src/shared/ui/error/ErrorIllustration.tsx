import React from 'react';
import type { ErrorIllustrationVariant } from './types';

export interface ErrorIllustrationProps {
  variant: ErrorIllustrationVariant;
  className?: string;
}

/**
 * Enterprise vector illustrations for ALSM error states.
 * Purely decorative (aria-hidden="true"), using navy (#244A70 / #14263F)
 * and neutral slate tones with consistent 1.5px strokes.
 */
export const ErrorIllustration: React.FC<ErrorIllustrationProps> = ({
  variant,
  className = '',
}) => {
  const sizeClass = 'w-[120px] h-[120px] sm:w-[152px] sm:h-[152px] mx-auto select-none shrink-0';

  const renderSvg = () => {
    switch (variant) {
      case 'access-denied':
        return (
          <svg viewBox="0 0 160 160" fill="none" className="w-full h-full" aria-hidden="true">
            {/* Subtle enterprise geometric backdrop */}
            <circle cx="80" cy="80" r="68" stroke="#E2E8F0" strokeWidth="1.25" strokeDasharray="4 4" />
            <circle cx="80" cy="80" r="52" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.25" />
            {/* Corner geometric ticks */}
            <path d="M24 40H32M28 36V44" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M128 118H136M132 114V122" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="130" cy="38" r="2.5" fill="#CBD5E1" />
            <circle cx="30" cy="122" r="2.5" fill="#CBD5E1" />
            {/* Enterprise Shield */}
            <path
              d="M80 30L116 44V76C116 99.5 100.6 119.8 80 128C59.4 119.8 44 99.5 44 76V44L80 30Z"
              fill="#FFFFFF"
              stroke="#244A70"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M80 37L109 48.5V75.5C109 95.1 96.4 112.1 80 119.5C63.6 112.1 51 95.1 51 75.5V48.5L80 37Z"
              fill="#F8FAFC"
              stroke="#CBD5E1"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            {/* Padlock inside Shield */}
            <path
              d="M70 74V66C70 60.477 74.477 56 80 56C85.523 56 90 60.477 90 66V74"
              stroke="#244A70"
              strokeWidth="2.25"
              strokeLinecap="round"
            />
            <rect
              x="64"
              y="74"
              width="32"
              height="24"
              rx="4"
              fill="#244A70"
              stroke="#14263F"
              strokeWidth="1.5"
            />
            <circle cx="80" cy="84" r="2.75" fill="#FFFFFF" />
            <path d="M80 86.5V91" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );

      case 'not-found':
        return (
          <svg viewBox="0 0 160 160" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="80" cy="80" r="68" stroke="#E2E8F0" strokeWidth="1.25" strokeDasharray="4 4" />
            <circle cx="80" cy="80" r="52" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.25" />
            {/* Document */}
            <path
              d="M52 38C52 35.7909 53.7909 34 56 34H88L108 54V118C108 120.209 106.209 122 104 122H56C53.7909 122 52 120.209 52 118V38Z"
              fill="#FFFFFF"
              stroke="#244A70"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M88 34V54H108" stroke="#244A70" strokeWidth="1.75" strokeLinejoin="round" />
            {/* Document placeholder lines */}
            <path d="M64 68H92" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
            <path d="M64 78H84" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
            <path d="M64 88H76" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
            {/* Search Magnifier */}
            <circle cx="96" cy="96" r="18" fill="#FFFFFF" stroke="#244A70" strokeWidth="2.25" />
            <circle cx="96" cy="96" r="12" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.25" />
            <path d="M92 92L100 100M100 92L92 100" stroke="#64748B" strokeWidth="1.75" strokeLinecap="round" />
            <path d="M109 109L122 122" stroke="#14263F" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );

      case 'server-error':
        return (
          <svg viewBox="0 0 160 160" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="80" cy="80" r="68" stroke="#E2E8F0" strokeWidth="1.25" strokeDasharray="4 4" />
            <circle cx="80" cy="80" r="52" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.25" />
            {/* Server Rack Units */}
            <rect x="42" y="42" width="76" height="24" rx="4" fill="#FFFFFF" stroke="#244A70" strokeWidth="2" />
            <circle cx="54" cy="54" r="3" fill="#244A70" />
            <path d="M64 54H98" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
            <rect x="42" y="72" width="76" height="24" rx="4" fill="#FFFFFF" stroke="#244A70" strokeWidth="2" />
            <circle cx="54" cy="84" r="3" fill="#64748B" />
            <path d="M64 84H98" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
            <rect x="42" y="102" width="76" height="20" rx="4" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
            <path d="M64 112H92" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
            {/* Fault Badge */}
            <circle cx="112" cy="108" r="16" fill="#FFFFFF" stroke="#B91C1C" strokeWidth="2" />
            <path d="M112 101V109" stroke="#B91C1C" strokeWidth="2.25" strokeLinecap="round" />
            <circle cx="112" cy="114.5" r="1.5" fill="#B91C1C" />
          </svg>
        );

      case 'service-unavailable':
        return (
          <svg viewBox="0 0 160 160" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="80" cy="80" r="68" stroke="#E2E8F0" strokeWidth="1.25" strokeDasharray="4 4" />
            <circle cx="80" cy="80" r="52" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.25" />
            {/* Cloud / System Node */}
            <path
              d="M52 104H108C117.941 104 126 95.9411 126 86C126 76.7878 119.078 69.1932 110.149 68.126C106.794 55.4173 95.2178 46 81.5 46C65.2076 46 52 59.2076 52 75.5C52 76.4172 52.0418 77.3245 52.1235 78.2202C44.1424 79.8256 38 86.8858 38 95.35C38 100.127 44.268 104 52 104Z"
              fill="#FFFFFF"
              stroke="#244A70"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Clock / Pause indicator */}
            <circle cx="82" cy="80" r="15" fill="#F8FAFC" stroke="#244A70" strokeWidth="1.75" />
            <path d="M82 72V80L87 84" stroke="#B45309" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );

      case 'session-expired':
        return (
          <svg viewBox="0 0 160 160" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="80" cy="80" r="68" stroke="#E2E8F0" strokeWidth="1.25" strokeDasharray="4 4" />
            <circle cx="80" cy="80" r="52" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.25" />
            {/* Clock Face */}
            <circle cx="76" cy="80" r="34" fill="#FFFFFF" stroke="#244A70" strokeWidth="2" />
            <circle cx="76" cy="80" r="27" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.25" />
            <path d="M76 62V80L88 87" stroke="#244A70" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
            {/* Key / Security Badge */}
            <circle cx="110" cy="106" r="16" fill="#244A70" stroke="#FFFFFF" strokeWidth="2.5" />
            <circle cx="106" cy="106" r="4" stroke="#FFFFFF" strokeWidth="1.75" />
            <path d="M110 106H118M115 106V110" stroke="#FFFFFF" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        );

      case 'network-error':
        return (
          <svg viewBox="0 0 160 160" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="80" cy="80" r="68" stroke="#E2E8F0" strokeWidth="1.25" strokeDasharray="4 4" />
            <circle cx="80" cy="80" r="52" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.25" />
            {/* Signal Arcs */}
            <path
              d="M42 68C52.5 57.5 65.8 52 80 52C94.2 52 107.5 57.5 118 68"
              stroke="#244A70"
              strokeWidth="2.25"
              strokeLinecap="round"
            />
            <path
              d="M54 81C61.2 73.8 70.3 70 80 70C89.7 70 98.8 73.8 106 81"
              stroke="#64748B"
              strokeWidth="2.25"
              strokeLinecap="round"
            />
            <path
              d="M66 94C69.8 90.2 74.7 88 80 88C85.3 88 90.2 90.2 94 94"
              stroke="#94A3B8"
              strokeWidth="2.25"
              strokeLinecap="round"
            />
            <circle cx="80" cy="107" r="4.5" fill="#244A70" />
            {/* Diagonal disconnect slash */}
            <path d="M48 112L112 48" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
            <path d="M48 112L112 48" stroke="#B91C1C" strokeWidth="2.25" strokeLinecap="round" />
          </svg>
        );

      case 'generic':
      default:
        return (
          <svg viewBox="0 0 160 160" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="80" cy="80" r="68" stroke="#E2E8F0" strokeWidth="1.25" strokeDasharray="4 4" />
            <circle cx="80" cy="80" r="52" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.25" />
            <path
              d="M80 38L116 104H44L80 38Z"
              fill="#FFFFFF"
              stroke="#244A70"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M80 62V82" stroke="#244A70" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="80" cy="92" r="2.25" fill="#244A70" />
          </svg>
        );
    }
  };

  return (
    <div className={`${sizeClass} ${className}`} aria-hidden="true">
      {renderSvg()}
    </div>
  );
};

export default ErrorIllustration;
