/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckSquare,
  Flame,
  Gamepad2,
  Gavel,
  Sparkles,
  User,
} from 'lucide-react';
import { AuthSheet } from './components/AuthSheet';
import { NicknameGate } from './components/NicknameGate';
import { ChannelGate } from './components/ChannelGate';
import { BrandLogo } from './components/BrandLogo';
import { MusicToggle } from './components/MusicToggle';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { formatCompact } from './lib/economy';
import type { NavTab } from './types/domain';
import { AuctionView } from './views/AuctionView';
import { BoostView } from './views/BoostView';
import { ProfileView } from './views/ProfileView';
import { TapView } from './views/TapView';
import { TasksView } from './views/TasksView';
import { GamesView } from './views/GamesView';

const SPARKS = Array.from({ length: 12 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 3 + (i % 4),
  duration: 11 + (i % 7) * 2,
  delay: (i * 1.7) % 14,
  drift: (i % 2 === 0 ? 1 : -1) * (20 + (i % 5) * 16),
}));

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Flame }> = [
  { id: 'boost', label: 'Boost', icon: Flame },
  { id: 'tasks', label: 'Vazifalar', icon: CheckSquare },
  { id: 'tap', label: 'Bosish', icon: Sparkles },
  { id: 'games', label: 'O‘yinlar', icon: Gamepad2 },
  { id: 'auction', label: 'Auksion', icon: Gavel },
  { id: 'profile', label: 'Profil', icon: User },
];

function PlatformShell() {
  const {
    activeTab,
    setActiveTab,
    user,
    openAuth,
    displayCoins,
    activeToast,
    dismissToast,
    settings,
  } = useApp();

  useEffect(() => {
    const sync = () => {
      document.body.classList.toggle('qz-paused', document.visibilityState === 'hidden');
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const bgType = settings?.backgroundType || 'default';
  const bgImage = (settings?.backgroundImage || '').trim();
  let bgStyle: CSSProperties | undefined;
  if (bgType === 'image' && bgImage) {
    bgStyle = {
      backgroundColor: settings?.backgroundColor || '#090909',
      backgroundImage: `linear-gradient(rgba(9,9,9,0.66), rgba(9,9,9,0.86)), url("${bgImage}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  } else if (bgType === 'color') {
    bgStyle = { backgroundColor: settings?.backgroundColor || '#090909' };
  }
  const sparks = SPARKS;

  return (
    <div
      className={`min-h-screen ${bgType === 'default' ? 'app-bg' : ''} text-[#F5F5F5] flex flex-col relative`}
      style={bgStyle}
    >
      {/* Kuchli fon animatsiyasi: aurora orblari, harakatlanuvchi panjara, uchqunlar */}
      <div className="qz-fx" aria-hidden="true">
        <div className="qz-orb qz-orb-1" />
        <div className="qz-orb qz-orb-2" />
        <div className="qz-orb qz-orb-3" />
        <div className="qz-grid" />
        <div className="qz-scan" />
        {sparks.map((s, i) => (
          <span
            key={i}
            className="qz-spark"
            style={{
              left: `${s.left}%`,
              width: s.size,
              height: s.size,
              animationDuration: `${s.duration}s`,
              animationDelay: `-${s.delay}s`,
              ['--drift' as string]: `${s.drift}px`,
            }}
          />
        ))}
      </div>

      {/* Top Bar Contract: 3 clean zones (Wordmark — 5 nav links — 1 primary action) */}
      <header className="qz-header-line sticky top-0 z-30 h-14 bg-[#090909] border-b border-[#1E1E1E]">
        <div className="w-full max-w-6xl h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <button
            onClick={() => setActiveTab('tap')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7B94D] rounded-lg"
          >
            <span className="qz-float">
              <BrandLogo size={26} />
            </span>
            <span className="font-display text-lg font-bold tracking-tight qz-shine">
              QAZNA
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-4 lg:gap-6">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 ${
                    active
                      ? 'text-[#E7B94D] border-[#E7B94D]'
                      : 'text-[#888888] border-transparent hover:text-[#F5F5F5]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <MusicToggle />
            {user ? (
              <button
                onClick={openAuth}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#151515] border border-[#242424] hover:border-[#E7B94D]/50 text-xs font-mono font-semibold text-[#E7B94D] tabular-nums whitespace-nowrap shrink-0 transition-colors qz-glow"
              >
                {formatCompact(displayCoins)} coin
              </button>
            ) : (
              <button
                onClick={openAuth}
                className="min-h-[38px] px-4 rounded-xl bg-[#E7B94D] text-[#090909] text-xs font-semibold hover:bg-[#F3CC6C] whitespace-nowrap shrink-0 transition-colors"
              >
                Kirish
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 pb-24 md:pb-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'tap' && <TapView />}
            {activeTab === 'games' && <GamesView />}
            {activeTab === 'boost' && <BoostView />}
            {activeTab === 'tasks' && <TasksView />}
            {activeTab === 'auction' && <AuctionView />}
            {activeTab === 'profile' && <ProfileView />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation (under 15% viewport height) */}
      <nav
        aria-label="Asosiy navigatsiya"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0E0E0E] border-t border-[#1F1F1F] pb-safe"
      >
        <div className="grid grid-cols-6 items-center h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#E7B94D]' : 'text-[#888888]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav"
                    className="absolute -top-2 h-0.5 w-8 rounded-full bg-[#E7B94D]"
                    style={{ boxShadow: '0 0 12px rgba(231,185,77,.95)' }}
                  />
                )}
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Toast */}
      <AnimatePresence>
        {activeToast && (
          <motion.button
            key={activeToast.id}
            onClick={dismissToast}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.18 }}
            className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium shadow-xl ${
              activeToast.tone === 'success'
                ? 'bg-[#151A13] border-[#E7B94D]/50 text-[#F5F5F5]'
                : activeToast.tone === 'error'
                  ? 'bg-[#221212] border-red-500/50 text-[#FCA5A5]'
                  : 'bg-[#151515] border-[#2E2E2E] text-[#F5F5F5]'
            }`}
          >
            {activeToast.message}
          </motion.button>
        )}
      </AnimatePresence>

      <NicknameGate />
      <ChannelGate />
      <AuthSheet />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <PlatformShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
