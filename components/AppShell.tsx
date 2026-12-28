'use client';

import type { ReactNode } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Calendar,
  LayoutDashboard,
  Moon,
  PlayCircle,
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

  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'squad', label: t.nav.squad, icon: Users },
    { id: 'calendar', label: t.nav.calendar, icon: Calendar },
    { id: 'transfers', label: t.nav.transfers, icon: ArrowLeftRight },
    { id: 'club', label: t.nav.club, icon: Building2 },
    { id: 'competitions', label: t.nav.competitions, icon: Trophy },
    { id: 'matchday', label: t.nav.matchday, icon: PlayCircle },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      {/* Top Editorial Scoreboard Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#111418]/95 backdrop-blur-xs">
        {userClub && (
          <div className="h-1 w-full" style={{ backgroundColor: userClub.primaryColor }} />
        )}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Club Identity */}
          <div className="flex items-center gap-2.5 min-w-0">
            {userClub && <ClubBadge club={userClub} size="sm" />}
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">
                {userClub?.name ?? 'PitchBoss'}
              </div>
              <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 leading-tight">
                {season} • {t.common.matchday} {currentMatchday}
              </div>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 h-full">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full px-3.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-zinc-950 dark:border-emerald-400 text-zinc-950 dark:text-white'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Status: Budget + Theme */}
          <div className="flex items-center gap-2 shrink-0">
            {userClub && (
              <div className="hidden sm:flex flex-col items-end pr-2 border-r border-zinc-200 dark:border-zinc-800">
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
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-6">{children}</main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#111418] border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-4 sm:grid-cols-8">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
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
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
