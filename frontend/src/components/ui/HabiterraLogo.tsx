'use client';

import React from 'react';
import Link from 'next/link';

export function HabiterraLogo({
  href = '/',
  light = false,
  compact = false,
}: {
  href?: string;
  light?: boolean;
  compact?: boolean;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 group">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-[#244B3C] shadow-sm transition-transform duration-200 group-hover:scale-105">
        <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none" aria-hidden="true">
          <ellipse cx="18" cy="26" rx="12" ry="5" fill="#A8B9A0" />
          <path d="M18 8C13.5 11.5 11.5 16 11.5 19.5C11.5 23 14.4 25.5 18 25.5C21.6 25.5 24.5 23 24.5 19.5C24.5 16 22.5 11.5 18 8Z" fill="#FFFDF9" />
          <path d="M18 11.5V24" stroke="#244B3C" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M18 17L21.5 14.5" stroke="#244B3C" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="24" cy="11" r="2.8" fill="#EBC8C8" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={`text-lg font-extrabold tracking-tight ${
              light ? 'text-[#FFFDF9]' : 'text-[#244B3C]'
            }`}
          >
            HABITERRA
          </span>
          <span
            className={`text-[10px] font-medium tracking-wider uppercase ${
              light ? 'text-[#A8B9A0]' : 'text-[#907B67]'
            }`}
          >
            Grow Your World
          </span>
        </div>
      )}
    </Link>
  );
}
