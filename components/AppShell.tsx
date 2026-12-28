'use client';

import type { ReactNode } from 'react';
import {
  ArrowLeftRight,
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
  } = useGameStore();
  const t = getT(language);
  const userClub = clubs.find((c) => c.id === userClubId);

  // Compact 5-item primary navigation (clean on desktop & single-row 5-col on mobile)
  const primaryNav: { id: NavTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t.nav.dashboard, shortLabel: 'Beranda', icon: LayoutDashboard },
    { id: 'squad', label: 'Skuad', shortLabel: 'Skuad', icon: Users },
    { id: 'transfers', label: t.nav.transfers, shortLabel: 'Transfer', icon: ArrowLeftRight },
    { id: 'club', label: t.nav.club, shortLabel: 'Klub', icon: Building2 },
    { id: 'competitions', label: t.nav.competitions, shortLabel: 'Kompetisi', icon: Trophy },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      {/* Top Editorial Scoreboard Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#111418]/95 backdrop-blur-xs">
        {userClub && (
          <div className="h-1 w-full" style={{ backgroundColor: userClub.primaryColor }} />
        )}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Club Identity */}
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            {userClub && <ClubBadge club={userClub} size="sm" />}
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">
                {userClub?.name ?? 'PitchBoss'}
              </div>
              <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 leading-tight">
                {season} • {t.common.matchday} {currentMatchday}
              </div>
            </div>
          </button>

          {/* Desktop Primary Navigation (5 clean text tabs) */}
          <nav className="hidden md:flex items-center gap-1 h-full">
            {primaryNav.map((item) => {
              const active =
                activeTab === item.id || (item.id === 'dashboard' && activeTab === 'matchday');
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full px-4 text-xs font-semibold flex items-center border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-zinc-950 dark:border-emerald-400 text-zinc-950 dark:text-white'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Status: Budget + Compact Utilities (Calendar, Settings, Theme) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {userClub && (
              <div className="hidden sm:flex flex-col items-end pr-2 mr-0.5 border-r border-zinc-200 dark:border-zinc-800">
                <span className="text-[10px] font-mono uppercase text-zinc-400 leading-none">
                  {t.common.budget}
                </span>
                <span
                  className={`text-xs font-mono font-bold tabular-nums leading-tight mt-0.5 ${
                    userClub.budget < 0 ? 'text-red-600 dark:text-red-400' : ''
                  }`}
                >
                  {formatMoney(userClub.budget, currency)}
                </span>
              </div>
            )}
            <button
              onClick={() => setActiveTab('calendar')}
              title={t.nav.calendar}
              aria-label={t.nav.calendar}
              className={`p-2 border transition-colors cursor-pointer ${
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
              className={`p-2 border transition-colors cursor-pointer ${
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
              className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-6">{children}</main>

      {/* Mobile Bottom Nav (Clean 1-row 5-column bar) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#111418] border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5">
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active =
            activeTab === item.id || (item.id === 'dashboard' && activeTab === 'matchday');
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`py-2 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                active
                  ? 'text-zinc-950 dark:text-emerald-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
