'use client';

import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  FastForward,
  Lock,
  Play,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import type { ActiveUserMatch } from '@/lib/competition/activeMatchResolver';
import {
  MIN_SQUAD_SIZE,
  type AutoPickMode,
  type FriendlyMatch,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type { Club, LanguageCode, Mentality } from '@/lib/types/game';
import { formatMatchDateLabel, getMatchdayDate } from '@/lib/utils/calendar';

export interface ClubOvrSummary {
  xi: number;
  atk: number;
  mid: number;
  def: number;
  gk: number;
  avgXiStamina: number;
}

interface DashboardNextMatchCardProps {
  language: LanguageCode;
  season: string;
  currentMatchday: number;
  userLeagueTotalMatchdays: number;
  userClub: Club;
  nextMatch: ActiveUserMatch | null;
  homeClub?: Club;
  awayClub?: Club;
  homeOvr: ClubOvrSummary | null;
  awayOvr: ClubOvrSummary | null;
  homeRank?: number;
  awayRank?: number;
  totalLeagueClubs: number;
  homeForm: ('W' | 'D' | 'L')[];
  awayForm: ('W' | 'D' | 'L')[];
  friendlyMatches: FriendlyMatch[];
  clubMap: Map<string, Club>;
  hasSeasonResolution: boolean;
  squadBelowMin: boolean;
  xiIssuesCount: number;
  quickSimming: boolean;
  skippingFriendlies: boolean;
  quickSimBanner: string | null;
  autoPickMode: AutoPickMode;
  autoPickedFlash: boolean;
  onDismissQuickSimBanner: () => void;
  onPlayMatch: () => void;
  onQuickSim: () => void;
  onSkipAllFriendlies: () => void;
  onSimByeMatchday: () => void;
  onAutoPick: (modeOverride?: AutoPickMode) => void;
  onSetMentality: (mentality: Mentality) => void;
  onOpenSquad: () => void;
  onInspectClub: (clubId: string) => void;
}

function TaleOfTheTapeRow({
  label,
  homeVal,
  awayVal,
  homeColor,
  awayColor,
}: {
  label: string;
  homeVal: number;
  awayVal: number;
  homeColor: string;
  awayColor: string;
}) {
  const total = Math.max(1, homeVal + awayVal);
  const homePct = Math.round((homeVal / total) * 100);
  const awayPct = 100 - homePct;
  const homeLead = homeVal > awayVal;
  const awayLead = awayVal > homeVal;

  return (
    <div className="grid grid-cols-12 items-center gap-2 text-xs font-mono">
      <span
        className={`col-span-2 text-right tabular-nums ${
          homeLead
            ? 'font-black text-[#0F172A] dark:text-white'
            : 'font-semibold text-[#475569] dark:text-zinc-400'
        }`}
      >
        {homeVal}
      </span>
      <div className="col-span-8 flex items-center gap-2">
        <div className="flex-1 h-2 bg-slate-200 dark:bg-zinc-800 overflow-hidden flex">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${homePct}%`, backgroundColor: homeColor }}
          />
          <div className="w-[2px] bg-white dark:bg-[#13161B] shrink-0" />
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${awayPct}%`, backgroundColor: awayColor }}
          />
        </div>
        <span className="w-9 text-center text-[10px] font-bold uppercase text-[#475569] dark:text-zinc-400 shrink-0">
          {label}
        </span>
      </div>
      <span
        className={`col-span-2 text-left tabular-nums ${
          awayLead
            ? 'font-black text-[#0F172A] dark:text-white'
            : 'font-semibold text-[#475569] dark:text-zinc-400'
        }`}
      >
        {awayVal}
      </span>
    </div>
  );
}

