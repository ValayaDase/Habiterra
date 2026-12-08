'use client';

import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CloudRain, Sparkles } from 'lucide-react';
import { PixelRoadTile } from '@/components/world/WorldSprites';
import { getTerrainTilePath, getWorldAsset } from '@/lib/worldAssetRegistry';
import type { WorldData, WorldObjectEntry } from '@/types/habiterra';

const TILE_PX = 40;
const PIXEL_SCALE = TILE_PX / 32; // Native PNGs are authored at 32px per tile

interface CozyWorldCanvasProps {
  world: WorldData;
  objects: WorldObjectEntry[];
  interactive?: boolean;
  zoom?: number;
  selectedObjectId?: string | null;
  placingMode?: {
    itemSlug: string;
    width: number;
    height: number;
    name: string;
    isRoad?: boolean;
    requiresRoadAccess?: boolean;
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

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const mapWidth = cols * TILE_PX;
  const mapHeight = rows * TILE_PX;

  const isTileBlocked = (x: number, y: number) =>
    world.blockedTiles.find((t) => t.x === x && t.y === y);

  const isCityCenter = (x: number, y: number) =>
    x >= cityCenter.x &&
    x < cityCenter.x + cityCenter.width &&
    y >= cityCenter.y &&
    y < cityCenter.y + cityCenter.height;

  const getObjectAt = (x: number, y: number) =>
    objects.find(
      (o) => x >= o.x && x < o.x + o.width && y >= o.y && y < o.y + o.height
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

  const canPlaceAt = (x: number, y: number, w: number, h: number, slug?: string) => {
    if (
      x < bounds.minX ||
      y < bounds.minY ||
      x + w - 1 > bounds.maxX ||
      y + h - 1 > bounds.maxY
    ) {
      return false;
    }
    if (x < 0 || y < 0 || x + w > cols || y + h > rows) return false;
    const asset = slug ? getWorldAsset(slug) : null;
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) {
        const tx = x + dx;
        const ty = y + dy;
        if (isCityCenter(tx, ty)) return false;
        const blocked = isTileBlocked(tx, ty);
        if (blocked) {
          const allowWater =
            asset?.placementRules.allowedOnTerrain.includes('water') &&
            (blocked.terrain === 'water' || blocked.terrain === 'pond');
          if (!allowWater) return false;
        }
        if (getObjectAt(tx, ty)) return false;
      }
    }
    return true;
  };

