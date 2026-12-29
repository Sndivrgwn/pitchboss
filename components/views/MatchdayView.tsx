'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import { MiniPitchHighlight } from '@/components/MiniPitchHighlight';
import { FORMATIONS } from '@/lib/constants/formations';
import {
  estimateMatchAttendance,
  getForeignQuotaRules,
  MIN_SQUAD_SIZE,
  type TicketCompetitionType,
} from '@/lib/engine/managementEngine';
import {
  applySubstitution,
  applyTacticChange,
  computeAdaptiveAITactics,
  computeMatchRewards,
  countForeignOnPitch,
  createLiveMatch,
  extractMatchSummary,
  getLivePlayerRatings,
  getTeamLivePenalties,
  stepMatchMinute,
  type LiveMatchState,
  type MatchSide,
} from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import { FORMATION_IDS, type FormationId, type Mentality } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

const SPEED_MS: Record<1 | 2 | 4, number> = {
  1: 350,
  2: 160,
  4: 65,
};

export function MatchdayView() {
  const {
    language,
    currency,
    currentMatchday,
    userClubId,
    leagues,
    clubs,
    players,
    fixtures,
    cupMatches,
    afcTournaments,
    friendlyMatches,
    ticketPrices,
    seasonHistory,
    advanceMatchday,
    completeUserAfcMatch,
    completeUserCupMatch,
    completeFriendlyMatch,
    setActiveTab,
  } = useGameStore();
  const t = getT(language);

  // Unified active match resolver:
  // Priority 0 = Pre-Season Friendly (MD 1), Priority 1 = AFC, Priority 2 = Domestic Cup, Priority 3 = League
  const activeMatch = useMemo(() => {
    if (!userClubId) return null;
    if (currentMatchday === 1) {
      const fm = friendlyMatches.find((m) => !m.played);
      if (fm) {
        return {
          kind: 'FRIENDLY' as const,
          id: fm.id,
          homeClubId: fm.homeClubId,
          awayClubId: fm.awayClubId,
          stageLabel: `Uji Coba • ${fm.roundName}`,
          neutralVenue: false,
          allowPenalties: false,
        };
      }
    }
    for (const tourn of afcTournaments) {
      const am = tourn.matches.find(
        (m) =>
          !m.played &&
          m.matchdayTrigger === currentMatchday &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      if (am) {
        const isGroupOrLeague = am.stage === 'GROUP' || am.stage === 'LEAGUE';
        const isSingleLegKO = !isGroupOrLeague && !am.leg;
        return {
          kind: 'AFC' as const,
          id: am.id,
          tournamentId: tourn.id,
          homeClubId: am.homeClubId,
          awayClubId: am.awayClubId,
          stageLabel: `${tourn.shortName} • ${am.roundName}`,
          neutralVenue: Boolean(am.neutralVenue),
          allowPenalties: isSingleLegKO,
        };
      }
    }
    const cm = cupMatches.find(
      (m) =>
        !m.played &&
        m.matchdayTrigger === currentMatchday &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
    if (cm) {
      return {
        kind: 'CUP' as const,
        id: cm.id,
        homeClubId: cm.homeClubId,
        awayClubId: cm.awayClubId,
        stageLabel: `Piala Domestik • ${cm.roundName}`,
        neutralVenue: cm.roundIndex === 5,
        allowPenalties: true,
      };
    }
    const lf = fixtures.find(
      (f) =>
        !f.played &&
        f.matchday === currentMatchday &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId)
    );
    if (lf) {
      const isPlayoffStage =
        lf.stage === 'FINAL' ||
        lf.stage === 'PROMOTION_PLAYOFF' ||
        lf.stage === 'RELEGATION_PLAYOFF';
      return {
        kind: 'LEAGUE' as const,
        id: lf.id,
        homeClubId: lf.homeClubId,
        awayClubId: lf.awayClubId,
        stageLabel: lf.stage,
        neutralVenue: isPlayoffStage,
        allowPenalties: isPlayoffStage,
      };
    }
    return null;
  }, [friendlyMatches, afcTournaments, cupMatches, fixtures, currentMatchday, userClubId]);

  const homeClub = clubs.find((c) => c.id === activeMatch?.homeClubId);
  const awayClub = clubs.find((c) => c.id === activeMatch?.awayClubId);
  const userSide: MatchSide = activeMatch?.homeClubId === userClubId ? 'HOME' : 'AWAY';
  const isPlayoff = activeMatch?.allowPenalties ?? false;
  const isNeutral = activeMatch?.neutralVenue ?? false;

  const [matchState, setMatchState] = useState<LiveMatchState | null>(null);
  const [running, setRunning] = useState(false);
  const [pausedAtHalftime, setPausedAtHalftime] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [showTactics, setShowTactics] = useState(false);
  const [ratingsSide, setRatingsSide] = useState<MatchSide>('HOME');
  const [ratingsMode, setRatingsMode] = useState<'table' | 'formation'>('table');
  const [subOutId, setSubOutId] = useState<string>('');
  const [subInId, setSubInId] = useState<string>('');
  const [subError, setSubError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fixtureIdRef = useRef<string | null>(null);

  // Initialize fresh live match when fixture changes
  useEffect(() => {
    if (!activeMatch || !homeClub || !awayClub) {
      setMatchState(null);
      setRunning(false);
      setPausedAtHalftime(false);
      fixtureIdRef.current = null;
      return;
    }
    if (fixtureIdRef.current === activeMatch.id) return;
    fixtureIdRef.current = activeMatch.id;

    const homeSquad = players.filter((p) => p.clubId === homeClub.id);
    const awaySquad = players.filter((p) => p.clubId === awayClub.id);
    const initial = createLiveMatch(homeClub, awayClub, homeSquad, awaySquad, {
      neutralVenue: isNeutral,
      allowPenalties: isPlayoff,
      unlimitedForeign: activeMatch.kind === 'AFC' || activeMatch.kind === 'FRIENDLY',
    });

    // Dynamically adapt the AI opponent's formation & mentality to the matchup!
    if (homeClub.id !== userClubId) {
      const aiTac = computeAdaptiveAITactics(homeClub, homeSquad, awaySquad, !isNeutral);
      if (aiTac.formation !== initial.home.formation || aiTac.mentality !== initial.home.mentality) {
        applyTacticChange(initial, 'HOME', aiTac.formation, aiTac.mentality);
        // Remove pre-match setup event from live commentary feed
        initial.events = initial.events.filter((e) => e.type !== 'TACTIC_CHANGE');
      }
    }
    if (awayClub.id !== userClubId) {
      const aiTac = computeAdaptiveAITactics(awayClub, awaySquad, homeSquad, false);
      if (aiTac.formation !== initial.away.formation || aiTac.mentality !== initial.away.mentality) {
        applyTacticChange(initial, 'AWAY', aiTac.formation, aiTac.mentality);
        initial.events = initial.events.filter((e) => e.type !== 'TACTIC_CHANGE');
      }
    }

    setMatchState(initial);
    setRunning(false);
    setPausedAtHalftime(false);
    setShowTactics(false);
    setRatingsSide(activeMatch.homeClubId === userClubId ? 'HOME' : 'AWAY');
    setSubOutId('');
    setSubInId('');
  }, [activeMatch, homeClub, awayClub, players, isNeutral, isPlayoff, userClubId]);

  // Simulation interval with AUTOMATIC HALF-TIME PAUSE at minute 45
  useEffect(() => {
    if (!running || !matchState || matchState.finished) return;

    const timer = window.setInterval(() => {
      setMatchState((prev) => {
        if (!prev || prev.finished) return prev;
        const clone: LiveMatchState = structuredClone(prev);
        stepMatchMinute(clone, {
          neutralVenue: isNeutral,
          allowPenalties: isPlayoff,
          aiAutoSubsHome: userSide !== 'HOME',
          aiAutoSubsAway: userSide !== 'AWAY',
        });
        if (clone.minute === 45 && !clone.finished) {
          setRunning(false);
          setPausedAtHalftime(true);
        }
        if (clone.finished) {
          setRunning(false);
          setPausedAtHalftime(false);
        }
        return clone;
      });
    }, SPEED_MS[speed]);

    return () => window.clearInterval(timer);
  }, [running, speed, isPlayoff, userSide, matchState?.finished]);

  const handleToggleRun = () => {
    setPausedAtHalftime(false);
    setRunning((r) => !r);
  };

  const handleInstantResult = () => {
    if (!matchState || matchState.finished) return;
    setRunning(false);
    setPausedAtHalftime(false);
    const clone: LiveMatchState = structuredClone(matchState);
    while (!clone.finished) {
      stepMatchMinute(clone, {
        neutralVenue: isPlayoff,
        allowPenalties: isPlayoff,
        aiAutoSubsHome: true,
        aiAutoSubsAway: true,
      });
    }
    setMatchState(clone);
  };

  const handleLiveTacticChange = (formation: FormationId, mentality: Mentality) => {
    if (!matchState || matchState.finished) return;
    const clone: LiveMatchState = structuredClone(matchState);
    applyTacticChange(clone, userSide, formation, mentality);
    setMatchState(clone);
  };

  const handleMakeSub = () => {
    if (!matchState || matchState.finished || !subOutId || !subInId) return;
    const clone: LiveMatchState = structuredClone(matchState);
    const ok = applySubstitution(clone, userSide, subOutId, subInId);
    if (ok) {
      setMatchState(clone);
      setSubOutId('');
      setSubInId('');
      setSubError(null);
    } else {
      const rules = getForeignQuotaRules(
        userSide === 'HOME' ? matchState.home.club.leagueId : matchState.away.club.leagueId
      );
      setSubError(
        `Gagal mengganti pemain: batas maksimal ${rules.maxOnPitch} pemain asing bersamaan di lapangan.`
      );
      setTimeout(() => setSubError(null), 3200);
    }
  };

  const handleFinishMatchday = async () => {
    if (!activeMatch || !matchState || !matchState.finished || saving) return;
    setSaving(true);
    const summary = extractMatchSummary(matchState);
    if (activeMatch.kind === 'FRIENDLY') {
      await completeFriendlyMatch(activeMatch.id, summary);
    } else if (activeMatch.kind === 'AFC') {
      await completeUserAfcMatch(activeMatch.tournamentId, activeMatch.id, summary);
    } else if (activeMatch.kind === 'CUP') {
      await completeUserCupMatch(activeMatch.id, summary);
    } else {
      await advanceMatchday(activeMatch.id, summary);
    }
    setSaving(false);
    setActiveTab('dashboard');
  };

  const userSquadCount = useMemo(
    () => players.filter((p) => p.clubId === userClubId).length,
    [players, userClubId]
  );

  // Home team attendance calculation (must stay before early returns per Rules of Hooks)
  const homeAttendance = useMemo(() => {
    if (!homeClub || !activeMatch) return null;
    const compType: TicketCompetitionType =
      activeMatch.kind === 'AFC'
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

  if (!activeMatch || !homeClub || !awayClub) {
    return (
      <section className="max-w-xl mx-auto bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-4">
        <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">
          {t.common.matchday} {currentMatchday}
        </div>
        <h2 className="text-lg font-bold">{t.common.byeWeek}</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.matchday.noUserMatch}</p>
        <button
          onClick={async () => {
            await advanceMatchday();
            setActiveTab('dashboard');
          }}
          className="px-5 py-2.5 bg-zinc-950 dark:bg-emerald-600 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
        >
          <FastForward className="w-4 h-4" />
          {t.common.simMatchday}
        </button>
      </section>
    );
  }

  if (userSquadCount < MIN_SQUAD_SIZE) {
    return (
      <section className="max-w-xl mx-auto bg-white dark:bg-[#13161B] border-2 border-red-600 p-8 text-center space-y-4">
        <div className="text-xs font-mono uppercase tracking-wider text-red-600 font-bold">
          Skuad Tidak Memenuhi Syarat ({userSquadCount} / Min. {MIN_SQUAD_SIZE} Pemain)
        </div>
        <h2 className="text-lg font-bold">Tidak Dapat Memulai Pertandingan</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Regulasi kompetisi mewajibkan minimal {MIN_SQUAD_SIZE} pemain di dalam skuad. Rekrut pemain Free Agent di Bursa Transfer atau promosikan pemain muda dari Akademi terlebih dahulu.
        </p>
        <div className="flex justify-center gap-2">
          <button
            onClick={() => setActiveTab('transfers')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            Buka Bursa Transfer
          </button>
          <button
            onClick={() => setActiveTab('club')}
            className="px-4 py-2 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-bold cursor-pointer"
          >
            Buka Akademi Klub
          </button>
        </div>
      </section>
    );
  }

  if (!matchState) return null;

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

  return (
    <div className="space-y-5">
      {/* Broadcast TV Scoreboard */}
      <section className="bg-zinc-950 text-white border border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden">
        <div className="px-3.5 sm:px-4 py-2 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {(() => {
              const compLogo =
                activeMatch.kind === 'AFC'
                  ? `/logos/competitions/${activeMatch.tournamentId.toLowerCase()}.png`
                  : activeMatch.kind === 'LEAGUE'
                  ? leagues.find((l) => l.id === homeClub.leagueId)?.logoUrl
                  : undefined;
              return compLogo ? (
                <CompetitionLogo logoUrl={compLogo} name={activeMatch.stageLabel} size="xs" />
              ) : null;
            })()}
            <span className="truncate">
              {activeMatch.kind === 'FRIENDLY'
                ? activeMatch.stageLabel
                : `${t.common.matchday} ${currentMatchday} • ${activeMatch.stageLabel}`}
            </span>
            {homeAttendance && !isNeutral && (
              <span className="px-2 py-0.5 bg-zinc-800 text-zinc-200 text-[10px] shrink-0">
                Penonton: {homeAttendance.expectedFans.toLocaleString('id-ID')} /{' '}
                {homeAttendance.capacity.toLocaleString('id-ID')} ({homeAttendance.occupancyPct}%)
              </span>
            )}
          </div>
          <span className="flex items-center gap-1.5 shrink-0">
            {running && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
            {matchState.finished
              ? 'FULL TIME (90\')'
              : pausedAtHalftime
              ? 'HALF TIME (45\')'
              : matchState.minute === 0
              ? 'PRE-MATCH'
              : `${matchState.minute}'`}
          </span>
        </div>

        <div className="px-3 py-4 sm:p-6 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          {/* Home */}
          <div className="flex flex-col-reverse sm:flex-row items-center sm:justify-end gap-1.5 sm:gap-3 min-w-0">
            <div className="text-center sm:text-right min-w-0 w-full sm:w-auto">
              <div className="font-bold text-xs sm:text-lg leading-tight truncate">
                {homeClub.name}
              </div>
              <div className="text-[10px] font-mono text-zinc-400 flex items-center justify-center sm:justify-end gap-1 mt-0.5 whitespace-nowrap">
                <span>
                  {matchState.home.formation} • {matchState.home.mentality}
                </span>
                {homePenalties.activePlayers < 11 && (
                  <span className="px-1 bg-red-600 text-white font-bold">
                    {homePenalties.activePlayers}P
                  </span>
                )}
              </div>
            </div>
            <div className="shrink-0">
              <ClubBadge club={homeClub} size="md" />
            </div>
          </div>

          {/* Score (never wraps to 2 lines!) */}
          <div className="text-center px-1 sm:px-3 shrink-0">
            <div className="text-2xl sm:text-5xl font-mono font-black tracking-tight tabular-nums whitespace-nowrap">
              {matchState.home.goals}–{matchState.away.goals}
            </div>
            {matchState.penalties && (
              <div className="text-[10px] sm:text-[11px] font-mono text-amber-400 mt-0.5 whitespace-nowrap">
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
              <div className="font-bold text-xs sm:text-lg leading-tight truncate">
                {awayClub.name}
              </div>
              <div className="text-[10px] font-mono text-zinc-400 flex items-center justify-center sm:justify-start gap-1 mt-0.5 whitespace-nowrap">
                <span>
                  {matchState.away.formation} • {matchState.away.mentality}
                </span>
                {awayPenalties.activePlayers < 11 && (
                  <span className="px-1 bg-red-600 text-white font-bold">
                    {awayPenalties.activePlayers}P
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Goal Scorers Strip on Scoreboard */}
        {(homeGoalEvents.length > 0 || awayGoalEvents.length > 0) && (
          <div className="px-5 pb-4 grid grid-cols-12 gap-2 text-[11px] font-mono text-zinc-300 border-t border-zinc-800/70 pt-2.5">
            <div className="col-span-5 text-right space-y-0.5">
              {homeGoalEvents.map((g, idx) => (
                <div key={`hg-${idx}`}>
                  {g.playerName} <span className="text-zinc-400">{g.minute}&apos;</span>
                  {g.isPenalty && <span className="text-amber-400 font-bold"> (p)</span>}
                </div>
              ))}
            </div>
            <div className="col-span-2 text-center text-[10px] text-zinc-500 uppercase self-center">
              Gol
            </div>
            <div className="col-span-5 text-left space-y-0.5">
              {awayGoalEvents.map((g, idx) => (
                <div key={`ag-${idx}`}>
                  {g.playerName} <span className="text-zinc-400">{g.minute}&apos;</span>
                  {g.isPenalty && <span className="text-amber-400 font-bold"> (p)</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Control Bar (Clean 2-row game controls on mobile, single row on desktop) */}
        <div className="px-3 sm:px-4 py-3 border-t border-zinc-800 bg-zinc-900/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          {!matchState.finished ? (
            <>
              <div className="flex items-stretch gap-2">
                <button
                  onClick={handleToggleRun}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg sm:rounded-none text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                    running
                      ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {running
                    ? t.matchday.pause
                    : matchState.minute === 0
                    ? t.matchday.kickoff
                    : pausedAtHalftime
                    ? 'Lanjut Babak 2'
                    : t.matchday.resume}
                </button>

                <div className="flex border border-zinc-700 rounded-lg sm:rounded-none overflow-hidden shrink-0">
                  {([1, 2, 4] as const).map((sp) => (
                    <button
                      key={sp}
                      onClick={() => setSpeed(sp)}
                      className={`px-2.5 py-1.5 text-xs font-mono font-bold cursor-pointer ${
                        speed === sp
                          ? 'bg-white text-zinc-950'
                          : 'text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  onClick={() => {
                    setRunning(false);
                    setShowTactics((v) => !v);
                  }}
                  className={`px-3 py-2 rounded-lg sm:rounded-none text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    showTactics
                      ? 'bg-white text-zinc-950 border-white'
                      : 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Taktik &amp; Subs ({userTeam.subsUsed}/5)</span>
                </button>

                <button
                  onClick={handleInstantResult}
                  className="px-3 py-2 rounded-lg sm:rounded-none border border-zinc-700 hover:bg-zinc-800 text-zinc-300 text-xs font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{t.matchday.instant}</span>
                </button>
              </div>
            </>
          ) : (
            <button
              onClick={handleFinishMatchday}
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2.5 rounded-lg sm:rounded-none bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {t.matchday.finishMatchday}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Auto Half-Time Pause Banner */}
      {pausedAtHalftime && !matchState.finished && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-mono font-black uppercase text-amber-900 dark:text-amber-300 mr-2">
              TURUN MINUM (45&apos;)
            </span>
            <span className="text-amber-950 dark:text-amber-100">
              Laga dijeda otomatis. Cek stamina pemain, lakukan substitusi/ubah taktik, lalu mulai Babak 2.
            </span>
          </div>
          <button
            onClick={() => setShowTactics(true)}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
          >
            Buka Taktik &amp; Sub
          </button>
        </div>
      )}

      {/* Active Penalties Transparency Strip */}
      {(homePenalties.totalPenaltyPct > 0 || awayPenalties.totalPenaltyPct > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            { club: homeClub, pen: homePenalties },
            { club: awayClub, pen: awayPenalties },
          ].map(({ club, pen }) => (
            <div
              key={club.id}
              className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1.5 font-mono font-bold text-[11px]">
                <AlertTriangle
                  className={`w-3.5 h-3.5 ${
                    pen.totalPenaltyPct > 0 ? 'text-amber-500' : 'text-emerald-500'
                  }`}
                />
                <span>Kondisi {club.shortCode}:</span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                {pen.fatiguePenaltyPct > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 font-bold">
                    Kelelahan (-{pen.fatiguePenaltyPct}% performa)
                  </span>
                )}
                {pen.redCardPenaltyPct > 0 && (
                  <span className="px-1.5 py-0.5 bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200 font-bold">
                    Kalah Jumlah Pemain (-{pen.redCardPenaltyPct}%)
                  </span>
                )}
                {pen.outOfPosPenaltyPct > 0 && (
                  <span className="px-1.5 py-0.5 bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 font-bold">
                    Luar Posisi Alami (-{pen.outOfPosPenaltyPct}%)
                  </span>
                )}
                {pen.totalPenaltyPct === 0 && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    Kondisi Prima
                  </span>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Post-Match Reward & Consequence Summary Card */}
      {rewardPreview && (
        <section className="bg-white dark:bg-[#13161B] border-2 border-zinc-950 dark:border-emerald-500 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 text-xs font-mono font-black ${
                  rewardPreview.outcome === 'W'
                    ? 'bg-emerald-600 text-white'
                    : rewardPreview.outcome === 'D'
                    ? 'bg-zinc-500 text-white'
                    : 'bg-red-600 text-white'
                }`}
              >
                {rewardPreview.outcome === 'W'
                  ? 'MENANG (+3 POIN)'
                  : rewardPreview.outcome === 'D'
                  ? 'SERI (+1 POIN)'
                  : 'KALAH (0 POIN)'}
              </span>
              <span className="text-xs font-bold">Ringkasan Hadiah &amp; Dampak Laga</span>
            </div>
            {motm && (
              <span className="text-xs font-mono flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                <Award className="w-3.5 h-3.5" />
                MOTM: {motm.name} ({motm.rating.toFixed(1)})
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Bonus Hasil</div>
              <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                +{formatMoney(rewardPreview.winBonusEur, currency)}
              </div>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Clean Sheet</div>
              <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                +{formatMoney(rewardPreview.cleanSheetBonusEur, currency)}
              </div>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Tiket Kandang</div>
              <div className="font-mono font-bold mt-0.5">
                +{formatMoney(rewardPreview.ticketIncomeEur, currency)}
              </div>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Denda Kartu</div>
              <div className="font-mono font-bold text-red-600 mt-0.5">
                -{formatMoney(rewardPreview.redCardFineEur, currency)}
              </div>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Kas Bersih</div>
              <div className="font-mono font-black mt-0.5">
                {rewardPreview.netCashEur >= 0 ? '+' : ''}
                {formatMoney(rewardPreview.netCashEur, currency)}
              </div>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Morale Tim</div>
              <div
                className={`font-mono font-black mt-0.5 ${
                  rewardPreview.moraleDelta > 0
                    ? 'text-emerald-600'
                    : rewardPreview.moraleDelta < 0
                    ? 'text-red-600'
                    : 'text-zinc-500'
                }`}
              >
                {rewardPreview.moraleDelta > 0
                  ? `+${rewardPreview.moraleDelta}`
                  : rewardPreview.moraleDelta}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Live Pause Tactics & Substitution Drawer */}
      {showTactics && !matchState.finished && (
        <section className="bg-white dark:bg-[#13161B] border-2 border-zinc-950 dark:border-emerald-500 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider">
              {t.matchday.liveTactics} — {userTeam.club.name}
            </h3>
            <span className="text-xs font-mono text-zinc-500">
              {t.matchday.subsUsed}: {userTeam.subsUsed} / 5 • Asing di Lapangan:{' '}
              <strong
                className={
                  userForeignOnPitch >= foreignRules.maxOnPitch ? 'text-amber-600' : ''
                }
              >
                {userForeignOnPitch}/{foreignRules.maxOnPitch}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">
                  {t.squad.formation}
                </div>
                <div className="flex flex-wrap gap-1">
                  {FORMATION_IDS.map((fid) => (
                    <button
                      key={fid}
                      onClick={() => handleLiveTacticChange(fid, userTeam.mentality)}
                      className={`px-2.5 py-1 text-xs font-mono font-bold border cursor-pointer ${
                        userTeam.formation === fid
                          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {fid}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">
                  {t.squad.mentality}
                </div>
                <div className="flex gap-1">
                  {(['DEF', 'BAL', 'ATT'] as Mentality[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => handleLiveTacticChange(userTeam.formation, m)}
                      className={`px-3 py-1 text-xs font-bold border cursor-pointer ${
                        userTeam.mentality === m
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {m === 'DEF'
                        ? t.squad.mentalityDef
                        : m === 'ATT'
                        ? t.squad.mentalityAtt
                        : t.squad.mentalityBal}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                    {t.matchday.selectOut}
                  </label>
                  <select
                    value={subOutId}
                    onChange={(e) => setSubOutId(e.target.value)}
                    className="w-full p-2 text-xs bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  >
                    <option value="">-- Pilih --</option>
                    {activeStarterIds.map((pid) => {
                      const p = userTeam.playersById[pid];
                      const stam = Math.round(userTeam.liveStamina[pid] ?? 0);
                      const inj = userTeam.injured.includes(pid) ? ' [CEDERA]' : '';
                      return (
                        <option key={pid} value={pid}>
                          {p?.position} {p?.name} ({stam}%){inj}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                    {t.matchday.selectIn}
                  </label>
                  <select
                    value={subInId}
                    onChange={(e) => setSubInId(e.target.value)}
                    className="w-full p-2 text-xs bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  >
                    <option value="">-- Pilih --</option>
                    {userTeam.bench.map((pid) => {
                      const p = userTeam.playersById[pid];
                      return (
                        <option key={pid} value={pid}>
                          {p?.position} {p?.name} (OVR {p?.overall})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <button
                onClick={handleMakeSub}
                disabled={!subOutId || !subInId || userTeam.subsUsed >= 5}
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t.matchday.makeSub}
              </button>
              {subError && (
                <div className="text-[11px] font-mono text-red-600 font-bold">{subError}</div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 2D Mini-Pitch Key Highlight Visualizer */}
      {latestHighlight && (
        <MiniPitchHighlight
          event={latestHighlight}
          homeClub={homeClub}
          awayClub={awayClub}
        />
      )}

      {/* Lower Split: Commentary + Live Ratings + Stats & Momentum */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Commentary & Player Ratings */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
              {t.matchday.commentary}
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 max-h-[320px] overflow-y-auto">
              {[...matchState.events].reverse().map((ev, idx) => (
                <div
                  key={`${ev.minute}-${ev.type}-${idx}`}
                  className={`px-4 py-2.5 flex items-start gap-3 text-xs ${
                    ev.type === 'GOAL'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold'
                      : ev.type === 'RED_CARD'
                      ? 'bg-red-50/70 dark:bg-red-950/30 font-semibold'
                      : ''
                  }`}
                >
                  <span className="font-mono font-bold text-zinc-400 w-8 shrink-0 tabular-nums">
                    {ev.minute}&apos;
                  </span>
                  <span className="flex-1 leading-relaxed">{ev.commentary}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Live Player Ratings Table / Formation View */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
            <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                Rating Pemain Live
              </span>
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <button
                    onClick={() => setRatingsMode('table')}
                    className={`px-2 py-1 text-[10px] font-mono font-bold border cursor-pointer ${
                      ratingsMode === 'table'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    Tabel
                  </button>
                  <button
                    onClick={() => setRatingsMode('formation')}
                    className={`px-2 py-1 text-[10px] font-mono font-bold border cursor-pointer ${
                      ratingsMode === 'formation'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    Formasi
                  </button>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => setRatingsSide('HOME')}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                      ratingsSide === 'HOME'
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {homeClub.shortCode}
                  </button>
                  <button
                    onClick={() => setRatingsSide('AWAY')}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                      ratingsSide === 'AWAY'
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200 dark:border-zinc-700'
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
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                      <th className="py-2 pl-3 pr-1 text-left">Pemain</th>
                      <th className="py-2 px-1.5 text-left">Pos</th>
                      <th className="py-2 px-1.5 text-right">Stamina</th>
                      <th className="py-2 px-1.5 text-right">G/A</th>
                      <th className="py-2 pl-1.5 pr-3 text-right">Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(ratingsSide === 'HOME' ? homeRatings : awayRatings).map((r) => (
                      <tr
                        key={r.playerId}
                        className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0"
                      >
                        <td className="py-1.5 pl-3 pr-1 font-medium">
                          <div className="flex items-center gap-1.5">
                            <CountryFlag code={r.nationality} size="xs" />
                            <span className="truncate max-w-[140px]">{r.name}</span>
                            {motm?.playerId === r.playerId && (
                              <span className="text-[9px] font-mono px-1 bg-amber-400 text-zinc-950 font-black">
                                MOTM
                              </span>
                            )}
                            {r.yellowCards > 0 && (
                              <span
                                className="w-2 h-3 bg-amber-400 inline-block"
                                title="Kartu Kuning"
                              />
                            )}
                            {r.redCard && (
                              <span className="w-2 h-3 bg-red-600 inline-block" title="Kartu Merah" />
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 font-mono text-zinc-500">{r.position}</td>
                        <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                          <span className={r.stamina < 60 ? 'text-red-600 font-bold' : ''}>
                            {r.stamina}%
                          </span>
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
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
                            className={`px-1.5 py-0.5 rounded sm:rounded-none ${
                              r.rating >= 7.5
                                ? 'bg-emerald-600 text-white'
                                : r.rating >= 6.5
                                ? 'bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100'
                                : r.rating >= 6.0
                                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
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
              /* Formation Pitch Mode with Flags, Live Ratings & Goal Scorers */
              (() => {
                const viewTeam = ratingsSide === 'HOME' ? matchState.home : matchState.away;
                const viewRatings = ratingsSide === 'HOME' ? homeRatings : awayRatings;
                const ratingById = new Map(viewRatings.map((r) => [r.playerId, r]));
                const formDef = FORMATIONS[viewTeam.formation];
                const teamGoals = ratingsSide === 'HOME' ? homeGoalEvents : awayGoalEvents;

                return (
                  <div className="p-4 space-y-3">
                    <div className="relative w-full max-w-[420px] mx-auto aspect-[3/4] bg-[#166534] dark:bg-[#114826] border-2 border-emerald-900/40 overflow-hidden select-none">
                      <div className="absolute inset-3 border border-white/25 pointer-events-none" />
                      <div className="absolute left-3 right-3 top-1/2 h-px bg-white/25 pointer-events-none" />
                      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-white/25 pointer-events-none" />

                      {formDef.slots.map((slot) => {
                        const pid = viewTeam.lineup[slot.slotKey];
                        const p = pid ? viewTeam.playersById[pid] : undefined;
                        const r = pid ? ratingById.get(pid) : undefined;
                        const sentOff = pid ? viewTeam.sentOff.includes(pid) : false;

                        return (
                          <div
                            key={slot.slotKey}
                            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center ${
                              sentOff ? 'opacity-45' : ''
                            }`}
                          >
                            <div className="relative">
                              <div
                                className={`w-10 h-10 rounded-full border-2 flex flex-col items-center justify-center shadow-sm ${
                                  (r?.rating ?? 6.5) >= 7.5
                                    ? 'bg-emerald-600 text-white border-white'
                                    : (r?.rating ?? 6.5) < 6.5
                                    ? 'bg-red-600 text-white border-white'
                                    : 'bg-zinc-900 text-white border-white'
                                }`}
                              >
                                <span className="text-[11px] font-mono font-black leading-none">
                                  {r ? r.rating.toFixed(1) : '6.5'}
                                </span>
                                <span className="text-[7px] font-mono uppercase leading-none mt-0.5 opacity-85">
                                  {slot.position}
                                </span>
                              </div>
                              {r && r.goals > 0 && (
                                <span className="absolute -top-1.5 -right-2 px-1 bg-white text-zinc-950 text-[9px] font-mono font-black rounded-full shadow">
                                  {r.goals}G
                                  {r.penaltyGoals > 0 ? '(p)' : ''}
                                </span>
                              )}
                              {r && r.yellowCards > 0 && !r.redCard && (
                                <span className="absolute -top-1 -left-1 w-2 h-3 bg-amber-400 border border-black/30" />
                              )}
                              {r && r.redCard && (
                                <span className="absolute -top-1 -left-1 w-2 h-3 bg-red-600 border border-white" />
                              )}
                            </div>

                            <span className="mt-1 px-1.5 py-0.5 bg-zinc-950/85 text-white text-[9px] font-semibold leading-none max-w-[96px] inline-flex items-center gap-1">
                              {p && <CountryFlag code={p.nationality} size="xs" />}
                              <span className="truncate">
                                {p ? p.name.split(' ').slice(-1)[0] : '—'}
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Goal Scorers Summary under Formation */}
                    <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-zinc-500">
                        Pencetak Gol {viewTeam.club.shortCode}:
                      </span>
                      {teamGoals.length === 0 ? (
                        <span className="font-mono text-zinc-400">Belum ada gol</span>
                      ) : (
                        <div className="flex flex-wrap gap-2 font-mono font-bold">
                          {teamGoals.map((g, i) => (
                            <span key={i}>
                              {g.playerName} {g.minute}&apos;
                              {g.isPenalty ? ' (p)' : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </section>
        </div>

        {/* Right: Momentum & Match Stats */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase text-zinc-500">
              <span>{homeClub.shortCode}</span>
              <span className="font-bold">{t.matchday.momentum}</span>
              <span>{awayClub.shortCode}</span>
            </div>
            <div className="h-24 flex items-center gap-[2px] border-y border-zinc-200 dark:border-zinc-800 py-1">
              {matchState.momentumHistory.slice(-45).map((val, i) => {
                const h = Math.max(4, Math.round((Math.abs(val) / 100) * 42));
                const isHome = val >= 0;
                return (
                  <div key={i} className="flex-1 h-full flex flex-col justify-center">
                    <div
                      className={`w-full ${isHome ? 'self-end' : 'self-start'}`}
                      style={{
                        height: `${h}px`,
                        marginBottom: isHome ? `${h}px` : 0,
                        marginTop: isHome ? 0 : `${h}px`,
                        backgroundColor: isHome ? homeClub.primaryColor : awayClub.primaryColor,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
              {t.matchday.stats}
            </div>
            {[
              {
                label: t.matchday.possession,
                h: `${matchState.stats.possession[0]}%`,
                a: `${matchState.stats.possession[1]}%`,
                pct: matchState.stats.possession[0],
              },
              {
                label: t.matchday.shots,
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
                label: t.matchday.onTarget,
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
                label: t.matchday.xg,
                h: matchState.stats.xg[0].toFixed(2),
                a: matchState.stats.xg[1].toFixed(2),
                pct:
                  matchState.stats.xg[0] + matchState.stats.xg[1] > 0
                    ? (matchState.stats.xg[0] /
                        (matchState.stats.xg[0] + matchState.stats.xg[1])) *
                      100
                    : 50,
              },
              {
                label: t.matchday.fouls,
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
                label: t.matchday.cards,
                h: `${matchState.stats.yellowCards[0]}/${matchState.stats.redCards[0]}`,
                a: `${matchState.stats.yellowCards[1]}/${matchState.stats.redCards[1]}`,
                pct: 50,
              },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-mono font-bold tabular-nums">{row.h}</span>
                  <span className="text-[11px] text-zinc-500">{row.label}</span>
                  <span className="font-mono font-bold tabular-nums">{row.a}</span>
                </div>
                <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 flex overflow-hidden">
                  <div style={{ width: `${row.pct}%`, backgroundColor: homeClub.primaryColor }} />
                  <div className="flex-1" style={{ backgroundColor: awayClub.primaryColor }} />
                </div>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
