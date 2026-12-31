'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  FastForward,
  Globe2,
  Play,
  ShieldAlert,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
const NegotiationModal = dynamic(
  () => import('@/components/NegotiationModal').then((m) => m.NegotiationModal),
  { ssr: false }
);
import { SeasonRecapReport } from '@/components/SeasonRecapReport';
import {
  buildDynamicSlotsByLeague,
  computeAfcCoefficientRankings,
} from '@/lib/competition/afcCoefficientEngine';
import { findClubAfcTournament } from '@/lib/competition/afcContinentalEngine';
import { computeStandings, type CountrySeasonResolution } from '@/lib/competition/competitionEngine';
import { resolveCountryMultiTierSeason } from '@/lib/competition/europeanPlayoffEngine';
import { getLeagueZoneSpec, getZoneForRank } from '@/lib/competition/leagueZones';
import { computeUefaCoefficientRankings } from '@/lib/competition/uefaCoefficientEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { FORMATIONS } from '@/lib/constants/formations';
import { MIN_SQUAD_SIZE, type AutoPickMode } from '@/lib/engine/managementEngine';
import { simulateMatchInstant } from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Club, Player } from '@/lib/types/game';
import {
  formatMatchDateLabel,
  formatShortDateId,
  getAfcMatchDate,
  getCupMatchDate,
  getFriendlyMatchDate,
  getMatchdayDate,
  getUefaMatchDate,
} from '@/lib/utils/calendar';
import { formatMoney } from '@/lib/utils/currency';
import { getEffectiveSlotRating, POSITION_ZONE } from '@/lib/utils/positions';

