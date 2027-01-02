'use client';

import { History, Trophy } from 'lucide-react';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import type { ManagerProfile, SeasonHistoryEntry } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type { CurrencyCode, LanguageCode, League } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface ClubHistoryTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  managerProfile: ManagerProfile;
  seasonHistory: SeasonHistoryEntry[];
  trophyCount: number;
  leagues: League[];
}

export function ClubHistoryTab({
  language,
  currency,
  managerProfile,
  seasonHistory,
  trophyCount,
  leagues,
}: ClubHistoryTabProps) {
  const t = getT(language);
  const cl = t.club;
  const d = t.dashboard;

  const winRate =
    managerProfile.matchesManaged > 0
      ? Math.round((managerProfile.wins / managerProfile.matchesManaged) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Manager RPG Profile Card */}
      <section className="bg-[#0F172A] text-white border border-slate-800 p-5 grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
        <div className="col-span-2">
          <div className="text-[11px] font-mono uppercase text-emerald-400 font-bold">
            {cl.managerProfileLabel.replace('{level}', String(managerProfile.level))}
          </div>
          <div className="text-lg font-black mt-0.5">{managerProfile.name}</div>
          <div className="text-xs font-mono text-slate-300 mt-0.5 tabular-nums">
            XP {managerProfile.xp} • {t.common.reputation} {managerProfile.reputation}/100
          </div>
        </div>

        <div>
          <div className="text-[10px] font-mono uppercase text-slate-300">{cl.matchesManaged}</div>
          <div className="text-lg font-mono font-black mt-0.5 tabular-nums">
            {managerProfile.matchesManaged}
          </div>
          <div className="text-[11px] font-mono text-slate-300 tabular-nums">
            {managerProfile.wins}
            {d.winShort} · {managerProfile.draws}
            {d.drawShort} · {managerProfile.losses}
            {d.lossShort}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-mono uppercase text-slate-300">{cl.winRate}</div>
          <div className="text-lg font-mono font-black text-emerald-400 mt-0.5 tabular-nums">
            {winRate}%
          </div>
        </div>

        <div>
          <div className="text-[10px] font-mono uppercase text-slate-300">{cl.personalTrophies}</div>
          <div className="text-lg font-mono font-black text-amber-400 mt-0.5 tabular-nums">
            {cl.trophiesCount.replace('{count}', String(managerProfile.trophies.length))}
          </div>
          <div className="text-[11px] text-slate-300 truncate">
            {managerProfile.clubsManaged.join(', ')}
          </div>
        </div>
      </section>

      {/* Single Trophy Cabinet (No longer duplicated in Finance & Operations!) */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
            {cl.trophyCabinetTitle}
          </span>
          <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">
            {cl.trophiesCount.replace('{count}', String(managerProfile.trophies.length))}
          </span>
        </div>

        {managerProfile.trophies.length === 0 ? (
          <p className="text-xs text-[#475569] dark:text-zinc-400">{cl.noTrophiesYet}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {managerProfile.trophies.map((trName, i) => (
              <span
                key={`${trName}-${i}`}
                className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>{trName}</span>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Club Season History Table */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
            {cl.seasonHistoryTitle}
          </span>
          <span className="text-xs font-mono font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
            <Trophy className="w-4 h-4" />
            <span>{cl.totalTrophiesLabel.replace('{count}', String(trophyCount))}</span>
          </span>
        </div>

        {seasonHistory.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <History className="w-7 h-7 mx-auto text-slate-300 dark:text-zinc-700" />
            <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-100">
              {cl.noSeasonHistoryTitle}
            </div>
            <p className="text-xs text-[#475569] dark:text-zinc-400">{cl.noSeasonHistorySub}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-1 text-left">{cl.colSeason}</th>
                  <th className="py-2.5 px-1.5 text-left">{cl.colComp}</th>
                  <th className="py-2.5 px-1.5 text-right">{cl.colPosition}</th>
                  <th className="py-2.5 px-1.5 text-right">{cl.colRecord}</th>
                  <th className="py-2.5 px-1.5 text-right">{cl.colPoints}</th>
                  <th className="py-2.5 px-1.5 text-left">{cl.colOutcome}</th>
                  <th className="py-2.5 pl-1.5 pr-4 text-right">{cl.colEndCash}</th>
                </tr>
              </thead>
              <tbody>
                {seasonHistory.map((h) => (
                  <tr
                    key={h.season}
                    className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/30"
                  >
                    <td className="py-2.5 pl-4 pr-1 font-mono font-bold text-[#0F172A] dark:text-white">
                      {h.season}
                    </td>
                    <td className="py-2.5 px-1.5">
                      <div className="inline-flex items-center gap-1.5 text-[#0F172A] dark:text-zinc-100">
                        <CompetitionLogo
                          logoUrl={leagues.find((l) => l.id === h.leagueId)?.logoUrl}
                          name={h.leagueName}
                          size="xs"
                        />
                        <span>{h.leagueName}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                      #{h.position}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {h.won}-{h.drawn}-{h.lost}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                      {h.points}
                    </td>
                    <td className="py-2.5 px-1.5">
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 mr-1.5 ${
                          h.outcome === 'JUARA'
                            ? 'bg-amber-400 text-[#0F172A]'
                            : h.outcome === 'PROMOSI'
                            ? 'bg-emerald-600 text-white'
                            : h.outcome === 'DEGRADASI'
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-200 text-[#0F172A] dark:bg-zinc-700 dark:text-zinc-100'
                        }`}
                      >
                        {h.outcome}
                      </span>
                      {h.trophies.length > 0 && (
                        <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          {h.trophies.join(', ')}
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-2.5 pl-1.5 pr-4 text-right font-mono font-bold tabular-nums ${
                        h.endingBudgetEur < 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-[#0F172A] dark:text-white'
                      }`}
                    >
                      {formatMoney(h.endingBudgetEur, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
