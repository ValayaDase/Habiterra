'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Backpack, Loader2, Store } from 'lucide-react';
import { WorldAssetSprite } from '@/components/world/WorldSprites';
import { economyApi } from '@/lib/api';

const CATEGORIES = [
  'All',
  'Residential',
  'Commercial',
  'Infrastructure',
  'Education',
  'Healthcare',
  'Nature',
  'Recreation',
];

export default function InventoryPage() {
  const [category, setCategory] = useState('All');
  const [onlyUnplaced, setOnlyUnplaced] = useState(false);

  const inventoryQuery = useQuery({
    queryKey: ['inventory'],
    queryFn: economyApi.getInventory,
  });

  const items = (inventoryQuery.data || []).filter((entry) => {
    if (!entry.item) return false;
    if (category !== 'All' && entry.item.category !== category) return false;
    if (onlyUnplaced && entry.quantityAvailable <= 0) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="habiterra-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#244B3C]">
            City Building & Road Inventory
          </h2>
          <p className="text-sm text-[#907B67]">
            Buildings only contribute to City Happiness once placed on the map with road access.
          </p>
        </div>
        <Link
          href="/marketplace"
          className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E]"
        >
          <Store className="h-4 w-4" />
          Browse Marketplace
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer ${
                category === cat
                  ? 'bg-[#244B3C] text-[#FFFDF9]'
                  : 'bg-[#FFFDF9] border border-[#D6BFA5]/60 text-[#594536]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-[#594536] cursor-pointer">
          <input
            type="checkbox"
            checked={onlyUnplaced}
            onChange={(e) => setOnlyUnplaced(e.target.checked)}
            className="accent-[#244B3C]"
          />
          Show unplaced items only
        </label>
      </div>

      {inventoryQuery.isLoading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#244B3C]" />
        </div>
      ) : items.length === 0 ? (
        <div className="habiterra-panel p-12 text-center space-y-3">
          <Backpack className="mx-auto h-10 w-10 text-[#A8B9A0]" />
          <h3 className="text-lg font-bold text-[#244B3C]">No matching inventory items</h3>
          <p className="text-sm text-[#907B67]">
            Purchase roads, homes, markets, or parks in the Marketplace to expand your city.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((entry) => (
            <div key={entry._id} className="habiterra-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="rounded-full bg-[#F7F1E8] px-2.5 py-0.5 font-semibold text-[#907B67]">
                    {entry.item.category}
                  </span>
                  <span className="font-bold text-[#244B3C]">
                    Owned: {entry.quantityOwned}
                  </span>
                </div>

                <div className="mx-auto my-3 h-24 w-24 rounded-3xl bg-[#F7F1E8] p-3 flex items-center justify-center">
                  <WorldAssetSprite
                    spriteKey={entry.item.spriteKey}
                    width={entry.item.width}
                    height={entry.item.height}
                    health="flourishing"
                  />
                </div>

                <h3 className="font-bold text-[#244B3C]">{entry.item.name}</h3>
                <p className="mt-1 text-xs text-[#907B67]">{entry.item.description}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#D6BFA5]/40 space-y-2.5">
                <div className="flex justify-between text-xs text-[#594536]">
                  <span>Placed: {entry.quantityPlaced}</span>
                  <span className="font-bold text-[#244B3C]">
                    Available: {entry.quantityAvailable}
                  </span>
                </div>
                {entry.quantityAvailable > 0 ? (
                  <Link
                    href={`/world?place=${entry._id}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#244B3C] py-2.5 text-xs font-bold text-[#FFFDF9] hover:bg-[#19392E]"
                  >
                    Place in My City
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <Link
                    href="/world"
                    className="w-full inline-flex items-center justify-center rounded-2xl border border-[#D6BFA5] py-2.5 text-xs font-semibold text-[#594536] hover:bg-[#F7F1E8]"
                  >
                    View on Map
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
