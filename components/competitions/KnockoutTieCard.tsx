'use client';

import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import type { Club, LanguageCode } from '@/lib/types/game';

export interface KnockoutTieData {
  id: string;
  clubA: Club;
  clubB: Club;
  isTwoLeg: boolean;
  /** Club A's score in Leg 1 (or single leg) */
  leg1A?: number;
  /** Club B's score in Leg 1 (or single leg) */
  leg1B?: number;
  leg1Played: boolean;
  /** Club A's score in Leg 2 */
  leg2A?: number;
  /** Club B's score in Leg 2 */
  leg2B?: number;
  leg2Played?: boolean;
  /** Aggregate score for Club A & B (only shown when at least one leg played) */
  aggA?: number;
  aggB?: number;
  /** Penalties for Club A & B if shootout occurred */
  penA?: number;
  penB?: number;
  winnerId?: string;
  /** Optional subtitle / date / matchday label */
  metaLabel?: string;
  /** Optional loser drop-down pill (e.g. "↓ UEL League Phase") */
  dropBadge?: { label: string; cls: string; loserName?: string };
  isUserTie?: boolean;
  showCountryFlags?: boolean;
}

interface KnockoutTieCardProps {
  tie: KnockoutTieData;
  language: LanguageCode;
  onInspectClub: (clubId: string) => void;
  compact?: boolean;
}

