'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Compass,
  Expand,
  Hammer,
  Heart,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  PackageMinus,
  Plus,
  RotateCw,
  Route,
  Save,
  Smile,
  Store,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { CircularProgressRing, StatusPill } from '@/components/ui/UiElements';
import { CozyWorldCanvas } from '@/components/world/CozyWorldCanvas';
import { WorldAssetSprite } from '@/components/world/WorldSprites';
import { economyApi, extractApiError, worldApi } from '@/lib/api';
import type { InventoryItemEntry, WorldObjectEntry } from '@/types/habiterra';

function WorldBuilderContent() {
  const searchParams = useSearchParams();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [zoom, setZoom] = useState(1); // 1 = auto-fit full screen
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [statsOpen, setStatsOpen] = useState(false);

  const [hoverTile, setHoverTile] = useState<{ x: number; y: number } | null>(null);
  const [placingItemOverride, setPlacingItemOverride] = useState<
    InventoryItemEntry | null | undefined
  >(undefined);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [movingObjectId, setMovingObjectId] = useState<string | null>(null);
  const [draftObjects, setDraftObjects] = useState<WorldObjectEntry[] | null>(null);
  const [worldNameDraft, setWorldNameDraft] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const worldQuery = useQuery({
    queryKey: ['world'],
    queryFn: worldApi.get,
  });

  const inventoryQuery = useQuery({
    queryKey: ['inventory'],
    queryFn: economyApi.getInventory,
  });

  const placeParamId = searchParams.get('place');
  const paramMatch = useMemo(() => {
    if (!placeParamId || !inventoryQuery.data) return null;
    return (
      inventoryQuery.data.find((i) => i._id === placeParamId && i.quantityAvailable > 0) || null
    );
  }, [placeParamId, inventoryQuery.data]);

  const placingItem = placingItemOverride !== undefined ? placingItemOverride : paramMatch;
  const setPlacingItem = (item: InventoryItemEntry | null) => setPlacingItemOverride(item);
  const worldNameEdit = worldNameDraft ?? worldQuery.data?.world.name ?? '';
  const setWorldNameEdit = (val: string) => setWorldNameDraft(val);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['world'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['wallet'] });
    queryClient.invalidateQueries({ queryKey: ['marketplace'] });
  };

  const placeMutation = useMutation({
    mutationFn: ({ invId, x, y }: { invId: string; x: number; y: number }) =>
      economyApi.placeInventoryItem(invId, { x, y, rotation: 0 }),
    onSuccess: (res) => {
      setDraftObjects(null);
      invalidateAll();
      if (placingItem?.item.isRoad && placingItem.quantityAvailable > 1) {
        setPlacingItem({
          ...placingItem,
          quantityAvailable: placingItem.quantityAvailable - 1,
        });
      } else {
        setPlacingItem(null);
      }
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const quickBuyRoadMutation = useMutation({
    mutationFn: () =>
      economyApi.purchase({
        itemSlug: 'city-road',
        quantity: 3,
        idempotencyKey: `quick_road_${Date.now()}`,
      }),
    onSuccess: (res) => {
      invalidateAll();
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const saveLayoutMutation = useMutation({
    mutationFn: ({ layout, worldName }: { layout: WorldObjectEntry[]; worldName?: string }) =>
      worldApi.saveLayout({
        worldName: worldName ?? (worldNameEdit.trim() || undefined),
        objects: layout.map((o) => ({
          id: o._id,
          x: o.x,
          y: o.y,
          rotation: o.rotation,
        })),
      }),
    onSuccess: (res) => {
      setDraftObjects(null);
      setWorldNameDraft(null);
      invalidateAll();
      setHasUnsavedChanges(false);
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const removeMutation = useMutation({
    mutationFn: (objectId: string) => worldApi.removeObject(objectId),
    onSuccess: (res) => {
      setDraftObjects(null);
      invalidateAll();
      setSelectedObjectId(null);
      setMovingObjectId(null);
      pushToast(res.message, 'info');
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const expandMutation = useMutation({
    mutationFn: worldApi.expand,
    onSuccess: (res) => {
      setDraftObjects(null);
      invalidateAll();
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const world = worldQuery.data?.world;
  const objects = draftObjects || worldQuery.data?.objects || [];
  const availableInventory = useMemo(
    () => (inventoryQuery.data || []).filter((i) => i.quantityAvailable > 0 && i.item),
    [inventoryQuery.data]
  );

  const selectedObject = objects.find((o) => o._id === selectedObjectId) || null;
  const movingObject = objects.find((o) => o._id === movingObjectId) || null;

  const handleTileClick = (x: number, y: number) => {
    if (!world) return;

    if (placingItem) {
      placeMutation.mutate({ invId: placingItem._id, x, y });
      return;
    }

    if (movingObject) {
      const eps = 1e-6;
      const bounds = world.unlockedBounds || {
        minX: 0,
        minY: 0,
        maxX: world.gridWidth - 1,
        maxY: world.gridHeight - 1,
      };
      if (
        x < bounds.minX - eps ||
        y < bounds.minY - eps ||
        x + movingObject.width > bounds.maxX + 1 + eps ||
        y + movingObject.height > bounds.maxY + 1 + eps
      ) {
        pushToast('Outside your unlocked territory — expand your city (+1 row/col) to build here!', 'error');
        return;
      }
      const cc = world.cityCenter || { x: 11, y: 8, width: 2, height: 2 };
      const overlapsRect = (
        ax: number,
        ay: number,
        aw: number,
        ah: number,
        bx: number,
        by: number,
        bw: number,
        bh: number
      ) =>
        ax < bx + bw - eps &&
        ax + aw > bx + eps &&
        ay < by + bh - eps &&
        ay + ah > by + eps;

      const hitsCenter = overlapsRect(
        x,
        y,
        movingObject.width,
        movingObject.height,
        cc.x,
        cc.y,
        cc.width,
        cc.height
      );

      const overlaps = objects.some((o) => {
        if (o._id === movingObject._id) return false;
        return overlapsRect(
          x,
          y,
          movingObject.width,
          movingObject.height,
          o.x,
          o.y,
          o.width,
          o.height
        );
      });
      const blocked = world.blockedTiles.some(
        (b) =>
          overlapsRect(x, y, movingObject.width, movingObject.height, b.x, b.y, 1, 1) &&
          !(
            movingObject.itemSlug === 'wooden-bridge' &&
            (b.terrain === 'water' || b.terrain === 'pond')
          )
      );
      if (
        hitsCenter ||
        overlaps ||
        blocked ||
        x + movingObject.width > world.gridWidth + eps ||
        y + movingObject.height > world.gridHeight + eps
      ) {
        pushToast('Cannot move building onto an occupied, Town Hall, or water tile.', 'error');
        return;
      }

      const movedObjects = objects.map((o) =>
        o._id === movingObject._id ? { ...o, x, y } : o
      );
      setDraftObjects(movedObjects);
      setMovingObjectId(null);
      setHoverTile(null);
      setHasUnsavedChanges(true);
      saveLayoutMutation.mutate({ layout: movedObjects });
      pushToast('Move saved.', 'info');
    }
  };

  const handleRotateSelected = () => {
    if (!selectedObject) return;
    const nextRot = (((selectedObject.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270;
    const rotatedObjects = objects.map((o) =>
      o._id === selectedObject._id ? { ...o, rotation: nextRot } : o
    );
    setDraftObjects(rotatedObjects);
    setHasUnsavedChanges(true);
    saveLayoutMutation.mutate({ layout: rotatedObjects });
  };

  if (worldQuery.isLoading || !world) {
    return (
      <div className="flex h-[calc(100vh-80px)] items-center justify-center bg-[#5B8E3E]">
        <Loader2 className="h-8 w-8 animate-spin text-[#FFFDF9]" />
      </div>
    );
  }

  const expandCost = world.expansionLevel === 1 ? 250 : world.expansionLevel === 2 ? 500 : null;
  const metrics = world.cityMetrics;
  const bounds = world.unlockedBounds || {
    minX: 0,
    minY: 0,
    maxX: world.gridWidth - 1,
    maxY: world.gridHeight - 1,
  };
  const unlockedW = bounds.maxX - bounds.minX + 1;
  const unlockedH = bounds.maxY - bounds.minY + 1;

  const necessityBars = [
    { label: 'Road Connectivity', weight: '20%', value: metrics?.necessities.roadConnectivity ?? 100 },
    { label: 'Housing', weight: '15%', value: metrics?.necessities.housing ?? 0 },
    { label: 'Food & Markets', weight: '15%', value: metrics?.necessities.foodMarkets ?? 0 },
    { label: 'Water & Utilities', weight: '15%', value: metrics?.necessities.waterUtilities ?? 0 },
    { label: 'Nature & Recreation', weight: '15%', value: metrics?.necessities.natureRecreation ?? 0 },
    { label: 'Education & Healthcare', weight: '20%', value: metrics?.necessities.educationHealthcare ?? 0 },
  ];

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#5B8E3E] overflow-hidden'
          : 'relative w-full h-[calc(100vh-65px)] bg-[#5B8E3E] overflow-hidden'
      }
    >
      {/* Full-Screen 2D Pixel-Art Village Canvas */}
      <CozyWorldCanvas
        world={world}
        objects={objects}
        interactive
        fullScreenMode
        zoom={zoom}
        selectedObjectId={selectedObjectId}
        placingMode={
          placingItem
            ? {
                itemSlug: placingItem.itemSlug,
                width: placingItem.item.width,
                height: placingItem.item.height,
                name: placingItem.item.name,
                isRoad: placingItem.item.isRoad,
                requiresRoadAccess: placingItem.item.requiresRoadAccess,
              }
            : movingObject
            ? {
                itemSlug: movingObject.itemSlug,
                width: movingObject.width,
                height: movingObject.height,
                name: `Moving ${movingObject.itemSlug.replace(/-/g, ' ')}`,
                isRoad:
                  movingObject.itemSlug === 'city-road' ||
                  movingObject.itemSlug === 'wooden-bridge',
                movingObjectId: movingObject._id,
                rotation: movingObject.rotation,
              }
            : null
        }
        hoverTile={hoverTile}
        onTileHover={setHoverTile}
        onTileClick={handleTileClick}
        onObjectClick={(obj) => {
          setPlacingItem(null);
          setMovingObjectId(null);
          setSelectedObjectId((prev) => (prev === obj._id ? null : obj._id));
        }}
      />

      {/* Floating Compact Top HUD */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-[#D6BFA5]/70 bg-[#FFFDF9]/95 px-3.5 py-2 shadow-lg backdrop-blur-sm">
          <input
            value={worldNameEdit}
            onChange={(e) => {
              setWorldNameEdit(e.target.value);
              setHasUnsavedChanges(true);
            }}
            className="w-36 sm:w-44 font-[var(--font-display)] text-base font-bold text-[#244B3C] bg-transparent border-b border-transparent focus:border-[#D6BFA5] focus:outline-none"
            aria-label="Town name"
          />
          <StatusPill health={world.islandHealth} />
          <button
            onClick={() => setStatsOpen((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F3DEDC] px-3 py-1 text-xs font-bold text-[#594536] hover:bg-[#EBC8C8] cursor-pointer"
          >
            <Smile className="h-3.5 w-3.5 text-[#244B3C]" />
            Happiness {metrics?.happinessScore ?? 55}/100
          </button>
          <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-[#F7F1E8] px-2.5 py-1 text-[11px] font-bold text-[#594536]">
            <Users className="h-3 w-3 text-[#244B3C]" />
            {unlockedW}×{unlockedH} Area
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#D6BFA5]/70 bg-[#FFFDF9]/95 px-2.5 py-1.5 shadow-lg backdrop-blur-sm">
          <button
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
            className="rounded-xl p-1.5 text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            onClick={() => setZoom(1)}
            className="rounded-xl px-2 py-1 text-xs font-bold text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
            title="Fit to screen"
          >
            Fit ({Math.round(zoom * 100)}%)
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
            className="rounded-xl p-1.5 text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          {expandCost && (
            <button
              onClick={() => expandMutation.mutate()}
              disabled={expandMutation.isPending}
              className="inline-flex items-center gap-1 rounded-xl bg-[#A8B9A0]/30 px-3 py-1.5 text-xs font-bold text-[#19392E] hover:bg-[#A8B9A0]/50 cursor-pointer"
              title="Expands 1 row up/down and 1 column left/right"
            >
              <Expand className="h-3.5 w-3.5" />
              Expand ({expandCost})
            </button>
          )}

          {hasUnsavedChanges && (
            <button
              onClick={() => saveLayoutMutation.mutate({ layout: objects })}
              disabled={saveLayoutMutation.isPending}
              className="inline-flex items-center gap-1 rounded-xl bg-[#244B3C] px-3.5 py-1.5 text-xs font-bold text-[#FFFDF9] hover:bg-[#19392E] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
          )}

          <button
            onClick={() => setDockOpen((d) => !d)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
              dockOpen ? 'bg-[#244B3C] text-[#FFFDF9]' : 'bg-[#F7F1E8] text-[#594536]'
            }`}
          >
            <Hammer className="h-3.5 w-3.5" />
            Build
          </button>

          <button
            onClick={() => setIsFullscreen((f) => !f)}
            className="rounded-xl bg-[#F7F1E8] p-1.5 text-[#244B3C] hover:bg-[#D6BFA5]/30 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Placement Mode Banner */}
      {placingItem && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full bg-[#244B3C] px-5 py-2.5 text-xs font-semibold text-[#FFFDF9] shadow-xl">
          <span>
            Click open grass inside the white dashed border to place{' '}
            <strong>{placingItem.item.name}</strong> ({placingItem.item.width}×
            {placingItem.item.height})
          </span>
          <button
            onClick={() => setPlacingItem(null)}
            className="rounded-full bg-[#FFFDF9]/20 px-3 py-1 font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* Moving Mode Banner */}
      {movingObject && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full bg-[#244B3C] px-5 py-2.5 text-xs font-semibold text-[#FFFDF9] shadow-xl">
          <span className="capitalize">
            Click highlighted area inside the white dashed border to move{' '}
            <strong>{movingObject.itemSlug.replace(/-/g, ' ')}</strong> ({movingObject.width}×
            {movingObject.height})
          </span>
          <button
            onClick={() => {
              setMovingObjectId(null);
              setHoverTile(null);
            }}
            className="rounded-full bg-[#FFFDF9]/20 px-3 py-1 font-bold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Floating Selected Object Inspector */}
      {selectedObject && !movingObject && (
        <div className="absolute bottom-4 left-4 z-30 w-72 rounded-2xl border border-[#244B3C]/40 bg-[#FFFDF9]/95 p-4 shadow-xl backdrop-blur-sm space-y-3">
          <div className="flex items-center justify-between">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                selectedObject.isConnectedToRoad
                  ? 'bg-[#A8B9A0]/30 text-[#19392E]'
                  : 'bg-[#F3DEDC] text-[#9b4444]'
              }`}
            >
              {selectedObject.isConnectedToRoad ? 'Connected & Operational' : 'Needs Road Access'}
            </span>
            <button
              onClick={() => setSelectedObjectId(null)}
              className="rounded-full p-1 text-[#907B67] hover:bg-[#F7F1E8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-[#F7F1E8] p-1.5">
              <WorldAssetSprite
                spriteKey={selectedObject.itemSlug}
                width={selectedObject.width}
                height={selectedObject.height}
                health={world.islandHealth}
                rotation={selectedObject.rotation}
              />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#244B3C] capitalize">
                {selectedObject.itemSlug.replace(/-/g, ' ')}
              </h3>
              <p className="text-[11px] text-[#907B67]">
                {selectedObject.width}×{selectedObject.height} · ({selectedObject.x},{' '}
                {selectedObject.y})
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => {
                setMovingObjectId(selectedObject._id);
                pushToast('Click any open spot inside unlocked bounds to move.', 'info');
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#F7F1E8] py-2 text-xs font-bold text-[#244B3C] hover:bg-[#A8B9A0]/25 cursor-pointer"
            >
              <Move className="h-3.5 w-3.5" />
              Move
            </button>
            <button
              onClick={handleRotateSelected}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#F7F1E8] py-2 text-xs font-bold text-[#244B3C] hover:bg-[#A8B9A0]/25 cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Rotate
            </button>
            <button
              onClick={() => removeMutation.mutate(selectedObject._id)}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#F3DEDC] py-2 text-xs font-bold text-[#9b4444] cursor-pointer"
            >
              <PackageMinus className="h-3.5 w-3.5" />
              Store
            </button>
          </div>
        </div>
      )}

      {/* Floating Collapsible Construction Dock */}
      {dockOpen && (
        <div className="absolute top-18 right-3 bottom-3 z-20 w-68 max-w-[85vw] flex flex-col rounded-3xl border border-[#D6BFA5]/70 bg-[#FFFDF9]/95 p-4 shadow-xl backdrop-blur-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#244B3C]">Construction Dock</h3>
            <div className="flex items-center gap-2">
              <Link
                href="/marketplace"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#244B3C] hover:underline"
              >
                <Store className="h-3 w-3" />
                Shop
              </Link>
              <button
                onClick={() => setDockOpen(false)}
                className="rounded-full p-1 text-[#907B67] hover:bg-[#F7F1E8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <button
            onClick={() => quickBuyRoadMutation.mutate()}
            disabled={quickBuyRoadMutation.isPending}
            className="mb-3 w-full flex items-center justify-between rounded-2xl border border-[#D6BFA5] bg-[#F7F1E8] px-3 py-2 text-xs font-bold text-[#244B3C] hover:bg-[#D6BFA5]/25 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Route className="h-3.5 w-3.5" />
              3× Village Roads
            </span>
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#244B3C] px-2 py-0.5 text-[10px] text-[#FFFDF9]">
              <Plus className="h-3 w-3" /> 45
            </span>
          </button>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {availableInventory.length === 0 ? (
              <div className="rounded-2xl bg-[#F7F1E8] p-4 text-center space-y-2">
                <p className="text-xs font-semibold text-[#594536]">
                  All owned buildings and roads are placed!
                </p>
                <Link
                  href="/marketplace"
                  className="inline-block rounded-xl bg-[#244B3C] px-3.5 py-2 text-xs font-bold text-[#FFFDF9]"
                >
                  Open Marketplace
                </Link>
              </div>
            ) : (
              availableInventory.map((inv) => {
                const active = placingItem?._id === inv._id;
                return (
                  <button
                    key={inv._id}
                    onClick={() => {
                      setSelectedObjectId(null);
                      setMovingObjectId(null);
                      setPlacingItem(active ? null : inv);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-2xl border p-2 text-left transition cursor-pointer ${
                      active
                        ? 'border-[#244B3C] bg-[#A8B9A0]/25'
                        : 'border-[#D6BFA5]/50 bg-[#F7F1E8]/70 hover:bg-[#F7F1E8]'
                    }`}
                  >
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-[#FFFDF9] p-1">
                      <WorldAssetSprite
                        spriteKey={inv.item.spriteKey}
                        width={inv.item.width}
                        height={inv.item.height}
                        health={world.islandHealth}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#244B3C]">
                        {inv.item.name}
                      </p>
                      <p className="text-[10px] text-[#907B67]">
                        {inv.quantityAvailable} ready · {inv.item.width}×{inv.item.height}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Slide-Over City Happiness & Necessities Drawer */}
      {statsOpen && (
        <div className="absolute top-18 left-3 bottom-3 z-30 w-96 max-w-[92vw] overflow-y-auto rounded-3xl border border-[#D6BFA5]/70 bg-[#FFFDF9]/97 p-5 shadow-2xl backdrop-blur-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#907B67]">
                City Necessities Engine
              </p>
              <h3 className="text-lg font-bold text-[#244B3C]">Happiness & Coverage</h3>
            </div>
            <button
              onClick={() => setStatsOpen(false)}
              className="rounded-full p-1.5 text-[#907B67] hover:bg-[#F7F1E8] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[#F7F1E8] p-4">
            <div className="space-y-1 text-xs">
              <p className="font-bold text-[#244B3C]">
                Capacity: {metrics?.populationCapacity ?? 0} residents
              </p>
              <p className="text-[#594536]">
                Connected: {metrics?.connectedBuildingsCount ?? 0} /{' '}
                {metrics?.totalBuildingsRequiringRoad ?? 0} buildings
              </p>
              <p className="text-[11px] text-[#907B67]">
                Strongest: <strong>{metrics?.strongestNecessity}</strong>
              </p>
              <p className="text-[11px] text-[#907B67]">
                Weakest: <strong>{metrics?.weakestNecessity}</strong>
              </p>
            </div>
            <CircularProgressRing
              percentage={metrics?.happinessScore ?? 55}
              size={78}
              strokeWidth={7}
              sublabel="Happy"
            />
          </div>

          <div className="space-y-2.5">
            {necessityBars.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-[#244B3C]">
                    {item.label} <span className="text-[#907B67]">({item.weight})</span>
                  </span>
                  <span className="font-bold text-[#594536]">{item.value}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#F7F1E8] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#244B3C]"
                    style={{ width: `${item.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase text-[#907B67] inline-flex items-center gap-1">
              <Compass className="h-3.5 w-3.5 text-[#244B3C]" />
              Recommendations
            </p>
            {(metrics?.recommendations || []).map((rec, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-2xl bg-[#F7F1E8] px-3 py-2.5 text-xs text-[#594536]"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-[#244B3C] shrink-0 mt-0.5" />
                <span>{rec}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1 border-t border-[#D6BFA5]/40 pt-3 text-xs text-[#594536]">
            <p className="font-bold text-[#907B67] inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5 text-[#244B3C]" />
              Why Happiness Is {metrics?.happinessScore ?? 55}/100
            </p>
            {(metrics?.happinessExplanation || []).map((line, i) => (
              <p key={i}>• {line}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function WorldPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-80px)] items-center justify-center bg-[#5B8E3E]">
          <Loader2 className="h-7 w-7 animate-spin text-[#FFFDF9]" />
        </div>
      }
    >
      <WorldBuilderContent />
    </Suspense>
  );
}
