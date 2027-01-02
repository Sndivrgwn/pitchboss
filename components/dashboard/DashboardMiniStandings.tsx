'use client';

import { ClubBadge } from '@/components/ClubBadge';
import {
  formatRankRange,
  getZoneForRank,
  type LeagueZoneSpec,
} from '@/lib/competition/leagueZones';
import { getT } from '@/lib/i18n/translations';
import type { Club, LanguageCode, StandingRow } from '@/lib/types/game';

interface DashboardMiniStandingsProps {
  language: LanguageCode;
  leagueName: string;
  standings: StandingRow[];
  userClubId: string;
  nextOpponentClubId?: string;
  clubMap: Map<string, Club>;
  zoneSpec: LeagueZoneSpec | null;
  formByClubId: Map<string, ('W' | 'D' | 'L')[]>;
  onInspectClub: (clubId: string) => void;
  onViewAll: () => void;
}

function localizeZoneShortLabel(label: string, language: LanguageCode): string {
  if (language !== 'en') return label;
  return label
    .replace(/Playoff Degradasi/gi, 'Rel. Playoff')
    .replace(/Playoff Promosi/gi, 'Prom. Playoff')
    .replace(/Degradasi/gi, 'Relegation')
    .replace(/Promosi/gi, 'Promotion')
    .replace(/Juara/gi, 'Champion');
}

export function DashboardMiniStandings({
  language,
  leagueName,
  standings,
  userClubId,
  nextOpponentClubId,
  clubMap,
  zoneSpec,
  formByClubId,
  onInspectClub,
  onViewAll,
}: DashboardMiniStandingsProps) {
  const t = getT(language);
  const d = t.dashboard;

  const total = standings.length;
  const maxVisibleRows = 12;
  const userIdx = Math.max(0, standings.findIndex((r) => r.clubId === userClubId));
  let start = Math.max(0, userIdx - 5);
  const end = Math.min(total, start + maxVisibleRows);
  if (end - start < maxVisibleRows && total > 0) {
    start = Math.max(0, end - maxVisibleRows);
  }
  const visibleRows = standings.slice(start, end);

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden flex flex-col xl:sticky xl:top-20">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100 block truncate">
            {d.miniTable}
          </span>
          <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 truncate block">
            {leagueName}
          </span>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
        >
          {d.viewAll} →
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-slate-50/70 dark:bg-[#0F1319] text-[10px] font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
              <th className="py-2 pl-3 pr-1 text-left w-7">{t.competitions.pos}</th>
              <th className="py-2 px-1 text-left">{t.competitions.club}</th>
              <th className="py-2 px-1.5 text-right">{t.competitions.played}</th>
              <th className="py-2 px-1.5 text-right">{t.competitions.gd}</th>
              <th className="py-2 px-1.5 text-center hidden sm:table-cell">{t.competitions.form}</th>
              <th className="py-2 pl-1.5 pr-3 text-right">{t.competitions.pts}</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, localIdx) => {
              const rank = start + localIdx + 1;
              const club = clubMap.get(row.clubId);
              if (!club) return null;
              const isUser = row.clubId === userClubId;
              const isNextOpp = Boolean(nextOpponentClubId && row.clubId === nextOpponentClubId);
              const rowZone = zoneSpec ? getZoneForRank(rank, zoneSpec) : undefined;
              const zoneBorder = rowZone
                ? rowZone.borderClass
                : 'border-l-4 border-l-transparent';
              const clubForm = formByClubId.get(row.clubId) ?? [];

              return (
                <tr
                  key={row.clubId}
                  onClick={() => onInspectClub(club.id)}
                  className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/50 transition-colors ${zoneBorder} ${
                    isUser
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/35 font-bold'
                      : isNextOpp
                      ? 'bg-amber-50/50 dark:bg-amber-950/20'
                      : ''
                  }`}
                >
                  <td
                    title={rowZone?.label}
                    className="py-2 pl-2.5 pr-1 font-mono font-semibold tabular-nums text-[#475569] dark:text-zinc-400"
                  >
                    {rank}
                  </td>
                  <td className="py-2 px-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClubBadge club={club} size="xs" />
                      <span className="truncate text-[#0F172A] dark:text-zinc-100 hover:underline">
                        {club.name}
                      </span>
                      {isNextOpp && (
                        <span className="px-1.5 py-0.5 text-[9px] font-mono font-black uppercase bg-amber-200 text-amber-950 dark:bg-amber-500/30 dark:text-amber-200 shrink-0">
                          {d.nextOpponentBadge}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                    {row.played}
                  </td>
                  <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                    {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                  </td>
                  <td className="py-2 px-1.5 hidden sm:table-cell">
                    <div
                      className="flex items-center justify-center gap-1"
                      aria-label={
                        clubForm.length > 0 ? clubForm.join(' ') : d.noMatchesYet
                      }
                    >
                      {Array.from({ length: 5 }).map((_, dotIdx) => {
                        const res = clubForm[dotIdx];
                        const dotCls =
                          res === 'W'
                            ? 'bg-emerald-600'
                            : res === 'D'
                            ? 'bg-slate-400 dark:bg-zinc-500'
                            : res === 'L'
                            ? 'bg-red-600'
                            : 'bg-slate-200 dark:bg-zinc-800';
                        const titleText =
                          res === 'W'
                            ? d.winShort
                            : res === 'D'
                            ? d.drawShort
                            : res === 'L'
                            ? d.lossShort
                            : '—';
                        return (
                          <span
                            key={dotIdx}
                            title={titleText}
                            className={`w-2 h-2 rounded-full inline-block ${dotCls}`}
                          />
                        );
                      })}
                    </div>
                  </td>
                  <td className="py-2 pl-1.5 pr-3 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                    {row.points}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Compact Zone Legend Footer */}
      {zoneSpec && zoneSpec.zones.length > 0 && (
        <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-zinc-800 bg-slate-50/70 dark:bg-[#0F1319]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-mono text-[#475569] dark:text-zinc-400">
            {zoneSpec.zones.map((z) => (
              <span key={z.id} className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full shrink-0 ${z.dotClass}`} />
                <span>
                  {localizeZoneShortLabel(z.shortLabel, language)} ({formatRankRange(z.startRank, z.endRank)})
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
