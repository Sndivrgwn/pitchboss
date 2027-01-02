'use client';

import { useState } from 'react';
import { m } from 'motion/react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { FormationPitchCard } from '@/components/FormationPitchCard';
import {
  formatMatchMinute,
  type LiveMatchState,
  type LivePlayerRatingRow,
  type MatchSide,
} from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE } from '@/lib/motion';
import type { Club, LanguageCode, MatchEvent } from '@/lib/types/game';

interface MatchdayRatingsPanelProps {
  language: LanguageCode;
  matchState: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  homeRatings: LivePlayerRatingRow[];
  awayRatings: LivePlayerRatingRow[];
  homeGoalEvents: MatchEvent[];
  awayGoalEvents: MatchEvent[];
  motm?: LivePlayerRatingRow;
  ratingsSide: MatchSide;
  ratingsMode: 'table' | 'formation';
  onChangeSide: (side: MatchSide) => void;
  onChangeMode: (mode: 'table' | 'formation') => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

export function MatchdayRatingsPanel({
  language,
  matchState,
  homeClub,
  awayClub,
  homeRatings,
  awayRatings,
  homeGoalEvents,
  awayGoalEvents,
  motm,
  ratingsSide,
  ratingsMode,
  onChangeSide,
  onChangeMode,
}: MatchdayRatingsPanelProps) {
  const md = getT(language).matchday;
  const [commentaryFilter, setCommentaryFilter] = useState<'all' | 'key'>('all');

  const visibleEvents = [...matchState.events]
    .map((ev, idx) => ({ ev, idx }))
    .reverse()
    .filter(({ ev }) =>
      commentaryFilter === 'all'
        ? true
        : ev.type === 'GOAL' ||
          ev.type === 'RED_CARD' ||
          ev.type === 'YELLOW_CARD' ||
          ev.type === 'SAVE' ||
          ev.type === 'SUBSTITUTION' ||
          ev.type === 'INJURY'
    );

  const viewTeam = ratingsSide === 'HOME' ? matchState.home : matchState.away;
  const viewRatings = ratingsSide === 'HOME' ? homeRatings : awayRatings;
  const ratingById = new Map(viewRatings.map((r) => [r.playerId, r]));
  const teamGoals = ratingsSide === 'HOME' ? homeGoalEvents : awayGoalEvents;

  return (
    <div className="lg:col-span-7 space-y-5">
      {/* Live Commentary */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
        <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
            {md.commentary}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setCommentaryFilter('all')}
              className={`px-2 py-0.5 text-[10px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                commentaryFilter === 'all'
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                  : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {md.filterAllEvents}
            </button>
            <button
              type="button"
              onClick={() => setCommentaryFilter('key')}
              className={`px-2 py-0.5 text-[10px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                commentaryFilter === 'key'
                  ? 'bg-[#059669] text-white border-[#059669]'
                  : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {md.filterKeyEvents}
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-zinc-800/70 max-h-[320px] overflow-y-auto">
          {visibleEvents.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#475569] dark:text-zinc-400">
              {md.noKeyEventsYet}
            </div>
          ) : (
            visibleEvents.map(({ ev, idx }, revIdx) => {
              const borderAccent =
                ev.type === 'GOAL'
                  ? 'border-l-2 border-l-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 font-bold'
                  : ev.type === 'RED_CARD'
                  ? 'border-l-2 border-l-red-600 bg-red-50/70 dark:bg-red-950/30 font-semibold'
                  : ev.type === 'SAVE'
                  ? 'border-l-2 border-l-amber-500'
                  : '';
              return (
                <m.div
                  key={`ev-${idx}`}
                  initial={revIdx === 0 ? { opacity: 0, x: -8 } : false}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.18, ease: BROADCAST_EASE }}
                  className={`px-4 py-2.5 flex items-start gap-3 text-xs text-[#0F172A] dark:text-zinc-100 ${borderAccent}`}
                >
                  <span className="font-mono font-bold text-[#475569] dark:text-zinc-400 w-10 shrink-0 tabular-nums">
                    {formatMatchMinute(ev.minute, ev.addedMinute)}
                  </span>
                  <span className="flex-1 leading-relaxed">{ev.commentary}</span>
                </m.div>
              );
            })
          )}
        </div>
      </section>

      {/* Live Player Ratings Table / Formation View */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
        <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
            {md.liveRatingsTitle}
          </span>
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onChangeMode('table')}
                className={`px-2 py-1 text-[10px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  ratingsMode === 'table'
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                }`}
              >
                {md.viewTable}
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('formation')}
                className={`px-2 py-1 text-[10px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  ratingsMode === 'formation'
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                }`}
              >
                {md.viewFormation}
              </button>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onChangeSide('HOME')}
                className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  ratingsSide === 'HOME'
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                    : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                }`}
              >
                {homeClub.shortCode}
              </button>
              <button
                type="button"
                onClick={() => onChangeSide('AWAY')}
                className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  ratingsSide === 'AWAY'
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                    : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                }`}
              >
                {awayClub.shortCode}
              </button>
            </div>
          </div>
        </div>

        {ratingsMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                  <th className="py-2 pl-3 pr-1 text-left">{md.colPlayer}</th>
                  <th className="py-2 px-1.5 text-left">{md.colPos}</th>
                  <th className="py-2 px-1.5 text-right">{md.colStamina}</th>
                  <th className="py-2 px-1.5 text-right">{md.colGa}</th>
                  <th className="py-2 pl-1.5 pr-3 text-right">{md.colRating}</th>
                </tr>
              </thead>
              <tbody>
                {viewRatings.map((r) => (
                  <tr
                    key={r.playerId}
                    className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40"
                  >
                    <td className="py-1.5 pl-3 pr-1 font-medium text-[#0F172A] dark:text-zinc-100">
                      <div className="flex items-center gap-1.5">
                        <CountryFlag code={r.nationality} size="xs" />
                        <span className="truncate max-w-[140px]">{r.name}</span>
                        {motm?.playerId === r.playerId && (
                          <span className="text-[9px] font-mono px-1 bg-amber-400 text-slate-950 font-black">
                            MOTM
                          </span>
                        )}
                        {r.yellowCards > 0 && (
                          <span
                            className="w-2 h-3 bg-amber-400 inline-block"
                            title={md.yellowCardTitle}
                          />
                        )}
                        {r.redCard && (
                          <span
                            className="w-2 h-3 bg-red-600 inline-block"
                            title={md.redCardTitle}
                          />
                        )}
                      </div>
                    </td>
                    <td className="py-1.5 px-1.5 font-mono text-[#475569] dark:text-zinc-400">
                      {r.position}
                    </td>
                    <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                      <span
                        className={
                          r.stamina < 60
                            ? 'text-red-600 dark:text-red-400 font-bold'
                            : 'text-[#0F172A] dark:text-zinc-200'
                        }
                      >
                        {r.stamina}%
                      </span>
                    </td>
                    <td className="py-1.5 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                      {r.goals > 0 || r.assists > 0 ? (
                        <span>
                          {r.goals}G{r.penaltyGoals > 0 ? ' (p)' : ''} {r.assists}A
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-1.5 pl-1.5 pr-3 text-right font-mono font-black tabular-nums">
                      <span
                        className={`px-1.5 py-0.5 ${
                          r.rating >= 7.5
                            ? 'bg-[#059669] text-white'
                            : r.rating >= 6.5
                            ? 'bg-slate-200 dark:bg-zinc-700 text-[#0F172A] dark:text-zinc-100'
                            : r.rating >= 6.0
                            ? 'bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-300'
                            : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                        }`}
                      >
                        {r.rating.toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 space-y-3">
            <FormationPitchCard
              formation={viewTeam.formation}
              clubColor={viewTeam.club.primaryColor}
              headerIcon={<ClubBadge club={viewTeam.club} size="xs" />}
              headerTitle={viewTeam.club.name}
              headerRight={`${viewTeam.formation} • ${viewTeam.mentality}`}
              showGoalAssistPills
              getSlotInfo={(slotKey) => {
                const pid = viewTeam.lineup[slotKey];
                const p = pid ? viewTeam.playersById[pid] : undefined;
                const r = pid ? ratingById.get(pid) : undefined;
                const sentOff = pid ? viewTeam.sentOff.includes(pid) : false;
                const rtg = r ? r.rating : 6.0;
                return {
                  player: p,
                  badgeText: language === 'en' ? rtg.toFixed(1) : rtg.toFixed(1).replace('.', ','),
                  badgeTone: rtg >= 7.0 ? 'green' : rtg >= 6.4 ? 'orange' : 'red',
                  goals: r?.goals ?? 0,
                  penaltyGoals: r?.penaltyGoals ?? 0,
                  assists: r?.assists ?? 0,
                  yellowCards: r?.yellowCards ?? 0,
                  redCard: Boolean(r?.redCard || sentOff),
                  dimmed: sentOff,
                };
              }}
            />

            <div className="border-t border-[#E2E8F0] dark:border-zinc-800 pt-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase text-[#475569] dark:text-zinc-400 font-semibold">
                {md.scorersPrefix} {viewTeam.club.shortCode}:
              </span>
              {teamGoals.length === 0 ? (
                <span className="font-mono text-[#475569] dark:text-zinc-400">{md.noGoalsYet}</span>
              ) : (
                <div className="flex flex-wrap gap-2 font-mono font-bold text-[#0F172A] dark:text-white">
                  {teamGoals.map((g, i) => (
                    <span key={i}>
                      {g.playerName} {formatMatchMinute(g.minute, g.addedMinute)}
                      {g.isPenalty ? ' (p)' : ''}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
