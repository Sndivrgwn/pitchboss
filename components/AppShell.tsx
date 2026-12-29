'use client';

import type { ReactNode } from 'react';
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
import { ClubBadge } from '@/components/ClubBadge';
import { getT } from '@/lib/i18n/translations';
import { useGameStore, type NavTab } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

export function AppShell({ children }: { children: ReactNode }) {
  const {
    activeTab,
    setActiveTab,
    language,
    currency,
    theme,
    setTheme,
    season,
    currentMatchday,
    userClubId,
    clubs,
    newsItems,
    incomingOffers,
    jobOffers,
  } = useGameStore();
  const t = getT(language);
  const userClub = clubs.find((c) => c.id === userClubId);

  const unreadNewsCount = newsItems.filter((n) => !n.read).length;
  const pendingOfferCount = incomingOffers.filter((o) => o.status === 'PENDING').length;
  const inboxBadgeCount = unreadNewsCount + pendingOfferCount + jobOffers.length;

  const primaryNav: { id: NavTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t.nav.dashboard, shortLabel: 'Beranda', icon: LayoutDashboard },
    { id: 'squad', label: 'Skuad', shortLabel: 'Skuad', icon: Users },
    { id: 'transfers', label: t.nav.transfers, shortLabel: 'Transfer', icon: ArrowLeftRight },
    { id: 'club', label: t.nav.club, shortLabel: 'Klub', icon: Building2 },
    { id: 'competitions', label: t.nav.competitions, shortLabel: 'Kompetisi', icon: Trophy },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      {/* Top Game HUD Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800/90 bg-white/95 dark:bg-[#0F1319]/95 backdrop-blur-md">
        {userClub && (
          <div className="h-1 w-full" style={{ backgroundColor: userClub.primaryColor }} />
        )}
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2">
          {/* Club Identity */}
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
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
          </button>

          {/* Desktop Primary Navigation */}
          <nav className="hidden md:flex items-center gap-1 h-full">
            {primaryNav.map((item) => {
              const active =
                activeTab === item.id || (item.id === 'dashboard' && activeTab === 'matchday');
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full px-3.5 text-xs font-semibold flex items-center border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-zinc-950 dark:border-emerald-400 text-zinc-950 dark:text-white'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              onClick={() => setActiveTab('inbox')}
              className={`h-full px-3.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'inbox'
                  ? 'border-zinc-950 dark:border-emerald-400 text-zinc-950 dark:text-white'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Berita &amp; Info
              {inboxBadgeCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-mono font-black leading-none">
                  {inboxBadgeCount > 9 ? '9+' : inboxBadgeCount}
                </span>
              )}
            </button>
          </nav>

          {/* Right HUD: Compact Budget Pill + Inbox Bell + Utilities */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {userClub && (
              <div className="flex flex-col items-end px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 sm:bg-transparent sm:dark:bg-transparent sm:rounded-none sm:pr-2 sm:mr-0.5 sm:border-r sm:border-zinc-200 sm:dark:border-zinc-800">
                <span className="hidden sm:inline text-[10px] font-mono uppercase text-zinc-400 leading-none">
                  {t.common.budget}
                </span>
                <span
                  className={`text-[11px] sm:text-xs font-mono font-black tabular-nums leading-tight ${
                    userClub.budget < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400 sm:text-zinc-950 sm:dark:text-white'
                  }`}
                >
                  {formatMoney(userClub.budget, currency)}
                </span>
              </div>
            )}

            {/* News & Info Inbox Button (Always prominent on mobile HUD!) */}
            <button
              onClick={() => setActiveTab('inbox')}
              title="Berita & Info"
              aria-label="Berita & Info"
              className={`relative p-2 rounded-lg sm:rounded-none border transition-colors cursor-pointer ${
                activeTab === 'inbox'
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                  : pendingOfferCount > 0
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-600'
                  : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {inboxBadgeCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center">
                  {inboxBadgeCount > 9 ? '9+' : inboxBadgeCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('calendar')}
              title={t.nav.calendar}
              aria-label={t.nav.calendar}
              className={`p-2 rounded-lg sm:rounded-none border transition-colors cursor-pointer ${
                activeTab === 'calendar'
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              title={t.nav.settings}
              aria-label={t.nav.settings}
              className={`p-2 rounded-lg sm:rounded-none border transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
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
          const active =
            activeTab === item.id || (item.id === 'dashboard' && activeTab === 'matchday');
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-zinc-950 text-white dark:bg-emerald-600 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 active:bg-zinc-100 dark:active:bg-zinc-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1 leading-none">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
