'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowLeftRight,
  Bell,
  Building2,
  Calendar,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { AnimatedMoney } from '@/components/AnimatedMoney';
import { ClubBadge } from '@/components/ClubBadge';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE } from '@/lib/motion';
import { getRouteForTab } from '@/lib/navigation/routes';
import { useGameStore, type NavTab } from '@/lib/store/useGameStore';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const {
    language,
    currency,
    theme,
    setTheme,
    season,
    currentMatchday,
    userClub,
    newsItems,
    incomingOffers,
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
      newsItems: s.newsItems,
      incomingOffers: s.incomingOffers,
      jobOffersCount: s.jobOffers.length,
    }))
  );
  const t = getT(language);

  const unreadNewsCount = useMemo(
    () => newsItems.reduce((acc, n) => acc + (n.read ? 0 : 1), 0),
    [newsItems]
  );
  const pendingOfferCount = useMemo(
    () => incomingOffers.reduce((acc, o) => acc + (o.status === 'PENDING' ? 1 : 0), 0),
    [incomingOffers]
  );
  const inboxBadgeCount = unreadNewsCount + pendingOfferCount + jobOffersCount;

  const primaryNav: {
    id: NavTab;
    href: string;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
  }[] = [
    {
      id: 'dashboard',
      href: getRouteForTab('dashboard'),
      label: t.nav.dashboard,
      shortLabel: t.nav.dashboardShort,
      icon: LayoutDashboard,
    },
    {
      id: 'squad',
      href: getRouteForTab('squad'),
      label: t.nav.squad,
      shortLabel: t.nav.squadShort,
      icon: Users,
    },
    {
      id: 'transfers',
      href: getRouteForTab('transfers'),
      label: t.nav.transfers,
      shortLabel: t.nav.transfersShort,
      icon: ArrowLeftRight,
    },
    {
      id: 'club',
      href: getRouteForTab('club'),
      label: t.nav.club,
      shortLabel: t.nav.clubShort,
      icon: Building2,
    },
    {
      id: 'competitions',
      href: getRouteForTab('competitions'),
      label: t.nav.competitions,
      shortLabel: t.nav.competitionsShort,
      icon: Trophy,
    },
  ];

  const isNavActive = (id: NavTab, href: string) =>
    pathname === href || (id === 'dashboard' && pathname === '/matchday');

  const isInboxActive = pathname === '/inbox';
  const isCalendarActive = pathname === '/calendar';
  const isSettingsActive = pathname === '/settings';

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      {/* Top Game HUD Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-zinc-800/90 bg-white/95 dark:bg-[#0F1319]/95 backdrop-blur-md">
        {userClub && (
          <div className="h-1 w-full" style={{ backgroundColor: userClub.primaryColor }} />
        )}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          {/* Left: Hamburger (<1024px) + Club Identity */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t.nav.menu}
              aria-expanded={drawerOpen}
              className="lg:hidden p-2 border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>

            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              {userClub && <ClubBadge club={userClub} size="sm" />}
              <div className="min-w-0">
                <div className="font-black text-xs sm:text-sm leading-tight truncate max-w-[130px] sm:max-w-[210px] text-[#0F172A] dark:text-white">
                  {userClub?.name ?? 'PitchBoss'}
                </div>
                <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 leading-tight flex items-center gap-1.5">
                  <span>{season}</span>
                  <span aria-hidden="true">•</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {t.nav.matchdayShortPrefix}
                    {currentMatchday}
                  </span>
                </div>
              </div>
            </Link>
          </div>

          {/* Desktop Primary Navigation (>= 1024px) */}
          <nav aria-label={t.nav.menu} className="hidden lg:flex items-center gap-1 h-full">
            {primaryNav.map((item) => {
              const active = isNavActive(item.id, item.href);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`relative h-full px-3.5 text-xs font-semibold flex items-center transition-colors ${
                    active
                      ? 'text-[#0F172A] dark:text-white'
                      : 'text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-[2px] bg-[#0F172A] dark:bg-emerald-400" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right HUD: Compact Budget Pill + Single Notification Bell + Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            {userClub && (
              <Link
                href="/club"
                title={t.common.budget}
                className="flex flex-col items-end px-2.5 py-1 bg-slate-100 dark:bg-zinc-800/80 sm:bg-transparent sm:dark:bg-transparent sm:pr-2.5 sm:mr-0.5 sm:border-r sm:border-slate-200 sm:dark:border-zinc-800"
              >
                <span className="hidden sm:inline text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 leading-none">
                  {t.common.budget}
                </span>
                <AnimatedMoney
                  amountEur={userClub.budget}
                  currency={currency}
                  className={`text-[11px] sm:text-xs font-mono font-black tabular-nums leading-tight ${
                    userClub.budget < 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400 sm:text-[#0F172A] sm:dark:text-white'
                  }`}
                />
              </Link>
            )}

            {/* Single Central Notification Bell (Zero badge duplication across navbar) */}
            <Link
              href="/inbox"
              title={t.nav.inbox}
              aria-label={
                inboxBadgeCount > 0 ? `${t.nav.inbox} (${inboxBadgeCount})` : t.nav.inbox
              }
              className={`relative p-2 border transition-colors ${
                isInboxActive
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                  : pendingOfferCount > 0
                  ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-600'
                  : 'border-slate-200 dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Bell className="w-4 h-4" />
              <AnimatePresence mode="popLayout" initial={false}>
                {inboxBadgeCount > 0 && (
                  <m.span
                    key={inboxBadgeCount}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.16, ease: BROADCAST_EASE }}
                    className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-black flex items-center justify-center shadow-xs"
                  >
                    {inboxBadgeCount > 9 ? '9+' : inboxBadgeCount}
                  </m.span>
                )}
              </AnimatePresence>
            </Link>

            <Link
              href="/calendar"
              title={t.nav.calendar}
              aria-label={t.nav.calendar}
              className={`hidden sm:inline-flex p-2 border transition-colors ${
                isCalendarActive
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                  : 'border-slate-200 dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Calendar className="w-4 h-4" />
            </Link>
            <Link
              href="/settings"
              title={t.nav.settings}
              aria-label={t.nav.settings}
              className={`hidden sm:inline-flex p-2 border transition-colors ${
                isSettingsActive
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                  : 'border-slate-200 dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Settings className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              title={t.nav.toggleTheme}
              aria-label={t.nav.toggleTheme}
              className="hidden sm:inline-flex p-2 border border-slate-200 dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Slide-Over Drawer for Mobile & Tablet (< 1024px) */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <m.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: BROADCAST_EASE }}
              aria-label={t.nav.menu}
              className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#0F1319] border-r border-slate-200 dark:border-zinc-800 flex flex-col h-full shadow-xl"
            >
              <div className="px-4 h-14 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  {userClub && <ClubBadge club={userClub} size="xs" />}
                  <span className="font-black text-sm truncate text-[#0F172A] dark:text-white">
                    {userClub?.name ?? 'PitchBoss'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label={t.nav.closeMenu}
                  className="p-2 border border-slate-200 dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {primaryNav.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.id, item.href);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 text-sm font-semibold border transition-colors ${
                        active
                          ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                          : 'border-transparent text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}

                <div className="my-3 border-t border-slate-200 dark:border-zinc-800" />

                <Link
                  href="/inbox"
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 text-sm font-semibold border transition-colors ${
                    isInboxActive
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                      : 'border-transparent text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Bell className="w-4 h-4 shrink-0" />
                    <span>{t.nav.inbox}</span>
                  </span>
                  {inboxBadgeCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-black leading-none">
                      {inboxBadgeCount > 9 ? '9+' : inboxBadgeCount}
                    </span>
                  )}
                </Link>

                <Link
                  href="/calendar"
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 text-sm font-semibold border transition-colors ${
                    isCalendarActive
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                      : 'border-transparent text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span>{t.nav.calendar}</span>
                </Link>

                <Link
                  href="/settings"
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 text-sm font-semibold border transition-colors ${
                    isSettingsActive
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                      : 'border-transparent text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>{t.nav.settings}</span>
                </Link>
              </div>

              <div className="p-3 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold border border-slate-200 dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <span>{t.nav.toggleTheme}</span>
                  {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </button>
              </div>
            </m.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {children}
      </main>

      {/* Mobile Game Dock Bottom Navigation */}
      <nav
        aria-label={t.nav.menu}
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0F1319]/95 backdrop-blur-md border-t border-slate-200 dark:border-zinc-800 px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1"
      >
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id, item.href);
          return (
            <Link
              key={item.id}
              href={item.href}
              className={`relative py-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-[#475569] dark:text-zinc-400 active:bg-slate-100 dark:active:bg-zinc-800'
              }`}
            >
              {active && (
                <span className="absolute inset-0 bg-[#0F172A] dark:bg-emerald-600 shadow-xs transition-colors" />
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
