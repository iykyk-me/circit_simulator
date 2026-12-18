import React from 'react';

interface PicoLogoProps {
  className?: string;
}

export const PicoLogo: React.FC<PicoLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      aria-label="피코 클래스 로고"
    >
      {/* Pico Sky Squircle Background */}
      <rect x="6" y="6" width="116" height="116" rx="30" fill="#02A2EC" />

      {/* Chip Pins (Top, Bottom, Left, Right - 3 each) */}
      <g fill="#FFFFFF">
        <rect x="42" y="16" width="8" height="16" rx="4" />
        <rect x="60" y="16" width="8" height="16" rx="4" />
        <rect x="78" y="16" width="8" height="16" rx="4" />

        <rect x="42" y="96" width="8" height="16" rx="4" />
        <rect x="60" y="96" width="8" height="16" rx="4" />
        <rect x="78" y="96" width="8" height="16" rx="4" />

        <rect x="16" y="42" width="16" height="8" rx="4" />
        <rect x="16" y="60" width="16" height="8" rx="4" />
        <rect x="16" y="78" width="16" height="8" rx="4" />

        <rect x="96" y="42" width="16" height="8" rx="4" />
        <rect x="96" y="60" width="16" height="8" rx="4" />
        <rect x="96" y="78" width="16" height="8" rx="4" />
      </g>

      {/* White IC Chip Body */}
      <rect x="26" y="26" width="76" height="76" rx="18" fill="#FFFFFF" />

      {/* Yellow Pin-1 Accent Dot */}
      <circle cx="90" cy="38" r="4.5" fill="#FBBF24" />

      {/* Deep Navy Core */}
      <rect x="40" y="40" width="48" height="48" rx="12" fill="#0F172A" />

      {/* Mint Green Eyes & Smile */}
      <rect x="50" y="52" width="7.5" height="13" rx="3.75" fill="#2DD48F" />
      <rect x="70.5" y="52" width="7.5" height="13" rx="3.75" fill="#2DD48F" />
      <path
        d="M55 71.5C57.5 75.5 70.5 75.5 73 71.5"
        stroke="#2DD48F"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </svg>
  );
};
