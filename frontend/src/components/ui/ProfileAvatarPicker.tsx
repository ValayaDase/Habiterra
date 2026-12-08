'use client';

import React, { useState } from 'react';
import { Check } from 'lucide-react';
import {
  DEFAULT_AVATAR_URL,
  PROFILE_AVATARS,
  resolveAvatarUrl,
} from '@/lib/profileAvatars';

interface ProfileAvatarPickerProps {
  value?: string;
  onChange: (avatarUrl: string) => void;
  label?: string;
}

export function ProfileAvatarPicker({
  value,
  onChange,
  label = 'Choose Profile Avatar',
}: ProfileAvatarPickerProps) {
  const selectedUrl = resolveAvatarUrl(value);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold uppercase text-[#594536]">
          {label}
        </label>
        <span className="text-[11px] font-medium text-[#907B67]">
          Default: Avatar 1
        </span>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
        {PROFILE_AVATARS.map((avatar) => {
          const isSelected = selectedUrl === avatar.src;
          return (
            <button
              key={avatar.id}
              type="button"
              onClick={() => onChange(avatar.src)}
              aria-label={`Select ${avatar.label}`}
              aria-pressed={isSelected}
              className={`group relative flex flex-col items-center justify-center rounded-2xl border p-2 transition cursor-pointer ${
                isSelected
                  ? 'border-[#244B3C] bg-[#A8B9A0]/25 ring-2 ring-[#244B3C]/25 shadow-sm'
                  : 'border-[#D6BFA5]/70 bg-[#FFFDF9] hover:border-[#244B3C]/50 hover:bg-[#F7F1E8]/60'
              }`}
            >
              <div className="relative h-14 w-14 overflow-hidden rounded-full border border-[#D6BFA5]/60 bg-[#F7F1E8]">
                <img
                  src={avatar.src}
                  alt={avatar.label}
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="mt-1.5 text-[11px] font-semibold text-[#594536]">
                {avatar.label}
              </span>
              {isSelected && (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#244B3C] text-[#FFFDF9] shadow-xs">
                  <Check className="h-3 w-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function UserAvatar({
  avatarUrl,
  fullName,
  sizeClass = 'h-9 w-9',
}: {
  avatarUrl?: string;
  fullName: string;
  sizeClass?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const src = resolveAvatarUrl(avatarUrl || DEFAULT_AVATAR_URL);
  const initials = fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (imgError) {
    return (
      <div
        className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-[#244B3C] text-xs font-bold text-[#FFFDF9]`}
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 overflow-hidden rounded-full border border-[#D6BFA5]/70 bg-[#F7F1E8]`}
    >
      <img
        src={src}
        alt={fullName}
        onError={() => setImgError(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
