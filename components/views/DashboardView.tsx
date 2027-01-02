'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Flame,
  Globe2,
  ShieldCheck,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { CountryFlag } from '@/components/CountryFlag';
import { DashboardBottomCards } from '@/components/dashboard/DashboardBottomCards';
import { DashboardKpiStrip } from '@/components/dashboard/DashboardKpiStrip';
import { DashboardMiniStandings } from '@/components/dashboard/DashboardMiniStandings';
import {
  DashboardNextMatchCard,
  type ClubOvrSummary,
} from '@/components/dashboard/DashboardNextMatchCard';
import { DeadlineDayModal } from '@/components/modals/DeadlineDayModal';
import { SeasonRecapReport } from '@/components/SeasonRecapReport';
import { resolveActiveUserMatch } from '@/lib/competition/activeMatchResolver';
import {
  buildDynamicSlotsByLeague,
  computeAfcCoefficientRankings,
} from '@/lib/competition/afcCoefficientEngine';
import { findClubAfcTournament } from '@/lib/competition/afcContinentalEngine';
import {
  computeStandings,
  type CountrySeasonResolution,
} from '@/lib/competition/competitionEngine';
import { resolveCountryMultiTierSeason } from '@/lib/competition/europeanPlayoffEngine';
import {
  getLeagueZoneSpec,
  getZoneForRank,
} from '@/lib/competition/leagueZones';
import {
  detectMatchDerby,
  getBoardStatusMeta,
  getBoardTargetLabel,
  getDeadlineDayWindowInfo,
} from '@/lib/engine/managementEngine';
import { computeUefaCoefficientRankings } from '@/lib/competition/uefaCoefficientEngine';
import {
  getCountryByLeagueId,
  getCountryConfederation,
} from '@/lib/constants/countries';
import { FORMATIONS } from '@/lib/constants/formations';
import {
  MIN_SQUAD_SIZE,
  type AutoPickMode,
} from '@/lib/engine/managementEngine';
import { simulateMatchInstant } from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Club, Player } from '@/lib/types/game';
import {
  formatMatchDateLabel,
  getAfcMatchDate,
  getUefaMatchDate,
} from '@/lib/utils/calendar';
import { formatMoney } from '@/lib/utils/currency';
import { getEffectiveSlotRating, POSITION_ZONE } from '@/lib/utils/positions';

const NegotiationModal = dynamic(
  () => import('@/components/NegotiationModal').then((m) => m.NegotiationModal),
  { ssr: false }
);

function computeClubOvrBreakdown(club: Club, clubPlayers: Player[]): ClubOvrSummary {
  const pMap = new Map(clubPlayers.map((p) => [p.id, p]));
  const formDef = FORMATIONS[club.tactics.formation];
  let xiSum = 0,
    xiCnt = 0;
  let atkS = 0,
    atkC = 0;
  let midS = 0,
    midC = 0;
  let defS = 0,
    defC = 0;
  let gkVal = 0;
  let stamSum = 0;

  for (const slot of formDef.slots) {
    const pid = club.tactics.lineup[slot.slotKey];
    const p = pid ? pMap.get(pid) : undefined;
    if (!p) continue;
    const eff = getEffectiveSlotRating(p, slot.position);
    xiSum += eff;
    xiCnt += 1;
    stamSum += p.stamina;
    const z = POSITION_ZONE[slot.position];
    if (z === 'GK') gkVal = Math.round(eff);
    else if (z === 'DEF') {
      defS += eff;
      defC += 1;
    } else if (z === 'MID') {
      midS += eff;
      midC += 1;
    } else {
      atkS += eff;
      atkC += 1;
    }
  }

  return {
    xi: xiCnt ? Math.round(xiSum / xiCnt) : 0,
    atk: atkC ? Math.round(atkS / atkC) : 0,
    mid: midC ? Math.round(midS / midC) : 0,
    def: defC ? Math.round(defS / defC) : 0,
    gk: gkVal,
    avgXiStamina: xiCnt ? Math.round(stamSum / xiCnt) : 0,
  };
}

function DashboardSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label={label}>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-2.5"
          >
            <div className="h-3 w-24 bg-slate-200 dark:bg-zinc-800" />
            <div className="h-6 w-20 bg-slate-200 dark:bg-zinc-800" />
            <div className="h-2.5 w-32 bg-slate-100 dark:bg-zinc-800/80" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-5">
          <div className="h-80 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-44 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800"
              />
            ))}
          </div>
        </div>
        <div className="xl:col-span-5 h-[520px] bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800" />
      </div>
    </div>
  );
}