export function KnockoutTieCard({
  tie,
  language,
  onInspectClub,
  compact = false,
}: KnockoutTieCardProps) {
  const anyPlayed = tie.leg1Played || Boolean(tie.leg2Played);
  const aWon = Boolean(tie.winnerId && tie.winnerId === tie.clubA.id);
  const bWon = Boolean(tie.winnerId && tie.winnerId === tie.clubB.id);
  const aLost = Boolean(tie.winnerId && tie.winnerId !== tie.clubA.id);
  const bLost = Boolean(tie.winnerId && tie.winnerId !== tie.clubB.id);

  const ctA = tie.showCountryFlags ? getCountryByLeagueId(tie.clubA.leagueId) : null;
  const ctB = tie.showCountryFlags ? getCountryByLeagueId(tie.clubB.leagueId) : null;

  const renderTeamRow = (
    club: Club,
    ctCode: string | null,
    l1Score: number | undefined,
    l2Score: number | undefined,
    aggScore: number | undefined,
    penScore: number | undefined,
    won: boolean,
    lost: boolean
  ) => (
    <div
      className={`flex items-center justify-between gap-2 ${compact ? 'py-1.5 px-2.5' : 'py-2 px-3'} ${
        won ? 'bg-emerald-50/70 dark:bg-emerald-950/25' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onInspectClub(club.id)}
        className="flex items-center gap-1.5 min-w-0 flex-1 text-left group cursor-pointer"
      >
        {ctCode && <CountryFlag code={ctCode} size="xs" />}
        <ClubBadge club={club} size="xs" />
        <span
          className={`truncate group-hover:underline ${compact ? 'text-[11px]' : 'text-xs'} ${
            won
              ? 'font-black text-emerald-800 dark:text-emerald-300'
              : lost
              ? 'font-medium text-[#64748B] dark:text-zinc-400'
              : 'font-bold text-[#0F172A] dark:text-white'
          }`}
        >
          {club.name}
        </span>
      </button>

      <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
        {tie.isTwoLeg ? (
          <>
            <span className="w-6 text-center text-[11px] text-[#475569] dark:text-zinc-400">
              {tie.leg1Played ? l1Score ?? 0 : '—'}
            </span>
            <span className="w-6 text-center text-[11px] text-[#475569] dark:text-zinc-400">
              {tie.leg2Played ? l2Score ?? 0 : '—'}
            </span>
            <span
              className={`min-w-[28px] px-1.5 py-0.5 text-center text-xs font-black ${
                won
                  ? 'bg-[#059669] text-white'
                  : anyPlayed
                  ? 'bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-white'
                  : 'bg-slate-50 dark:bg-zinc-900 text-[#64748B] dark:text-zinc-500'
              }`}
            >
              {anyPlayed ? aggScore ?? 0 : '—'}
            </span>
          </>
        ) : (
          <span
            className={`min-w-[28px] px-1.5 py-0.5 text-center text-xs font-black ${
              won
                ? 'bg-[#059669] text-white'
                : tie.leg1Played
                ? 'bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-white'
                : 'bg-slate-50 dark:bg-zinc-900 text-[#64748B] dark:text-zinc-500'
            }`}
          >
            {tie.leg1Played ? l1Score ?? 0 : '—'}
          </span>
        )}
        {penScore !== undefined && (
          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
            ({penScore}p)
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`bg-white dark:bg-[#13161B] border overflow-hidden ${
        tie.isUserTie
          ? 'border-emerald-500 dark:border-emerald-500 ring-1 ring-emerald-500/30'
          : 'border-[#E2E8F0] dark:border-zinc-800'
      }`}
    >
      {/* Column Header Bar for 2-Leg Ties or Meta Label */}
      {(tie.isTwoLeg || tie.metaLabel) && (
        <div className="px-3 py-1 bg-[#F8FAFC] dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
          <span className="truncate">{tie.metaLabel ?? (language === 'en' ? '2-Leg Tie' : '2 Leg')}</span>
          {tie.isTwoLeg && (
            <div className="flex items-center gap-1.5 shrink-0 font-bold">
              <span className="w-6 text-center">L1</span>
              <span className="w-6 text-center">L2</span>
              <span className="min-w-[28px] text-center text-[#0F172A] dark:text-zinc-200">
                AGG
              </span>
            </div>
          )}
        </div>
      )}

      {/* Team A & Team B Rows */}
      <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
        {renderTeamRow(
          tie.clubA,
          ctA?.fifaCode ?? null,
          tie.leg1A,
          tie.leg2A,
          tie.aggA,
          tie.penA,
          aWon,
          aLost
        )}
        {renderTeamRow(
          tie.clubB,
          ctB?.fifaCode ?? null,
          tie.leg1B,
          tie.leg2B,
          tie.aggB,
          tie.penB,
          bWon,
          bLost
        )}
      </div>

      {/* Optional Drop-Down / Elimination Footer */}
      {tie.dropBadge && (
        <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-[10px] font-mono">
          <span className="text-[#475569] dark:text-zinc-400 truncate">
            {tie.dropBadge.loserName ?? ''}
          </span>
          <span className={`px-1.5 py-0.5 font-bold shrink-0 ${tie.dropBadge.cls}`}>
            {tie.dropBadge.label}
          </span>
        </div>
      )}
    </div>
  );
}

interface BracketColumn {
  id: string;
  title: string;
  ties: KnockoutTieData[];
}

export function KnockoutBracketView({
  columns,
  language,
  onInspectClub,
}: {
  columns: BracketColumn[];
  language: LanguageCode;
  onInspectClub: (clubId: string) => void;
}) {
  const nonEmptyCols = columns.filter((c) => c.ties.length > 0);
  if (nonEmptyCols.length === 0) return null;

  return (
    <div className="overflow-x-auto pb-2">
      <div
        className="grid gap-4 min-w-[760px]"
        style={{
          gridTemplateColumns: `repeat(${nonEmptyCols.length}, minmax(240px, 1fr))`,
        }}
      >
        {nonEmptyCols.map((col) => (
          <div key={col.id} className="flex flex-col">
            <div className="mb-3 px-3 py-2 bg-[#0F172A] dark:bg-zinc-900 text-white text-[11px] font-mono font-bold uppercase tracking-wider text-center border border-slate-800">
              {col.title}
            </div>
            <div className="flex-1 flex flex-col justify-around gap-3">
              {col.ties.map((tie) => (
                <KnockoutTieCard
                  key={tie.id}
                  tie={tie}
                  language={language}
                  onInspectClub={onInspectClub}
                  compact
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
