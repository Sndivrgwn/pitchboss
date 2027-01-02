'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FastForward } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { useShallow } from 'zustand/react/shallow';
import { MiniPitchHighlight } from '@/components/MiniPitchHighlight';
import { MatchdayPostMatchSummary } from '@/components/matchday/MatchdayPostMatchSummary';
import { MatchdayRatingsPanel } from '@/components/matchday/MatchdayRatingsPanel';
import {
  MatchdayScoreboard,
  type BroadcastAlertState,
} from '@/components/matchday/MatchdayScoreboard';
import { MatchdayStatsPanel } from '@/components/matchday/MatchdayStatsPanel';
import { MatchdayTacticsDrawer } from '@/components/matchday/MatchdayTacticsDrawer';
import {
  resolveActiveUserMatch,
  type ActiveUserMatch,
} from '@/lib/competition/activeMatchResolver';
import {
  computeMatchBonusMotivationWeight,
  estimateMatchAttendance,
  getClubStaffEffects,
  getForeignQuotaRules,
  MIN_SQUAD_SIZE,
  type TicketCompetitionType,
} from '@/lib/engine/managementEngine';
import {
  applySubstitution,
  applyTacticChange,
  buildMatchdayClubForAI,
  cloneLiveMatchShallow,
  computeMatchRewards,
  countForeignOnPitch,
  createLiveMatch,
  extractMatchSummary,
  formatMatchMinute,
  getLivePlayerRatings,
  getTeamLivePenalties,
  stepMatchMinute,
  type LiveMatchState,
  type MatchSide,
} from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE, BROADCAST_EXIT_EASE } from '@/lib/motion';
import { useGameStore } from '@/lib/store/useGameStore';
import { showBroadcastToast } from '@/lib/store/useToastStore';
import type {
  Club,
  CurrencyCode,
  FormationId,
  LanguageCode,
  Mentality,
  Player,
} from '@/lib/types/game';

const SPEED_MS: Record<1 | 2 | 4, number> = {
  1: 350,
  2: 160,
  4: 65,
};

interface MatchdaySessionProps {
  activeMatch: ActiveUserMatch;
  homeClub: Club;
  awayClub: Club;
  players: Player[];
  userClubId: string;
  currentMatchday: number;
  language: LanguageCode;
  currency: CurrencyCode;
  compLogoUrl?: string;
  homeAttendance: {
    expectedFans: number;
    capacity: number;
    occupancyPct: number;
    ticketRevenueEur: number;
  } | null;
  onSaveMatch: (summary: ReturnType<typeof extractMatchSummary>) => Promise<void>;
}

function createInitialMatchState(
  activeMatch: ActiveUserMatch,
  homeClub: Club,
  awayClub: Club,
  players: Player[],
  userClubId: string,
  language: LanguageCode
): LiveMatchState {
  const homeSquad = players.filter((p) => p.clubId === homeClub.id);
  const awaySquad = players.filter((p) => p.clubId === awayClub.id);
  const isNeutral = activeMatch.neutralVenue ?? false;
  const isPlayoff = activeMatch.allowPenalties ?? false;
  const isUnlimitedForeign =
    activeMatch.kind === 'AFC' ||
    activeMatch.kind === 'UEFA' ||
    activeMatch.kind === 'FRIENDLY';
  const firstLegAggregate =
    'firstLegAggregate' in activeMatch ? activeMatch.firstLegAggregate : undefined;

  const effHomeClub =
    homeClub.id !== userClubId
      ? buildMatchdayClubForAI(homeClub, homeSquad, awaySquad, !isNeutral, isUnlimitedForeign)
      : homeClub;
  const effAwayClub =
    awayClub.id !== userClubId
      ? buildMatchdayClubForAI(awayClub, awaySquad, homeSquad, false, isUnlimitedForeign)
      : awayClub;

  return createLiveMatch(effHomeClub, effAwayClub, homeSquad, awaySquad, {
    neutralVenue: isNeutral,
    allowPenalties: isPlayoff,
    firstLegAggregate,
    unlimitedForeign: isUnlimitedForeign,
    language,
  });
}