export function DashboardNextMatchCard({
  language,
  season,
  currentMatchday,
  userLeagueTotalMatchdays,
  userClub,
  nextMatch,
  homeClub,
  awayClub,
  homeOvr,
  awayOvr,
  homeRank,
  awayRank,
  totalLeagueClubs,
  homeForm,
  awayForm,
  friendlyMatches,
  clubMap,
  hasSeasonResolution,
  squadBelowMin,
  xiIssuesCount,
  quickSimming,
  skippingFriendlies,
  quickSimBanner,
  autoPickMode,
  autoPickedFlash,
  onDismissQuickSimBanner,
  onPlayMatch,
  onQuickSim,
  onSkipAllFriendlies,
  onSimByeMatchday,
  onAutoPick,
  onSetMentality,
  onOpenSquad,
  onInspectClub,
}: DashboardNextMatchCardProps) {
  const t = getT(language);
  const d = t.dashboard;

  const showPreSeasonStepper =
    currentMatchday === 1 &&
    friendlyMatches.length > 0 &&
    friendlyMatches.some((m) => !m.played) &&
    !hasSeasonResolution;

  const activeFriendlyIdx = friendlyMatches.findIndex((m) => !m.played);

  const centerContextLabel = (() => {
    if (!nextMatch || nextMatch.kind === 'LEAGUE') {
      return `${t.common.matchday} ${currentMatchday}`;
    }
    const parts = nextMatch.stageLabel.split('•').map((s) => s.trim()).filter(Boolean);
    return parts.length > 1 ? parts[parts.length - 1] : nextMatch.stageLabel;
  })();

  const venueLabel = nextMatch?.neutralVenue
    ? d.neutralVenue
    : homeClub?.stadiumName ?? '';

  const isTopClash =
    nextMatch?.kind === 'LEAGUE' &&
    currentMatchday >= 3 &&
    homeRank !== undefined &&
    awayRank !== undefined &&
    homeRank <= 4 &&
    awayRank <= 4;

  const isRelegationClash =
    nextMatch?.kind === 'LEAGUE' &&
    currentMatchday >= 5 &&
    totalLeagueClubs >= 8 &&
    homeRank !== undefined &&
    awayRank !== undefined &&
    homeRank >= totalLeagueClubs - 3 &&
    awayRank >= totalLeagueClubs - 3;

  const renderFormBadges = (form: ('W' | 'D' | 'L')[]) => (
    <div className="flex items-center justify-center gap-1 mt-2">
      {form.length === 0 ? (
        <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
          {d.noMatchesYet}
        </span>
      ) : (
        form.map((res, idx) => {
          const code = res === 'W' ? d.winShort : res === 'D' ? d.drawShort : d.lossShort;
          return (
            <span
              key={idx}
              className={`w-5 h-5 text-[10px] font-mono font-black inline-flex items-center justify-center ${
                res === 'W'
                  ? 'bg-emerald-600 text-white'
                  : res === 'D'
                  ? 'bg-slate-500 text-white'
                  : 'bg-red-600 text-white'
              }`}
            >
              {code}
            </span>
          );
        })
      )}
    </div>
  );

  const mentalityOptions: { value: Mentality; label: string }[] = [
    { value: 'DEF', label: t.squad.mentalityDef },
    { value: 'BAL', label: t.squad.mentalityBal },
    { value: 'ATT', label: t.squad.mentalityAtt },
  ];

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
      {/* Broadcast Split Accent Bar (Home vs Away Club Colors) */}
      {homeClub && awayClub && (
        <div className="h-1 w-full flex">
          <div className="flex-1" style={{ backgroundColor: homeClub.primaryColor }} />
          <div className="flex-1" style={{ backgroundColor: awayClub.primaryColor }} />
        </div>
      )}

      {/* Integrated Pre-Season Tour Stepper Strip (Replaces redundant standalone banner) */}
      {showPreSeasonStepper && (
        <div className="px-4 sm:px-5 py-3 bg-slate-50 dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-800 dark:text-sky-400">
              {d.preSeasonTour} {season}
            </span>
            <button
              type="button"
              disabled={skippingFriendlies || quickSimming}
              onClick={onSkipAllFriendlies}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-50 text-[11px] font-bold text-[#0F172A] dark:text-zinc-200 cursor-pointer"
            >
              {skippingFriendlies ? d.simulating : d.simAllFriendlies}
            </button>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {friendlyMatches.map((fm, idx) => {
              const isH = fm.homeClubId === userClub.id;
              const opp = clubMap.get(isH ? fm.awayClubId : fm.homeClubId);
              if (!opp) return null;
              const isActive = idx === activeFriendlyIdx;
              const isLocked = !fm.played && idx > activeFriendlyIdx;

              const gf = isH ? fm.homeGoals ?? 0 : fm.awayGoals ?? 0;
              const ga = isH ? fm.awayGoals ?? 0 : fm.homeGoals ?? 0;
              const resCode = gf > ga ? d.winShort : gf < ga ? d.lossShort : d.drawShort;
              const resCls =
                gf > ga
                  ? 'bg-emerald-600 text-white'
                  : gf < ga
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-600 text-white';

              return (
                <li
                  key={fm.id}
                  className={`px-2.5 py-2 border flex items-center justify-between gap-2 text-xs ${
                    isActive
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500'
                      : fm.played
                      ? 'border-[#E2E8F0] dark:border-zinc-800 bg-white dark:bg-[#13161B]'
                      : 'border-[#E2E8F0] dark:border-zinc-800/80 bg-slate-100/70 dark:bg-zinc-900/50 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-4 h-4 text-[10px] font-mono font-black inline-flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-emerald-600 text-white'
                          : fm.played
                          ? 'bg-[#0F172A] dark:bg-zinc-700 text-white'
                          : 'bg-slate-300 dark:bg-zinc-800 text-[#475569] dark:text-zinc-400'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <ClubBadge club={opp} size="xs" />
                    <span className="font-bold truncate text-[#0F172A] dark:text-zinc-100">
                      {opp.name}
                    </span>
                  </div>

                  {fm.played ? (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-black shrink-0 ${resCls}`}
                    >
                      {resCode} {fm.homeGoals}–{fm.awayGoals}
                    </span>
                  ) : isActive ? (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase bg-emerald-600 text-white shrink-0">
                      {d.activeMatch}
                    </span>
                  ) : isLocked ? (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-[#475569] dark:text-zinc-400 shrink-0"
                      title={d.upcomingMatch}
                    >
                      <Lock className="w-3 h-3" />
                      <span className="hidden xl:inline">{d.upcomingMatch}</span>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* Card Header */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            {d.nextFixture} • {t.nav.matchdayShortPrefix}
            {currentMatchday}
          </span>
          <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
            |
          </span>
          <span className="text-[#0F172A] dark:text-zinc-200 normal-case font-semibold">
            {formatMatchDateLabel(
              nextMatch?.matchDate ??
                getMatchdayDate(season, currentMatchday, userLeagueTotalMatchdays),
              language
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {isTopClash && (
            <span className="text-[10px] font-mono px-2 py-0.5 font-bold uppercase bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700">
              {d.bigMatch}
            </span>
          )}
          {isRelegationClash && (
            <span className="text-[10px] font-mono px-2 py-0.5 font-bold uppercase bg-red-100 text-red-900 border border-red-300 dark:bg-red-950/60 dark:text-red-300 dark:border-red-700">
              {d.relegationSixPointer}
            </span>
          )}
          {nextMatch && (
            <span
              className={`text-[10px] font-mono px-2 py-0.5 font-bold uppercase ${
                nextMatch.kind === 'AFC' || nextMatch.kind === 'UEFA'
                  ? 'bg-sky-700 text-white'
                  : nextMatch.kind === 'CUP'
                  ? 'bg-amber-500 text-[#0F172A]'
                  : 'bg-slate-100 text-[#0F172A] border border-[#E2E8F0] dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700'
              }`}
            >
              {nextMatch.badge}
            </span>
          )}
        </div>
      </div>

      {nextMatch && homeClub && awayClub && homeOvr && awayOvr ? (
        <div className="p-4 sm:p-6 space-y-5">
          {/* Home vs Away Main Scoreboard */}
          <div className="grid grid-cols-11 items-start text-center gap-2">
            {/* Home Club */}
            <div className="col-span-4 flex flex-col items-center">
              <button
                type="button"
                onClick={() => onInspectClub(homeClub.id)}
                className="flex flex-col items-center gap-2 group cursor-pointer"
              >
                <ClubBadge club={homeClub} size="md" />
                <div className="font-black text-xs sm:text-sm leading-tight text-[#0F172A] dark:text-white group-hover:underline line-clamp-2">
                  {homeClub.name}
                </div>
              </button>
              <div className="text-[11px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 mt-0.5">
                {t.common.home}
                {homeRank ? ` • #${homeRank}` : ''}
              </div>
              <div className="mt-2 px-2.5 py-0.5 bg-slate-100 dark:bg-zinc-800 border border-[#E2E8F0] dark:border-zinc-700 font-mono text-xs font-black text-[#0F172A] dark:text-white tabular-nums">
                OVR {homeOvr.xi}
              </div>
              {renderFormBadges(homeForm)}
            </div>

            {/* Center VS & Venue */}
            <div className="col-span-3 flex flex-col items-center pt-2 sm:pt-3">
              <span className="text-[11px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                {centerContextLabel}
              </span>
              <span className="text-2xl sm:text-3xl font-mono font-black tracking-tighter my-1 text-[#0F172A] dark:text-white">
                VS
              </span>
              <span className="text-[11px] font-medium text-[#475569] dark:text-zinc-400 leading-snug line-clamp-2">
                {venueLabel}
              </span>

              {/* XI Readiness Pill */}
              <button
                type="button"
                onClick={onOpenSquad}
                className={`mt-2.5 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-bold border cursor-pointer ${
                  xiIssuesCount > 0
                    ? 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                }`}
              >
                {xiIssuesCount > 0 ? (
                  <>
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>
                      {d.xiAlert} ({xiIssuesCount})
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>{d.xiReady}</span>
                  </>
                )}
              </button>
            </div>

            {/* Away Club */}
            <div className="col-span-4 flex flex-col items-center">
              <button
                type="button"
                onClick={() => onInspectClub(awayClub.id)}
                className="flex flex-col items-center gap-2 group cursor-pointer"
              >
                <ClubBadge club={awayClub} size="md" />
                <div className="font-black text-xs sm:text-sm leading-tight text-[#0F172A] dark:text-white group-hover:underline line-clamp-2">
                  {awayClub.name}
                </div>
              </button>
              <div className="text-[11px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 mt-0.5">
                {t.common.away}
                {awayRank ? ` • #${awayRank}` : ''}
              </div>
              <div className="mt-2 px-2.5 py-0.5 bg-slate-100 dark:bg-zinc-800 border border-[#E2E8F0] dark:border-zinc-700 font-mono text-xs font-black text-[#0F172A] dark:text-white tabular-nums">
                OVR {awayOvr.xi}
              </div>
              {renderFormBadges(awayForm)}
            </div>
          </div>

          {/* Tale of the Tape: Line-by-Line Strength Comparison */}
          <div className="bg-slate-50 dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 px-3.5 py-3 space-y-2">
            <TaleOfTheTapeRow
              label={d.atkShort}
              homeVal={homeOvr.atk}
              awayVal={awayOvr.atk}
              homeColor={homeClub.primaryColor}
              awayColor={awayClub.primaryColor}
            />
            <TaleOfTheTapeRow
              label={d.midShort}
              homeVal={homeOvr.mid}
              awayVal={awayOvr.mid}
              homeColor={homeClub.primaryColor}
              awayColor={awayClub.primaryColor}
            />
            <TaleOfTheTapeRow
              label={d.defShort}
              homeVal={homeOvr.def}
              awayVal={awayOvr.def}
              homeColor={homeClub.primaryColor}
              awayColor={awayClub.primaryColor}
            />
          </div>

          {/* Quick Sim Result Banner */}
          {quickSimBanner && (
            <div className="px-3.5 py-2.5 bg-slate-100 dark:bg-zinc-900 border border-[#CBD5E1] dark:border-zinc-700 text-xs font-mono font-bold text-[#0F172A] dark:text-zinc-100 flex items-center justify-between gap-2">
              <span>{quickSimBanner}</span>
              <button
                type="button"
                onClick={onDismissQuickSimBanner}
                aria-label={d.dismiss}
                className="p-1 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Primary Actions: Play & Quick Sim (44px+ touch target, stacked on mobile) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onPlayMatch}
              disabled={squadBelowMin || quickSimming}
              className="sm:col-span-8 min-h-[44px] py-3 px-4 bg-[#059669] hover:bg-[#047857] disabled:opacity-45 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 shrink-0" />
              <span>
                {squadBelowMin
                  ? d.needMinPlayers.replace('{min}', String(MIN_SQUAD_SIZE))
                  : nextMatch.buttonLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={onQuickSim}
              disabled={squadBelowMin || quickSimming}
              className="sm:col-span-4 min-h-[44px] py-3 px-4 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-zinc-100 dark:hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed text-white dark:text-[#0F172A] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FastForward className="w-4 h-4 shrink-0" />
              <span>{quickSimming ? d.simulating : d.quickSim}</span>
            </button>
          </div>

          {/* Tactics & Auto-Pick Row (Generous spacing separated from Primary CTA) */}
          <div className="pt-4 border-t border-[#E2E8F0] dark:border-zinc-800 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex items-stretch flex-1 min-w-0">
                <select
                  value={autoPickMode}
                  onChange={(e) => onAutoPick(e.target.value as AutoPickMode)}
                  aria-label={t.squad.autoPick}
                  className="flex-1 min-w-0 min-h-[40px] px-3 py-2 bg-slate-50 dark:bg-zinc-900 border border-r-0 border-[#CBD5E1] dark:border-zinc-700 text-xs font-semibold text-[#0F172A] dark:text-zinc-100 cursor-pointer"
                >
                  <option value="OVR">{d.autoOvr}</option>
                  <option value="FRESHNESS">{d.autoFresh}</option>
                  <option value="YOUTH">{d.autoYouth}</option>
                  <option value="FORM">{d.autoForm}</option>
                  <option value="LEAST_PLAYED">{d.autoLeastPlayed}</option>
                  <option value="BALANCED">{d.autoBalanced}</option>
                </select>
                <button
                  type="button"
                  onClick={() => onAutoPick()}
                  className="min-h-[40px] px-3.5 py-2 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-[#0F172A] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  {autoPickedFlash ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{d.applyAutoXi}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenSquad}
                className="min-h-[40px] px-3.5 py-2 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-bold text-[#0F172A] dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400" />
                <span>
                  {d.tactics} ({userClub.tactics.formation})
                </span>
              </button>
            </div>

            {/* Quick Mentality Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[11px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {t.squad.mentality}
              </span>
              <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700">
                {mentalityOptions.map((opt) => {
                  const active = userClub.tactics.mentality === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onSetMentality(opt.value)}
                      aria-pressed={active}
                      className={`px-3 py-1 text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] text-white dark:bg-emerald-600 dark:text-white'
                          : 'bg-white dark:bg-zinc-900 text-[#475569] dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : !hasSeasonResolution ? (
        <div className="p-6 space-y-4 text-center">
          <p className="text-sm text-[#475569] dark:text-zinc-400">{t.matchday.noUserMatch}</p>
          <button
            type="button"
            onClick={onSimByeMatchday}
            className="min-h-[44px] px-5 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-[#0F172A] font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
          >
            <FastForward className="w-4 h-4" />
            <span>{t.common.simMatchday}</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
