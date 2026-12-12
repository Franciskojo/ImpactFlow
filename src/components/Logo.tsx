import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-12 h-12',
} as const;

export function Logo({ size = 'md', className = '' }: LogoProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} shrink-0 drop-shadow-sm ${className}`}
    >
      <defs>
        <linearGradient id="if-logo-grad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#if-logo-grad)" />
      <rect
        x="2.75"
        y="2.75"
        width="42.5"
        height="42.5"
        rx="12.25"
        stroke="white"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />
      {/* Letter I */}
      <rect x="13.5" y="14" width="4.5" height="20" rx="2.25" fill="white" />
      {/* Letter F */}
      <path
        d="M23 16.25C23 15.0074 24.0074 14 25.25 14H34.25C35.4926 14 36.5 15.0074 36.5 16.25C36.5 17.4926 35.4926 18.5 34.25 18.5H27.5V22.25H32.5C33.7426 22.25 34.75 23.2574 34.75 24.5C34.75 25.7426 33.7426 26.75 32.5 26.75H27.5V31.75C27.5 32.9926 26.4926 34 25.25 34C24.0074 34 23 32.9926 23 31.75V16.25Z"
        fill="white"
      />
      {/* Accent dot */}
      <circle cx="34.5" cy="31.75" r="2.25" fill="#A5F3FC" />
    </svg>
  );
}
