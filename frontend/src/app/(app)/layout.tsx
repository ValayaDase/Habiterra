'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Backpack,
  BarChart3,
  Bell,
  Bot,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Flame,
  Globe2,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Settings,
  Store,
  Timer,
  X,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { HabiterraLogo } from '@/components/ui/HabiterraLogo';
import { CoinPill } from '@/components/ui/UiElements';
import { economyApi } from '@/lib/api';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/tasks', label: 'My Tasks', icon: CheckSquare },
  { href: '/focus', label: 'Focus Sessions', icon: Timer },
  { href: '/world', label: 'My World', icon: Globe2 },
  { href: '/marketplace', label: 'Marketplace', icon: Store },
  { href: '/inventory', label: 'Inventory', icon: Backpack },
  { href: '/consistency', label: 'Consistency', icon: Flame },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/mentor', label: 'AI Mentor', icon: Bot },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { pushToast } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  const walletQuery = useQuery({
    queryKey: ['wallet'],
    queryFn: economyApi.getWallet,
    enabled: Boolean(user),
  });

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#F7F1E8] flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-[#244B3C]" />
        <p className="text-sm font-medium text-[#907B67]">Loading your HABITERRA world...</p>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => pathname.startsWith(n.href)) || NAV_ITEMS[0];
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const initials = user.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    pushToast('Signed out cleanly.', 'info');
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-[#F7F1E8] text-[#594536] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col justify-between border-r border-[#D6BFA5]/50 bg-[#FFFDF9] transition-all duration-300 sticky top-0 h-screen ${
          collapsed ? 'w-[84px] px-3' : 'w-[260px] px-4'
        } py-5`}
      >
        <div>
          <div className="flex items-center justify-between mb-6 px-1">
            <HabiterraLogo href="/dashboard" compact={collapsed} />
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-xl p-1.5 text-[#907B67] hover:bg-[#F7F1E8] cursor-pointer"
              aria-label="Toggle sidebar"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'bg-[#244B3C] text-[#FFFDF9] shadow-xs'
                      : 'text-[#594536] hover:bg-[#F7F1E8]'
                  } ${collapsed ? 'justify-center px-0' : ''}`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Profile + Coin Card */}
        <div className="space-y-3">
          {!collapsed && (
            <div className="rounded-2xl bg-[#F7F1E8] p-3.5 border border-[#D6BFA5]/50">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#907B67]">
                Wallet Balance
              </p>
              <div className="mt-1.5 flex items-center justify-between">
                <CoinPill amount={walletQuery.data?.wallet.balance ?? 0} size="sm" />
                <Link
                  href="/marketplace"
                  className="text-xs font-bold text-[#244B3C] hover:underline"
                >
                  Shop
                </Link>
              </div>
            </div>
          )}

          <div
            className={`flex items-center gap-3 rounded-2xl border border-[#D6BFA5]/40 p-2.5 ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#244B3C] text-xs font-bold text-[#FFFDF9]">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#244B3C]">{user.fullName}</p>
                <p className="truncate text-[11px] text-[#907B67]">{user.course || user.email}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#19392E]/35 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col justify-between bg-[#FFFDF9] p-5 shadow-xl">
            <div>
              <div className="mb-6 flex items-center justify-between">
                <HabiterraLogo href="/dashboard" />
                <button
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl p-1.5 text-[#907B67] hover:bg-[#F7F1E8]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold ${
                        active ? 'bg-[#244B3C] text-[#FFFDF9]' : 'text-[#594536] hover:bg-[#F7F1E8]'
                      }`}
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-2xl border border-[#D6BFA5] px-4 py-2.5 text-sm font-semibold text-[#594536]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-[#D6BFA5]/45 bg-[#FFFDF9]/90 backdrop-blur-md px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-xl border border-[#D6BFA5]/60 p-2 text-[#244B3C]"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg sm:text-xl font-extrabold text-[#244B3C]">
                  {activeNav.label}
                </h1>
                <p className="text-xs text-[#907B67]">{todayLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <Link href="/marketplace" title="View Wallet & Marketplace">
                <CoinPill amount={walletQuery.data?.wallet.balance ?? 0} size="sm" />
              </Link>

              {/* Notifications Popover */}
              <div className="relative">
                <button
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileMenuOpen(false);
                  }}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#D6BFA5]/60 bg-[#F7F1E8] text-[#594536] hover:bg-[#D6BFA5]/30 cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {(walletQuery.data?.recentTransactions?.length || 0) > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#244B3C]" />
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#D6BFA5]/60 bg-[#FFFDF9] p-4 shadow-xl z-40">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#907B67] mb-2.5">
                      Recent Activity
                    </p>
                    <div className="space-y-2 max-h-60 overflow-auto">
                      {(walletQuery.data?.recentTransactions || []).slice(0, 5).map((tx) => (
                        <div
                          key={tx._id}
                          className="rounded-xl bg-[#F7F1E8] px-3 py-2 text-xs text-[#594536]"
                        >
                          <p className="font-semibold">{tx.description}</p>
                          <p className="text-[11px] text-[#907B67]">
                            {tx.type === 'spend' ? '-' : '+'}
                            {tx.amount} coins · {tx.category}
                          </p>
                        </div>
                      ))}
                      {(walletQuery.data?.recentTransactions?.length || 0) === 0 && (
                        <p className="text-xs text-[#907B67]">No activity recorded yet.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => {
                    setProfileMenuOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-full border border-[#D6BFA5]/60 bg-[#FFFDF9] p-1 pr-3 hover:bg-[#F7F1E8] cursor-pointer"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#244B3C] text-[11px] font-bold text-[#FFFDF9]">
                    {initials}
                  </div>
                  <span className="hidden sm:inline text-xs font-semibold text-[#594536]">
                    {user.fullName.split(' ')[0]}
                  </span>
                </button>
                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-48 rounded-2xl border border-[#D6BFA5]/60 bg-[#FFFDF9] p-2 shadow-xl z-40">
                    <Link
                      href="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#594536] hover:bg-[#F7F1E8]"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Profile & Settings
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#9b4444] hover:bg-[#F3DEDC]/60 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main
          className={
            pathname === '/world'
              ? 'flex-1 w-full min-w-0 p-0 overflow-hidden'
              : 'flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto'
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
