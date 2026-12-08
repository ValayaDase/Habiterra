'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Coins,
  Loader2,
  Route,
  Search,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useToast } from '@/components/providers/AppProviders';
import { CoinPill } from '@/components/ui/UiElements';
import { WorldAssetSprite } from '@/components/world/WorldSprites';
import { economyApi, extractApiError } from '@/lib/api';
import type { MarketplaceCatalogItem } from '@/types/habiterra';

const CATEGORIES = [
  'All',
  'Residential',
  'Commercial',
  'Infrastructure',
  'Education',
  'Healthcare',
  'Nature',
  'Recreation',
] as const;

export default function MarketplacePage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [search, setSearch] = useState('');
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [sort, setSort] = useState('default');
  const [previewItem, setPreviewItem] = useState<MarketplaceCatalogItem | null>(null);
  const [lastPurchasedName, setLastPurchasedName] = useState('');

  const marketQuery = useQuery({
    queryKey: ['marketplace', category, search, maxPrice, sort],
    queryFn: () =>
      economyApi.getMarketplace({
        category,
        search,
        maxPrice: maxPrice || undefined,
        sort,
      }),
  });

  const walletQuery = useQuery({
    queryKey: ['wallet'],
    queryFn: economyApi.getWallet,
  });

  const purchaseMutation = useMutation({
    mutationFn: ({ item, qty }: { item: MarketplaceCatalogItem; qty: number }) =>
      economyApi.purchase({
        itemSlug: item.slug,
        quantity: qty,
        idempotencyKey: `buy_${item.slug}_${qty}_${Date.now()}`,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setLastPurchasedName(`${res.quantity}× ${res.item.name}`);
      setPreviewItem(null);
      pushToast(res.message);
    },
    onError: (err) => pushToast(extractApiError(err), 'error'),
  });

  const wallet = walletQuery.data?.wallet;
  const items = marketQuery.data?.items || [];

  return (
    <div className="space-y-6">
      <div className="habiterra-panel p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
            City Infrastructure & Building Catalog
          </p>
          <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#244B3C]">
            HABITERRA City Marketplace
          </h2>
          <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#594536]">
            <span>Total Earned: <strong>{wallet?.totalEarned ?? 0}</strong></span>
            <span>Total Spent: <strong>{wallet?.totalSpent ?? 0}</strong></span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CoinPill amount={wallet?.balance ?? 0} size="lg" />
          <Link
            href="/inventory"
            className="rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-4 py-2.5 text-xs font-bold text-[#244B3C] hover:bg-[#F7F1E8]"
          >
            View Inventory
          </Link>
        </div>
      </div>

      {lastPurchasedName && (
        <div className="rounded-2xl border border-[#A8B9A0] bg-[#A8B9A0]/25 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-[#19392E]">
          <span className="inline-flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4" />
            {lastPurchasedName} added to your Inventory! Place it on your city map to activate its benefits.
          </span>
          <Link href="/world" className="rounded-xl bg-[#244B3C] px-4 py-1.5 text-xs font-bold text-[#FFFDF9]">
            Place in My City →
          </Link>
        </div>
      )}

      {/* Filters */}
      <div className="habiterra-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition cursor-pointer ${
                category === cat
                  ? 'bg-[#244B3C] text-[#FFFDF9]'
                  : 'bg-[#F7F1E8] text-[#594536] hover:bg-[#D6BFA5]/35'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#907B67]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search houses, markets, roads, clinics..."
              className="w-full rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] pl-10 pr-4 py-2.5 text-sm"
            />
          </div>

          <select
            value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value))}
            className="rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
          >
            <option value={0}>Any Price</option>
            <option value={150}>150 Coins or less</option>
            <option value={300}>300 Coins or less</option>
            <option value={500}>500 Coins or less</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-3.5 py-2.5 text-sm"
          >
            <option value="default">Featured Order</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Catalog Grid */}
      {marketQuery.isLoading ? (
        <div className="flex h-52 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#244B3C]" />
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => {
            const canAfford = (wallet?.balance ?? 0) >= item.price;
            return (
              <div
                key={item._id}
                className="habiterra-card p-5 flex flex-col justify-between transition hover:-translate-y-0.5"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="rounded-full bg-[#F7F1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#907B67]">
                      {item.category}
                    </span>
                    <span className="rounded-full bg-[#A8B9A0]/25 px-2.5 py-0.5 text-[10px] font-bold text-[#19392E]">
                      {item.width}×{item.height}
                    </span>
                  </div>

                  <div
                    onClick={() => setPreviewItem(item)}
                    className="mx-auto my-3 h-28 w-28 rounded-3xl bg-[#F7F1E8]/80 p-3 cursor-pointer transition hover:scale-105 flex items-center justify-center"
                  >
                    <WorldAssetSprite
                      spriteKey={item.spriteKey}
                      width={item.width}
                      height={item.height}
                      health="flourishing"
                    />
                  </div>

                  <h3 className="text-base font-bold text-[#244B3C]">{item.name}</h3>
                  <p className="mt-1 text-xs text-[#907B67] line-clamp-2">{item.description}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-semibold text-[#594536]">
                    {item.serviceCapacity > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F1E8] px-2 py-0.5">
                        <Users className="h-3 w-3 text-[#244B3C]" />
                        Cap +{item.serviceCapacity}
                      </span>
                    )}
                    {item.requiresRoadAccess && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F3DEDC]/70 px-2 py-0.5">
                        <Route className="h-3 w-3 text-[#244B3C]" />
                        Needs Road
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#D6BFA5]/40 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-sm font-extrabold text-[#244B3C]">
                    <Coins className="h-4 w-4" />
                    {item.price}
                  </span>
                  <div className="flex gap-1.5">
                    {item.isRoad && (
                      <button
                        onClick={() => purchaseMutation.mutate({ item, qty: 5 })}
                        disabled={(wallet?.balance ?? 0) < item.price * 5 || purchaseMutation.isPending}
                        className="rounded-xl border border-[#244B3C] px-2.5 py-1.5 text-[11px] font-bold text-[#244B3C] hover:bg-[#F7F1E8] disabled:opacity-40 cursor-pointer"
                      >
                        Buy 5×
                      </button>
                    )}
                    <button
                      onClick={() => purchaseMutation.mutate({ item, qty: 1 })}
                      disabled={!canAfford || purchaseMutation.isPending}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                        canAfford
                          ? 'bg-[#244B3C] text-[#FFFDF9] hover:bg-[#19392E]'
                          : 'bg-[#D6BFA5]/40 text-[#907B67] cursor-not-allowed'
                      }`}
                    >
                      {canAfford ? 'Buy' : 'Need Coins'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#19392E]/40 p-4 backdrop-blur-xs">
          <div className="habiterra-panel w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#F3DEDC] px-3 py-1 text-xs font-bold text-[#594536]">
                {previewItem.category} · {previewItem.width}×{previewItem.height}
              </span>
              <button
                onClick={() => setPreviewItem(null)}
                className="rounded-full p-1.5 text-[#907B67] hover:bg-[#F7F1E8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mx-auto h-36 w-36 rounded-3xl bg-[#F7F1E8] p-4 border border-[#D6BFA5]/50 flex items-center justify-center">
              <WorldAssetSprite
                spriteKey={previewItem.spriteKey}
                width={previewItem.width}
                height={previewItem.height}
                health="flourishing"
              />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-xl font-bold text-[#244B3C]">{previewItem.name}</h3>
              <p className="text-sm text-[#594536]">{previewItem.description}</p>
              <p className="text-xs text-[#907B67]">
                {previewItem.unlockCondition} · Service Capacity +{previewItem.serviceCapacity}
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setPreviewItem(null)}
                className="flex-1 rounded-2xl border border-[#D6BFA5] py-3 text-sm font-semibold text-[#594536]"
              >
                Close
              </button>
              <button
                disabled={(wallet?.balance ?? 0) < previewItem.price || purchaseMutation.isPending}
                onClick={() => purchaseMutation.mutate({ item: previewItem, qty: 1 })}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#244B3C] py-3 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] disabled:opacity-50 cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" />
                {(wallet?.balance ?? 0) >= previewItem.price
                  ? `Buy (${previewItem.price})`
                  : 'Insufficient Coins'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
