'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle } from 'lucide-react';
import { PixelRoadTile } from '@/components/world/WorldSprites';
import { getTerrainTilePath, getWorldAsset } from '@/lib/worldAssetRegistry';
import { screenToWorldCoordinates } from '@/lib/worldCoordinates';
import type { WorldData, WorldObjectEntry } from '@/types/habiterra';

const TILE_PX = 40;
const PIXEL_SCALE = TILE_PX / 32;

interface CozyWorldCanvasProps {
  world: WorldData;
  objects: WorldObjectEntry[];
  interactive?: boolean;
  fullScreenMode?: boolean;
  zoom?: number; // multiplier relative to auto-fit (1 = fit viewport)
  selectedObjectId?: string | null;
  placingMode?: {
    itemSlug: string;
    width: number;
    height: number;
    name: string;
    isRoad?: boolean;
    requiresRoadAccess?: boolean;
    movingObjectId?: string;
    rotation?: number;
  } | null;
  hoverTile?: { x: number; y: number } | null;
  onTileHover?: (coords: { x: number; y: number } | null) => void;
  onTileClick?: (x: number, y: number) => void;
  onObjectClick?: (obj: WorldObjectEntry) => void;
}

export function CozyWorldCanvas({
  world,
  objects,
  interactive = false,
  fullScreenMode = false,
  zoom = 1,
  selectedObjectId = null,
  placingMode = null,
  hoverTile = null,
  onTileHover,
  onTileClick,
  onObjectClick,
}: CozyWorldCanvasProps) {
  const cols = world.gridWidth;
  const rows = world.gridHeight;
  const health = world.islandHealth;
  const cityCenter = world.cityCenter || { x: 11, y: 8, width: 2, height: 2 };
  const bounds = world.unlockedBounds || { minX: 0, minY: 0, maxX: cols - 1, maxY: rows - 1 };
  const unlockedW = bounds.maxX - bounds.minX + 1;
  const unlockedH = bounds.maxY - bounds.minY + 1;

  const mapWidth = cols * TILE_PX;
  const mapHeight = rows * TILE_PX;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 640 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewportSize({
        width: el.clientWidth || 960,
        height: el.clientHeight || 640,
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute auto-fit scale so the map cleanly fills the viewport with zero right-edge clipping
  const fitScale = fullScreenMode
    ? Math.max(
        0.5,
        Math.min(
          (viewportSize.width - 24) / mapWidth,
          (viewportSize.height - 24) / mapHeight
        )
      )
    : Math.min((viewportSize.width - 16) / mapWidth, 1);

  const effectiveScale = Math.max(0.35, Math.min(2.2, fitScale * zoom));
  const scaledW = mapWidth * effectiveScale;
  const scaledH = mapHeight * effectiveScale;

  const isTileBlocked = (x: number, y: number) =>
    world.blockedTiles.find((t) => t.x === x && t.y === y);

  const isCityCenter = (x: number, y: number) =>
    x >= cityCenter.x &&
    x < cityCenter.x + cityCenter.width &&
    y >= cityCenter.y &&
    y < cityCenter.y + cityCenter.height;

  const getObjectAt = (x: number, y: number, excludeId?: string) =>
    objects.find(
      (o) =>
        o._id !== excludeId &&
        x >= o.x &&
        x < o.x + o.width &&
        y >= o.y &&
        y < o.y + o.height
    );

  const isRoadObject = (obj: WorldObjectEntry) =>
    obj.itemSlug === 'city-road' ||
    (typeof obj.itemId === 'object' && obj.itemId !== null && obj.itemId.isRoad);

  const roadKeySet = new Set<string>();
  const roadObjMap = new Map<string, WorldObjectEntry>();
  for (const obj of objects) {
    if (isRoadObject(obj)) {
      const k = `${obj.x},${obj.y}`;
      roadKeySet.add(k);
      roadObjMap.set(k, obj);
    }
  }

  const hasRoadOrCenter = (x: number, y: number) =>
    roadKeySet.has(`${x},${y}`) || isCityCenter(x, y);

  const isInsideUnlocked = (x: number, y: number) =>
    x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;

  const rectsOverlap = (
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ) => {
    const eps = 1e-6;
    return (
      ax < bx + bw - eps &&
      ax + aw > bx + eps &&
      ay < by + bh - eps &&
      ay + ah > by + eps
    );
  };

  const canPlaceAt = (x: number, y: number, w: number, h: number, slug?: string) => {
    const eps = 1e-6;
    if (
      x < bounds.minX - eps ||
      y < bounds.minY - eps ||
      x + w > bounds.maxX + 1 + eps ||
      y + h > bounds.maxY + 1 + eps
    ) {
      return false;
    }
    if (x < -eps || y < -eps || x + w > cols + eps || y + h > rows + eps) return false;
    if (rectsOverlap(x, y, w, h, cityCenter.x, cityCenter.y, cityCenter.width, cityCenter.height)) {
      return false;
    }
    const asset = slug ? getWorldAsset(slug) : null;
    for (const blocked of world.blockedTiles) {
      if (!rectsOverlap(x, y, w, h, blocked.x, blocked.y, 1, 1)) continue;
      const allowWater =
        asset?.placementRules.allowedOnTerrain.includes('water') &&
        (blocked.terrain === 'water' || blocked.terrain === 'pond');
      if (!allowWater) return false;
    }
    for (const obj of objects) {
      if (placingMode?.movingObjectId && obj._id === placingMode.movingObjectId) continue;
      if (rectsOverlap(x, y, w, h, obj.x, obj.y, obj.width, obj.height)) return false;
    }
    return true;
  };

  const nonRoadObjects = [...objects]
    .filter((o) => !isRoadObject(o))
    .sort((a, b) => a.y + a.height - (b.y + b.height) || a.x - b.x);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || placingMode) {
      dragRef.current = null;
      return;
    }
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      dragRef.current.moved = true;
      setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const mapSurfaceRef = useRef<HTMLDivElement | null>(null);

  const coordFromPointer = (e: { clientX: number; clientY: number }) => {
    const el = mapSurfaceRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const worldPoint = screenToWorldCoordinates(e.clientX, e.clientY, rect, cols, rows);
    if (!worldPoint) return null;
    const { x: gx, y: gy } = worldPoint;

    const cursorTileX = Math.max(0, Math.min(cols - 1, Math.floor(gx)));
    const cursorTileY = Math.max(0, Math.min(rows - 1, Math.floor(gy)));

    if (!placingMode) {
      return { x: cursorTileX, y: cursorTileY };
    }

    const w = placingMode.width;
    const h = placingMode.height;
    const step = placingMode.isRoad ? 1 : 0.25;
    const clampX = (x: number) =>
      Math.round(Math.max(0, Math.min(cols - w, x)) * 4) / 4;
    const clampY = (y: number) =>
      Math.round(Math.max(0, Math.min(rows - h, y)) * 4) / 4;
    const snap = (val: number) => Math.round(val / step) * step;

    const idealX = clampX(snap(gx - w / 2));
    const idealY = clampY(snap(gy - h / 2));

    if (canPlaceAt(idealX, idealY, w, h, placingMode.itemSlug)) {
      return { x: idealX, y: idealY };
    }

    // Search micro-steps around the cursor so grazing a neighboring wall hugs it cleanly
    const maxSteps = Math.round(1 / step);
    let best: { x: number; y: number; dist: number } | null = null;
    for (let sx = -maxSteps; sx <= maxSteps; sx++) {
      for (let sy = -maxSteps; sy <= maxSteps; sy++) {
        const cx = clampX(idealX + sx * step);
        const cy = clampY(idealY + sy * step);
        if (!canPlaceAt(cx, cy, w, h, placingMode.itemSlug)) continue;
        // Ensure candidate still overlaps/covers the cursor point so it never jumps away
        if (gx < cx - 0.5 || gx > cx + w + 0.5 || gy < cy - 0.5 || gy > cy + h + 0.5) {
          continue;
        }
        const dist = Math.hypot(cx + w / 2 - gx, cy + h / 2 - gy);
        if (!best || dist < best.dist) {
          best = { x: cx, y: cy, dist };
        }
      }
    }

    return best ? { x: best.x, y: best.y } : { x: idealX, y: idealY };
  };

  const centerAsset = getWorldAsset('city-center');
  const centerWidthPx = centerAsset.pixelWidth * PIXEL_SCALE;
  const centerHeightPx = centerAsset.pixelHeight * PIXEL_SCALE;

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`relative w-full overflow-hidden flex items-center justify-center select-none ${
        fullScreenMode
          ? 'h-full bg-[#5B8E3E]'
          : 'rounded-[24px] border border-[#598D3B]/40 bg-[#5B8E3E] py-3'
      } ${interactive && !placingMode ? 'cursor-grab active:cursor-grabbing' : ''}`}
      style={fullScreenMode ? undefined : { minHeight: '260px' }}
    >
      {interactive && (pan.x !== 0 || pan.y !== 0) && (
        <button
          type="button"
          onClick={() => setPan({ x: 0, y: 0 })}
          className="absolute bottom-4 left-4 z-30 rounded-full bg-[#FFFDF9]/95 border border-[#D6BFA5] px-3.5 py-1.5 text-xs font-bold text-[#244B3C] shadow-md cursor-pointer"
        >
          Recenter Camera
        </button>
      )}

      {/* Exact scaled bounding box with outer border so inner map surface aligns 1:1 with pixels */}
      <div
        style={{
          width: scaledW,
          height: scaledH,
          transform: `translate(${pan.x}px, ${pan.y}px)`,
        }}
        className="relative shrink-0 box-content rounded-[18px] overflow-hidden border-4 border-[#6A442B]/85 shadow-[0_24px_60px_-14px_rgba(20,45,25,0.55)]"
      >
        <div
          ref={mapSurfaceRef}
          onPointerMove={(e) => {
            if (!interactive || !placingMode) return;
            onTileHover?.(coordFromPointer(e));
          }}
          onPointerLeave={() => onTileHover?.(null)}
          onClick={(e) => {
            if (!interactive) return;
            if (dragRef.current?.moved) return;
            // Always resolve from the release/click event. Hover state may be stale on
            // touch input, after scrolling, or when the pointer moves between frames.
            const coord = coordFromPointer(e);
            if (!coord) return;
            const obj = getObjectAt(coord.x, coord.y);
            if (obj && !placingMode) {
              onObjectClick?.(obj);
            } else {
              onTileClick?.(coord.x, coord.y);
            }
          }}
          className="relative"
          style={{
            width: mapWidth,
            height: mapHeight,
            transform: `scale(${effectiveScale})`,
            transformOrigin: 'top left',
            touchAction: interactive && placingMode ? 'none' : undefined,
            filter: health === 'slowed' ? 'saturate(0.75) brightness(0.95)' : undefined,
          }}
        >
          {/* LAYER 1: Seamless Textured Pixel Grass, Wildflowers & Pond */}
          <div className="absolute inset-0 pointer-events-none">
            {Array.from({ length: rows }).map((_, y) =>
              Array.from({ length: cols }).map((__, x) => {
                const blocked = isTileBlocked(x, y);
                const locked = !isInsideUnlocked(x, y);
                return (
                  <div
                    key={`t-${x}-${y}`}
                    style={{
                      position: 'absolute',
                      left: x * TILE_PX,
                      top: y * TILE_PX,
                      width: TILE_PX,
                      height: TILE_PX,
                    }}
                  >
                    <img
                      src={getTerrainTilePath(x, y, blocked?.terrain)}
                      alt=""
                      draggable={false}
                      className="h-full w-full block"
                      style={{
                        imageRendering: 'pixelated',
                        filter: locked ? 'brightness(0.82) saturate(0.84)' : undefined,
                      }}
                    />
                  </div>
                );
              })
            )}
            {(bounds.minX > 0 ||
              bounds.minY > 0 ||
              bounds.maxX < cols - 1 ||
              bounds.maxY < rows - 1) && (
              <div
                style={{
                  position: 'absolute',
                  left: bounds.minX * TILE_PX,
                  top: bounds.minY * TILE_PX,
                  width: unlockedW * TILE_PX,
                  height: unlockedH * TILE_PX,
                  zIndex: 5,
                }}
                className="border-2 border-dashed border-[#FFFDF9]/70 rounded-md pointer-events-none"
              />
            )}
          </div>

          {/* LAYER 2: Auto-Tiled Sandy-Cobble Road PNGs & Timber Bridges */}
          {Array.from(roadObjMap.values()).map((road) => {
            const isBridge = road.itemSlug === 'wooden-bridge';
            const n = hasRoadOrCenter(road.x, road.y - 1);
            const e = hasRoadOrCenter(road.x + 1, road.y);
            const s = hasRoadOrCenter(road.x, road.y + 1);
            const w = hasRoadOrCenter(road.x - 1, road.y);
            const isSelected = selectedObjectId === road._id;

            return (
              <div
                key={road._id}
                onClick={(ev) => {
                  if (!interactive || placingMode) return;
                  ev.stopPropagation();
                  onObjectClick?.(road);
                }}
                style={{
                  position: 'absolute',
                  left: road.x * TILE_PX,
                  top: road.y * TILE_PX,
                  width: TILE_PX,
                  height: TILE_PX,
                  zIndex: 10,
                }}
                className={`${isSelected ? 'ring-2 ring-[#FFFDF9] z-20' : ''} ${
                  placingMode?.movingObjectId === road._id ? 'opacity-35' : ''
                } ${interactive ? 'cursor-pointer' : ''}`}
              >
                {isBridge ? (
                  <img
                    src={getWorldAsset('wooden-bridge').path}
                    alt="Timber Bridge"
                    draggable={false}
                    className="h-full w-full block"
                    style={{ imageRendering: 'pixelated' }}
                  />
                ) : (
                  <PixelRoadTile
                    n={n}
                    e={e}
                    s={s}
                    w={w}
                    connected={road.isConnectedToRoad !== false}
                  />
                )}
              </div>
            );
          })}

          {/* LAYER 3: City Center Town Hall */}
          <div
            style={{
              position: 'absolute',
              left: (cityCenter.x + cityCenter.width / 2) * TILE_PX,
              top: (cityCenter.y + cityCenter.height) * TILE_PX,
              width: centerWidthPx,
              height: centerHeightPx,
              transform: 'translate(-50%, -100%)',
              zIndex: (cityCenter.y + cityCenter.height) * 10 + 20,
            }}
            className="pointer-events-none"
            title="Willowvale Town Hall — City Road Hub"
          >
            <img
              src={centerAsset.path}
              alt={centerAsset.name}
              draggable={false}
              className="h-full w-full block"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>

          {/* LAYER 4: Bottom-Center Anchored, Depth-Sorted PNG Sprites */}
          {nonRoadObjects.map((obj) => {
            const asset = getWorldAsset(obj.itemSlug);
            const spriteW = asset.pixelWidth * PIXEL_SCALE;
            const spriteH = asset.pixelHeight * PIXEL_SCALE;
            const isSelected = selectedObjectId === obj._id;
            const disconnected = obj.isConnectedToRoad === false;
            const flipped = obj.rotation === 90 || obj.rotation === 180 || obj.rotation === 270;
            const isCenterAnchor = asset.anchor === 'center';

            return (
              <motion.div
                key={obj._id}
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.18 }}
                onClick={(ev) => {
                  if (!interactive || placingMode) return;
                  ev.stopPropagation();
                  onObjectClick?.(obj);
                }}
                style={
                  isCenterAnchor
                    ? {
                        position: 'absolute',
                        left: obj.x * TILE_PX,
                        top: obj.y * TILE_PX,
                        width: obj.width * TILE_PX,
                        height: obj.height * TILE_PX,
                        zIndex: (obj.y + obj.height) * 10 + (asset.layer === 'nature' ? 12 : 18),
                      }
                    : {
                        position: 'absolute',
                        left: (obj.x + obj.width / 2) * TILE_PX,
                        top: (obj.y + obj.height) * TILE_PX,
                        width: spriteW,
                        height: spriteH,
                        // Keep the footprint anchor separate from Framer Motion's
                        // animated transform so scale never drops the translation.
                        translate: '-50% -100%',
                        zIndex: (obj.y + obj.height) * 10 + 20,
                      }
                }
                className={`transition-transform ${
                  interactive && !placingMode ? 'cursor-pointer hover:brightness-105' : ''
                } ${placingMode?.movingObjectId === obj._id ? 'opacity-35' : ''} ${
                  isSelected ? 'ring-2 ring-[#FFFDF9] drop-shadow-lg' : ''
                }`}
                title={`${asset.name} (${
                  disconnected ? 'Disconnected — needs road access!' : 'Operational'
                })`}
              >
                <img
                  src={asset.path}
                  alt={asset.name}
                  draggable={false}
                  className="h-full w-full block select-none"
                  style={{
                    imageRendering: 'pixelated',
                    transform: flipped ? 'scaleX(-1)' : undefined,
                  }}
                />
                {disconnected && (
                  <span
                    className="absolute -top-1 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-[#FFFDF9] border border-[#9b4444] text-[#9b4444] shadow-sm"
                    title="Needs road access to Town Hall"
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                  </span>
                )}
              </motion.div>
            );
          })}

          {/* LAYER 5: Placement / Movement Ghost */}
          {placingMode && hoverTile && (
            (() => {
              const asset = getWorldAsset(placingMode.itemSlug);
              const valid = canPlaceAt(
                hoverTile.x,
                hoverTile.y,
                placingMode.width,
                placingMode.height,
                placingMode.itemSlug
              );
              const spriteW = asset.pixelWidth * PIXEL_SCALE;
              const spriteH = asset.pixelHeight * PIXEL_SCALE;
              const isCenterAnchor = asset.anchor === 'center';
              const ghostFlipped =
                placingMode.rotation === 90 ||
                placingMode.rotation === 180 ||
                placingMode.rotation === 270;
              return (
                <div
                  style={{
                    position: 'absolute',
                    left: hoverTile.x * TILE_PX,
                    top: hoverTile.y * TILE_PX,
                    width: placingMode.width * TILE_PX,
                    height: placingMode.height * TILE_PX,
                    zIndex: 999,
                  }}
                  className={`pointer-events-none border-2 rounded-sm ${
                    valid
                      ? 'border-[#FFFDF9] bg-[#244B3C]/35'
                      : 'border-[#9b4444] bg-[#EBC8C8]/75'
                  }`}
                >
                  <img
                    src={asset.path}
                    alt=""
                    draggable={false}
                    style={
                      isCenterAnchor
                        ? {
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            transform: ghostFlipped ? 'scaleX(-1)' : undefined,
                            imageRendering: 'pixelated',
                            opacity: 0.8,
                          }
                        : {
                            position: 'absolute',
                            left: '50%',
                            bottom: 0,
                            width: spriteW,
                            height: spriteH,
                            transform: ghostFlipped
                              ? 'translateX(-50%) scaleX(-1)'
                              : 'translateX(-50%)',
                            imageRendering: 'pixelated',
                            opacity: 0.8,
                          }
                    }
                  />
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
}
