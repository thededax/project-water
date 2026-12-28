import React from 'react';
import { BRAND } from '../config/brand';

interface BrandMarkProps {
  variant?: 'light' | 'dark' | 'mono';
  size?: number;
  withWordmark?: boolean;
  subtitle?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  variant = 'light',
  size = 32,
  withWordmark = false,
  subtitle,
}) => {
  const primary = variant === 'dark' ? '#FFFFFF' : variant === 'mono' ? 'currentColor' : '#0C4A5B';
  const accent = variant === 'dark' ? '#F59E0B' : variant === 'mono' ? 'currentColor' : '#B45309';
  const textClass = variant === 'dark' ? 'text-white' : 'text-ink';
  const subClass = variant === 'dark' ? 'text-white/75' : 'text-slate-600';

  const mark = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label={BRAND.displayName}
      className="shrink-0"
    >
      <rect x="22" y="7" width="20" height="7" rx="2" fill={primary} />
      <rect x="24" y="16" width="16" height="4" rx="1" fill={primary} />
      <path
        d="M16 27C16 23.134 19.134 20 23 20H41C44.866 20 48 23.134 48 27V51C48 54.314 45.314 57 42 57H22C18.686 57 16 54.314 16 51V27Z"
        fill="none"
        stroke={primary}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <rect x="23" y="33" width="18" height="4.5" rx="1.5" fill={primary} />
      <rect x="23" y="42.5" width="11" height="4.5" rx="1.5" fill={accent} />
      <rect x="37" y="42.5" width="4.5" height="4.5" rx="1" fill={primary} />
    </svg>
  );

  if (!withWordmark) return mark;

  return (
    <span className="inline-flex items-center gap-2.5">
      {mark}
      <span className="flex flex-col leading-tight">
        <span className={`text-[15px] font-bold tracking-tight ${textClass}`}>{BRAND.displayName}</span>
        {subtitle && <span className={`text-[11px] font-medium ${subClass}`}>{subtitle}</span>}
      </span>
    </span>
  );
};