function computeClubOvrBreakdown(club: Club, clubPlayers: Player[]) {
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
    autoPickMode,
    autoRenewConfig,
    newsItems,
    incomingOffers,
    setActiveTab,
    setAutoPickMode,
    setAutoRenewConfig,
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
      autoPickMode: s.autoPickMode,
      autoRenewConfig: s.autoRenewConfig,
      newsItems: s.newsItems,
      incomingOffers: s.incomingOffers,
      setActiveTab: s.setActiveTab,
      setAutoPickMode: s.setAutoPickMode,
      setAutoRenewConfig: s.setAutoRenewConfig,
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
    }))
  );
  const t = getT(language);

  const unreadNewsCount = newsItems.filter((n) => !n.read).length;
  const pendingOffersCount = incomingOffers.filter((o) => o.status === 'PENDING').length;

  const [autoPickedFlash, setAutoPickedFlash] = useState(false);
  const [quickSimming, setQuickSimming] = useState(false);
  const [skippingFriendlies, setSkippingFriendlies] = useState(false);
  const [quickSimBanner, setQuickSimBanner] = useState<string | null>(null);
  const [renewPlayerId, setRenewPlayerId] = useState<string | null>(null);
  const [autoRenewMsg, setAutoRenewMsg] = useState<string | null>(null);
  const [selectedRecapLeagueId, setSelectedRecapLeagueId] = useState<string | null>(null);
  const setInspectClubId = (clubId: string | null) => {
    if (clubId) openClubProfile(clubId);
  };

  const userClub = clubs.find((c) => c.id === userClubId);
  const userLeague = leagues.find((l) => l.id === userClub?.leagueId);
  const userAfcTournament = useMemo(
    () => (userClubId ? findClubAfcTournament(afcTournaments, userClubId) : undefined),
    [afcTournaments, userClubId]
  );
  const nextAfcMatch = useMemo(() => {
    if (!userAfcTournament || !userClubId) return undefined;
    return userAfcTournament.matches
      .filter(
        (m) => !m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId)
      )
      .sort((a, b) => a.matchdayTrigger - b.matchdayTrigger)[0];
  }, [userAfcTournament, userClubId]);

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

  const userStandingRow = userClubId ? standingsByClubId.get(userClubId) : undefined;
  const userRank = standings.findIndex((r) => r.clubId === userClubId) + 1;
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
  }, [userLeague, standings.length, leagues, clubs, afcCoefficients, afcTournaments, uefaCoefficients]);

  // Next playable match on currentMatchday:
  // Priority 0 = Pre-Season Friendly (MD 1), Priority 1 = AFC, Priority 2 = Domestic Cup, Priority 3 = League
  const nextMatch = useMemo(() => {
    if (!userClubId) return null;
    if (currentMatchday === 1) {
      const fm = friendlyMatches.find((m) => !m.played);
      if (fm) {
        return {
          kind: 'FRIENDLY' as const,
          id: fm.id,
          homeClubId: fm.homeClubId,
          awayClubId: fm.awayClubId,
          matchDate: getFriendlyMatchDate(season, fm.matchIndex),
          badge: `Uji Coba • ${fm.roundName}`,
          buttonLabel: `Mainkan ${fm.roundName}`,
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
        return {
          kind: 'AFC' as const,
          id: am.id,
          tournamentId: tourn.id,
          allowPenalties: am.stage !== 'GROUP',
          homeClubId: am.homeClubId,
          awayClubId: am.awayClubId,
          matchDate: getAfcMatchDate(season, currentMatchday, userLeagueTotalMatchdays),
          badge: `${tourn.shortName} • ${am.roundName}`,
          buttonLabel: `Mainkan Laga ${tourn.shortName}`,
        };
      }
    }
    for (const tourn of uefaTournaments) {
      const um = tourn.matches.find(
        (m) =>
          !m.played &&
          m.matchdayTrigger === currentMatchday &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      if (um) {
        return {
          kind: 'UEFA' as const,
          id: um.id,
          tournamentId: tourn.id,
          allowPenalties: um.stage !== 'LEAGUE_PHASE' && !um.leg,
          homeClubId: um.homeClubId,
          awayClubId: um.awayClubId,
          matchDate: getUefaMatchDate(
            season,
            currentMatchday,
            tourn.id === 'UEFA_SUPER_CUP' ? 'UCL' : tourn.id,
            userLeagueTotalMatchdays,
            um.stage,
            um.leg
          ),
          badge: `${tourn.shortName} • ${um.roundName}`,
          buttonLabel: `Mainkan Laga ${tourn.shortName}`,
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
        allowPenalties: cm.roundIndex > 0 && cm.leg !== 1,
        homeClubId: cm.homeClubId,
        awayClubId: cm.awayClubId,
        matchDate: getCupMatchDate(season, currentMatchday, userLeagueTotalMatchdays),
        badge: `${cm.cupName ?? 'Piala Domestik'} • ${cm.roundName}`,
        buttonLabel: 'Mainkan Laga Piala',
      };
    }
    const lf = fixtures.find(
      (f) =>
        !f.played &&
        f.matchday === currentMatchday &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId)
    );
    if (lf) {
      return {
        kind: 'LEAGUE' as const,
        id: lf.id,
        allowPenalties: lf.stage !== 'REGULAR' && lf.stage !== 'GROUP',
        homeClubId: lf.homeClubId,
        awayClubId: lf.awayClubId,
        matchDate: getMatchdayDate(season, currentMatchday, userLeagueTotalMatchdays),
        badge: lf.roundLabel ?? lf.stage,
        buttonLabel: t.common.playMatch,
      };
    }
    return null;
  }, [
    friendlyMatches,
    afcTournaments,
    uefaTournaments,
    cupMatches,
    fixtures,
    currentMatchday,
    userClubId,
    season,
    userLeagueTotalMatchdays,
    t.common.playMatch,
  ]);

  const injuredCount = squad.filter((p) => p.injuryWeeks > 0).length;
  const suspendedCount = squad.filter((p) => p.suspendedMatches > 0).length;
  const lowStaminaCount = squad.filter((p) => p.stamina < 65).length;
  const totalMarketValue = useMemo(
    () => squad.reduce((sum, p) => sum + p.marketValue, 0),
    [squad]
  );
  const avgMorale = squad.length
    ? Math.round(squad.reduce((s, p) => s + p.morale, 0) / squad.length)
    : 0;

  const userOvr = useMemo(
    () => (userClub ? computeClubOvrBreakdown(userClub, squad) : null),
    [userClub, squad]
  );

  const homeClub = nextMatch ? clubMap.get(nextMatch.homeClubId) : undefined;
  const awayClub = nextMatch ? clubMap.get(nextMatch.awayClubId) : undefined;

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

  const getClubRecentForm = (clubId: string | undefined): ('W' | 'D' | 'L')[] => {
    if (!clubId) return [];
    const results: { md: number; order: number; res: 'W' | 'D' | 'L' }[] = [];
    for (const f of fixtures) {
      if (!f.played || (f.homeClubId !== clubId && f.awayClubId !== clubId)) continue;
      const isH = f.homeClubId === clubId;
      const gf = isH ? f.homeGoals ?? 0 : f.awayGoals ?? 0;
      const ga = isH ? f.awayGoals ?? 0 : f.homeGoals ?? 0;
      results.push({ md: f.matchday, order: 3, res: gf > ga ? 'W' : gf < ga ? 'L' : 'D' });
    }
    for (const cm of cupMatches) {
      if (!cm.played || (cm.homeClubId !== clubId && cm.awayClubId !== clubId)) continue;
      const isH = cm.homeClubId === clubId;
      const gf = isH ? cm.homeGoals ?? 0 : cm.awayGoals ?? 0;
      const ga = isH ? cm.awayGoals ?? 0 : cm.homeGoals ?? 0;
      results.push({ md: cm.matchdayTrigger, order: 2, res: gf > ga ? 'W' : gf < ga ? 'L' : 'D' });
    }
    for (const tourn of afcTournaments) {
      for (const am of tourn.matches) {
        if (!am.played || (am.homeClubId !== clubId && am.awayClubId !== clubId)) continue;
        const isH = am.homeClubId === clubId;
        const gf = isH ? am.homeGoals ?? 0 : am.awayGoals ?? 0;
        const ga = isH ? am.awayGoals ?? 0 : am.homeGoals ?? 0;
        results.push({ md: am.matchdayTrigger, order: 1, res: gf > ga ? 'W' : gf < ga ? 'L' : 'D' });
      }
    }
    return results
      .sort((a, b) => a.md - b.md || a.order - b.order)
      .slice(-5)
      .map((r) => r.res);
  };

  const homeForm = useMemo(
    () => getClubRecentForm(homeClub?.id),
    [homeClub?.id, fixtures, cupMatches, afcTournaments]
  );
  const awayForm = useMemo(
    () => getClubRecentForm(awayClub?.id),
    [awayClub?.id, fixtures, cupMatches, afcTournaments]
  );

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
    () =>
      squad
        .filter((p) => p.contractYears <= 1)
        .sort((a, b) => b.overall - a.overall),
    [squad]
  );
  const squadBelowMin = squad.length < MIN_SQUAD_SIZE;

  if (!userClub || !userLeague || !userOvr) return null;

  const handleAutoPick = (modeOverride?: AutoPickMode) => {
    const m = modeOverride ?? autoPickMode;
    setAutoPickMode(m);
    autoPickUserLineup(m);
    setAutoPickedFlash(true);
    setTimeout(() => setAutoPickedFlash(false), 1600);
  };

  const handleQuickSimNextMatch = async () => {
    if (!nextMatch || !homeClub || !awayClub || quickSimming || squadBelowMin) return;
    setQuickSimming(true);
    // Yield one frame so the button immediately displays "Simulasi..." before CPU work starts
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
          `Quick Sim (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}`
        );
      } else if (nextMatch.kind === 'AFC') {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
          unlimitedForeign: true,
        });
        await completeUserAfcMatch(nextMatch.tournamentId, nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `Quick Sim (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      } else if (nextMatch.kind === 'UEFA') {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
          unlimitedForeign: true,
        });
        await completeUserUefaMatch(nextMatch.tournamentId, nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `Quick Sim (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      } else if (nextMatch.kind === 'CUP') {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
        });
        await completeUserCupMatch(nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `Quick Sim (${nextMatch.badge}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      } else {
        const res = simulateMatchInstant(homeClub, awayClub, hSquad, aSquad, {
          userClubId,
          allowPenalties: nextMatch.allowPenalties,
        });
        await advanceMatchday(nextMatch.id, res);
        const penStr = res.penalties ? ` (Pen ${res.penalties.home}–${res.penalties.away})` : '';
        setQuickSimBanner(
          `Quick Sim (Pekan ${currentMatchday}): ${homeClub.name} ${res.homeGoals}–${res.awayGoals} ${awayClub.name}${penStr}`
        );
      }

      // Auto-trigger selected lineup preset (e.g. Auto: Seimbang / Segar / OVR) right after Quick Sim
      useGameStore.getState().autoPickUserLineup(autoPickMode);
      setAutoPickedFlash(true);
      setTimeout(() => setAutoPickedFlash(false), 1200);
    } finally {
      setQuickSimming(false);
    }
  };

  const renderFormBadges = (form: ('W' | 'D' | 'L')[]) => (
    <div className="flex items-center justify-center gap-1 mt-1.5">
      {form.length === 0 ? (
        <span className="text-[10px] font-mono text-zinc-400">Belum ada laga</span>
      ) : (
        form.map((res, idx) => (
          <span
            key={idx}
            className={`w-5 h-5 text-[10px] font-mono font-black inline-flex items-center justify-center ${
              res === 'W'
                ? 'bg-emerald-600 text-white'
                : res === 'D'
                ? 'bg-zinc-400 text-white'
                : 'bg-red-600 text-white'
            }`}
          >
            {res}
          </span>
        ))
      )}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Inline Contract Renewal Modal (stays on Dashboard!) */}
      {renewPlayerId !== null && (
        <NegotiationModal
          open={true}
          mode="renew"
          playerId={renewPlayerId}
          onClose={() => setRenewPlayerId(null)}
        />
      )}

      {/* Incoming Offer / Unread News Alert Strip */}
      {(pendingOffersCount > 0 || unreadNewsCount > 0) && (
        <button
          onClick={() => setActiveTab('inbox')}
          className={`w-full text-left rounded-2xl sm:rounded-none px-4 py-3 border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            pendingOffersCount > 0
              ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700'
              : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                pendingOffersCount > 0
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-950 dark:bg-emerald-600 text-white'
              }`}
            >
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black truncate">
                {pendingOffersCount > 0
                  ? `${pendingOffersCount} Tawaran Transfer Masuk untuk Pemainmu!`
                  : `${unreadNewsCount} Berita & Info Baru`}
              </div>
              <div className="text-[11px] text-zinc-500 truncate">
                {newsItems[0]?.title ?? 'Buka Berita & Info untuk melihat detail.'}
              </div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0 inline-flex items-center gap-1">
            Buka <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Pre-Season Friendly Matches Schedule Strip (Matchday 1 before league starts) */}
      {currentMatchday === 1 && friendlyMatches.length > 0 && friendlyMatches.some((m) => !m.played) && !lastSeasonResolution && (
        <section className="bg-white dark:bg-[#13161B] border border-sky-400/70 dark:border-sky-700 rounded-2xl sm:rounded-none p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase font-bold text-sky-600 dark:text-sky-400">
                Tur Uji Coba Pra-Musim {season}
              </div>
            </div>
            <button
              disabled={skippingFriendlies}
              onClick={async () => {
                setSkippingFriendlies(true);
                await new Promise((r) => setTimeout(r, 0));
                try {
                  skipAllFriendlies();
                } finally {
                  setSkippingFriendlies(false);
                }
              }}
              className="px-3 py-1.5 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 text-[11px] font-bold cursor-pointer active:scale-[0.98]"
            >
              {skippingFriendlies ? 'Menyimulasikan...' : 'Sim Cepat Semua Uji Coba'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {friendlyMatches.map((fm) => {
              const isH = fm.homeClubId === userClubId;
              const opp = clubMap.get(isH ? fm.awayClubId : fm.homeClubId);
              if (!opp) return null;
              return (
                <div
                  key={fm.id}
                  className={`border p-2.5 flex items-center justify-between gap-2 ${
                    fm.played
                      ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0F1216]'
                      : 'border-sky-300 dark:border-sky-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono text-zinc-400">
                      {fm.roundName} • {formatShortDateId(getFriendlyMatchDate(season, fm.matchIndex))} • {isH ? 'Kandang' : 'Tandang'}
                    </div>
                    <div className="font-bold truncate flex items-center gap-1.5 mt-0.5">
                      <ClubBadge club={opp} size="xs" />
                      <span className="truncate">{opp.name}</span>
                    </div>
                  </div>
                  {fm.played ? (
                    (() => {
                      const gf = isH ? fm.homeGoals ?? 0 : fm.awayGoals ?? 0;
                      const ga = isH ? fm.awayGoals ?? 0 : fm.homeGoals ?? 0;
                      const resCls =
                        gf > ga
                          ? 'bg-emerald-600 text-white'
                          : gf < ga
                          ? 'bg-red-600 text-white'
                          : 'bg-amber-500 text-zinc-950';
                      const resCode = gf > ga ? 'M' : gf < ga ? 'K' : 'S';
                      return (
                        <span
                          className={`font-mono font-black px-2 py-0.5 text-[11px] shrink-0 inline-flex items-center gap-1 ${resCls}`}
                        >
                          <span className="text-[9px] opacity-90">{resCode}</span>
                          <span>
                            {fm.homeGoals}–{fm.awayGoals}
                          </span>
                        </span>
                      );
                    })()
                  ) : (
                    <button
                      onClick={() => completeFriendlyMatch(fm.id)}
                      className="px-2 py-1 bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      Sim
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Minimum 21-Player Squad Warning */}
      {squadBelowMin && !lastSeasonResolution && (
        <div className="bg-red-50 dark:bg-red-950/50 border-l-4 border-l-red-600 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-red-900 dark:text-red-100">
            <strong className="font-mono uppercase mr-1.5">SKUAD KURANG ({squad.length}/{MIN_SQUAD_SIZE}):</strong>
            Minimal {MIN_SQUAD_SIZE} pemain diperlukan untuk bertanding. Rekrut Free Agent atau promosikan pemain akademi!
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('transfers')}
              className="px-3 py-1.5 bg-red-600 text-white font-bold cursor-pointer"
            >
              Bursa Transfer
            </button>
            <button
              onClick={() => setActiveTab('club')}
              className="px-3 py-1.5 bg-zinc-950 text-white font-bold cursor-pointer"
            >
              Akademi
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
                <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  {t.common.season} {season}
                </div>
                <h2 className="text-xl font-bold tracking-tight">
                  {t.dashboard.seasonCompleteTitle}
                </h2>
              </div>
            </div>
            <button
              onClick={() => startNextSeason()}
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
            >
              {t.common.nextSeason}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {(() => {
            const activeCountry = getCountryByLeagueId(userClub.leagueId);
            const t1League = leagues.find((l) => l.id === activeCountry.tier1LeagueId);
            const t2League = leagues.find((l) => l.id === activeCountry.tier2LeagueId);

            // Prefer saved userCountryResolution with divisions; fallback dynamically for older saves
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
              selectedRecapLeagueId && divisions.some((d) => d.leagueId === selectedRecapLeagueId)
                ? selectedRecapLeagueId
                : divisions.some((d) => d.leagueId === userClub.leagueId)
                ? userClub.leagueId
                : divisions[0]?.leagueId ?? cr.tier1LeagueId;
            const activeDiv = divisions.find((d) => d.leagueId === activeDivId) ?? divisions[0];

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
                {/* Division Switcher (Defaults to user's division, lets user inspect every tier in the country!) */}
                {divisions.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {divisions.map((div) => {
                      const isSelected = div.leagueId === activeDiv?.leagueId;
                      const isUserDiv = div.leagueId === userClub.leagueId;
                      return (
                        <button
                          key={div.leagueId}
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
                              className={`ml-1.5 text-[9px] uppercase px-1 py-0.5 ${
                                isSelected
                                  ? 'bg-zinc-950/20 text-zinc-950'
                                  : 'bg-emerald-500/25 text-emerald-300'
                              }`}
                            >
                              Divisimu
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
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          Juara {activeDiv.leagueName}
                        </div>
                        <div className="font-bold text-sm mt-0.5 text-amber-300">
                          {clubMap.get(activeDiv.championId)?.name ?? '—'}
                        </div>
                      </div>

                      {activeDiv.promotedIds.length > 0 && (
                        <div className="bg-white/5 border border-white/10 p-3">
                          <div className="text-[10px] font-mono uppercase text-zinc-400">
                            Promosi dari {activeDiv.leagueName} ({activeDiv.promotedIds.length})
                          </div>
                          <div className="font-semibold mt-0.5 text-emerald-200 leading-relaxed">
                            {renderClubList(activeDiv.promotedIds, activeDiv.playoffWinnerIds)}
                          </div>
                        </div>
                      )}

                      {activeDiv.relegatedIds.length > 0 && (
                        <div className="bg-white/5 border border-white/10 p-3">
                          <div className="text-[10px] font-mono uppercase text-zinc-400">
                            Degradasi dari {activeDiv.leagueName} ({activeDiv.relegatedIds.length})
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

          {/* Comprehensive End-of-Season Finance, Transfer & Squad Statistics */}
          <SeasonRecapReport userRank={userRank} userStandingRow={userStandingRow} />

          {/* Expiring Contracts Before Starting New Season + Auto-Renew Controls */}
          <div className="pt-4 border-t border-white/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                  Habis Kontrak ({expiringPlayers.length})
                </div>
                <span className="text-[11px] font-mono text-zinc-400">
                  Anggaran Gaji: {formatMoney(userClub.wageBudget, currency)}/mgg
                </span>
              </div>
              {expiringPlayers.length > 0 && (
                <button
                  onClick={() => {
                    const res = runAutoRenewExpiringContracts();
                    setAutoRenewMsg(res.message);
                  }}
                  className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                >
                  Perpanjang Semua Otomatis ({autoRenewConfig.contractYears} Thn)
                </button>
              )}
            </div>

            {expiringPlayers.length > 0 && (
              <div className="bg-white/5 border border-white/15 p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px]">
                <label className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-zinc-400 block">Durasi</span>
                  <select
                    value={autoRenewConfig.contractYears}
                    onChange={(e) => setAutoRenewConfig({ contractYears: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-zinc-900 border border-white/20 text-white font-mono"
                  >
                    {[1, 2, 3, 4, 5].map((y) => (
                      <option key={y} value={y}>
                        {y} Tahun
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-zinc-400 block">Usia Maks</span>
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
                  <span className="text-[10px] font-mono uppercase text-zinc-400 block">OVR Min</span>
                  <input
                    type="number"
                    min={40}
                    max={95}
                    value={autoRenewConfig.minOverall}
                    onChange={(e) => setAutoRenewConfig({ minOverall: Number(e.target.value) || 55 })}
                    className="w-full px-2 py-1 bg-zinc-900 border border-white/20 text-white font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-zinc-400 block">Naik Gaji Maks</span>
                  <select
                    value={autoRenewConfig.maxWageIncreasePct}
                    onChange={(e) => setAutoRenewConfig({ maxWageIncreasePct: Number(e.target.value) })}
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
                    onChange={(e) => setAutoRenewConfig({ skipTransferListed: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span className="text-zinc-300">Lewati Daftar Jual</span>
                </label>
                <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRenewConfig.respectWageBudget}
                    onChange={(e) => setAutoRenewConfig({ respectWageBudget: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span className="text-zinc-300">Ikuti Batas Gaji</span>
                </label>
              </div>
            )}

            {autoRenewMsg && (
              <div className="px-3 py-2 bg-emerald-500/20 border border-emerald-400/50 text-xs font-mono text-emerald-200">
                {autoRenewMsg}
              </div>
            )}
            {expiringPlayers.length === 0 ? (
              <div className="text-xs text-emerald-300 font-mono">
                Semua kontrak aman.
              </div>
            ) : (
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
                      <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                        {p.position} • {p.age}th • OVR {p.overall} •{' '}
                        {formatMoney(p.wage, currency)}/mgg
                      </div>
                    </div>
                    <button
                      onClick={() => setRenewPlayerId(p.id)}
                      className="px-2.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[11px] shrink-0 cursor-pointer"
                    >
                      Perpanjang
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Manager Job Offers at Season End */}
          {jobOffers.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
                Tawaran Melatih Klub Lain
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {jobOffers.map((jo) => (
                  <div
                    key={jo.id}
                    className="bg-white/5 border border-white/15 p-3 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{jo.clubName}</div>
                      <div className="text-[10px] font-mono text-zinc-400">
                        {jo.leagueName} • REP {jo.reputation} • Kas {formatMoney(jo.budgetEur, currency)}
                      </div>
                    </div>
                    <button
                      onClick={() => startNextSeason(jo.clubId)}
                      className="w-full py-1.5 bg-white text-zinc-950 hover:bg-emerald-400 font-bold text-[11px] cursor-pointer"
                    >
                      Terima &amp; Pindah Klub
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Top KPI Strip: Position, Stamina XI, Budget & MV, Team Season Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 sm:p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500">
            {t.dashboard.leaguePosition}
          </div>
          <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1.5 sm:gap-2">
            <span className="text-xl sm:text-2xl font-mono font-black tabular-nums">#{userRank || '-'}</span>
            <span className="text-[11px] sm:text-xs font-mono text-zinc-500">
              {userStandingRow?.points ?? 0} pts
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] font-mono text-zinc-400 mt-0.5 truncate">
            {userStandingRow
              ? `${userStandingRow.won}M · ${userStandingRow.drawn}S · ${userStandingRow.lost}K`
              : '0M · 0S · 0K'}
            {userClubPowerRank ? ` • Asia #${userClubPowerRank.overallRank}` : ''}
          </div>
        </div>

        {/* Stamina XI Card */}
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 sm:p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Stamina XI</div>
          <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1.5 sm:gap-2">
            <span
              className={`text-xl sm:text-2xl font-mono font-black tabular-nums ${
                userOvr.avgXiStamina < 65
                  ? 'text-red-600'
                  : userOvr.avgXiStamina < 78
                  ? 'text-amber-600'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {userOvr.avgXiStamina}%
            </span>
            <span className="text-[10px] sm:text-[11px] font-mono text-zinc-500">
              {lowStaminaCount > 0 ? `${lowStaminaCount} lelah` : 'Bugar'}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full sm:rounded-none bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`h-full ${
                userOvr.avgXiStamina < 65
                  ? 'bg-red-600'
                  : userOvr.avgXiStamina < 78
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
              }`}
              style={{ width: `${userOvr.avgXiStamina}%` }}
            />
          </div>
        </div>

        {/* Budget & Market Value */}
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 sm:p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500">
            Kas / Nilai Skuad
          </div>
          <div className="mt-0.5 sm:mt-1 text-base sm:text-xl font-mono font-black tabular-nums truncate">
            {formatMoney(userClub.budget, currency)}
          </div>
          <div className="text-[10px] sm:text-[11px] font-mono text-zinc-500 mt-0.5 truncate">
            MV: {formatMoney(totalMarketValue, currency)}
          </div>
        </div>

        {/* Team Season Stats (Goals, GD, Morale) */}
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 sm:p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Gol &amp; Morale</div>
          <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1.5">
            <span className="text-lg sm:text-xl font-mono font-black tabular-nums">
              {userStandingRow?.goalsFor ?? 0}–{userStandingRow?.goalsAgainst ?? 0}
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              ({(userStandingRow?.goalDifference ?? 0) > 0
                ? `+${userStandingRow?.goalDifference}`
                : userStandingRow?.goalDifference ?? 0})
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] font-mono text-zinc-500 mt-0.5">
            Morale: <strong className="text-zinc-900 dark:text-zinc-200">{avgMorale}/100</strong>
          </div>
        </div>
      </section>

      {/* Main 2-Column Editorial Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Next Match (with Both Teams OVR + 5-Match Form + Auto-Pick) + Squad Alerts & Stats */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {t.dashboard.nextFixture} • P{currentMatchday}
                </span>
                <span className="text-zinc-300 dark:text-zinc-700">|</span>
                <span className="text-zinc-800 dark:text-zinc-200">
                  {formatMatchDateLabel(
                    nextMatch?.matchDate ??
                      getMatchdayDate(season, currentMatchday, userLeagueTotalMatchdays),
                    language
                  )}
                </span>
              </div>
              {nextMatch && (
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded sm:rounded-none font-bold uppercase ${
                    nextMatch.kind === 'AFC' || nextMatch.kind === 'UEFA'
                      ? 'bg-sky-700 text-white'
                      : nextMatch.kind === 'CUP'
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-800'
                  }`}
                >
                  {nextMatch.badge}
                </span>
              )}
            </div>

            {nextMatch && homeClub && awayClub && homeOvr && awayOvr ? (
              <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
                <div className="grid grid-cols-11 items-start text-center gap-1.5 sm:gap-2">
                  {/* Home Club */}
                  <div className="col-span-4 flex flex-col items-center">
                    <button
                      onClick={() => setInspectClubId(homeClub.id)}
                      className="flex flex-col items-center gap-1.5 sm:gap-2 group cursor-pointer"
                    >
                      <ClubBadge club={homeClub} size="md" />
                      <div className="font-bold text-xs sm:text-sm leading-tight group-hover:underline line-clamp-2">
                        {homeClub.name}
                      </div>
                    </button>
                    <div className="text-[9px] sm:text-[10px] font-mono uppercase text-zinc-500 mt-0.5">
                      {t.common.home}
                    </div>
                    <div className="mt-1.5 px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-[11px] sm:text-xs font-black">
                      OVR {homeOvr.xi}
                    </div>
                    <div className="hidden sm:block text-[10px] font-mono text-zinc-400 mt-0.5">
                      A {homeOvr.atk} · M {homeOvr.mid} · D {homeOvr.def}
                    </div>
                    {renderFormBadges(homeForm)}
                  </div>

                  {/* Center VS */}
                  <div className="col-span-3 flex flex-col items-center pt-2 sm:pt-4">
                    <span className="text-[10px] font-mono uppercase text-zinc-400">
                      Pekan {currentMatchday}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {formatShortDateId(nextMatch.matchDate)}
                    </span>
                    <span className="text-xl sm:text-2xl font-mono font-black tracking-tighter my-0.5 sm:my-1">VS</span>
                    <span className="text-[10px] sm:text-[11px] text-zinc-500 leading-snug line-clamp-2">
                      {homeClub.stadiumName}
                    </span>
                  </div>

                  {/* Away Club */}
                  <div className="col-span-4 flex flex-col items-center">
                    <button
                      onClick={() => setInspectClubId(awayClub.id)}
                      className="flex flex-col items-center gap-1.5 sm:gap-2 group cursor-pointer"
                    >
                      <ClubBadge club={awayClub} size="md" />
                      <div className="font-bold text-xs sm:text-sm leading-tight group-hover:underline line-clamp-2">
                        {awayClub.name}
                      </div>
                    </button>
                    <div className="text-[9px] sm:text-[10px] font-mono uppercase text-zinc-500 mt-0.5">
                      {t.common.away}
                    </div>
                    <div className="mt-1.5 px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-[11px] sm:text-xs font-black">
                      OVR {awayOvr.xi}
                    </div>
                    <div className="hidden sm:block text-[10px] font-mono text-zinc-400 mt-0.5">
                      A {awayOvr.atk} · M {awayOvr.mid} · D {awayOvr.def}
                    </div>
                    {renderFormBadges(awayForm)}
                  </div>
                </div>

                {/* Action Buttons: Play Match + Quick Sim + Auto-Pick Preset + Squad & Tactics */}
                <div className="flex flex-col gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  {quickSimBanner && (
                    <div className="px-3 py-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-200 flex items-center justify-between gap-2">
                      <span>{quickSimBanner}</span>
                      <button
                        onClick={() => setQuickSimBanner(null)}
                        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <button
                      onClick={() => setActiveTab('matchday')}
                      disabled={squadBelowMin || quickSimming}
                      className="sm:col-span-8 py-3 rounded-xl sm:rounded-none bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      {squadBelowMin
                        ? `Butuh Min. ${MIN_SQUAD_SIZE} Pemain`
                        : nextMatch.buttonLabel}
                    </button>
                    <button
                      onClick={handleQuickSimNextMatch}
                      disabled={squadBelowMin || quickSimming}
                      className="sm:col-span-4 py-3 rounded-xl sm:rounded-none bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white disabled:opacity-40 text-white dark:text-zinc-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      title="Simulasi cepat pertandingan ini langsung dari Dashboard"
                    >
                      <FastForward className="w-4 h-4" />
                      {quickSimming ? 'Simulasi...' : 'Quick Sim'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:flex gap-2">
                    <div className="flex items-stretch flex-1">
                      <select
                        value={autoPickMode}
                        onChange={(e) => handleAutoPick(e.target.value as AutoPickMode)}
                        aria-label="Mode XI Otomatis"
                        className="flex-1 min-w-0 px-2 py-2 rounded-l-xl sm:rounded-none bg-zinc-100 dark:bg-zinc-800 border border-r-0 border-zinc-200 dark:border-zinc-700 text-[11px] font-bold cursor-pointer"
                      >
                        <option value="OVR">Auto: OVR</option>
                        <option value="FRESHNESS">Auto: Segar</option>
                        <option value="YOUTH">Auto: Muda</option>
                        <option value="FORM">Auto: Form</option>
                        <option value="LEAST_PLAYED">Auto: Main Sedikit</option>
                        <option value="BALANCED">Auto: Seimbang</option>
                      </select>
                      <button
                        onClick={() => handleAutoPick()}
                        className="px-2.5 py-2 rounded-r-xl sm:rounded-none bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
                        title="Terapkan XI Terbaik Otomatis"
                      >
                        {autoPickedFlash ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <button
                      onClick={() => setActiveTab('squad')}
                      className="px-3 py-2 rounded-xl sm:rounded-none border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer"
                    >
                      Skuad ({userClub.tactics.formation})
                    </button>
                  </div>
                </div>
              </div>
            ) : !lastSeasonResolution ? (
              <div className="p-6 space-y-4 text-center">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{t.matchday.noUserMatch}</p>
                <button
                  onClick={() => advanceMatchday()}
                  className="px-5 py-2.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  {t.common.simMatchday}
                </button>
              </div>
            ) : null}
          </section>

          {/* AFC Continental Status Strip (if user club qualified for ACLE / ACL2 / ACGL) */}
          {userAfcTournament && (
            <section className="bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <Globe2 className="w-4 h-4 text-sky-600 shrink-0" />
                <div>
                  <div className="font-bold text-sky-900 dark:text-sky-200">
                    Kompetisi Asia: {userAfcTournament.name} ({userAfcTournament.shortName})
                  </div>
                  {nextAfcMatch ? (
                    <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      Laga Berikutnya ({nextAfcMatch.roundName} • Pekan {nextAfcMatch.matchdayTrigger} •{' '}
                      {formatShortDateId(
                        getAfcMatchDate(
                          season,
                          nextAfcMatch.matchdayTrigger,
                          userLeagueTotalMatchdays
                        )
                      )}
                      ):{' '}
                      <strong>
                        {clubMap.get(
                          nextAfcMatch.homeClubId === userClubId
                            ? nextAfcMatch.awayClubId
                            : nextAfcMatch.homeClubId
                        )?.name ?? 'Lawan'}
                      </strong>{' '}
                      ({nextAfcMatch.homeClubId === userClubId ? 'Kandang' : 'Tandang'})
                    </div>
                  ) : userAfcTournament.championId === userClubId ? (
                    <div className="text-[11px] text-amber-600 font-bold">
                      Selamat! Klubmu menjuarai {userAfcTournament.shortName} musim ini.
                    </div>
                  ) : (
                    <div className="text-[11px] text-zinc-500">
                      Seluruh laga {userAfcTournament.shortName} klubmu musim ini telah selesai.
                    </div>
                  )}
                </div>
              </div>
              <button
                onClick={() => setActiveTab('competitions')}
                className="px-3 py-1.5 bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                Lihat {userAfcTournament.shortName}
                <ArrowRight className="w-3 h-3" />
              </button>
            </section>
          )}

          {/* Squad Health, Top Scorers & Top Ratings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                <Activity className="w-3.5 h-3.5" />
                {t.dashboard.squadHealth}
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/80">
                  <span>{t.dashboard.injured}</span>
                  <span className={`font-mono font-bold ${injuredCount > 0 ? 'text-red-600' : ''}`}>
                    {injuredCount}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/80">
                  <span>{t.dashboard.suspended}</span>
                  <span
                    className={`font-mono font-bold ${suspendedCount > 0 ? 'text-amber-600' : ''}`}
                  >
                    {suspendedCount}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span>{t.dashboard.lowStamina}</span>
                  <span
                    className={`font-mono font-bold ${lowStaminaCount > 0 ? 'text-amber-600' : ''}`}
                  >
                    {lowStaminaCount}
                  </span>
                </div>
              </div>
            </section>

            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                <ShieldAlert className="w-3.5 h-3.5" />
                {t.dashboard.topScorers}
              </div>
              {topScorers.length > 0 ? (
                <div className="space-y-1.5 text-xs">
                  {topScorers.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/80 last:border-b-0"
                    >
                      <span className="truncate font-medium max-w-[115px]">{p.name}</span>
                      <span className="font-mono font-bold tabular-nums">
                        {p.seasonStats.goals}G {p.seasonStats.assists}A
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-400 py-4 text-center">Belum ada gol.</p>
              )}
            </section>

            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                <Star className="w-3.5 h-3.5" />
                Rating Terbaik
              </div>
              {topRated.length > 0 ? (
                <div className="space-y-1.5 text-xs">
                  {topRated.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/80 last:border-b-0"
                    >
                      <span className="truncate font-medium max-w-[115px]">{p.name}</span>
                      <span className="font-mono font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                        {p.seasonStats.avgRating.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-400 py-4 text-center">Belum ada rating.</p>
              )}
            </section>
          </div>
        </div>

        {/* Right: Compact Clickable Mini Standings (4 above + user + 4 below) */}
        <section className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
              {t.dashboard.miniTable}
            </span>
            <button
              onClick={() => setActiveTab('competitions')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Lihat Semua →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                  <th className="py-2 pl-3 pr-1 text-left w-7">#</th>
                  <th className="py-2 px-1 text-left">{t.competitions.club}</th>
                  <th className="py-2 px-1.5 text-right">{t.competitions.played}</th>
                  <th className="py-2 px-1.5 text-right">{t.competitions.gd}</th>
                  <th className="py-2 pl-1.5 pr-3 text-right">{t.competitions.pts}</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const total = standings.length;
                  const userIdx = Math.max(0, standings.findIndex((r) => r.clubId === userClubId));
                  let start = Math.max(0, userIdx - 4);
                  let end = Math.min(total, userIdx + 5);
                  if (end - start < 9 && total > 0) {
                    if (start === 0) end = Math.min(total, 9);
                    else if (end === total) start = Math.max(0, total - 9);
                  }
                  return standings.slice(start, end).map((row, localIdx) => {
                    const rank = start + localIdx + 1;
                    const club = clubMap.get(row.clubId);
                    if (!club) return null;
                    const isUser = row.clubId === userClubId;
                    const rowZone = miniTableZoneSpec
                      ? getZoneForRank(rank, miniTableZoneSpec)
                      : undefined;
                    const zoneBorder = rowZone
                      ? rowZone.borderClass
                      : 'border-l-4 border-l-transparent';
                    return (
                      <tr
                        key={row.clubId}
                        onClick={() => setInspectClubId(club.id)}
                        className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${zoneBorder} ${
                          isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                        }`}
                      >
                        <td
                          title={rowZone?.label}
                          className="py-1.5 pl-2.5 pr-1 font-mono tabular-nums text-zinc-500"
                        >
                          {rank}
                        </td>
                        <td className="py-1.5 px-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <ClubBadge club={club} size="xs" />
                            <span className="truncate hover:underline">{club.name}</span>
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                          {row.played}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                          {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                        </td>
                        <td className="py-1.5 pl-1.5 pr-3 text-right font-mono font-bold tabular-nums">
                          {row.points}
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
