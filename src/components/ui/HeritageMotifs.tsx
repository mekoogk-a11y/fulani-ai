import React from 'react';

export function FulaniAiEmblem({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="12"
        className="stroke-[#9A3412] dark:stroke-[#D97706] fill-[#F8F5EE] dark:fill-[#1E1B18]"
        strokeWidth="2"
      />
      <path
        d="M32 10L54 32L32 54L10 32L32 10Z"
        className="stroke-[#B45309] dark:stroke-[#F59E0B]"
        strokeWidth="1.5"
      />
      <path
        d="M32 18L46 32L32 46L18 32L32 18Z"
        className="stroke-[#1E3A8A] dark:stroke-[#60A5FA]"
        strokeWidth="1.5"
      />
      <circle cx="32" cy="18" r="2.5" className="fill-[#9A3412] dark:fill-[#D97706]" />
      <circle cx="46" cy="32" r="2.5" className="fill-[#1E3A8A] dark:fill-[#60A5FA]" />
      <circle cx="32" cy="46" r="2.5" className="fill-[#9A3412] dark:fill-[#D97706]" />
      <circle cx="18" cy="32" r="2.5" className="fill-[#1E3A8A] dark:fill-[#60A5FA]" />
      <circle cx="32" cy="32" r="4.5" className="fill-[#9A3412] dark:fill-[#D97706]" />
    </svg>
  );
}

export function WovenHairlineDivider() {
  return (
    <div className="max-w-[1200px] mx-auto px-6" aria-hidden="true">
      <div className="flex items-center gap-4">
        <div className="h-px flex-1 bg-[#E2DDD2] dark:bg-[#332E28]" />
        <svg viewBox="0 0 48 16" className="w-12 h-4 shrink-0" fill="none">
          <path
            d="M2 8L10 2L18 8L10 14L2 8Z"
            className="stroke-[#9A3412]/70 dark:stroke-[#D97706]/70"
            strokeWidth="1.25"
          />
          <path
            d="M16 8L24 2L32 8L24 14L16 8Z"
            className="stroke-[#1E3A8A]/70 dark:stroke-[#60A5FA]/70"
            strokeWidth="1.25"
          />
          <path
            d="M30 8L38 2L46 8L38 14L30 8Z"
            className="stroke-[#9A3412]/70 dark:stroke-[#D97706]/70"
            strokeWidth="1.25"
          />
        </svg>
        <div className="h-px flex-1 bg-[#E2DDD2] dark:bg-[#332E28]" />
      </div>
    </div>
  );
}
