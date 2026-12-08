'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Compass,
  Expand,
  Heart,
  Loader2,
  Move,
  PackageMinus,
  Plus,
  RotateCw,
  Route,
  Save,
  Smile,
  Store,
  Users,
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

  const [zoom, setZoom] = useState(0.78);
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
      // Keep road tool selected if more roads remain in inventory for fluid road painting!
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
    mutationFn: () =>
      worldApi.saveLayout({
        worldName: worldNameEdit.trim() || undefined,
        objects: objects.map((o) => ({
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
      const bounds = world.unlockedBounds || {
        minX: 0,
        minY: 0,
        maxX: world.gridWidth - 1,
        maxY: world.gridHeight - 1,
      };
      if (
        x < bounds.minX ||
        y < bounds.minY ||
        x + movingObject.width - 1 > bounds.maxX ||
        y + movingObject.height - 1 > bounds.maxY
      ) {
        pushToast('Outside your unlocked territory — expand your city (+1 row/col) to build here!', 'error');
        return;
      }
      const cc = world.cityCenter || { x: 11, y: 8, width: 2, height: 2 };
      const hitsCenter =
        x < cc.x + cc.width &&
        x + movingObject.width > cc.x &&
        y < cc.y + cc.height &&
        y + movingObject.height > cc.y;

      const overlaps = objects.some((o) => {
        if (o._id === movingObject._id) return false;
        const xOverlap = x < o.x + o.width && x + movingObject.width > o.x;
        const yOverlap = y < o.y + o.height && y + movingObject.height > o.y;
        return xOverlap && yOverlap;
      });
      const blocked = world.blockedTiles.some(
        (b) =>
          b.x >= x &&
          b.x < x + movingObject.width &&
          b.y >= y &&
          b.y < y + movingObject.height &&
          !(movingObject.itemSlug === 'wooden-bridge' && (b.terrain === 'water' || b.terrain === 'pond'))
      );
      if (
        hitsCenter ||
        overlaps ||
        blocked ||
        x + movingObject.width > world.gridWidth ||
        y + movingObject.height > world.gridHeight
      ) {
        pushToast('Cannot move building onto an occupied, City Center, or water tile.', 'error');
        return;
      }

      setDraftObjects((prev) =>
        (prev || objects).map((o) => (o._id === movingObject._id ? { ...o, x, y } : o))
      );
      setMovingObjectId(null);
      setHasUnsavedChanges(true);
      pushToast('Moved! Click "Save City" to recalculate road connectivity & happiness.', 'info');
    }
  };

  const handleRotateSelected = () => {
    if (!selectedObject) return;
    const nextRot = (((selectedObject.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270;
    setDraftObjects((prev) =>
      (prev || objects).map((o) =>
        o._id === selectedObject._id ? { ...o, rotation: nextRot } : o
      )
    );
    setHasUnsavedChanges(true);
  };

  if (worldQuery.isLoading || !world) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#244B3C]" />
      </div>
    );
  }

  const expandCost = world.expansionLevel === 1 ? 250 : world.expansionLevel === 2 ? 500 : null;
  const metrics = world.cityMetrics;

  const necessityBars = [
    { label: 'Road Connectivity', weight: '20%', value: metrics?.necessities.roadConnectivity ?? 100 },
    { label: 'Housing', weight: '15%', value: metrics?.necessities.housing ?? 0 },
    { label: 'Food & Markets', weight: '15%', value: metrics?.necessities.foodMarkets ?? 0 },
    { label: 'Water & Utilities', weight: '15%', value: metrics?.necessities.waterUtilities ?? 0 },
    { label: 'Nature & Recreation', weight: '15%', value: metrics?.necessities.natureRecreation ?? 0 },
    { label: 'Education & Healthcare', weight: '20%', value: metrics?.necessities.educationHealthcare ?? 0 },
  ];

  return (
    <div className="space-y-6">
      {/* City Header Controls */}
      <div className="habiterra-panel p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={worldNameEdit}
            onChange={(e) => {
              setWorldNameEdit(e.target.value);
              setHasUnsavedChanges(true);
            }}
            className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-[#244B3C] bg-transparent border-b border-transparent focus:border-[#D6BFA5] focus:outline-none px-1"
            aria-label="City name"
          />
          <StatusPill health={world.islandHealth} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3DEDC] px-3 py-1 text-xs font-bold text-[#594536]">
            <Smile className="h-3.5 w-3.5 text-[#244B3C]" />
            Happiness {metrics?.happinessScore ?? 55}/100
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F1E8] px-3 py-1 text-xs font-bold text-[#594536]">
            <Users className="h-3.5 w-3.5 text-[#244B3C]" />
            Capacity {metrics?.populationCapacity ?? 0}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))}
            className="rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] p-2 text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            onClick={() => setZoom(0.85)}
            className="rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-[#594536]"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
            className="rounded-xl border border-[#D6BFA5] bg-[#FFFDF9] p-2 text-[#594536] hover:bg-[#F7F1E8] cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          {expandCost && (
            <button
              onClick={() => expandMutation.mutate()}
              disabled={expandMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#A8B9A0] bg-[#A8B9A0]/25 px-4 py-2 text-xs font-bold text-[#19392E] hover:bg-[#A8B9A0]/40 cursor-pointer"
            >
              <Expand className="h-3.5 w-3.5" />
              Expand City ({expandCost} coins)
            </button>
          )}

          <button
            onClick={() => saveLayoutMutation.mutate()}
            disabled={!hasUnsavedChanges || saveLayoutMutation.isPending}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-5 py-2 text-xs font-bold transition cursor-pointer ${
              hasUnsavedChanges
                ? 'bg-[#244B3C] text-[#FFFDF9] hover:bg-[#19392E]'
                : 'bg-[#D6BFA5]/40 text-[#907B67] cursor-default'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            Save City
          </button>
        </div>
      </div>

      {/* Main Split: 2D Top-Down City Map + Placement / Inspector Panel */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <CozyWorldCanvas
            world={world}
            objects={objects}
            interactive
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
        </div>

        {/* Right Controls: Selected Object + Construction Dock */}
        <div className="lg:col-span-4 space-y-5">
          {selectedObject && (
            <div className="habiterra-card p-5 space-y-3 border-[#244B3C]">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
                  Selected Structure
                </p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    selectedObject.isConnectedToRoad
                      ? 'bg-[#A8B9A0]/30 text-[#19392E]'
                      : 'bg-[#F3DEDC] text-[#9b4444]'
                  }`}
                >
                  {selectedObject.isConnectedToRoad ? 'Connected & Operational' : 'Needs Road Access'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 rounded-2xl bg-[#F7F1E8] p-2">
                  <WorldAssetSprite
                    spriteKey={selectedObject.itemSlug}
                    width={selectedObject.width}
                    height={selectedObject.height}
                    health={world.islandHealth}
                    rotation={selectedObject.rotation}
                  />
                </div>
                <div>
                  <h3 className="font-bold text-[#244B3C] capitalize">
                    {selectedObject.itemSlug.replace(/-/g, ' ')}
                  </h3>
                  <p className="text-xs text-[#907B67]">
                    Footprint {selectedObject.width}×{selectedObject.height} · ({selectedObject.x},{' '}
                    {selectedObject.y})
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  onClick={() => {
                    setMovingObjectId(selectedObject._id);
                    pushToast('Click any open terrain spot to move this building.', 'info');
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

          {/* Construction Dock */}
          <div className="habiterra-panel p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#244B3C]">Construction Dock</h3>
              <Link
                href="/marketplace"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#244B3C] hover:underline"
              >
                <Store className="h-3.5 w-3.5" />
                Marketplace
              </Link>
            </div>

            {/* Quick Buy Roads Shortcut */}
            <button
              onClick={() => quickBuyRoadMutation.mutate()}
              disabled={quickBuyRoadMutation.isPending}
              className="w-full flex items-center justify-between rounded-2xl border border-[#D6BFA5] bg-[#F7F1E8] px-3.5 py-2.5 text-xs font-bold text-[#244B3C] hover:bg-[#D6BFA5]/25 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Route className="h-4 w-4" />
                Quick-Buy 3× Paved Roads
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#244B3C] px-2.5 py-0.5 text-[11px] text-[#FFFDF9]">
                <Plus className="h-3 w-3" /> 45 Coins
              </span>
            </button>

            {placingItem && (
              <div className="rounded-2xl bg-[#244B3C] p-3 text-xs text-[#FFFDF9] flex items-center justify-between">
                <span>
                  Placing: <strong>{placingItem.item.name}</strong>
                </span>
                <button
                  onClick={() => setPlacingItem(null)}
                  className="rounded-lg bg-[#FFFDF9]/20 px-2 py-1 font-bold"
                >
                  Done
                </button>
              </div>
            )}

            {availableInventory.length === 0 ? (
              <div className="rounded-2xl bg-[#F7F1E8] p-5 text-center space-y-2">
                <p className="text-xs font-semibold text-[#594536]">
                  All owned buildings and roads are placed!
                </p>
                <Link
                  href="/marketplace"
                  className="inline-block rounded-xl bg-[#244B3C] px-4 py-2 text-xs font-bold text-[#FFFDF9]"
                >
                  Purchase Buildings
                </Link>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {availableInventory.map((inv) => {
                  const active = placingItem?._id === inv._id;
                  return (
                    <button
                      key={inv._id}
                      onClick={() => {
                        setSelectedObjectId(null);
                        setMovingObjectId(null);
                        setPlacingItem(active ? null : inv);
                      }}
                      className={`w-full flex items-center gap-3 rounded-2xl border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-[#244B3C] bg-[#A8B9A0]/25'
                          : 'border-[#D6BFA5]/50 bg-[#F7F1E8]/65 hover:bg-[#F7F1E8]'
                      }`}
                    >
                      <div className="h-11 w-11 shrink-0 rounded-xl bg-[#FFFDF9] p-1">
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
                        <p className="text-[11px] text-[#907B67]">
                          {inv.quantityAvailable} ready · {inv.item.width}×{inv.item.height}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#244B3C] px-2.5 py-1 text-[10px] font-bold text-[#FFFDF9]">
                        {active ? 'Active' : 'Place'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* City Necessities & Happiness Engine Dashboard */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Happiness Score & 6 Weighted Necessities */}
        <div className="lg:col-span-7 habiterra-panel p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
                City Necessities Engine
              </span>
              <h3 className="text-xl font-bold text-[#244B3C]">
                City Happiness & Service Coverage
              </h3>
              <p className="text-xs text-[#907B67]">
                Separate from productivity consistency — only placed, road-connected operational buildings count.
              </p>
            </div>
            <CircularProgressRing
              percentage={metrics?.happinessScore ?? 55}
              size={84}
              strokeWidth={8}
              sublabel="Happiness"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            {necessityBars.map((item) => (
              <div key={item.label} className="rounded-2xl bg-[#F7F1E8] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#244B3C]">
                    {item.label}{' '}
                    <span className="font-normal text-[#907B67]">({item.weight})</span>
                  </span>
                  <span className="font-extrabold text-[#594536]">{item.value}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#FFFDF9] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      item.value >= 75
                        ? 'bg-[#244B3C]'
                        : item.value >= 40
                        ? 'bg-[#A8B9A0]'
                        : 'bg-[#EBC8C8]'
                    }`}
                    style={{ width: `${item.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs pt-1">
            <div className="rounded-2xl bg-[#A8B9A0]/20 p-3.5">
              <p className="font-bold text-[#19392E]">Strongest Necessity</p>
              <p className="mt-0.5 text-[#594536]">{metrics?.strongestNecessity}</p>
            </div>
            <div className="rounded-2xl bg-[#F3DEDC]/75 p-3.5">
              <p className="font-bold text-[#594536]">Weakest Necessity</p>
              <p className="mt-0.5 text-[#594536]">{metrics?.weakestNecessity}</p>
            </div>
          </div>
        </div>

        {/* City Needs, Missing Infrastructure & Explanation */}
        <div className="lg:col-span-5 habiterra-panel p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-[#244B3C]" />
            <h3 className="text-lg font-bold text-[#244B3C]">City Needs & Recommendations</h3>
          </div>

          <div className="space-y-2.5">
            {(metrics?.recommendations || []).map((rec, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-2xl border border-[#D6BFA5]/50 bg-[#F7F1E8]/75 px-3.5 py-3 text-xs text-[#594536]"
              >
                <AlertTriangle className="h-4 w-4 text-[#244B3C] shrink-0 mt-0.5" />
                <span className="font-medium">{rec}</span>
              </div>
            ))}
          </div>

          {(metrics?.missingInfrastructure?.length || 0) > 0 && (
            <div className="pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#907B67] mb-2">
                Missing Infrastructure
              </p>
              <div className="flex flex-wrap gap-1.5">
                {metrics?.missingInfrastructure.map((m) => (
                  <span
                    key={m}
                    className="rounded-full bg-[#F3DEDC] px-3 py-1 text-[11px] font-semibold text-[#594536]"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#D6BFA5]/40 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#907B67] inline-flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 text-[#244B3C]" />
              Why Happiness Is {metrics?.happinessScore ?? 55}/100
            </p>
            {(metrics?.happinessExplanation || []).map((line, i) => (
              <p key={i} className="text-xs text-[#594536] leading-relaxed">
                • {line}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function WorldPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#244B3C]" />
        </div>
      }
    >
      <WorldBuilderContent />
    </Suspense>
  );
}
