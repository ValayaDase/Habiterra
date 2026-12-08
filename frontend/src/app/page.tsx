'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  Coins,
  Compass,
  Flame,
  HeartHandshake,
  LayoutGrid,
  Menu,
  Sparkles,
  Store,
  Timer,
  Trees,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AppProviders';
import { HabiterraLogo } from '@/components/ui/HabiterraLogo';
import { PixelRoadTile, WorldAssetSprite } from '@/components/world/WorldSprites';
import { getTerrainTilePath, getWorldAsset } from '@/lib/worldAssetRegistry';

const HERO_CITY_DEMO = {
  cols: 8,
  rows: 6,
  roads: [
    { x: 3, y: 2 },
    { x: 2, y: 2 },
    { x: 1, y: 2 },
    { x: 4, y: 2 },
    { x: 5, y: 2 },
    { x: 6, y: 2 },
    { x: 2, y: 3 },
    { x: 2, y: 4 },
    { x: 5, y: 3 },
  ],
};

const FAQS = [
  {
    q: 'What happens if I miss a few days of studying?',
    a: 'HABITERRA never deletes your buildings or punishes you with harsh streaks. Instead, your island gently slows down and activates Recovery Missions — small 10–15 minute steps that restore your world’s energy at your own pace.',
  },
  {
    q: 'How do HABITERRA Coins work?',
    a: 'You earn coins server-side when you complete tasks, finish focus sessions of 10+ minutes, hit daily goals, or complete recovery missions. Spend them in the Marketplace to unlock trees, cottages, libraries, pathways, and landmarks.',
  },
  {
    q: 'Can I rearrange or remove items after placing them?',
    a: 'Yes! Your Inventory and World Builder let you move objects across the island grid, rotate supported items, or return objects safely to your inventory without ever losing ownership.',
  },
  {
    q: 'How does the AI Accountability Mentor help?',
    a: 'Powered by Gemini (with a smart local fallback), your mentor reads your real pending tasks, focus history, and consistency trends to suggest realistic priorities and calm study sprints — without ever altering your wallet or bypassing rules.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeJourneyTab, setActiveJourneyTab] = useState(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const journeyStages = [
    {
      title: '1. Commit with Clarity',
      desc: 'Organize Academics, DSA, Development, Aptitude, and Personal habits into calm daily targets.',
      badge: '+30 Coins per Assignment',
      sprite: 'learning-center',
    },
    {
      title: '2. Enter Deep Focus',
      desc: 'Run timestamp-accurate 15, 25, or 50-minute focus sprints linked directly to your tasks.',
      badge: '+25 Coins per 30m DSA Sprint',
      sprite: 'utility-station',
    },
    {
      title: '3. Collect & Curate',
      desc: 'Browse Residential, Commercial, Education, Healthcare, Roads, Parks & Recreation.',
      badge: 'Atomic Wallet & Inventory',
      sprite: 'cherry-tree',
    },
    {
      title: '4. Shape Your Cozy City',
      desc: 'Build connected roads, neighborhoods, markets, and parks in your top-down pixel town.',
      badge: 'City Happiness Engine',
      sprite: 'public-plaza',
    },
  ];

  const primaryHref = user
    ? user.onboardingCompleted
      ? '/dashboard'
      : '/onboarding'
    : '/register';

  return (
    <div className="min-h-screen bg-[#F7F1E8] text-[#594536]">
      {/* Sticky Navbar */}
      <header
        className={`sticky top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-[#FFFDF9]/92 backdrop-blur-md border-b border-[#D6BFA5]/50 shadow-xs'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <HabiterraLogo />

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#594536]">
            <a href="#home" className="hover:text-[#244B3C] transition">
              Home
            </a>
            <a href="#how-it-works" className="hover:text-[#244B3C] transition">
              How It Works
            </a>
            <a href="#features" className="hover:text-[#244B3C] transition">
              Features
            </a>
            <a href="#your-world" className="hover:text-[#244B3C] transition">
              Your World
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <Link
                href={primaryHref}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] transition"
              >
                Open {user.onboardingCompleted ? 'Dashboard' : 'Onboarding'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#244B3C] hover:bg-[#D6BFA5]/25 transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] shadow-sm hover:bg-[#19392E] transition"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>

          <button
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="md:hidden rounded-2xl p-2 text-[#244B3C] hover:bg-[#FFFDF9]"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#D6BFA5]/40 bg-[#FFFDF9] px-4 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-sm font-semibold">
              <a href="#home" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Home
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                How It Works
              </a>
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Features
              </a>
              <a href="#your-world" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Your World
              </a>
            </div>
            <div className="flex gap-2 pt-2">
              <Link
                href="/login"
                className="flex-1 rounded-2xl border border-[#D6BFA5] py-2.5 text-center text-sm font-semibold text-[#244B3C]"
              >
                Sign In
              </Link>
              <Link
                href={primaryHref}
                className="flex-1 rounded-2xl bg-[#244B3C] py-2.5 text-center text-sm font-semibold text-[#FFFDF9]"
              >
                Get Started
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* 1. Hero Section */}
      <section id="home" className="relative overflow-hidden pt-10 pb-20 sm:pt-16 sm:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-6 space-y-6"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-[#EBC8C8] bg-[#F3DEDC] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#594536]">
                <Sparkles className="h-3.5 w-3.5 text-[#244B3C]" />
                Student Productivity Ecosystem
              </span>

              <h1 className="font-[var(--font-display)] text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#244B3C] leading-[1.08]">
                Build your habits. Grow your world.
              </h1>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-[#594536]">
                Turn everyday productivity into meaningful progress. Complete your goals, earn rewards, and create a virtual world that grows with you.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center gap-2.5 rounded-2xl bg-[#244B3C] px-7 py-4 text-sm sm:text-base font-semibold text-[#FFFDF9] shadow-md transition hover:bg-[#19392E]"
                >
                  Start Building Your World
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#D6BFA5] bg-[#FFFDF9] px-6 py-4 text-sm sm:text-base font-semibold text-[#594536] transition hover:bg-[#D6BFA5]/20"
                >
                  Explore How It Works
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-3 text-xs font-semibold text-[#907B67]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#244B3C]" />
                  No guilt-driven streak resets
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-[#244B3C]" />
                  Real coin economy & virtual world
                </span>
              </div>
            </motion.div>

            {/* Cozy Pixel-Art City Hero Preview (Seamless terrain + connected roads) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <div className="habiterra-panel relative p-5 sm:p-7 bg-[#FFFDF9]">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
                      Willowvale Town · Happiness 84/100
                    </p>
                    <p className="text-sm font-bold text-[#244B3C]">
                      Connected neighborhoods powered by your habits
                    </p>
                  </div>
                  <span className="rounded-full bg-[#A8B9A0]/30 px-3 py-1 text-xs font-bold text-[#19392E]">
                    +125 Coins Today
                  </span>
                </div>

                <div className="rounded-[26px] bg-[#598D3B] p-3 border-4 border-[#D6BFA5]/75 overflow-hidden shadow-inner">
                  <div className="relative mx-auto w-[336px] h-[252px] rounded-xl overflow-hidden border-2 border-[#6A442B]/70">
                    {/* Pixel grass terrain tiles */}
                    {Array.from({ length: 6 }).map((_, ty) =>
                      Array.from({ length: 8 }).map((__, tx) => (
                        <img
                          key={`ht-${tx}-${ty}`}
                          src={getTerrainTilePath(tx, ty)}
                          alt=""
                          style={{
                            position: 'absolute',
                            left: tx * 42,
                            top: ty * 42,
                            width: 42,
                            height: 42,
                            imageRendering: 'pixelated',
                          }}
                        />
                      ))
                    )}
                    {/* Auto-tiled road network */}
                    {HERO_CITY_DEMO.roads.map((r) => {
                      const has = (x: number, y: number) =>
                        HERO_CITY_DEMO.roads.some((p) => p.x === x && p.y === y) ||
                        (x >= 3 && x <= 4 && y >= 2 && y <= 3);
                      return (
                        <div
                          key={`${r.x}-${r.y}`}
                          style={{ left: r.x * 42, top: r.y * 42, width: 42, height: 42 }}
                          className="absolute z-10"
                        >
                          <PixelRoadTile
                            n={has(r.x, r.y - 1)}
                            e={has(r.x + 1, r.y)}
                            s={has(r.x, r.y + 1)}
                            w={has(r.x - 1, r.y)}
                            connected
                          />
                        </div>
                      );
                    })}
                    {/* Bottom-center anchored Pixel-Art Buildings & Trees */}
                    {[
                      { slug: 'small-house', x: 0, y: 0, w: 2, h: 2 },
                      { slug: 'library', x: 3, y: 0, w: 2, h: 2 },
                      { slug: 'corner-shop', x: 5, y: 0, w: 2, h: 2 },
                      { slug: 'water-tower', x: 7, y: 1, w: 1, h: 1 },
                      { slug: 'cherry-tree', x: 2, y: 1, w: 1, h: 1 },
                      { slug: 'city-center', x: 3, y: 2, w: 2, h: 2 },
                      { slug: 'clinic', x: 6, y: 3, w: 2, h: 2 },
                      { slug: 'city-park', x: 0, y: 4, w: 2, h: 2 },
                      { slug: 'fruit-tree', x: 3, y: 4, w: 1, h: 1 },
                      { slug: 'pine-tree', x: 4, y: 4, w: 1, h: 1 },
                      { slug: 'street-lamp', x: 5, y: 4, w: 1, h: 1 },
                    ].map((b, idx) => {
                      const asset = getWorldAsset(b.slug);
                      const scale = 42 / 32;
                      return (
                        <img
                          key={idx}
                          src={asset.path}
                          alt={asset.name}
                          style={{
                            position: 'absolute',
                            left: (b.x + b.w / 2) * 42,
                            top: (b.y + b.h) * 42,
                            width: asset.pixelWidth * scale,
                            height: asset.pixelHeight * scale,
                            transform: 'translate(-50%, -100%)',
                            zIndex: (b.y + b.h) * 10 + 20,
                            imageRendering: 'pixelated',
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-2xl bg-[#F7F1E8] p-2.5">
                    <p className="text-xs text-[#907B67]">Road Access</p>
                    <p className="text-sm font-extrabold text-[#244B3C]">100% Linked</p>
                  </div>
                  <div className="rounded-2xl bg-[#F3DEDC]/70 p-2.5">
                    <p className="text-xs text-[#907B67]">Happiness</p>
                    <p className="text-sm font-extrabold text-[#594536]">84 / 100</p>
                  </div>
                  <div className="rounded-2xl bg-[#A8B9A0]/25 p-2.5">
                    <p className="text-xs text-[#907B67]">Focus Today</p>
                    <p className="text-sm font-extrabold text-[#19392E]">75 mins</p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. How HABITERRA Works */}
      <section id="how-it-works" className="bg-[#FFFDF9] py-20 rounded-t-[40px] border-t border-[#D6BFA5]/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center mb-14">
            <span className="rounded-full bg-[#F7F1E8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#244B3C]">
              How HABITERRA Works
            </span>
            <h2 className="mt-3 font-[var(--font-display)] text-3xl sm:text-4xl font-bold text-[#244B3C]">
              Your real-life efforts create your virtual progress.
            </h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: CheckCircle2,
                step: '01',
                title: 'Plan Meaningful Tasks',
                desc: 'Capture coursework, DSA practice, projects, and daily habits with realistic time estimates.',
              },
              {
                icon: Timer,
                step: '02',
                title: 'Focus Without Pressure',
                desc: 'Use our persistent Pomodoro & deep-work timer that tracks elapsed time accurately even across tab switches.',
              },
              {
                icon: Coins,
                step: '03',
                title: 'Earn HABITERRA Coins',
                desc: 'Verified completions and study milestones reward coins directly into your atomic student wallet.',
              },
              {
                icon: Trees,
                step: '04',
                title: 'Build Your Living Island',
                desc: 'Unlock trees, cottages, libraries, and fountains — and arrange them freely on your island grid.',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-[24px] border border-[#D6BFA5]/50 bg-[#F7F1E8]/65 p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#244B3C] text-[#FFFDF9]">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-extrabold text-[#907B67]">{item.step}</span>
                </div>
                <h3 className="text-lg font-bold text-[#244B3C]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#594536]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. The Productivity-to-World Journey & 4. Earn Coins */}
      <section id="your-world" className="bg-[#F7F1E8] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6 space-y-4">
              <span className="rounded-full bg-[#EBC8C8]/60 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#594536]">
                The Productivity-to-World Journey
              </span>
              <h2 className="font-[var(--font-display)] text-3xl sm:text-4xl font-bold text-[#244B3C]">
                Watch study sessions become landmarks.
              </h2>
              <div className="space-y-2.5 pt-2">
                {journeyStages.map((stage, idx) => (
                  <button
                    key={stage.title}
                    onClick={() => setActiveJourneyTab(idx)}
                    className={`w-full text-left rounded-[20px] p-4 transition border cursor-pointer ${
                      activeJourneyTab === idx
                        ? 'bg-[#FFFDF9] border-[#244B3C] shadow-sm'
                        : 'bg-[#FFFDF9]/50 border-[#D6BFA5]/50 hover:bg-[#FFFDF9]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#244B3C] text-sm sm:text-base">
                        {stage.title}
                      </span>
                      <span className="rounded-full bg-[#A8B9A0]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#19392E]">
                        {stage.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-[#907B67]">{stage.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="habiterra-panel p-7 bg-[#FFFDF9]">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#907B67]">
                      Reward Economy
                    </p>
                    <h3 className="text-xl font-bold text-[#244B3C]">
                      Earn Coins & Build Your World
                    </h3>
                  </div>
                  <div className="h-16 w-16">
                    <WorldAssetSprite
                      spriteKey={journeyStages[activeJourneyTab].sprite}
                      health="flourishing"
                    />
                  </div>
                </div>
                <div className="space-y-2.5">
                  {[
                    ['15-minute focus session', '10 Coins'],
                    ['30-minute DSA session', '25 Coins'],
                    ['Assignment completed', '30 Coins'],
                    ['Project milestone', '50 Coins'],
                    ['Daily goals completed', '40 Bonus'],
                    ['Seven-day consistency milestone', '100 Bonus'],
                  ].map(([activity, reward]) => (
                    <div
                      key={activity}
                      className="flex items-center justify-between rounded-2xl bg-[#F7F1E8] px-4 py-3 text-sm"
                    >
                      <span className="font-medium text-[#594536]">{activity}</span>
                      <span className="rounded-full bg-[#244B3C] px-3 py-1 text-xs font-bold text-[#FFFDF9]">
                        {reward}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Explore the Marketplace */}
      <section className="bg-[#D6BFA5]/25 py-20 rounded-[40px] mx-2 sm:mx-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <span className="rounded-full bg-[#FFFDF9] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#244B3C]">
                Marketplace Preview
              </span>
              <h2 className="mt-2 font-[var(--font-display)] text-3xl font-bold text-[#244B3C]">
                Curate trees, cottages, and study sanctuaries.
              </h2>
            </div>
            <Link
              href={primaryHref}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#244B3C] px-5 py-3 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E]"
            >
              <Store className="h-4 w-4" />
              Browse Full Marketplace
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { slug: 'small-house', name: 'Timber Small House', price: 120, cat: 'Residential' },
              { slug: 'corner-shop', name: 'Corner Bakery Shop', price: 130, cat: 'Commercial' },
              { slug: 'city-park', name: 'Meadow City Park', price: 165, cat: 'Nature' },
              { slug: 'clinic', name: 'Neighborhood Clinic', price: 230, cat: 'Healthcare' },
              { slug: 'library', name: 'Meadow Library', price: 240, cat: 'Education' },
            ].map((item) => (
              <div key={item.slug} className="habiterra-card p-5 flex flex-col items-center text-center">
                <div className="h-24 w-24 mb-3 flex items-center justify-center">
                  <WorldAssetSprite spriteKey={item.slug} width={2} height={2} health="flourishing" />
                </div>
                <span className="rounded-full bg-[#F7F1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#907B67]">
                  {item.cat}
                </span>
                <h3 className="mt-2 font-bold text-[#244B3C]">{item.name}</h3>
                <p className="mt-1 text-xs font-extrabold text-[#594536]">{item.price} Coins</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Consistency & Recovery + 7. AI Accountability Mentor */}
      <section id="features" className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid gap-8 lg:grid-cols-2">
            {/* Consistency & Recovery */}
            <div className="habiterra-panel p-7 sm:p-9 bg-[#FFFDF9]">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3DEDC] text-[#244B3C]">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <h3 className="font-[var(--font-display)] text-2xl font-bold text-[#244B3C]">
                Consistency without the guilt spiral.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#594536]">
                Life happens during exam weeks and busy semesters. Missing a day simply pauses island growth — never destroying what you built. When you miss multiple days, Recovery Mode offers gentle 10–15 minute missions to bring your island back to life.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-[#A8B9A0]/25 p-3.5">
                  <p className="font-bold text-[#19392E]">Consistent Rhythm</p>
                  <p className="mt-1 text-[#594536]">Island flourishes & blossoms bloom</p>
                </div>
                <div className="rounded-2xl bg-[#F3DEDC]/75 p-3.5">
                  <p className="font-bold text-[#594536]">Recovery Mode</p>
                  <p className="mt-1 text-[#594536]">Small wins restore island energy</p>
                </div>
              </div>
            </div>

            {/* AI Accountability Mentor */}
            <div className="habiterra-panel p-7 sm:p-9 bg-[#19392E] text-[#FFFDF9]">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#244B3C] text-[#EBC8C8]">
                <Brain className="h-5 w-5" />
              </div>
              <h3 className="font-[var(--font-display)] text-2xl font-bold">
                AI Accountability Mentor
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#F7F1E8]/85">
                Grounded in your real task queue, focus durations, and consistency trends — helping you prioritize calmly without overriding game rules.
              </p>
              <div className="mt-5 rounded-2xl bg-[#244B3C] p-4 text-xs sm:text-sm space-y-2 border border-[#A8B9A0]/25">
                <p className="text-[#EBC8C8] font-semibold">Mentor Insight</p>
                <p className="text-[#FFFDF9]/95 leading-relaxed">
                  “You’ve finished 2 DSA sets this week. Let’s pair your OS Lab Report with one calm 25-minute sprint tonight — no need to cram.”
                </p>
              </div>
            </div>
          </div>

          {/* Feature Highlights Grid */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: LayoutGrid,
                title: '2D Grid World Builder',
                desc: 'Zoom, pan, rotate, move, and expand your island with persistent MongoDB layouts.',
              },
              {
                icon: Flame,
                title: 'Transparent Consistency Score',
                desc: 'Understand how daily tasks, focus minutes, and recovery missions shape your island energy.',
              },
              {
                icon: Compass,
                title: 'Personalized Onboarding',
                desc: 'Tailored to your college, course, study availability, and initial learning goals.',
              },
            ].map((feat) => (
              <div key={feat.title} className="habiterra-card p-6">
                <feat.icon className="h-6 w-6 text-[#244B3C] mb-3" />
                <h4 className="font-bold text-[#244B3C]">{feat.title}</h4>
                <p className="mt-1.5 text-sm text-[#907B67]">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. FAQ */}
      <section className="bg-[#FFFDF9] py-20 rounded-t-[40px] border-t border-[#D6BFA5]/40">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-[var(--font-display)] text-3xl font-bold text-[#244B3C] text-center mb-10">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {FAQS.map((faq, idx) => (
              <div
                key={faq.q}
                className="rounded-2xl border border-[#D6BFA5]/60 bg-[#F7F1E8]/55 overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left font-bold text-[#244B3C] cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      openFaq === idx ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="px-5 pb-4 text-sm leading-relaxed text-[#594536]">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Final CTA */}
      <section className="bg-[#244B3C] py-20 text-[#FFFDF9]">
        <div className="mx-auto max-w-4xl px-4 text-center space-y-6">
          <h2 className="font-[var(--font-display)] text-3xl sm:text-5xl font-bold">
            Build the world your habits deserve.
          </h2>
          <p className="mx-auto max-w-xl text-base text-[#F7F1E8]/85">
            Create your account, generate your personal starter island, and turn your next study session into lasting progress.
          </p>
          <div className="flex flex-wrap justify-center gap-4 pt-2">
            <Link
              href={primaryHref}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#FFFDF9] px-7 py-4 text-sm font-bold text-[#244B3C] hover:bg-[#F7F1E8] transition"
            >
              Start Building Your World
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-2xl border border-[#A8B9A0]/50 px-7 py-4 text-sm font-semibold text-[#FFFDF9] hover:bg-[#19392E] transition"
            >
              Sign In to Existing World
            </Link>
          </div>
        </div>
      </section>

      {/* 10. Footer */}
      <footer className="bg-[#19392E] text-[#F7F1E8]/80 py-10 px-4">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <HabiterraLogo light />
          <p className="text-xs text-[#A8B9A0]">
            © {new Date().getFullYear()} HABITERRA — Student Productivity & Virtual World Ecosystem.
          </p>
        </div>
      </footer>
    </div>
  );
}