  // Depth-sorted non-road objects (bottom-edge Y primary, X secondary)
  const nonRoadObjects = [...objects]
    .filter((o) => !isRoadObject(o))
    .sort((a, b) => a.y + a.height - (b.y + b.height) || a.x - b.x);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || placingMode) return;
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

  const coordFromMouse = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / zoom;
    const relY = (e.clientY - rect.top) / zoom;
    const tx = Math.floor(relX / TILE_PX);
    const ty = Math.floor(relY / TILE_PX);
    if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return null;
    return { x: tx, y: ty };
  };

  const centerAsset = getWorldAsset('city-center');
  const centerWidthPx = centerAsset.pixelWidth * PIXEL_SCALE;
  const centerHeightPx = centerAsset.pixelHeight * PIXEL_SCALE;

  return (
    <div className="relative overflow-hidden rounded-[28px] border border-[#D6BFA5]/60 bg-[#F7F1E8] p-3 sm:p-4 select-none">
      {/* Top atmospheric strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#FFFDF9]/95 px-3.5 py-1 border border-[#D6BFA5]/60 text-[#594536] font-semibold shadow-2xs">
          {health === 'flourishing' ? (
            <>
              <Sparkles className="h-3.5 w-3.5 text-[#244B3C]" />
              <span>
                {world.name} · Flourishing · Happiness {world.cityMetrics?.happinessScore ?? 55}/100
              </span>
            </>
          ) : health === 'slowed' ? (
            <>
              <CloudRain className="h-3.5 w-3.5 text-[#907B67]" />
              <span>
                {world.name} · Resting Mist · Complete a recovery mission to brighten your town
              </span>
            </>
          ) : (
            <span>
              {world.name} · {unlockedW}×{unlockedH} Unlocked ({cols}×{rows} Map) · Happiness{' '}
              {world.cityMetrics?.happinessScore ?? 55}/100
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {interactive && (pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              onClick={() => setPan({ x: 0, y: 0 })}
              className="rounded-full bg-[#FFFDF9] border border-[#D6BFA5] px-3 py-1 text-[11px] font-bold text-[#244B3C] cursor-pointer"
            >
              Center Camera
            </button>
          )}
          {placingMode && (
            <span className="rounded-full bg-[#244B3C] px-3 py-1 text-xs font-semibold text-[#FFFDF9]">
              Placing {placingMode.name} ({placingMode.width}×{placingMode.height})
            </span>
          )}
        </div>
      </div>

      {/* Seamless 2D Pixel-Art PNG Tilemap Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative overflow-auto rounded-[24px] border-2 border-[#598D3B]/40 shadow-inner ${
          interactive && !placingMode ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        style={{ backgroundColor: '#598D3B', minHeight: interactive ? '470px' : '320px' }}
      >
        <div className="flex items-center justify-center p-5 min-w-full min-h-full">
          <div
            onMouseMove={(e) => {
              if (!interactive || !placingMode) return;
              onTileHover?.(coordFromMouse(e));
            }}
            onMouseLeave={() => onTileHover?.(null)}
            onClick={(e) => {
              if (!interactive) return;
              if (dragRef.current?.moved) return;
              const coord = coordFromMouse(e);
              if (!coord) return;
              const obj = getObjectAt(coord.x, coord.y);
              if (obj && !placingMode) {
                onObjectClick?.(obj);
              } else {
                onTileClick?.(coord.x, coord.y);
              }
            }}
            className="relative rounded-[18px] overflow-hidden shadow-[0_24px_50px_-14px_rgba(25,57,46,0.55)] border-4 border-[#6A442B]/80"
            style={{
              width: mapWidth,
              height: mapHeight,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              filter: health === 'slowed' ? 'saturate(0.75) brightness(0.95)' : undefined,
            }}
          >
            {/* LAYER 1: Seamless Textured Pixel Grass, Wildflowers, Water & Cliffs */}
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
                          filter: locked ? 'brightness(0.76) saturate(0.78)' : undefined,
                        }}
                      />
                    </div>
                  );
                })
              )}
              {/* Soft territory boundary outline showing expandable outer rows/columns */}
              {(bounds.minX > 0 || bounds.minY > 0 || bounds.maxX < cols - 1 || bounds.maxY < rows - 1) && (
                <div
                  style={{
                    position: 'absolute',
                    left: bounds.minX * TILE_PX,
                    top: bounds.minY * TILE_PX,
                    width: unlockedW * TILE_PX,
                    height: unlockedH * TILE_PX,
                    zIndex: 5,
                  }}
                  className="border-2 border-dashed border-[#FFFDF9]/75 rounded-md pointer-events-none"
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
                    interactive ? 'cursor-pointer' : ''
                  }`}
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

            {/* LAYER 3: Bottom-Center Anchored City Center Town Hall (2x2) */}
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
                          transform: 'translate(-50%, -100%)',
                          zIndex: (obj.y + obj.height) * 10 + 20,
                        }
                  }
                  className={`transition-transform ${
                    interactive && !placingMode ? 'cursor-pointer hover:brightness-105' : ''
                  } ${isSelected ? 'ring-2 ring-[#FFFDF9] drop-shadow-lg' : ''}`}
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

            {/* LAYER 5: Placement / Movement Footprint Ghost */}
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
                      style={{
                        position: 'absolute',
                        left: '50%',
                        bottom: 0,
                        width: spriteW,
                        height: spriteH,
                        transform: 'translateX(-50%)',
                        imageRendering: 'pixelated',
                        opacity: 0.78,
                      }}
                    />
                  </div>
                );
              })()
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