export function DashboardView() {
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
    afcCoefficients,
    uefaTournaments,
    uefaCoefficients,
    friendlyMatches,
    clubRankings,
    lastSeasonResolution,
    jobOffers,
    boardState,
    dynamicRivalries,
    deadlineDayCompletedKeys,
    markDeadlineDayCompleted,
    autoPickMode,
    autoRenewConfig,
    incomingOffers,
    setActiveTab,
    setAutoPickMode,
    setAutoRenewConfig,
    setUserMentality,
    runAutoRenewExpiringContracts,
    autoPickUserLineup,
    advanceMatchday,
    completeUserAfcMatch,
    completeUserUefaMatch,
    completeUserCupMatch,
    completeFriendlyMatch,
    skipAllFriendlies,
    startNextSeason,
    openClubProfile,
    openPlayerProfile,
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
      afcCoefficients: s.afcCoefficients,
      uefaTournaments: s.uefaTournaments,
      uefaCoefficients: s.uefaCoefficients,
      friendlyMatches: s.friendlyMatches,
      clubRankings: s.clubRankings,
      lastSeasonResolution: s.lastSeasonResolution,
      jobOffers: s.jobOffers,
      boardState: s.boardState,
      dynamicRivalries: s.dynamicRivalries,
      deadlineDayCompletedKeys: s.deadlineDayCompletedKeys ?? [],
      markDeadlineDayCompleted: s.markDeadlineDayCompleted,
      autoPickMode: s.autoPickMode,
      autoRenewConfig: s.autoRenewConfig,
      incomingOffers: s.incomingOffers,
      setActiveTab: s.setActiveTab,
      setAutoPickMode: s.setAutoPickMode,
      setAutoRenewConfig: s.setAutoRenewConfig,
      setUserMentality: s.setUserMentality,
      runAutoRenewExpiringContracts: s.runAutoRenewExpiringContracts,
      autoPickUserLineup: s.autoPickUserLineup,
      advanceMatchday: s.advanceMatchday,
      completeUserAfcMatch: s.completeUserAfcMatch,
      completeUserUefaMatch: s.completeUserUefaMatch,
      completeUserCupMatch: s.completeUserCupMatch,
      completeFriendlyMatch: s.completeFriendlyMatch,
      skipAllFriendlies: s.skipAllFriendlies,
      startNextSeason: s.startNextSeason,
      openClubProfile: s.openClubProfile,
      openPlayerProfile: s.openPlayerProfile,
    }))
  );
  const t = getT(language);
  const d = t.dashboard;

  const pendingOffersCount = incomingOffers.filter((o) => o.status === 'PENDING').length;

  const [autoPickedFlash, setAutoPickedFlash] = useState(false);
  const [quickSimming, setQuickSimming] = useState(false);
  const [skippingFriendlies, setSkippingFriendlies] = useState(false);
  const [quickSimBanner, setQuickSimBanner] = useState<string | null>(null);
  const [renewPlayerId, setRenewPlayerId] = useState<string | null>(null);
  const [autoRenewMsg, setAutoRenewMsg] = useState<string | null>(null);
  const [selectedRecapLeagueId, setSelectedRecapLeagueId] = useState<string | null>(null);
  const [confirmSwitchClubId, setConfirmSwitchClubId] = useState<string | null>(null);
  const [dismissedAlertKey, setDismissedAlertKey] = useState<string | null>(null);
  const [deadlineDayOpen, setDeadlineDayOpen] = useState(false);

  const userClub = clubs.find((c) => c.id === userClubId);
  const userLeague = leagues.find((l) => l.id === userClub?.leagueId);

  const userAfcTournament = useMemo(
    () => (userClubId ? findClubAfcTournament(afcTournaments, userClubId) : undefined),
    [afcTournaments, userClubId]
  );

  const userUefaTournament = useMemo(() => {
    if (!userClubId) return undefined;
    return uefaTournaments.find(
      (tourn) =>
        tourn.leaguePhaseClubIds.includes(userClubId) ||
        tourn.qualifyingPoolClubIds?.includes(userClubId) ||
        tourn.matches.some((m) => m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
  }, [uefaTournaments, userClubId]);

  const nextAfcMatch = useMemo(() => {
    if (!userAfcTournament || !userClubId) return undefined;
    return userAfcTournament.matches
      .filter((m) => !m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId))
      .sort((a, b) => a.matchdayTrigger - b.matchdayTrigger)[0];
  }, [userAfcTournament, userClubId]);

  const nextUefaMatch = useMemo(() => {
    if (!userUefaTournament || !userClubId) return undefined;
    return userUefaTournament.matches
      .filter((m) => !m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId))
      .sort((a, b) => a.matchdayTrigger - b.matchdayTrigger)[0];
  }, [userUefaTournament, userClubId]);

  const squad = useMemo(
    () => players.filter((p) => p.clubId === userClubId),
    [players, userClubId]
  );

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const standings = useMemo(() => {
    if (!userClub || !userLeague) return [];
    if (userLeague.format === 'REGIONAL_GROUPS_PLAYOFF' && userClub.groupId) {
      const grp = userLeague.groups?.find((g) => g.id === userClub.groupId);
      if (!grp) return [];
      const grpFixtures = fixtures.filter(
        (f) => f.leagueId === userLeague.id && f.groupId === grp.id && f.stage === 'GROUP'
      );
      return computeStandings(grp.clubIds, grpFixtures);
    }
    const leagueClubIds = clubs.filter((c) => c.leagueId === userLeague.id).map((c) => c.id);
    const leagueFixtures = fixtures.filter((f) => f.leagueId === userLeague.id);
    return computeStandings(leagueClubIds, leagueFixtures);
  }, [userClub, userLeague, clubs, fixtures]);

  const standingsByClubId = useMemo(
    () => new Map(standings.map((r) => [r.clubId, r])),
    [standings]
  );

  const rankByClubId = useMemo(
    () => new Map(standings.map((r, idx) => [r.clubId, idx + 1])),
    [standings]
  );

  const userStandingRow = userClubId ? standingsByClubId.get(userClubId) : undefined;
  const userRank = userClubId ? rankByClubId.get(userClubId) ?? 0 : 0;
  const userClubPowerRank = clubRankings.find((r) => r.clubId === userClubId);

  const userLeagueTotalMatchdays = useMemo(() => {
    if (!userLeague) return 38;
    const maxMd = fixtures
      .filter((f) => f.leagueId === userLeague.id)
      .reduce((m, f) => Math.max(m, f.matchday), 0);
    return maxMd > 0 ? maxMd : 38;
  }, [fixtures, userLeague]);

  const miniTableZoneSpec = useMemo(() => {
    if (!userLeague || standings.length === 0) return null;
    const afcSlots = buildDynamicSlotsByLeague(
      computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs)
    )[userLeague.id];
    const uefaCoeffRankings = computeUefaCoefficientRankings(uefaCoefficients);
    return getLeagueZoneSpec({
      league: userLeague,
      totalRows: standings.length,
      leagues,
      clubs,
      isLiga2Group: userLeague.format === 'REGIONAL_GROUPS_PLAYOFF',
      afcSlots,
      uefaCoeffRankings,
    });
  }, [userLeague, standings, leagues, clubs, afcCoefficients, afcTournaments, uefaCoefficients]);

  const userZone = useMemo(
    () => (miniTableZoneSpec && userRank > 0 ? getZoneForRank(userRank, miniTableZoneSpec) : undefined),
    [miniTableZoneSpec, userRank]
  );

  // Dynamic Confederation / League Rank label (fixes hardcoded "Asia #1" for non-AFC clubs)
  const confederationRankLabel = useMemo(() => {
    if (!userClub || !userLeague) return null;
    const country = getCountryByLeagueId(userClub.leagueId);
    const confed = getCountryConfederation(country);
    if (userClubPowerRank) {
      if (confed === 'AFC') return `${d.rankAsia} #${userClubPowerRank.overallRank}`;
      if (confed === 'UEFA') return `${d.rankEurope} #${userClubPowerRank.overallRank}`;
      return `${d.rankWorld} #${userClubPowerRank.overallRank}`;
    }
    return userLeague.name;
  }, [userClub, userLeague, userClubPowerRank, d.rankAsia, d.rankEurope, d.rankWorld]);

  // Unified next playable match resolver
  const nextMatch = useMemo(
    () =>
      resolveActiveUserMatch({
        userClubId,
        season,
        currentMatchday,
        userLeagueTotalMatchdays,
        language,
        friendlyMatches,
        afcTournaments,
        uefaTournaments,
        cupMatches,
        fixtures,
      }),
    [
      friendlyMatches,
      afcTournaments,
      uefaTournaments,
      cupMatches,
      fixtures,
      currentMatchday,
      userClubId,
      season,
      userLeagueTotalMatchdays,
      language,
    ]
  );

  const injuredPlayers = useMemo(() => squad.filter((p) => p.injuryWeeks > 0), [squad]);
  const suspendedPlayers = useMemo(() => squad.filter((p) => p.suspendedMatches > 0), [squad]);
  const lowStaminaPlayers = useMemo(() => squad.filter((p) => p.stamina < 65), [squad]);

  const totalMarketValue = useMemo(
    () => squad.reduce((sum, p) => sum + p.marketValue, 0),
    [squad]
  );
  const totalWeeklyWages = useMemo(
    () => squad.reduce((sum, p) => sum + p.wage, 0),
    [squad]
  );
  const avgMorale = squad.length
    ? Math.round(squad.reduce((s, p) => s + p.morale, 0) / squad.length)
    : 0;

  const userOvr = useMemo(
    () => (userClub ? computeClubOvrBreakdown(userClub, squad) : null),
    [userClub, squad]
  );

  // Starting XI readiness checks (injured, suspended, or stamina < 60)
  const { unavailableStartersCount, xiIssuesCount } = useMemo(() => {
    if (!userClub) return { unavailableStartersCount: 0, xiIssuesCount: 0 };
    const pMap = new Map(squad.map((p) => [p.id, p]));
    const formDef = FORMATIONS[userClub.tactics.formation];
    let unavail = 0;
    let issues = 0;
    for (const slot of formDef.slots) {
      const pid = userClub.tactics.lineup[slot.slotKey];
      const p = pid ? pMap.get(pid) : undefined;
      if (!p) {
        unavail += 1;
        issues += 1;
        continue;
      }
      if (p.injuryWeeks > 0 || p.suspendedMatches > 0) {
        unavail += 1;
        issues += 1;
      } else if (p.stamina < 60) {
        issues += 1;
      }
    }
    return { unavailableStartersCount: unavail, xiIssuesCount: issues };
  }, [userClub, squad]);

  const homeClub = nextMatch ? clubMap.get(nextMatch.homeClubId) : undefined;
  const awayClub = nextMatch ? clubMap.get(nextMatch.awayClubId) : undefined;

  const nextOpponentClubId = useMemo(() => {
    if (!nextMatch || !userClubId) return undefined;
    if (nextMatch.homeClubId === userClubId) return nextMatch.awayClubId;
    if (nextMatch.awayClubId === userClubId) return nextMatch.homeClubId;
    return undefined;
  }, [nextMatch, userClubId]);

  const homeOvr = useMemo(() => {
    if (!homeClub) return null;
    return computeClubOvrBreakdown(
      homeClub,
      players.filter((p) => p.clubId === homeClub.id)
    );
  }, [homeClub, players]);

  const awayOvr = useMemo(() => {
    if (!awayClub) return null;
    return computeClubOvrBreakdown(
      awayClub,
      players.filter((p) => p.clubId === awayClub.id)
    );
  }, [awayClub, players]);

  // Single-pass 5-match form map for all clubs in standings + next match participants
  const formByClubId = useMemo(() => {
    const eventsByClub = new Map<string, { md: number; order: number; res: 'W' | 'D' | 'L' }[]>();
    const pushEvent = (clubId: string, md: number, order: number, res: 'W' | 'D' | 'L') => {
      let arr = eventsByClub.get(clubId);
      if (!arr) {
        arr = [];
        eventsByClub.set(clubId, arr);
      }
      arr.push({ md, order, res });
    };

    for (const f of fixtures) {
      if (!f.played) continue;
      const hg = f.homeGoals ?? 0;
      const ag = f.awayGoals ?? 0;
      pushEvent(f.homeClubId, f.matchday, 3, hg > ag ? 'W' : hg < ag ? 'L' : 'D');
      pushEvent(f.awayClubId, f.matchday, 3, ag > hg ? 'W' : ag < hg ? 'L' : 'D');
    }
    for (const cm of cupMatches) {
      if (!cm.played) continue;
      const hg = cm.homeGoals ?? 0;
      const ag = cm.awayGoals ?? 0;
      pushEvent(cm.homeClubId, cm.matchdayTrigger, 2, hg > ag ? 'W' : hg < ag ? 'L' : 'D');
      pushEvent(cm.awayClubId, cm.matchdayTrigger, 2, ag > hg ? 'W' : ag < hg ? 'L' : 'D');
    }
    for (const tourn of afcTournaments) {
      for (const am of tourn.matches) {
        if (!am.played) continue;
        const hg = am.homeGoals ?? 0;
        const ag = am.awayGoals ?? 0;
        pushEvent(am.homeClubId, am.matchdayTrigger, 1, hg > ag ? 'W' : hg < ag ? 'L' : 'D');
        pushEvent(am.awayClubId, am.matchdayTrigger, 1, ag > hg ? 'W' : ag < hg ? 'L' : 'D');
      }
    }
    for (const tourn of uefaTournaments) {
      for (const um of tourn.matches) {
        if (!um.played) continue;
        const hg = um.homeGoals ?? 0;
        const ag = um.awayGoals ?? 0;
        pushEvent(um.homeClubId, um.matchdayTrigger, 1, hg > ag ? 'W' : hg < ag ? 'L' : 'D');
        pushEvent(um.awayClubId, um.matchdayTrigger, 1, ag > hg ? 'W' : ag < hg ? 'L' : 'D');
      }
    }

    const result = new Map<string, ('W' | 'D' | 'L')[]>();
    for (const [cid, list] of eventsByClub.entries()) {
      result.set(
        cid,
        list
          .sort((a, b) => a.md - b.md || a.order - b.order)
          .slice(-5)
          .map((e) => e.res)
      );
    }
    return result;
  }, [fixtures, cupMatches, afcTournaments, uefaTournaments]);

  const homeForm = homeClub ? formByClubId.get(homeClub.id) ?? [] : [];
  const awayForm = awayClub ? formByClubId.get(awayClub.id) ?? [] : [];

  const topScorers = useMemo(
    () =>
      [...squad]
        .filter((p) => p.seasonStats.goals > 0 || p.seasonStats.assists > 0)
        .sort(
          (a, b) =>
            b.seasonStats.goals - a.seasonStats.goals ||
            b.seasonStats.assists - a.seasonStats.assists
        )
        .slice(0, 5),
    [squad]
  );

  const topRated = useMemo(
    () =>
      [...squad]
        .filter((p) => p.seasonStats.appearances > 0)
        .sort((a, b) => b.seasonStats.avgRating - a.seasonStats.avgRating)
        .slice(0, 5),
    [squad]
  );

  const expiringPlayers = useMemo(
    () => squad.filter((p) => p.contractYears <= 1).sort((a, b) => b.overall - a.overall),
    [squad]
  );
  const squadBelowMin = squad.length < MIN_SQUAD_SIZE;

  if (!userClub || !userLeague || !userOvr) {
    return <DashboardSkeleton label={d.loadingDashboard} />;
  }

  const handleAutoPick = (modeOverride?: AutoPickMode) => {
    const m = modeOverride ?? autoPickMode;
    setAutoPickMode(m);
    autoPickUserLineup(m);
    setAutoPickedFlash(true);
    setTimeout(() => setAutoPickedFlash(false), 1600);
  };

  const handleSkipAllFriendlies = async () => {
    if (skippingFriendlies) return;
    setSkippingFriendlies(true);
    await new Promise((r) => setTimeout(r, 0));
    try {
      skipAllFriendlies();
    } finally {
      setSkippingFriendlies(false);
    }
  };

  const handleQuickSimNextMatch = async () => {
    if (!nextMatch || !homeClub || !awayClub || quickSimming || squadBelowMin) return;
    setQuickSimming(true);
    await new Promise((r) => setTimeout(r, 0));
    try {
      const hSquad = players.filter((p) => p.clubId === homeClub.id);
      const aSquad = players.filter((p) => p.clubId === awayClub.id);

      if (nextMatch.kind === 'FRIENDLY') {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          unlimitedForeign: true,
        });
        await completeFriendlyMatch(nextMatch.id, res);
        setQuickSimBanner(
          `${d.quickSim} (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}`
        );
      } else if (nextMatch.kind === 'AFC') {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
          firstLegAggregate: nextMatch.firstLegAggregate,
          unlimitedForeign: true,
        });
        await completeUserAfcMatch(nextMatch.tournamentId, nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `${d.quickSim} (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      } else if (nextMatch.kind === 'UEFA') {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
          firstLegAggregate: nextMatch.firstLegAggregate,
          unlimitedForeign: true,
        });
        await completeUserUefaMatch(nextMatch.tournamentId, nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `${d.quickSim} (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      } else if (nextMatch.kind === 'CUP') {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
          firstLegAggregate: nextMatch.firstLegAggregate,
        });
        await completeUserCupMatch(nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `${d.quickSim} (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      } else {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
          firstLegAggregate: nextMatch.firstLegAggregate,
        });
        await advanceMatchday(nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `${d.quickSim} (${t.common.matchday} ${currentMatchday}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      }

      useGameStore.getState().autoPickUserLineup(autoPickMode);
      setAutoPickedFlash(true);
      setTimeout(() => setAutoPickedFlash(false), 1200);
    } finally {
      setQuickSimming(false);
    }
  };

  // Urgent-only banner (Incoming transfer offers OR unavailable starters — NOT regular unread news!)
  const urgentAlert =
    pendingOffersCount > 0
      ? {
          key: `offers-${pendingOffersCount}-${currentMatchday}`,
          tone: 'amber' as const,
          title:
            pendingOffersCount === 1
              ? d.urgentOfferTitleSingle
              : d.urgentOffersTitle.replace('{count}', String(pendingOffersCount)),
          subtitle: d.urgentOffersSub,
          actionTab: 'inbox' as const,
          icon: Bell,
        }
      : unavailableStartersCount > 0 && !lastSeasonResolution
      ? {
          key: `xi-${unavailableStartersCount}-${currentMatchday}`,
          tone: 'red' as const,
          title:
            unavailableStartersCount === 1
              ? d.urgentInjuryTitleSingle
              : d.urgentInjuryTitle.replace('{count}', String(unavailableStartersCount)),
          subtitle: d.urgentInjurySub,
          actionTab: 'squad' as const,
          icon: AlertTriangle,
        }
      : null;

  const activeContinental = userAfcTournament
    ? {
        name: userAfcTournament.name,
        shortName: userAfcTournament.shortName,
        championId: userAfcTournament.championId,
        nextMatch: nextAfcMatch
          ? {
              roundName: nextAfcMatch.roundName,
              matchdayTrigger: nextAfcMatch.matchdayTrigger,
              homeClubId: nextAfcMatch.homeClubId,
              awayClubId: nextAfcMatch.awayClubId,
              matchDate: getAfcMatchDate(
                season,
                nextAfcMatch.matchdayTrigger,
                userLeagueTotalMatchdays
              ),
            }
          : undefined,
      }
    : userUefaTournament
    ? {
        name: userUefaTournament.name,
        shortName: userUefaTournament.shortName,
        championId: userUefaTournament.championId,
        nextMatch: nextUefaMatch
          ? {
              roundName: nextUefaMatch.roundName,
              matchdayTrigger: nextUefaMatch.matchdayTrigger,
              homeClubId: nextUefaMatch.homeClubId,
              awayClubId: nextUefaMatch.awayClubId,
              matchDate: getUefaMatchDate(
                season,
                nextUefaMatch.matchdayTrigger,
                userUefaTournament.id === 'UEFA_SUPER_CUP' ? 'UCL' : userUefaTournament.id,
                userLeagueTotalMatchdays,
                nextUefaMatch.stage,
                nextUefaMatch.leg
              ),
            }
          : undefined,
      }
    : null;

  return (
    <div className="space-y-5">
      {/* Inline Contract Renewal Modal */}
      {renewPlayerId !== null && (
        <NegotiationModal
          open={true}
          mode="renew"
          playerId={renewPlayerId}
          onClose={() => setRenewPlayerId(null)}
        />
      )}

      {/* Urgent-Only Dismissible Action Banner */}
      {urgentAlert && dismissedAlertKey !== urgentAlert.key && (
        <div
          role="alert"
          className={`px-4 py-3 border flex items-center justify-between gap-3 ${
            urgentAlert.tone === 'amber'
              ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700'
              : 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-8 h-8 flex items-center justify-center shrink-0 ${
                urgentAlert.tone === 'amber'
                  ? 'bg-amber-500 text-[#0F172A]'
                  : 'bg-red-600 text-white'
              }`}
            >
              <urgentAlert.icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-[#0F172A] dark:text-white truncate">
                {urgentAlert.title}
              </div>
              <div className="text-xs text-[#475569] dark:text-zinc-300 truncate">
                {urgentAlert.subtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab(urgentAlert.actionTab)}
              className="px-3 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-[#0F172A] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{d.urgentActionOpen}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDismissedAlertKey(urgentAlert.key)}
              aria-label={d.dismiss}
              className="p-1.5 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Minimum 21-Player Squad Warning */}
      {squadBelowMin && !lastSeasonResolution && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 border-l-4 border-l-red-600 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="text-red-950 dark:text-red-100">
            <strong className="font-mono uppercase mr-1.5">
              {d.squadShortageTitle
                .replace('{current}', String(squad.length))
                .replace('{min}', String(MIN_SQUAD_SIZE))}
              :
            </strong>
            {d.squadShortageDesc.replace('{min}', String(MIN_SQUAD_SIZE))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('transfers')}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
            >
              {d.transferMarket}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('club')}
              className="px-3 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] text-white font-bold cursor-pointer"
            >
              {d.academy}
            </button>
          </div>
        </div>
      )}

      {/* Season Complete Banner */}
      {lastSeasonResolution && (
        <section className="bg-zinc-950 text-white dark:bg-emerald-950 border border-zinc-800 dark:border-emerald-700 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Trophy className="w-7 h-7 text-amber-400 shrink-0" />
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
                  {t.common.season} {season}
                </div>
                <h2 className="text-xl font-bold tracking-tight">
                  {d.seasonCompleteTitle}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => startNextSeason()}
              className="min-h-[44px] px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              {t.common.nextSeason}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {(() => {
            const activeCountry = getCountryByLeagueId(userClub.leagueId);
            const t1League = leagues.find((l) => l.id === activeCountry.tier1LeagueId);
            const t2League = leagues.find((l) => l.id === activeCountry.tier2LeagueId);

            let cr: CountrySeasonResolution | null =
              lastSeasonResolution.userCountryResolution &&
              lastSeasonResolution.userCountryResolution.countryCode === activeCountry.code &&
              (lastSeasonResolution.userCountryResolution.divisions?.length ?? 0) > 0
                ? lastSeasonResolution.userCountryResolution
                : null;

            if (!cr) {
              if (activeCountry.code === 'idn') {
                cr = {
                  countryCode: 'idn',
                  tier1LeagueId: activeCountry.tier1LeagueId,
                  tier1LeagueName: t1League?.name ?? 'Liga 1',
                  tier2LeagueId: activeCountry.tier2LeagueId,
                  tier2LeagueName: t2League?.name ?? 'Liga 2',
                  tier1Champion: lastSeasonResolution.liga1Champion,
                  tier2Champion: lastSeasonResolution.liga2Champion,
                  promotedToTier1: lastSeasonResolution.promotedToLiga1,
                  relegatedFromTier1: lastSeasonResolution.relegatedFromLiga1,
                  relegatedFromTier2: lastSeasonResolution.relegatedFromLiga2,
                  divisions: [
                    {
                      leagueId: activeCountry.tier1LeagueId,
                      leagueName: t1League?.name ?? 'Liga 1',
                      tier: 1,
                      championId: lastSeasonResolution.liga1Champion,
                      promotedIds: [],
                      relegatedIds: lastSeasonResolution.relegatedFromLiga1,
                    },
                    ...(t2League
                      ? [
                          {
                            leagueId: activeCountry.tier2LeagueId,
                            leagueName: t2League.name,
                            tier: 2,
                            championId: lastSeasonResolution.liga2Champion,
                            promotedIds: lastSeasonResolution.promotedToLiga1,
                            relegatedIds: lastSeasonResolution.relegatedFromLiga2,
                          },
                        ]
                      : []),
                  ],
                };
              } else {
                cr = resolveCountryMultiTierSeason({
                  country: activeCountry,
                  leagues,
                  clubs,
                  fixtures,
                }).resolution;
              }
            }

            const divisions = cr.divisions ?? [];
            const activeDivId =
              selectedRecapLeagueId && divisions.some((dItem) => dItem.leagueId === selectedRecapLeagueId)
                ? selectedRecapLeagueId
                : divisions.some((dItem) => dItem.leagueId === userClub.leagueId)
                ? userClub.leagueId
                : divisions[0]?.leagueId ?? cr.tier1LeagueId;
            const activeDiv = divisions.find((dItem) => dItem.leagueId === activeDivId) ?? divisions[0];

            const renderClubList = (ids: string[], poWinnerIds?: string[]) => {
              const poSet = new Set(poWinnerIds ?? []);
              return ids.map((id, idx) => {
                const name = clubMap.get(id)?.name ?? id;
                const isUser = id === userClub.id;
                const isPo = poSet.has(id);
                return (
                  <span key={id}>
                    {idx > 0 ? ', ' : ''}
                    <span className={isUser ? 'underline decoration-emerald-400 font-black text-emerald-300' : ''}>
                      {name}
                    </span>
                    {isPo && (
                      <span className="ml-1 px-1 py-0.5 text-[9px] font-mono uppercase bg-sky-500/25 text-sky-200 border border-sky-400/40">
                        Playoff
                      </span>
                    )}
                  </span>
                );
              });
            };

            return (
              <div className="space-y-3 pt-2 border-t border-white/10 text-xs">
                {divisions.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {divisions.map((div) => {
                      const isSelected = div.leagueId === activeDiv?.leagueId;
                      const isUserDiv = div.leagueId === userClub.leagueId;
                      return (
                        <button
                          key={div.leagueId}
                          type="button"
                          onClick={() => setSelectedRecapLeagueId(div.leagueId)}
                          className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                              : 'bg-white/5 text-zinc-300 border-white/15 hover:bg-white/10'
                          }`}
                        >
                          <span>{div.leagueName}</span>
                          {isUserDiv && (
                            <span
                              className={`ml-1.5 text-[9px] uppercase px-1.5 py-0.5 font-bold ${
                                isSelected
                                  ? 'bg-black/25 text-white'
                                  : 'bg-emerald-500/25 text-emerald-300'
                              }`}
                            >
                              {language === 'en' ? 'Your Div' : 'Divisimu'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeDiv && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div className="bg-white/5 border border-white/10 p-3">
                        <div className="text-[10px] font-mono uppercase text-zinc-300">
                          {language === 'en' ? 'Champion' : 'Juara'} {activeDiv.leagueName}
                        </div>
                        <div className="font-bold text-sm mt-0.5 text-amber-300">
                          {clubMap.get(activeDiv.championId)?.name ?? '—'}
                        </div>
                      </div>

                      {activeDiv.promotedIds.length > 0 && (
                        <div className="bg-white/5 border border-white/10 p-3">
                          <div className="text-[10px] font-mono uppercase text-zinc-300">
                            {language === 'en' ? 'Promoted from' : 'Promosi dari'}{' '}
                            {activeDiv.leagueName} ({activeDiv.promotedIds.length})
                          </div>
                          <div className="font-semibold mt-0.5 text-emerald-200 leading-relaxed">
                            {renderClubList(activeDiv.promotedIds, activeDiv.playoffWinnerIds)}
                          </div>
                        </div>
                      )}

                      {activeDiv.relegatedIds.length > 0 && (
                        <div className="bg-white/5 border border-white/10 p-3">
                          <div className="text-[10px] font-mono uppercase text-zinc-300">
                            {language === 'en' ? 'Relegated from' : 'Degradasi dari'}{' '}
                            {activeDiv.leagueName} ({activeDiv.relegatedIds.length})
                          </div>
                          <div className="font-semibold mt-0.5 text-red-300 leading-relaxed">
                            {renderClubList(activeDiv.relegatedIds)}
                          </div>
                        </div>
                      )}
                    </div>

                    {activeDiv.playoffNote && (
                      <div className="px-3 py-2 bg-sky-500/15 border border-sky-400/30 text-[11px] font-mono text-sky-200">
                        Playoff: {activeDiv.playoffNote}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          <SeasonRecapReport userRank={userRank} userStandingRow={userStandingRow} />

          {/* Expiring Contracts Before Starting New Season */}
          <div className="pt-4 border-t border-white/15 space-y-3">
            {expiringPlayers.length === 0 ? (
              <div className="bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div className="flex flex-wrap items-center gap-2 text-emerald-300">
                  <span className="font-bold uppercase">
                    {language === 'en' ? 'Expiring Contracts: 0' : 'Habis Kontrak: 0'}
                  </span>
                  <span className="text-slate-400">•</span>
                  <span>
                    {language === 'en' ? 'All contracts are secure' : 'Semua kontrak aman'}
                  </span>
                </div>
                <span className="text-slate-300 tabular-nums">
                  {t.common.wageBudget}: {formatMoney(userClub.wageBudget, currency)}/{d.weekShort}
                </span>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                      {language === 'en' ? 'Expiring Contracts' : 'Habis Kontrak'} (
                      {expiringPlayers.length})
                    </div>
                    <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                      {t.common.wageBudget}: {formatMoney(userClub.wageBudget, currency)}/
                      {d.weekShort}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = runAutoRenewExpiringContracts();
                      setAutoRenewMsg(res.message);
                    }}
                    className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                  >
                    {language === 'en'
                      ? `Auto-Renew All (${autoRenewConfig.contractYears} Yr)`
                      : `Perpanjang Semua Otomatis (${autoRenewConfig.contractYears} Thn)`}
                  </button>
                </div>

                <div className="bg-white/5 border border-white/15 p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px]">
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono uppercase text-slate-300 block">
                      {language === 'en' ? 'Duration' : 'Durasi'}
                    </span>
                    <select
                      value={autoRenewConfig.contractYears}
                      onChange={(e) => setAutoRenewConfig({ contractYears: Number(e.target.value) })}
                      className="w-full px-2 py-1 bg-zinc-900 border border-white/20 text-white font-mono"
                    >
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>
                          {y} {language === 'en' ? 'Yr' : 'Tahun'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono uppercase text-slate-300 block">
                      {language === 'en' ? 'Max Age' : 'Usia Maks'}
                    </span>
                    <input
                      type="number"
                      min={20}
                      max={40}
                      value={autoRenewConfig.maxAge}
                      onChange={(e) => setAutoRenewConfig({ maxAge: Number(e.target.value) || 33 })}
                      className="w-full px-2 py-1 bg-zinc-900 border border-white/20 text-white font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono uppercase text-slate-300 block">
                      {language === 'en' ? 'Min OVR' : 'OVR Min'}
                    </span>
                    <input
                      type="number"
                      min={40}
                      max={95}
                      value={autoRenewConfig.minOverall}
                      onChange={(e) =>
                        setAutoRenewConfig({ minOverall: Number(e.target.value) || 55 })
                      }
                      className="w-full px-2 py-1 bg-zinc-900 border border-white/20 text-white font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono uppercase text-slate-300 block">
                      {language === 'en' ? 'Max Wage Raise' : 'Naik Gaji Maks'}
                    </span>
                    <select
                      value={autoRenewConfig.maxWageIncreasePct}
                      onChange={(e) =>
                        setAutoRenewConfig({ maxWageIncreasePct: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1 bg-zinc-900 border border-white/20 text-white font-mono"
                    >
                      {[15, 25, 35, 50, 100].map((pct) => (
                        <option key={pct} value={pct}>
                          +{pct}%
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoRenewConfig.skipTransferListed}
                      onChange={(e) =>
                        setAutoRenewConfig({ skipTransferListed: e.target.checked })
                      }
                      className="accent-emerald-500"
                    />
                    <span className="text-slate-200">
                      {language === 'en' ? 'Skip Transfer Listed' : 'Lewati Daftar Jual'}
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoRenewConfig.respectWageBudget}
                      onChange={(e) =>
                        setAutoRenewConfig({ respectWageBudget: e.target.checked })
                      }
                      className="accent-emerald-500"
                    />
                    <span className="text-slate-200">
                      {language === 'en' ? 'Respect Wage Cap' : 'Ikuti Batas Gaji'}
                    </span>
                  </label>
                </div>

                {autoRenewMsg && (
                  <div className="px-3 py-2 bg-emerald-500/20 border border-emerald-400/50 text-xs font-mono text-emerald-200">
                    {autoRenewMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {expiringPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="bg-white/5 border border-white/15 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold flex items-center gap-1.5 truncate">
                          <CountryFlag code={p.nationality} size="xs" />
                          <span className="truncate">{p.name}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-300 mt-0.5 tabular-nums">
                          {p.position} • {p.age}
                          {t.inbox.ageSuffix} • OVR {p.overall} • {formatMoney(p.wage, currency)}/
                          {d.weekShort}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRenewPlayerId(p.id)}
                        className="px-2.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        {language === 'en' ? 'Renew' : 'Perpanjang'}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Manager Job Offers at Season End (Symmetric 2x2 / 4-col grid + Calm Outline + 2-Step Confirm) */}
          {jobOffers.length > 0 && (
            <div className="pt-4 border-t border-white/15 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-mono uppercase text-emerald-400 font-bold">
                  {language === 'en' ? 'Manager Job Offers' : 'Tawaran Melatih Klub Lain'} (
                  {jobOffers.length})
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {language === 'en'
                    ? 'Optional: switch club for the new season'
                    : 'Opsional: pindah klub untuk musim baru'}
                </span>
              </div>
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${
                  jobOffers.length === 3
                    ? 'lg:grid-cols-3'
                    : jobOffers.length >= 4
                    ? 'xl:grid-cols-4'
                    : ''
                }`}
              >
                {jobOffers.map((jo) => {
                  const isConfirming = confirmSwitchClubId === jo.clubId;
                  return (
                    <div
                      key={jo.id}
                      className="bg-white/5 border border-white/15 p-3.5 flex flex-col justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-white truncate">{jo.clubName}</div>
                        <div className="text-[11px] font-mono text-slate-300 mt-0.5 tabular-nums">
                          {jo.leagueName} • REP {jo.reputation} • {t.common.budget}{' '}
                          {formatMoney(jo.budgetEur, currency)}
                        </div>
                      </div>
                      {isConfirming ? (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmSwitchClubId(null)}
                            className="px-2.5 py-1.5 border border-slate-600 text-slate-300 hover:bg-white/10 font-bold text-[11px] cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmSwitchClubId(null);
                              void startNextSeason(jo.clubId);
                            }}
                            className="flex-1 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] cursor-pointer"
                          >
                            {language === 'en' ? 'Confirm Switch?' : 'Yakin Pindah?'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmSwitchClubId(jo.clubId)}
                          className="w-full py-1.5 border border-slate-600 text-slate-200 hover:bg-white hover:text-slate-950 hover:border-white font-bold text-[11px] transition-colors cursor-pointer"
                        >
                          {language === 'en' ? 'Accept & Switch Club' : 'Terima & Pindah Klub'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sticky-style Bottom Action Footer so user never has to scroll back up */}
          <div className="pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-mono text-slate-300">
              {language === 'en'
                ? `Continue managing ${userClub.name} into the next season`
                : `Lanjutkan melatih ${userClub.name} ke musim berikutnya`}
            </span>
            <button
              type="button"
              onClick={() => startNextSeason()}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{t.common.nextSeason}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* 4 KPI Cards (Responsive: 1 col mobile, 2 cols tablet, 4 cols desktop >=1280px) */}
      <DashboardKpiStrip
        language={language}
        currency={currency}
        userRank={userRank}
        userStandingRow={userStandingRow}
        userZone={userZone}
        confederationRankLabel={confederationRankLabel}
        avgXiStamina={userOvr.avgXiStamina}
        lowStaminaCount={lowStaminaPlayers.length}
        totalMarketValue={totalMarketValue}
        wageBudget={userClub.wageBudget}
        totalWeeklyWages={totalWeeklyWages}
        avgMorale={avgMorale}
        onNavigate={setActiveTab}
      />

      {/* Point 3: Transfer Deadline Day Broadcast Banner & Modal */}
      {(() => {
        const ddInfo = getDeadlineDayWindowInfo(
          season,
          currentMatchday,
          userLeagueTotalMatchdays,
          userClub.leagueId
        );
        const alreadyDone =
          ddInfo.windowKey && (deadlineDayCompletedKeys ?? []).includes(ddInfo.windowKey);
        if (!ddInfo.isDeadlineDay || !ddInfo.windowKey || alreadyDone) return null;
        return (
          <>
            <div className="bg-zinc-950 text-white border-2 border-amber-400 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="px-2 py-0.5 bg-amber-400 text-zinc-950 font-mono font-black text-[10px] uppercase flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  DEADLINE DAY
                </span>
                <div>
                  <div className="text-xs sm:text-sm font-black text-amber-400 uppercase tracking-wide">
                    {language === 'en' ? ddInfo.labelEn : ddInfo.labelId}
                  </div>
                  <div className="text-[11px] text-zinc-300">
                    {language === 'en'
                      ? 'Final matchday before the transfer window slams shut! Panic bids, last-minute bargains & live ticker await.'
                      : 'Pekan terakhir sebelum bursa ditutup! Tawaran panik AI, pemain diskon menit akhir & ticker transfer siap bergulir.'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeadlineDayOpen(true)}
                  className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-mono font-black text-xs uppercase cursor-pointer"
                >
                  {language === 'en' ? 'Enter Deadline Day' : 'Masuk Deadline Day'}
                </button>
                <button
                  type="button"
                  onClick={() => markDeadlineDayCompleted(ddInfo.windowKey!)}
                  className="px-2.5 py-1.5 border border-zinc-700 hover:border-zinc-500 text-zinc-300 font-mono text-[11px] uppercase cursor-pointer"
                >
                  {language === 'en' ? 'Skip' : 'Lewati'}
                </button>
              </div>
            </div>
            <DeadlineDayModal
              open={deadlineDayOpen}
              windowKey={ddInfo.windowKey}
              windowLabel={language === 'en' ? ddInfo.labelEn : ddInfo.labelId}
              onClose={() => setDeadlineDayOpen(false)}
            />
          </>
        );
      })()}

      {/* Point 4: Compact Board Confidence & Ultimatum Strip */}
      {boardState && (
        <div
          onClick={() => setActiveTab('club')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setActiveTab('club')}
          className={`border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
            boardState.ultimatum?.active
              ? 'bg-red-50 dark:bg-red-950/50 border-red-400 dark:border-red-700 border-l-4 border-l-red-600'
              : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                boardState.ultimatum?.active ? 'text-red-600' : 'text-emerald-600'
              }`}
            />
            <span className="font-mono font-bold uppercase text-[#64748B] dark:text-zinc-400">
              {language === 'en' ? 'Board Confidence' : 'Kepercayaan Direksi'}:
            </span>
            <span className="font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
              {boardState.confidence}/100
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-200">
              {language === 'en'
                ? getBoardStatusMeta(boardState.confidence).labelEn
                : getBoardStatusMeta(boardState.confidence).labelId}
            </span>
            <span className="hidden sm:inline text-[#64748B] dark:text-zinc-400">
              · {language === 'en' ? 'Target:' : 'Target:'}{' '}
              <strong className="text-[#0F172A] dark:text-white">
                {getBoardTargetLabel(boardState.activeTarget, language)}
              </strong>
            </span>
          </div>

          {boardState.ultimatum?.active ? (
            <span className="text-xs font-mono font-black text-red-700 dark:text-red-300 uppercase">
              ⚠️ {language === 'en' ? 'ULTIMATUM' : 'ULTIMATUM'}: {boardState.ultimatum.pointsEarned}/
              {boardState.ultimatum.pointsRequired} pts ({boardState.ultimatum.matchesRemaining}{' '}
              {language === 'en' ? 'left' : 'laga tersisa'})
            </span>
          ) : (
            <span className="text-[11px] font-mono font-bold text-[#64748B] dark:text-zinc-400 flex items-center gap-1">
              {language === 'en' ? 'Board & Career' : 'Direksi & Karier'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      )}

      {/* Main 2-Column Editorial Grid (>= 1280px: 7/12 Left + 5/12 Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Next Match Card + Continental Strip + 3 Bottom Cards */}
        <div className="xl:col-span-7 space-y-5 flex flex-col">
          {(() => {
            const nextDerby = detectMatchDerby(homeClub, awayClub, dynamicRivalries);
            if (!nextDerby.isDerby) return null;
            return (
              <div className="bg-orange-600 text-white px-4 py-2 flex items-center justify-between gap-2 text-xs font-mono font-bold uppercase tracking-wide">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 shrink-0" />
                  <span>
                    DERBY DAY · {language === 'en' ? nextDerby.nameEn : nextDerby.nameId}
                  </span>
                </div>
                <span className="text-[10px] bg-black/25 px-2 py-0.5">
                  {language === 'en' ? '2x Fan Mood · High Tension' : '2x Fan Mood · Tensi Tinggi'}
                </span>
              </div>
            );
          })()}

          <DashboardNextMatchCard
            language={language}
            season={season}
            currentMatchday={currentMatchday}
            userLeagueTotalMatchdays={userLeagueTotalMatchdays}
            userClub={userClub}
            nextMatch={nextMatch}
            homeClub={homeClub}
            awayClub={awayClub}
            homeOvr={homeOvr}
            awayOvr={awayOvr}
            homeRank={homeClub ? rankByClubId.get(homeClub.id) : undefined}
            awayRank={awayClub ? rankByClubId.get(awayClub.id) : undefined}
            totalLeagueClubs={standings.length}
            homeForm={homeForm}
            awayForm={awayForm}
            friendlyMatches={friendlyMatches}
            clubMap={clubMap}
            hasSeasonResolution={Boolean(lastSeasonResolution)}
            squadBelowMin={squadBelowMin}
            xiIssuesCount={xiIssuesCount}
            quickSimming={quickSimming}
            skippingFriendlies={skippingFriendlies}
            quickSimBanner={quickSimBanner}
            autoPickMode={autoPickMode}
            autoPickedFlash={autoPickedFlash}
            onDismissQuickSimBanner={() => setQuickSimBanner(null)}
            onPlayMatch={() => setActiveTab('matchday')}
            onQuickSim={handleQuickSimNextMatch}
            onSkipAllFriendlies={handleSkipAllFriendlies}
            onSimByeMatchday={() => advanceMatchday()}
            onAutoPick={handleAutoPick}
            onSetMentality={setUserMentality}
            onOpenSquad={() => setActiveTab('squad')}
            onInspectClub={openClubProfile}
          />

          {/* Continental Competition Status Strip (AFC & UEFA) */}
          {activeContinental && (
            <section className="bg-sky-50/80 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs min-w-0">
                <Globe2 className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-sky-950 dark:text-sky-200">
                    {d.continentalStatus}: {activeContinental.name} ({activeContinental.shortName})
                  </div>
                  {activeContinental.nextMatch ? (
                    <div className="text-xs text-[#475569] dark:text-zinc-300 mt-0.5">
                      {d.nextContinentalMatch} ({activeContinental.nextMatch.roundName} •{' '}
                      {t.common.matchday} {activeContinental.nextMatch.matchdayTrigger} •{' '}
                      {formatMatchDateLabel(activeContinental.nextMatch.matchDate, language)}):{' '}
                      <strong className="text-[#0F172A] dark:text-white">
                        {clubMap.get(
                          activeContinental.nextMatch.homeClubId === userClubId
                            ? activeContinental.nextMatch.awayClubId
                            : activeContinental.nextMatch.homeClubId
                        )?.name ?? '—'}
                      </strong>{' '}
                      (
                      {activeContinental.nextMatch.homeClubId === userClubId
                        ? t.common.home
                        : t.common.away}
                      )
                    </div>
                  ) : activeContinental.championId === userClubId ? (
                    <div className="text-xs text-amber-700 dark:text-amber-400 font-bold mt-0.5">
                      {d.wonContinental.replace('{comp}', activeContinental.shortName)}
                    </div>
                  ) : (
                    <div className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                      {d.continentalFinished.replace('{comp}', activeContinental.shortName)}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('competitions')}
                className="px-3 py-1.5 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>{d.viewCompetition.replace('{comp}', activeContinental.shortName)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>
          )}

          {/* Bottom 3 Cards: Squad Fitness, Top Scorers, Top Rated */}
          <DashboardBottomCards
            language={language}
            injuredPlayers={injuredPlayers}
            suspendedPlayers={suspendedPlayers}
            lowStaminaPlayers={lowStaminaPlayers}
            topScorers={topScorers}
            topRated={topRated}
            onInspectPlayer={(id) => openPlayerProfile(id)}
            onOpenSquad={() => setActiveTab('squad')}
          />
        </div>

        {/* Right Column: Live Mini Standings with Form & Zone Legend */}
        <div className="xl:col-span-5">
          <DashboardMiniStandings
            language={language}
            leagueName={userLeague.name}
            standings={standings}
            userClubId={userClub.id}
            nextOpponentClubId={nextOpponentClubId}
            clubMap={clubMap}
            zoneSpec={miniTableZoneSpec}
            formByClubId={formByClubId}
            onInspectClub={openClubProfile}
            onViewAll={() => setActiveTab('competitions')}
          />
        </div>
      </div>
    </div>
  );
}
