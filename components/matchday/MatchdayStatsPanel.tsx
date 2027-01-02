'use client';

import type { LiveMatchState } from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import type { Club, LanguageCode } from '@/lib/types/game';

interface MatchdayStatsPanelProps {
  language: LanguageCode;
  matchState: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
}

function getSafeAwayColor(homeHex: string, awayHex: string): string {
  if (homeHex.trim().toLowerCase() === awayHex.trim().toLowerCase()) {
    return '#64748B';
  }
  return awayHex;
}

export function MatchdayStatsPanel({
  language,
  matchState,
  homeClub,
  awayClub,
}: MatchdayStatsPanelProps) {
  const md = getT(language).matchday;
  const homeColor = homeClub.primaryColor;
  const awayColor = getSafeAwayColor(homeClub.primaryColor, awayClub.primaryColor);

  const homeCardPoints =
    matchState.stats.yellowCards[0] + matchState.stats.redCards[0] * 2;
  const awayCardPoints =
    matchState.stats.yellowCards[1] + matchState.stats.redCards[1] * 2;
  const totalCardPoints = homeCardPoints + awayCardPoints;

  const statRows = [
    {
      label: md.possession,
      h: `${matchState.stats.possession[0]}%`,
      a: `${matchState.stats.possession[1]}%`,
      pct: matchState.stats.possession[0],
    },
    {
      label: md.shots,
      h: matchState.stats.shots[0],
      a: matchState.stats.shots[1],
      pct:
        matchState.stats.shots[0] + matchState.stats.shots[1] > 0
          ? (matchState.stats.shots[0] /
              (matchState.stats.shots[0] + matchState.stats.shots[1])) *
            100
          : 50,
    },
    {
      label: md.onTarget,
      h: matchState.stats.shotsOnTarget[0],
      a: matchState.stats.shotsOnTarget[1],
      pct:
        matchState.stats.shotsOnTarget[0] + matchState.stats.shotsOnTarget[1] > 0
          ? (matchState.stats.shotsOnTarget[0] /
              (matchState.stats.shotsOnTarget[0] + matchState.stats.shotsOnTarget[1])) *
            100
          : 50,
    },
    {
      label: md.xg,
      h: matchState.stats.xg[0].toFixed(2),
      a: matchState.stats.xg[1].toFixed(2),
      pct:
        matchState.stats.xg[0] + matchState.stats.xg[1] > 0
          ? (matchState.stats.xg[0] / (matchState.stats.xg[0] + matchState.stats.xg[1])) * 100
          : 50,
    },
    {
      label: md.fouls,
      h: matchState.stats.fouls[0],
      a: matchState.stats.fouls[1],
      pct:
        matchState.stats.fouls[0] + matchState.stats.fouls[1] > 0
          ? (matchState.stats.fouls[0] /
              (matchState.stats.fouls[0] + matchState.stats.fouls[1])) *
            100
          : 50,
    },
    {
      label: md.cards,
      h: `${matchState.stats.yellowCards[0]}/${matchState.stats.redCards[0]}`,
      a: `${matchState.stats.yellowCards[1]}/${matchState.stats.redCards[1]}`,
      pct: totalCardPoints > 0 ? (homeCardPoints / totalCardPoints) * 100 : 50,
    },
  ];

  const momentumSlice = matchState.momentumHistory.slice(-45);

  return (
    <div className="lg:col-span-5 space-y-5">
      {/* Momentum Timeline */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-zinc-100">
            <span className="w-2 h-2 inline-block" style={{ backgroundColor: homeColor }} />
            {homeClub.shortCode}
          </span>
          <span className="font-bold text-[#0F172A] dark:text-zinc-200">{md.momentum}</span>
          <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-zinc-100">
            {awayClub.shortCode}
            <span className="w-2 h-2 inline-block" style={{ backgroundColor: awayColor }} />
          </span>
        </div>

        {momentumSlice.length === 0 ? (
          <div className="h-24 border-y border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-center text-xs text-[#475569] dark:text-zinc-400">
            {md.momentumEmpty}
          </div>
        ) : (
          <div className="relative h-24 flex items-center gap-[2px] border-y border-[#E2E8F0] dark:border-zinc-800 py-1">
            {/* 0% Center Baseline */}
            <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-px bg-[#CBD5E1] dark:bg-zinc-700" />
            {momentumSlice.map((val, i) => {
              const h = Math.max(4, Math.round((Math.abs(val) / 100) * 42));
              const isHome = val >= 0;
              return (
                <div key={i} className="relative z-10 flex-1 h-full flex flex-col justify-center">
                  <div
                    className={`w-full ${isHome ? 'self-end' : 'self-start'}`}
                    style={{
                      height: `${h}px`,
                      marginBottom: isHome ? `${h}px` : 0,
                      marginTop: isHome ? 0 : `${h}px`,
                      backgroundColor: isHome ? homeColor : awayColor,
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between text-[10px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
          <span>1&apos;</span>
          <span>45&apos;</span>
          <span>{matchState.inExtraTime ? "120'" : "90'"}</span>
        </div>
      </section>

      {/* Match Stats */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
          {md.stats}
        </div>
        {statRows.map((row) => (
          <div key={row.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                {row.h}
              </span>
              <span className="text-[11px] font-medium text-[#475569] dark:text-zinc-400">
                {row.label}
              </span>
              <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                {row.a}
              </span>
            </div>
            <div className="h-1.5 bg-slate-200 dark:bg-zinc-800 flex overflow-hidden">
              <div
                className="transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ width: `${row.pct}%`, backgroundColor: homeColor }}
              />
              <div className="flex-1" style={{ backgroundColor: awayColor }} />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
