'use client';

import { ArrowRight, Pause, Play, SlidersHorizontal, Zap } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import type { ActiveUserMatch } from '@/lib/competition/activeMatchResolver';
import {
  formatMatchMinute,
  getTeamLivePenalties,
  type LiveMatchState,
  type MatchSide,
} from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE, BROADCAST_EXIT_EASE } from '@/lib/motion';
import type { Club, LanguageCode, MatchEvent, Mentality } from '@/lib/types/game';

export interface BroadcastAlertState {
  id: string;
  type: 'GOAL' | 'RED_CARD';
  clubName: string;
  shortCode: string;
  color: string;
  playerName?: string;
  minuteText: string;
  isPenalty?: boolean;
}

interface MatchdayScoreboardProps {
  language: LanguageCode;
  currentMatchday: number;
  activeMatch: ActiveUserMatch;
  compLogoUrl?: string;
  homeClub: Club;
  awayClub: Club;
  userSide: MatchSide;
  matchState: LiveMatchState;
  running: boolean;
  pausedAtHalftime: boolean;
  speed: 1 | 2 | 4;
  showTactics: boolean;
  saving: boolean;
  isNeutral: boolean;
  firstLegAggregate?: { home: number; away: number };
  homeAttendance: { expectedFans: number; capacity: number; occupancyPct: number } | null;
  homePenalties: ReturnType<typeof getTeamLivePenalties>;
  awayPenalties: ReturnType<typeof getTeamLivePenalties>;
  homeGoalEvents: MatchEvent[];
  awayGoalEvents: MatchEvent[];
  broadcastAlert: BroadcastAlertState | null;
  onToggleRun: () => void;
  onChangeSpeed: (sp: 1 | 2 | 4) => void;
  onToggleTactics: () => void;
  onQuickMentality: (mentality: Mentality) => void;
  onInstantResult: () => void;
  onFinishMatchday: () => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950';

export function MatchdayScoreboard({
  language,
  currentMatchday,
  activeMatch,
  compLogoUrl,
  homeClub,
  awayClub,
  userSide,
  matchState,
  running,
  pausedAtHalftime,
  speed,
  showTactics,
  saving,
  isNeutral,
  firstLegAggregate,
  homeAttendance,
  homePenalties,
  awayPenalties,
  homeGoalEvents,
  awayGoalEvents,
  broadcastAlert,
  onToggleRun,
  onChangeSpeed,
  onToggleTactics,
  onQuickMentality,
  onInstantResult,
  onFinishMatchday,
}: MatchdayScoreboardProps) {
  const t = getT(language);
  const md = t.matchday;
  const numberLocale = language === 'en' ? 'en-US' : 'id-ID';
  const userTeam = userSide === 'HOME' ? matchState.home : matchState.away;

  const headerContextLabel =
    activeMatch.kind === 'LEAGUE'
      ? `${t.common.matchday} ${currentMatchday} • ${activeMatch.stageLabel}`
      : activeMatch.stageLabel;

  const clockLabel = matchState.finished
    ? matchState.inExtraTime
      ? md.fullTimeAet
      : md.fullTime
    : pausedAtHalftime
    ? md.halfTime
    : matchState.minute === 0
    ? md.preMatch
    : `${matchState.inExtraTime ? 'ET ' : ''}${formatMatchMinute(matchState.minute, matchState.addedMinute)}`;

  return (
    <section className="relative bg-[#0F172A] text-white border border-slate-800 overflow-hidden">
      {/* Subtle Broadcast Top Flash Strip on Goal / Red Card */}
      <AnimatePresence>
        {broadcastAlert && (
          <m.div
            key={broadcastAlert.id}
            initial={{ opacity: 0, scaleX: 0.4 }}
            animate={{ opacity: 1, scaleX: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: BROADCAST_EASE }}
            className="h-1 w-full origin-center"
            style={{ backgroundColor: broadcastAlert.color }}
          />
        )}
      </AnimatePresence>

      {/* Top Metadata Strip */}
      <div className="px-3.5 sm:px-4 py-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {compLogoUrl && (
            <CompetitionLogo logoUrl={compLogoUrl} name={activeMatch.stageLabel} size="xs" />
          )}
          <span className="truncate font-semibold text-white">{headerContextLabel}</span>
          {homeAttendance && !isNeutral && (
            <span className="px-2 py-0.5 bg-slate-800 text-slate-200 text-[10px] shrink-0 tabular-nums">
              {md.attendanceLabel}: {homeAttendance.expectedFans.toLocaleString(numberLocale)} /{' '}
              {homeAttendance.capacity.toLocaleString(numberLocale)} ({homeAttendance.occupancyPct}
              %)
            </span>
          )}
        </div>
        <span className="flex items-center gap-1.5 shrink-0 font-bold text-white tabular-nums">
          {running && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
          {clockLabel}
        </span>
      </div>

      {/* Razor-thin Match Clock Progress Bar */}
      <div className="h-[2px] w-full bg-slate-900 overflow-hidden">
        <div
          className="h-full bg-emerald-500 transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            width: `${Math.min(
              100,
              (matchState.minute / (matchState.inExtraTime ? 120 : 90)) * 100
            )}%`,
          }}
        />
      </div>

      {/* Main Scoreboard Grid */}
      <div className="px-3 py-4 sm:p-6 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
        {/* Home */}
        <div className="flex flex-col-reverse sm:flex-row items-center sm:justify-end gap-1.5 sm:gap-3 min-w-0">
          <div className="text-center sm:text-right min-w-0 w-full sm:w-auto">
            <div className="font-bold text-xs sm:text-lg leading-tight truncate text-white">
              {homeClub.name}
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-center sm:justify-end gap-1.5 mt-0.5 whitespace-nowrap">
              <span>
                {matchState.home.formation} • {matchState.home.mentality}
              </span>
              {homePenalties.activePlayers < 11 && (
                <span className="px-1 bg-red-600 text-white font-bold text-[10px]">
                  {homePenalties.activePlayers}P
                </span>
              )}
            </div>
          </div>
          <div className="shrink-0">
            <ClubBadge club={homeClub} size="md" />
          </div>
        </div>

        {/* Score (broadcast vertical tick flip) */}
        <div className="text-center px-1 sm:px-3 shrink-0">
          <div className="text-2xl sm:text-5xl font-mono font-black tracking-tight tabular-nums whitespace-nowrap inline-flex items-center justify-center">
            <span className="inline-block overflow-hidden align-bottom">
              <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                  key={`hg-${matchState.home.goals}`}
                  initial={{ y: -16, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 16, opacity: 0 }}
                  transition={{ duration: 0.22, ease: BROADCAST_EASE }}
                  className="inline-block"
                >
                  {matchState.home.goals}
                </m.span>
              </AnimatePresence>
            </span>
            <span className="mx-1.5 text-slate-500">–</span>
            <span className="inline-block overflow-hidden align-bottom">
              <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                  key={`ag-${matchState.away.goals}`}
                  initial={{ y: -16, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 16, opacity: 0 }}
                  transition={{ duration: 0.22, ease: BROADCAST_EASE }}
                  className="inline-block"
                >
                  {matchState.away.goals}
                </m.span>
              </AnimatePresence>
            </span>
          </div>
          {firstLegAggregate && (
            <div className="text-[10px] sm:text-[11px] font-mono text-emerald-400 mt-0.5 whitespace-nowrap tabular-nums">
              {md.aggLabel} {matchState.home.goals + firstLegAggregate.home}–
              {matchState.away.goals + firstLegAggregate.away}
            </div>
          )}
          {matchState.penalties && (
            <div className="text-[10px] sm:text-[11px] font-mono text-amber-400 mt-0.5 whitespace-nowrap tabular-nums">
              PEN {matchState.penalties.home}–{matchState.penalties.away}
            </div>
          )}
        </div>

        {/* Away */}
        <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 min-w-0">
          <div className="shrink-0">
            <ClubBadge club={awayClub} size="md" />
          </div>
          <div className="text-center sm:text-left min-w-0 w-full sm:w-auto">
            <div className="font-bold text-xs sm:text-lg leading-tight truncate text-white">
              {awayClub.name}
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-center sm:justify-start gap-1.5 mt-0.5 whitespace-nowrap">
              <span>
                {matchState.away.formation} • {matchState.away.mentality}
              </span>
              {awayPenalties.activePlayers < 11 && (
                <span className="px-1 bg-red-600 text-white font-bold text-[10px]">
                  {awayPenalties.activePlayers}P
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Goal Scorers Strip */}
      {(homeGoalEvents.length > 0 || awayGoalEvents.length > 0) && (
        <div className="px-4 sm:px-5 pb-3.5 grid grid-cols-12 gap-2 text-[11px] font-mono text-slate-200 border-t border-slate-800/80 pt-2.5">
          <div className="col-span-5 text-right space-y-0.5">
            {homeGoalEvents.map((g, idx) => (
              <div key={`hg-${idx}`}>
                {g.playerName}{' '}
                <span className="text-slate-400 tabular-nums">{g.minute}&apos;</span>
                {g.isPenalty && <span className="text-amber-400 font-bold"> (p)</span>}
              </div>
            ))}
          </div>
          <div className="col-span-2 text-center text-[10px] text-slate-400 uppercase self-center">
            {md.goalsLabel}
          </div>
          <div className="col-span-5 text-left space-y-0.5">
            {awayGoalEvents.map((g, idx) => (
              <div key={`ag-${idx}`}>
                {g.playerName}{' '}
                <span className="text-slate-400 tabular-nums">{g.minute}&apos;</span>
                {g.isPenalty && <span className="text-amber-400 font-bold"> (p)</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Broadcast Lower-Third Event Ribbon (Goal / Red Card) */}
      <AnimatePresence>
        {broadcastAlert && (
          <m.div
            key={broadcastAlert.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.16, ease: BROADCAST_EXIT_EASE } }}
            transition={{ duration: 0.22, ease: BROADCAST_EASE }}
            className="border-t border-slate-800 bg-slate-900 px-4 py-2 flex items-center justify-between gap-3 relative overflow-hidden"
          >
            <span
              className="absolute left-0 top-0 bottom-0 w-1.5"
              style={{ backgroundColor: broadcastAlert.color }}
            />
            <div className="flex items-center gap-2.5 pl-1.5 min-w-0">
              <span
                className="px-2 py-0.5 text-[10px] font-mono font-black uppercase tracking-wider text-white shrink-0"
                style={{ backgroundColor: broadcastAlert.color }}
              >
                {broadcastAlert.type === 'GOAL'
                  ? broadcastAlert.isPenalty
                    ? md.penaltyGoalAlert
                    : md.goalAlert
                  : md.redCardAlert}
              </span>
              <span className="text-xs sm:text-sm font-black tracking-tight truncate">
                {broadcastAlert.playerName ?? broadcastAlert.clubName}
              </span>
              <span className="hidden sm:inline text-[11px] font-mono text-slate-400 shrink-0">
                ({broadcastAlert.shortCode})
              </span>
            </div>
            <span className="text-xs font-mono font-black text-slate-200 tabular-nums shrink-0">
              {broadcastAlert.minuteText}
            </span>
          </m.div>
        )}
      </AnimatePresence>

      {/* Control Bar */}
      <div className="px-3 sm:px-4 py-3 border-t border-slate-800 bg-slate-900/90 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        {!matchState.finished ? (
          <>
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={onToggleRun}
                className={`flex-1 sm:flex-none min-h-[38px] px-4 py-2 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING} ${
                  running
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : 'bg-[#059669] hover:bg-[#047857] text-white'
                }`}
              >
                {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {running
                    ? md.pause
                    : matchState.minute === 0
                    ? md.kickoff
                    : pausedAtHalftime
                    ? md.startSecondHalf
                    : md.resume}
                </span>
                <kbd className="hidden md:inline-block ml-1 px-1 py-0.5 text-[9px] font-mono bg-black/20 opacity-80">
                  Space
                </kbd>
              </button>

              <div className="flex border border-slate-700 overflow-hidden shrink-0">
                {([1, 2, 4] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onChangeSpeed(sp)}
                    className={`px-2.5 py-1.5 text-xs font-mono font-bold transition-colors cursor-pointer ${FOCUS_RING} ${
                      speed === sp
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* 1-Click Quick Mentality Switcher */}
              <div
                className="flex border border-slate-700 overflow-hidden shrink-0"
                role="group"
                aria-label={t.squad.mentality}
              >
                {(['DEF', 'BAL', 'ATT'] as Mentality[]).map((ment) => {
                  const active = userTeam.mentality === ment;
                  return (
                    <button
                      key={ment}
                      type="button"
                      onClick={() => onQuickMentality(ment)}
                      className={`px-2.5 py-2 text-[11px] font-mono font-bold transition-colors cursor-pointer ${FOCUS_RING} ${
                        active
                          ? ment === 'ATT'
                            ? 'bg-emerald-600 text-white'
                            : ment === 'DEF'
                            ? 'bg-sky-600 text-white'
                            : 'bg-white text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {ment}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onToggleTactics}
                className={`flex-1 sm:flex-none min-h-[38px] px-3 py-2 text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING} ${
                  showTactics
                    ? 'bg-white text-slate-950 border-white'
                    : 'border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {md.tacticsAndSubs} ({userTeam.subsUsed}/5)
                </span>
              </button>

              <button
                type="button"
                onClick={onInstantResult}
                className={`min-h-[38px] px-3 py-2 border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-mono font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{md.instant}</span>
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={onFinishMatchday}
            disabled={saving}
            className={`w-full sm:w-auto min-h-[40px] px-5 py-2.5 bg-[#059669] hover:bg-[#047857] text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
          >
            <span>{activeMatch.kind === 'FRIENDLY' ? md.finishFriendly : md.finishMatchday}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </section>
  );
}
