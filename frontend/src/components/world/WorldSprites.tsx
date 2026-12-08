'use client';

import React from 'react';
import { getRoadTilePath, getWorldAsset } from '@/lib/worldAssetRegistry';
import type { IslandHealth } from '@/types/habiterra';

export function PixelRoadTile({
  n,
  e,
  s,
  w,
  connected = true,
}: {
  n: boolean;
  e: boolean;
  s: boolean;
  w: boolean;
  connected?: boolean;
}) {
  const mask = (n ? 1 : 0) | (e ? 2 : 0) | (s ? 4 : 0) | (w ? 8 : 0);
  const src = getRoadTilePath(mask);

  return (
    <img
      src={src}
      alt="Village road tile"
      draggable={false}
      className="block h-full w-full select-none"
      style={{
        imageRendering: 'pixelated',
        filter: connected ? undefined : 'saturate(0.65) brightness(0.92)',
      }}
    />
  );
}

export function WorldAssetSprite({
  spriteKey,
  health = 'steady',
  rotation = 0,
  className = 'w-full h-full',
}: {
  spriteKey: string;
  health?: IslandHealth;
  rotation?: 0 | 90 | 180 | 270;
  width?: number;
  height?: number;
  className?: string;
}) {
  const asset = getWorldAsset(spriteKey);
  const isSlowed = health === 'slowed';
  const flipped = rotation === 90 || rotation === 180 || rotation === 270;

  return (
    <div className={`flex items-center justify-center ${className}`}>
      <img
        src={asset.path}
        alt={asset.name}
        width={asset.pixelWidth}
        height={asset.pixelHeight}
        draggable={false}
        className="max-h-full max-w-full object-contain select-none"
        style={{
          imageRendering: 'pixelated',
          transform: flipped ? 'scaleX(-1)' : undefined,
          filter: isSlowed
            ? 'saturate(0.72) brightness(0.95)'
            : health === 'flourishing'
            ? 'contrast(1.03)'
            : undefined,
        }}
      />
    </div>
  );
}
