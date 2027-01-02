'use client';

import {
  Activity,
  Award,
  CheckCircle2,
  Star,
  Target,
} from 'lucide-react';
import { getT } from '@/lib/i18n/translations';
import type { LanguageCode, Player } from '@/lib/types/game';

interface DashboardBottomCardsProps {
  language: LanguageCode;
  injuredPlayers: Player[];
  suspendedPlayers: Player[];
  lowStaminaPlayers: Player[];
  topScorers: Player[];
  topRated: Player[];
  onInspectPlayer: (playerId: string) => void;
  onOpenSquad: () => void;
}

export function DashboardBottomCards({
  language,
  injuredPlayers,
  suspendedPlayers,
  lowStaminaPlayers,
  topScorers,
  topRated,
  onInspectPlayer,
  onOpenSquad,
}: DashboardBottomCardsProps) {
  const t = getT(language);
  const d = t.dashboard;

  const allReady =
    injuredPlayers.length === 0 &&
    suspendedPlayers.length === 0 &&
    lowStaminaPlayers.length === 0;

  const highlightedIssues: { player: Player; label: string; tone: 'red' | 'amber' }[] = [
    ...injuredPlayers.slice(0, 2).map((p) => ({
      player: p,
      label: `${t.squad.injuredBadge} ${p.injuryWeeks}${d.weekShort}`,
      tone: 'red' as const,
    })),
    ...suspendedPlayers.slice(0, 2).map((p) => ({
      player: p,
      label: `${d.suspShort} ${p.suspendedMatches}`,
      tone: 'amber' as const,
    })),
  ].slice(0, 3);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {/* 1. Squad Fitness / Health */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-col justify-between gap-3">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
              <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{d.squadHealth}</span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-zinc-800/80">
              <span className="text-[#475569] dark:text-zinc-400">{d.injured}</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  injuredPlayers.length > 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-[#0F172A] dark:text-zinc-200'
                }`}
              >
                {injuredPlayers.length}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-zinc-800/80">
              <span className="text-[#475569] dark:text-zinc-400">{d.suspended}</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  suspendedPlayers.length > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-[#0F172A] dark:text-zinc-200'
                }`}
              >
                {suspendedPlayers.length}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#475569] dark:text-zinc-400">{d.lowStamina}</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  lowStaminaPlayers.length > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-[#0F172A] dark:text-zinc-200'
                }`}
              >
                {lowStaminaPlayers.length}
              </span>
            </div>
          </div>

          {highlightedIssues.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1">
              {highlightedIssues.map(({ player, label, tone }) => (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onInspectPlayer(player.id)}
                  className="w-full flex items-center justify-between gap-2 text-[11px] hover:bg-slate-50 dark:hover:bg-zinc-800/60 py-0.5 px-1 -mx-1 cursor-pointer text-left"
                >
                  <span className="truncate font-semibold text-[#0F172A] dark:text-zinc-200">
                    {player.name}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-bold shrink-0 ${
                      tone === 'red'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {allReady ? (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-mono font-bold">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{d.allPlayersReady}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenSquad}
            className="text-left text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            {t.nav.squad} →
          </button>
        )}
      </section>

      {/* 2. Club Top Scorers */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
          <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{d.topScorers}</span>
        </div>

        {topScorers.length > 0 ? (
          <div className="space-y-1 text-xs">
            {topScorers.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onInspectPlayer(p.id)}
                className="w-full flex items-center justify-between gap-2 py-1.5 px-1 -mx-1 border-b border-slate-100 dark:border-zinc-800/80 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-400 shrink-0">
                    {p.position}
                  </span>
                  <span className="truncate font-semibold text-[#0F172A] dark:text-zinc-100">
                    {p.name}
                  </span>
                </div>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-zinc-200 shrink-0">
                  {p.seasonStats.goals}G {p.seasonStats.assists}A
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="py-5 px-2 text-center space-y-1.5">
            <Award className="w-6 h-6 mx-auto text-slate-300 dark:text-zinc-700" />
            <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-200">
              {d.noGoalsYet}
            </div>
            <p className="text-[11px] text-[#475569] dark:text-zinc-400 leading-relaxed">
              {d.statsAfterFirstMatch}
            </p>
          </div>
        )}
      </section>

      {/* 3. Top Rated Players */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
          <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>{d.topRated}</span>
        </div>

        {topRated.length > 0 ? (
          <div className="space-y-1 text-xs">
            {topRated.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onInspectPlayer(p.id)}
                className="w-full flex items-center justify-between gap-2 py-1.5 px-1 -mx-1 border-b border-slate-100 dark:border-zinc-800/80 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-400 shrink-0">
                    {p.position}
                  </span>
                  <span className="truncate font-semibold text-[#0F172A] dark:text-zinc-100">
                    {p.name}
                  </span>
                </div>
                <span className="font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                  {p.seasonStats.avgRating.toFixed(1)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="py-5 px-2 text-center space-y-1.5">
            <Star className="w-6 h-6 mx-auto text-slate-300 dark:text-zinc-700" />
            <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-200">
              {d.noRatingsYet}
            </div>
            <p className="text-[11px] text-[#475569] dark:text-zinc-400 leading-relaxed">
              {d.statsAfterFirstMatch}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