function MatchdaySession({
  activeMatch,
  homeClub,
  awayClub,
  players,
  userClubId,
  currentMatchday,
  language,
  currency,
  compLogoUrl,
  homeAttendance,
  onSaveMatch,
}: MatchdaySessionProps) {
  const t = getT(language);
  const md = t.matchday;
  const userSide: MatchSide = activeMatch.homeClubId === userClubId ? 'HOME' : 'AWAY';
  const isPlayoff = activeMatch.allowPenalties ?? false;
  const isNeutral = activeMatch.neutralVenue ?? false;
  const firstLegAggregate =
    'firstLegAggregate' in activeMatch ? activeMatch.firstLegAggregate : undefined;

  const [matchState, setMatchState] = useState<LiveMatchState>(() =>
    createInitialMatchState(activeMatch, homeClub, awayClub, players, userClubId, language)
  );
  const [running, setRunning] = useState(false);
  const [pausedAtHalftime, setPausedAtHalftime] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [showTactics, setShowTactics] = useState(false);
  const [ratingsSide, setRatingsSide] = useState<MatchSide>(userSide);
  const [ratingsMode, setRatingsMode] = useState<'table' | 'formation'>('table');
  const [subOutId, setSubOutId] = useState<string>('');
  const [subInId, setSubInId] = useState<string>('');
  const [subError, setSubError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [broadcastAlert, setBroadcastAlert] = useState<BroadcastAlertState | null>(null);

  const matchStateRef = useRef<LiveMatchState>(matchState);
  const alertTimerRef = useRef<number | null>(null);

  useEffect(() => {
    matchStateRef.current = matchState;
  }, [matchState]);

  useEffect(() => {
    return () => {
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
    };
  }, []);

  const matchBonusConfig = useGameStore((s) => s.matchBonusConfig);
  const constructionProjects = useGameStore((s) => s.constructionProjects);
  const clubStaff = useGameStore((s) => s.clubStaff);
  const staffFx = getClubStaffEffects(clubStaff);
  const userStaffBonus = {
    assistantWeight: staffFx.assistantMatchWeight,
    gkBonus: staffFx.gkMatchBonus,
    injuryRiskMult: staffFx.physioInjuryRiskMult,
  };
  const homeStaffBonus = userSide === 'HOME' ? userStaffBonus : undefined;
  const awayStaffBonus = userSide === 'AWAY' ? userStaffBonus : undefined;
  const userBonusWeight = computeMatchBonusMotivationWeight(matchBonusConfig);
  const homeMatchBonusWeight = userSide === 'HOME' ? userBonusWeight : 0;
  const awayMatchBonusWeight = userSide === 'AWAY' ? userBonusWeight : 0;
  const homeStadiumProjects = userSide === 'HOME' ? constructionProjects : undefined;

  // Simulation interval with shallow clone
  useEffect(() => {
    if (!running) return;

    const timer = window.setInterval(() => {
      const prev = matchStateRef.current;
      if (prev.finished) {
        setRunning(false);
        return;
      }
      const prevEventCount = prev.events.length;
      const clone = cloneLiveMatchShallow(prev);
      stepMatchMinute(clone, {
        neutralVenue: isNeutral,
        allowPenalties: isPlayoff,
        firstLegAggregate,
        aiAutoSubsHome: userSide !== 'HOME',
        aiAutoSubsAway: userSide !== 'AWAY',
        homeMatchBonusWeight,
        awayMatchBonusWeight,
        homeStadiumProjects,
        homeStaffBonus,
        awayStaffBonus,
        language,
      });
      matchStateRef.current = clone;
      setMatchState(clone);

      if (clone.events.length > prevEventCount) {
        const freshEvents = clone.events.slice(prevEventCount);
        const dramatic = [...freshEvents]
          .reverse()
          .find((e) => e.type === 'GOAL' || e.type === 'RED_CARD');
        if (dramatic && (dramatic.type === 'GOAL' || dramatic.type === 'RED_CARD')) {
          const evClub = dramatic.team === 'HOME' ? clone.home.club : clone.away.club;
          setBroadcastAlert({
            id: `${clone.events.length}-${dramatic.minute}-${dramatic.type}`,
            type: dramatic.type,
            clubName: evClub.name,
            shortCode: evClub.shortCode,
            color: dramatic.type === 'RED_CARD' ? '#DC2626' : evClub.primaryColor,
            playerName: dramatic.playerName,
            minuteText: formatMatchMinute(dramatic.minute, dramatic.addedMinute),
            isPenalty: dramatic.isPenalty,
          });
          if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
          alertTimerRef.current = window.setTimeout(() => {
            setBroadcastAlert(null);
          }, 2200);
        }
      }

      if (clone.finished) {
        setRunning(false);
        setPausedAtHalftime(false);
      } else if (clone.justHitHalftime) {
        setRunning(false);
        setPausedAtHalftime(true);
      }
    }, SPEED_MS[speed]);

    return () => window.clearInterval(timer);
  }, [running, speed, isNeutral, isPlayoff, firstLegAggregate, userSide, language]);

  // Keyboard shortcuts: Space (pause/resume), 1/2/4 (speed)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (matchStateRef.current.finished) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPausedAtHalftime(false);
        setRunning((r) => !r);
      } else if (e.key === '1') {
        setSpeed(1);
      } else if (e.key === '2') {
        setSpeed(2);
      } else if (e.key === '4') {
        setSpeed(4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const userTeam = userSide === 'HOME' ? matchState.home : matchState.away;
  const activeStarterIds = Object.values(userTeam.lineup).filter(
    (id) => !userTeam.sentOff.includes(id)
  );
  const latestHighlight = [...matchState.events].reverse().find((e) => e.isKeyHighlight);

  const homePenalties = getTeamLivePenalties(matchState.home);
  const awayPenalties = getTeamLivePenalties(matchState.away);
  const homeRatings = getLivePlayerRatings(matchState, 'HOME');
  const awayRatings = getLivePlayerRatings(matchState, 'AWAY');
  const allRatings = [...homeRatings, ...awayRatings].sort((a, b) => b.rating - a.rating);
  const motm = matchState.minute >= 10 ? allRatings[0] : undefined;

  const homeGoalEvents = matchState.events.filter((e) => e.type === 'GOAL' && e.team === 'HOME');
  const awayGoalEvents = matchState.events.filter((e) => e.type === 'GOAL' && e.team === 'AWAY');
  const foreignRules = getForeignQuotaRules(userTeam.club.leagueId);
  const userForeignOnPitch = countForeignOnPitch(userTeam);
  const isUnlimitedForeign =
    activeMatch.kind === 'AFC' ||
    activeMatch.kind === 'UEFA' ||
    activeMatch.kind === 'FRIENDLY';
  const showForeignQuota = !isUnlimitedForeign && foreignRules.maxOnPitch < 11;

  const userGoals = userSide === 'HOME' ? matchState.home.goals : matchState.away.goals;
  const oppGoals = userSide === 'HOME' ? matchState.away.goals : matchState.home.goals;
  const userReds = userTeam.sentOff.length;
  const leagueTier = userTeam.club.leagueId.endsWith('-liga-1') ? 1 : 2;

  const rewardPreview = matchState.finished
    ? (() => {
        const base = computeMatchRewards(
          userTeam.club,
          userSide === 'HOME' && !isNeutral,
          userGoals,
          oppGoals,
          userReds,
          leagueTier
        );
        if (activeMatch.kind === 'FRIENDLY') {
          const tkt = userSide === 'HOME' && homeAttendance ? homeAttendance.ticketRevenueEur : 0;
          return {
            ...base,
            winBonusEur: 0,
            cleanSheetBonusEur: 0,
            ticketIncomeEur: tkt,
            redCardFineEur: 0,
            netCashEur: tkt,
          };
        }
        if (userSide === 'HOME' && !isNeutral && homeAttendance) {
          const diff = homeAttendance.ticketRevenueEur - base.ticketIncomeEur;
          return {
            ...base,
            ticketIncomeEur: homeAttendance.ticketRevenueEur,
            netCashEur: base.netCashEur + diff,
          };
        }
        return base;
      })()
    : null;

  const handleToggleRun = () => {
    setPausedAtHalftime(false);
    setRunning((r) => !r);
  };

  const handleInstantResult = () => {
    if (matchState.finished) return;
    setRunning(false);
    setPausedAtHalftime(false);
    const clone = cloneLiveMatchShallow(matchState);
    while (!clone.finished) {
      stepMatchMinute(clone, {
        neutralVenue: isNeutral,
        allowPenalties: isPlayoff,
        firstLegAggregate,
        aiAutoSubsHome: true,
        aiAutoSubsAway: true,
        homeMatchBonusWeight,
        awayMatchBonusWeight,
        homeStadiumProjects,
        homeStaffBonus,
        awayStaffBonus,
        language,
      });
    }
    setMatchState(clone);
  };

  const handleLiveTacticChange = (formation: FormationId, mentality: Mentality) => {
    if (matchState.finished) return;
    const clone = cloneLiveMatchShallow(matchState);
    clone.language = language;
    applyTacticChange(clone, userSide, formation, mentality);
    setMatchState(clone);
  };

  const handleMakeSub = () => {
    if (matchState.finished || !subOutId || !subInId) return;
    const fallbackName = t.squad.player;
    const outName = userTeam.playersById[subOutId]?.name ?? fallbackName;
    const inName = userTeam.playersById[subInId]?.name ?? fallbackName;
    const clone = cloneLiveMatchShallow(matchState);
    clone.language = language;
    const ok = applySubstitution(clone, userSide, subOutId, subInId);
    if (ok) {
      setMatchState(clone);
      setSubOutId('');
      setSubInId('');
      setSubError(null);
      showBroadcastToast({
        title: md.subToastTitle,
        message: `${md.subInLabel}: ${inName} • ${md.subOutLabel}: ${outName}`,
        tone: 'info',
        accentColor: userTeam.club.primaryColor,
      });
    } else {
      setSubError(md.subForeignLimitError.replace('{max}', String(foreignRules.maxOnPitch)));
      setTimeout(() => setSubError(null), 3200);
    }
  };

  const handleFinishMatchday = async () => {
    if (!matchState.finished || saving) return;
    setSaving(true);
    await onSaveMatch(extractMatchSummary(matchState));
    setSaving(false);
  };

  return (
    <div className="space-y-5">
      {/* Broadcast TV Scoreboard */}
      <MatchdayScoreboard
        language={language}
        currentMatchday={currentMatchday}
        activeMatch={activeMatch}
        compLogoUrl={compLogoUrl}
        homeClub={homeClub}
        awayClub={awayClub}
        userSide={userSide}
        matchState={matchState}
        running={running}
        pausedAtHalftime={pausedAtHalftime}
        speed={speed}
        showTactics={showTactics}
        saving={saving}
        isNeutral={isNeutral}
        firstLegAggregate={firstLegAggregate}
        homeAttendance={homeAttendance}
        homePenalties={homePenalties}
        awayPenalties={awayPenalties}
        homeGoalEvents={homeGoalEvents}
        awayGoalEvents={awayGoalEvents}
        broadcastAlert={broadcastAlert}
        onToggleRun={handleToggleRun}
        onChangeSpeed={setSpeed}
        onToggleTactics={() => {
          setRunning(false);
          setShowTactics((v) => !v);
        }}
        onQuickMentality={(ment) => handleLiveTacticChange(userTeam.formation, ment)}
        onInstantResult={handleInstantResult}
        onFinishMatchday={handleFinishMatchday}
      />

      {/* Auto Half-Time Pause Banner */}
      <AnimatePresence>
        {pausedAtHalftime && !matchState.finished && (
          <m.div
            key="halftime-banner"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: BROADCAST_EXIT_EASE } }}
            transition={{ duration: 0.2, ease: BROADCAST_EASE }}
            className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div>
              <span className="font-mono font-black uppercase text-amber-900 dark:text-amber-300 mr-2">
                {md.halftimeBannerTitle}
              </span>
              <span className="text-amber-950 dark:text-amber-100">{md.halftimeBannerDesc}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowTactics(true)}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              {md.openTacticsSub}
            </button>
          </m.div>
        )}
      </AnimatePresence>

      {/* Active Penalties Transparency Strip */}
      {(homePenalties.totalPenaltyPct > 0 || awayPenalties.totalPenaltyPct > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            { club: homeClub, pen: homePenalties },
            { club: awayClub, pen: awayPenalties },
          ].map(({ club, pen }) => (
            <div
              key={club.id}
              className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1.5 font-mono font-bold text-[11px] text-[#0F172A] dark:text-zinc-100">
                <AlertTriangle
                  className={`w-3.5 h-3.5 ${
                    pen.totalPenaltyPct > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                />
                <span>
                  {md.teamCondition} {club.shortCode}:
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                {pen.fatiguePenaltyPct > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 font-bold">
                    {md.fatiguePenalty.replace('{pct}', String(pen.fatiguePenaltyPct))}
                  </span>
                )}
                {pen.redCardPenaltyPct > 0 && (
                  <span className="px-1.5 py-0.5 bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200 font-bold">
                    {md.redCardPenalty.replace('{pct}', String(pen.redCardPenaltyPct))}
                  </span>
                )}
                {pen.outOfPosPenaltyPct > 0 && (
                  <span className="px-1.5 py-0.5 bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300 font-bold">
                    {md.outOfPosPenalty.replace('{pct}', String(pen.outOfPosPenaltyPct))}
                  </span>
                )}
                {pen.totalPenaltyPct === 0 && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    {md.optimalCondition}
                  </span>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Post-Match Reward & Consequence Summary */}
      <AnimatePresence>
        {rewardPreview && (
          <MatchdayPostMatchSummary
            language={language}
            currency={currency}
            activeMatch={activeMatch}
            rewardPreview={rewardPreview}
            penalties={matchState.penalties}
            userSide={userSide}
            motm={motm ? { name: motm.name, rating: motm.rating } : undefined}
          />
        )}
      </AnimatePresence>

      {/* Live Pause Tactics & Visual Substitution Drawer */}
      <AnimatePresence>
        {showTactics && !matchState.finished && (
          <MatchdayTacticsDrawer
            language={language}
            userTeam={userTeam}
            activeStarterIds={activeStarterIds}
            showForeignQuota={showForeignQuota}
            userForeignOnPitch={userForeignOnPitch}
            maxForeignOnPitch={foreignRules.maxOnPitch}
            subOutId={subOutId}
            subInId={subInId}
            subError={subError}
            onSelectOut={setSubOutId}
            onSelectIn={setSubInId}
            onChangeTactic={handleLiveTacticChange}
            onMakeSub={handleMakeSub}
            onClose={() => setShowTactics(false)}
          />
        )}
      </AnimatePresence>

      {/* 2D Mini-Pitch Key Highlight Visualizer */}
      {latestHighlight && (
        <MiniPitchHighlight
          event={latestHighlight}
          homeClub={homeClub}
          awayClub={awayClub}
          language={language}
        />
      )}

      {/* Lower Split: Commentary + Live Ratings + Stats & Momentum */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <MatchdayRatingsPanel
          language={language}
          matchState={matchState}
          homeClub={homeClub}
          awayClub={awayClub}
          homeRatings={homeRatings}
          awayRatings={awayRatings}
          homeGoalEvents={homeGoalEvents}
          awayGoalEvents={awayGoalEvents}
          motm={motm}
          ratingsSide={ratingsSide}
          ratingsMode={ratingsMode}
          onChangeSide={setRatingsSide}
          onChangeMode={setRatingsMode}
        />
        <MatchdayStatsPanel
          language={language}
          matchState={matchState}
          homeClub={homeClub}
          awayClub={awayClub}
        />
      </div>
    </div>
  );
}

export function MatchdayView() {
  const {
    language,
    currency,
    season,
    currentMatchday,
    userClubId,
    leagues,
    clubs,
    players,
    fixtures,
    cupMatches,
    afcTournaments,
    uefaTournaments,
    friendlyMatches,
    ticketPrices,
    seasonHistory,
    advanceMatchday,
    completeUserAfcMatch,
    completeUserUefaMatch,
    completeUserCupMatch,
    completeFriendlyMatch,
    setActiveTab,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      leagues: s.leagues,
      clubs: s.clubs,
      players: s.players,
      fixtures: s.fixtures,
      cupMatches: s.cupMatches,
      afcTournaments: s.afcTournaments,
      uefaTournaments: s.uefaTournaments,
      friendlyMatches: s.friendlyMatches,
      ticketPrices: s.ticketPrices,
      seasonHistory: s.seasonHistory,
      advanceMatchday: s.advanceMatchday,
      completeUserAfcMatch: s.completeUserAfcMatch,
      completeUserUefaMatch: s.completeUserUefaMatch,
      completeUserCupMatch: s.completeUserCupMatch,
      completeFriendlyMatch: s.completeFriendlyMatch,
      setActiveTab: s.setActiveTab,
    }))
  );

  const t = getT(language);

  const activeMatch = useMemo(
    () =>
      resolveActiveUserMatch({
        userClubId,
        season,
        currentMatchday,
        language,
        friendlyMatches,
        afcTournaments,
        uefaTournaments,
        cupMatches,
        fixtures,
      }),
    [
      userClubId,
      season,
      currentMatchday,
      language,
      friendlyMatches,
      afcTournaments,
      uefaTournaments,
      cupMatches,
      fixtures,
    ]
  );

  const homeClub = clubs.find((c) => c.id === activeMatch?.homeClubId);
  const awayClub = clubs.find((c) => c.id === activeMatch?.awayClubId);

  const userSquadCount = useMemo(
    () => players.filter((p) => p.clubId === userClubId).length,
    [players, userClubId]
  );

  const homeAttendance = useMemo(() => {
    if (!homeClub || !activeMatch) return null;
    const compType: TicketCompetitionType =
      activeMatch.kind === 'AFC' || activeMatch.kind === 'UEFA'
        ? 'INTERNATIONAL'
        : activeMatch.kind === 'CUP'
        ? 'CUP'
        : activeMatch.kind === 'FRIENDLY'
        ? 'FRIENDLY'
        : 'LEAGUE';
    const price =
      homeClub.id === userClubId
        ? compType === 'INTERNATIONAL'
          ? ticketPrices.international
          : compType === 'CUP'
          ? ticketPrices.cup
          : compType === 'FRIENDLY'
          ? Math.max(3.0, Number((ticketPrices.league * 0.55).toFixed(2)))
          : ticketPrices.league
        : homeClub.leagueId.endsWith('-liga-1')
        ? 8.0
        : 6.0;
    const tCount =
      homeClub.id === userClubId
        ? seasonHistory.reduce((s, h) => s + h.trophies.length, 0)
        : 0;
    return estimateMatchAttendance(homeClub, price, [], tCount, compType);
  }, [homeClub, activeMatch, userClubId, ticketPrices, seasonHistory]);

  const compLogoUrl = useMemo(() => {
    if (!activeMatch || !homeClub) return undefined;
    if (activeMatch.kind === 'AFC') {
      return (
        afcTournaments.find((tr) => tr.id === activeMatch.tournamentId)?.logoUrl ||
        `/logos/competitions/${activeMatch.tournamentId.toLowerCase()}.webp`
      );
    }
    if (activeMatch.kind === 'UEFA') {
      return `/logos/competitions/${activeMatch.tournamentId.toLowerCase()}.webp`;
    }
    if (activeMatch.kind === 'LEAGUE') {
      return leagues.find((l) => l.id === homeClub.leagueId)?.logoUrl;
    }
    return undefined;
  }, [activeMatch, homeClub, afcTournaments, leagues]);

  if (!activeMatch || !homeClub || !awayClub || !userClubId) {
    return (
      <section className="max-w-xl mx-auto bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-8 text-center space-y-4">
        <div className="text-xs font-mono uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {t.common.matchday} {currentMatchday}
        </div>
        <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">{t.common.byeWeek}</h2>
        <p className="text-xs text-[#475569] dark:text-zinc-400">{t.matchday.noUserMatch}</p>
        <button
          type="button"
          onClick={async () => {
            await advanceMatchday();
            setActiveTab('dashboard');
          }}
          className="px-5 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-[#059669] dark:hover:bg-[#047857] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <FastForward className="w-4 h-4" />
          <span>{t.common.simMatchday}</span>
        </button>
      </section>
    );
  }

  if (userSquadCount < MIN_SQUAD_SIZE) {
    return (
      <section className="max-w-xl mx-auto bg-white dark:bg-[#13161B] border-2 border-red-600 p-8 text-center space-y-4">
        <div className="text-xs font-mono uppercase tracking-wider text-red-600 dark:text-red-400 font-bold">
          {t.matchday.squadIneligibleBadge
            .replace('{current}', String(userSquadCount))
            .replace('{min}', String(MIN_SQUAD_SIZE))}
        </div>
        <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
          {t.matchday.squadIneligibleTitle}
        </h2>
        <p className="text-xs text-[#475569] dark:text-zinc-400">
          {t.matchday.squadIneligibleDesc.replace('{min}', String(MIN_SQUAD_SIZE))}
        </p>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('transfers')}
            className="px-4 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {t.matchday.openTransferMarket}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('club')}
            className="px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:text-[#0F172A] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {t.matchday.openClubAcademy}
          </button>
        </div>
      </section>
    );
  }

  const handleSaveMatch = async (summary: ReturnType<typeof extractMatchSummary>) => {
    if (activeMatch.kind === 'FRIENDLY') {
      await completeFriendlyMatch(activeMatch.id, summary);
    } else if (activeMatch.kind === 'AFC') {
      await completeUserAfcMatch(activeMatch.tournamentId, activeMatch.id, summary);
    } else if (activeMatch.kind === 'UEFA') {
      await completeUserUefaMatch(activeMatch.tournamentId, activeMatch.id, summary);
    } else if (activeMatch.kind === 'CUP') {
      await completeUserCupMatch(activeMatch.id, summary);
    } else {
      await advanceMatchday(activeMatch.id, summary);
    }
    setActiveTab('dashboard');
  };

  return (
    <MatchdaySession
      key={activeMatch.id}
      activeMatch={activeMatch}
      homeClub={homeClub}
      awayClub={awayClub}
      players={players}
      userClubId={userClubId}
      currentMatchday={currentMatchday}
      language={language}
      currency={currency}
      compLogoUrl={compLogoUrl}
      homeAttendance={homeAttendance}
      onSaveMatch={handleSaveMatch}
    />
  );
}
