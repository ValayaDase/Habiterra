export const PROFILE_AVATARS = [
  { id: 'profile1', label: 'Avatar 1', src: '/assets/profiles/profile1.png' },
  { id: 'profile2', label: 'Avatar 2', src: '/assets/profiles/profile2.png' },
  { id: 'profile3', label: 'Avatar 3', src: '/assets/profiles/profile3.png' },
  { id: 'profile4', label: 'Avatar 4', src: '/assets/profiles/profile4.png' },
  { id: 'profile5', label: 'Avatar 5', src: '/assets/profiles/profile5.png' },
  { id: 'profile6', label: 'Avatar 6', src: '/assets/profiles/profile6.png' },
] as const;

export const DEFAULT_AVATAR_URL = PROFILE_AVATARS[0].src;

export function resolveAvatarUrl(avatarUrl?: string | null): string {
  const trimmed = avatarUrl?.trim();
  if (!trimmed) return DEFAULT_AVATAR_URL;
  return trimmed;
}
