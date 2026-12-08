'use client';

import React from 'react';
import { Coins } from 'lucide-react';

export function CoinPill({
  amount,
  size = 'md',
}: {
  amount: number;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    sm: 'px-2.5 py-1 text-xs gap-1.5',
    md: 'px-3.5 py-1.5 text-sm gap-2',
    lg: 'px-4 py-2 text-base gap-2',
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full border border-[#D6BFA5]/70 bg-[#F7F1E8] font-bold text-[#594536] shadow-xs ${sizes}`}
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#244B3C] text-[#FFFDF9]">
        <Coins className="h-3 w-3" />
      </span>
      <span>{amount.toLocaleString()}</span>
    </span>
  );
}

export function StatusPill({
  health,
}: {
  health: 'flourishing' | 'steady' | 'slowed' | 'recovering';
}) {
  const map = {
    flourishing: {
      label: 'Flourishing',
      bg: 'bg-[#A8B9A0]/30 text-[#19392E] border-[#A8B9A0]',
      dot: 'bg-[#244B3C]',
    },
    steady: {
      label: 'Steady Growth',
      bg: 'bg-[#D6BFA5]/30 text-[#594536] border-[#D6BFA5]',
      dot: 'bg-[#244B3C]',
    },
    slowed: {
      label: 'Resting / Slowed',
      bg: 'bg-[#F3DEDC] text-[#594536] border-[#EBC8C8]',
      dot: 'bg-[#907B67]',
    },
    recovering: {
      label: 'Recovering',
      bg: 'bg-[#EBC8C8]/45 text-[#244B3C] border-[#EBC8C8]',
      dot: 'bg-[#244B3C]',
    },
  }[health];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${map.bg}`}
    >
      <span className={`h-2 w-2 rounded-full ${map.dot}`} />
      {map.label}
    </span>
  );
}

export function CircularProgressRing({
  percentage,
  size = 96,
  strokeWidth = 9,
  label,
  sublabel,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
}) {
  const clamped = Math.min(100, Math.max(0, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F7F1E8"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#244B3C"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-extrabold text-[#244B3C] leading-none">
          {label ?? `${Math.round(clamped)}%`}
        </span>
        {sublabel && <span className="mt-1 text-[10px] font-medium text-[#907B67]">{sublabel}</span>}
      </div>
    </div>
  );
}
