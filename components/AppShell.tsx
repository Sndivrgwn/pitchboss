'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowLeftRight,
  Bell,
  Building2,
  Calendar,
  LayoutDashboard,
  Moon,
  Settings,
  Sun,
  Trophy,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AnimatedMoney } from '@/components/AnimatedMoney';
import { ClubBadge } from '@/components/ClubBadge';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE, TAB_INDICATOR_TRANSITION } from '@/lib/motion';
import { getRouteForTab } from '@/lib/navigation/routes';
import { useGameStore, type NavTab } from '@/lib/store/useGameStore';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    language,
    currency,
    theme,
    setTheme,
    season,
    currentMatchday,
    userClub,
    unreadNewsCount,
    pendingOfferCount,
    jobOffersCount,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      theme: s.theme,
      setTheme: s.setTheme,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClub: s.clubs.find((c) => c.id === s.userClubId),
      unreadNewsCount: s.newsItems.filter((n) => !n.read).length,
      pendingOfferCount: s.incomingOffers.filter((o) => o.status === 'PENDING').length,
      jobOffersCount: s.jobOffers.length,
    }))
  );
  const t = getT(language);
  const inboxBadgeCount = unreadNewsCount + pendingOfferCount + jobOffersCount;

  const primaryNav: { id: NavTab; href: string; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', href: getRouteForTab('dashboard'), label: t.nav.dashboard, shortLabel: 'Beranda', icon: LayoutDashboard },
    { id: 'squad', href: getRouteForTab('squad'), label: 'Skuad', shortLabel: 'Skuad', icon: Users },
    { id: 'transfers', href: getRouteForTab('transfers'), label: t.nav.transfers, shortLabel: 'Transfer', icon: ArrowLeftRight },
    { id: 'club', href: getRouteForTab('club'), label: t.nav.club, shortLabel: 'Klub', icon: Building2 },
    { id: 'competitions', href: getRouteForTab('competitions'), label: t.nav.competitions, shortLabel: 'Kompetisi', icon: Trophy },
  ];

  const isNavActive = (id: NavTab, href: string) =>
    pathname === href || (id === 'dashboard' && pathname === '/matchday');

  const isInboxActive = pathname === '/inbox';
  const isCalendarActive = pathname === '/calendar';
  const isSettingsActive = pathname === '/settings';

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      {/* Top Game HUD Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800/90 bg-white/95 dark:bg-[#0F1319]/95 backdrop-blur-md">
        {userClub && (
          <div className="h-1 w-full" style={{ backgroundColor: userClub.primaryColor }} />
        )}
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2">
          {/* Club Identity */}
          <Link
            href="/dashboard"
            className="flex items-center gap-2 min-w-0 text-left"
          >
            {userClub && <ClubBadge club={userClub} size="sm" />}
            <div className="min-w-0">
              <div className="font-black text-xs sm:text-sm leading-tight truncate max-w-[125px] sm:max-w-[200px]">
                {userClub?.name ?? 'PitchBoss'}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-zinc-500 dark:text-zinc-400 leading-tight flex items-center gap-1">
                <span>{season}</span>
                <span>•</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  P{currentMatchday}
                </span>
              </div>
            </div>
          </Link>

          {/* Desktop Primary Navigation */}
          <nav className="hidden md:flex items-center gap-1 h-full">
            {primaryNav.map((item) => {
              const active = isNavActive(item.id, item.href);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`relative h-full px-3.5 text-xs font-semibold flex items-center transition-colors ${
                    active
                      ? 'text-zinc-950 dark:text-white'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-indicator"
                      transition={TAB_INDICATOR_TRANSITION}
                      className="absolute bottom-0 inset-x-0 h-[2px] bg-zinc-950 dark:bg-emerald-400"
                    />
                  )}
                </Link>
              );
            })}
            <Link
              href="/inbox"
              className={`relative h-full px-3.5 text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                isInboxActive
                  ? 'text-zinc-950 dark:text-white'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <span>Berita &amp; Info</span>
              <AnimatePresence mode="popLayout" initial={false}>
                {inboxBadgeCount > 0 && (
                  <motion.span
                    key={inboxBadgeCount}
                    initial={{ scale: 0.65, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.65, opacity: 0 }}
                    transition={{ duration: 0.16, ease: BROADCAST_EASE }}
                    className="px-1.5 py-0.5 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-mono font-black leading-none"
                  >
                    {inboxBadgeCount > 9 ? '9+' : inboxBadgeCount}
                  </motion.span>
                )}
              </AnimatePresence>
              {isInboxActive && (
                <motion.span
                  layoutId="desktop-nav-indicator"
                  transition={TAB_INDICATOR_TRANSITION}
                  className="absolute bottom-0 inset-x-0 h-[2px] bg-zinc-950 dark:bg-emerald-400"
                />
              )}
            </Link>
          </nav>

          {/* Right HUD: Compact Budget Pill + Inbox Bell + Utilities */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {userClub && (
              <div className="flex flex-col items-end px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 sm:bg-transparent sm:dark:bg-transparent sm:rounded-none sm:pr-2 sm:mr-0.5 sm:border-r sm:border-zinc-200 sm:dark:border-zinc-800">
                <span className="hidden sm:inline text-[10px] font-mono uppercase text-zinc-400 leading-none">
                  {t.common.budget}
                </span>
                <AnimatedMoney
                  amountEur={userClub.budget}
                  currency={currency}
                  className={`text-[11px] sm:text-xs font-mono font-black tabular-nums leading-tight ${
                    userClub.budget < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400 sm:text-zinc-950 sm:dark:text-white'
                  }`}
                />
              </div>
            )}

            {/* News & Info Inbox Button (Always prominent on mobile HUD!) */}
            <Link
              href="/inbox"
              title="Berita & Info"
              aria-label="Berita & Info"
              className={`relative p-2 rounded-lg sm:rounded-none border transition-colors ${
                isInboxActive
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                  : pendingOfferCount > 0
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-600'
                  : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <AnimatePresence mode="popLayout" initial={false}>
                {inboxBadgeCount > 0 && (
                  <motion.span
                    key={inboxBadgeCount}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.16, ease: BROADCAST_EASE }}
                    className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center"
                  >
                    {inboxBadgeCount > 9 ? '9+' : inboxBadgeCount}
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>

            <Link
              href="/calendar"
              title={t.nav.calendar}
              aria-label={t.nav.calendar}
              className={`p-2 rounded-lg sm:rounded-none border transition-colors ${
                isCalendarActive
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/settings"
              title={t.nav.settings}
              aria-label={t.nav.settings}
              className={`p-2 rounded-lg sm:rounded-none border transition-colors ${
                isSettingsActive
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </Link>
            <button
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              title="Ubah Tema"
              aria-label="Toggle theme"
              className="hidden sm:inline-flex p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-2.5 sm:px-6 py-3 sm:py-6">
        {children}
      </main>

      {/* Mobile Game Dock Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0F1319]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1">
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id, item.href);
          return (
            <Link
              key={item.id}
              href={item.href}
              className={`relative py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-zinc-500 dark:text-zinc-400 active:bg-zinc-100 dark:active:bg-zinc-800'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-dock-pill"
                  transition={TAB_INDICATOR_TRANSITION}
                  className="absolute inset-0 rounded-xl bg-zinc-950 dark:bg-emerald-600 shadow-xs"
                />
              )}
              <Icon className="relative z-10 w-4 h-4" />
              <span className="relative z-10 truncate max-w-full px-1 leading-none">
                {item.shortLabel}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
