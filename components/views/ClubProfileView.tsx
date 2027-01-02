'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowLeft, Search, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import { FormationPitchCard, type PitchBadgeMode } from '@/components/FormationPitchCard';
import { computeStandings } from '@/lib/competition/competitionEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { FORMATIONS } from '@/lib/constants/formations';
import { getForeignPlayerLimit, isForeignPlayer } from '@/lib/engine/managementEngine';
import { buildPureBestLineupForClub } from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import { POSITIONS } from '@/lib/types/game';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';
import { POSITION_ZONE } from '@/lib/utils/positions';

const ClubMvAndWageCharts = dynamic(
  () => import('@/components/ClubProfileCharts').then((m) => m.ClubMvAndWageCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="h-72 border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-900/40 animate-pulse" />
        <div className="h-72 border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-900/40 animate-pulse" />
      </div>
    ),
  }
);

const ClubOvrTrendChart = dynamic(
  () => import('@/components/ClubProfileCharts').then((m) => m.ClubOvrTrendChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-72 border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-900/40 animate-pulse" />
    ),
  }
);

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

const ZONE_BADGE_CLASS: Record<'GK' | 'DEF' | 'MID' | 'ATK', string> = {
  GK: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300',
  DEF: 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300',
  MID: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300',
  ATK: 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-300',
};

interface ClubProfileViewProps {
  clubId?: string | null;
}

export function ClubProfileView({ clubId }: ClubProfileViewProps = {}) {
  const {
    language,
    currency,
    season,
    userClubId,
    leagues,
    clubs,
    players,
    fixtures,
    cupMatches,
    afcTournaments,
    uefaTournaments,
    transferNews,
    clubFinishHistory,
    clubTransferArchive,
    scoutReports,
    clubSpendBySeason,
    inspectedClubId,
    goBack,
    openPlayerProfile,
    openClubProfile,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      season: s.season,
      userClubId: s.userClubId,
      leagues: s.leagues,
      clubs: s.clubs,
      players: s.players,
      fixtures: s.fixtures,
      cupMatches: s.cupMatches,
      afcTournaments: s.afcTournaments,
      uefaTournaments: s.uefaTournaments,
      transferNews: s.transferNews,
      clubFinishHistory: s.clubFinishHistory,
      clubTransferArchive: s.clubTransferArchive,
      scoutReports: s.scoutReports,
      clubSpendBySeason: s.clubSpendBySeason,
      inspectedClubId: s.inspectedClubId,
      goBack: s.goBack,
      openPlayerProfile: s.openPlayerProfile,
      openClubProfile: s.openClubProfile,
    }))
  );

  const t = getT(language);
  const cp = t.clubProfile;
  const numLocale = language === 'en' ? 'en-US' : 'id-ID';

  const [tab, setTab] = useState<'overview' | 'xi' | 'squad' | 'matches' | 'transfers'>('overview');
  const [transferSeasonFilter, setTransferSeasonFilter] = useState<string>(season);
  const [xiMode, setXiMode] = useState<'formation' | 'list'>('formation');
  const [xiBadgeMode, setXiBadgeMode] = useState<PitchBadgeMode>('rating');
  const [squadSearch, setSquadSearch] = useState('');
  const [squadZone, setSquadZone] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK'>('ALL');
  const [matchesFilter, setMatchesFilter] = useState<'ALL' | 'PLAYED' | 'UPCOMING'>('ALL');
  const [squadSortBy, setSquadSortBy] = useState<
    'nationality' | 'name' | 'position' | 'age' | 'apps' | 'overall' | 'marketValue' | 'wage'
  >('overall');
  const [squadSortDir, setSquadSortDir] = useState<'asc' | 'desc'>('desc');

  const toggleSquadSort = (
    field: 'nationality' | 'name' | 'position' | 'age' | 'apps' | 'overall' | 'marketValue' | 'wage'
  ) => {
    if (squadSortBy === field) {
      setSquadSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSquadSortBy(field);
      setSquadSortDir(
        field === 'name' || field === 'position' || field === 'age' ? 'asc' : 'desc'
      );
    }
  };

  const activeClubId = clubId ?? inspectedClubId;
  const club = clubs.find((c) => c.id === activeClubId);
  const league = leagues.find((l) => l.id === club?.leagueId);
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const squad = useMemo(() => {
    if (!club) return [];
    const dir = squadSortDir === 'asc' ? 1 : -1;
    return players
      .filter((p) => p.clubId === club.id)
      .sort((a, b) => {
        if (squadSortBy === 'nationality') {
          const aFor = isForeignPlayer(a.nationality, club.leagueId) ? 1 : 0;
          const bFor = isForeignPlayer(b.nationality, club.leagueId) ? 1 : 0;
          if (aFor !== bFor) return (aFor - bFor) * dir;
          const natCmp = a.nationality.localeCompare(b.nationality);
          if (natCmp !== 0) return natCmp;
          return b.overall - a.overall;
        }
        if (squadSortBy === 'name') return a.name.localeCompare(b.name) * dir;
        if (squadSortBy === 'position') {
          return (POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position)) * dir;
        }
        if (squadSortBy === 'age') return (a.age - b.age) * dir || b.overall - a.overall;
        if (squadSortBy === 'apps') {
          return (
            (a.seasonStats.appearances - b.seasonStats.appearances) * dir || b.overall - a.overall
          );
        }
        if (squadSortBy === 'marketValue') return (a.marketValue - b.marketValue) * dir;
        if (squadSortBy === 'wage') return (a.wage - b.wage) * dir;
        return (a.overall - b.overall) * dir || b.potential - a.potential;
      });
  }, [club, players, squadSortBy, squadSortDir]);

  const filteredSquad = useMemo(() => {
    const q = squadSearch.trim().toLowerCase();
    return squad.filter((p) => {
      if (squadZone !== 'ALL' && POSITION_ZONE[p.position] !== squadZone) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.position.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [squad, squadZone, squadSearch]);

  const playersById = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);

  const standingInfo = useMemo(() => {
    if (!club || !league) return { rank: 0, row: undefined };
    const lgFixtures = fixtures.filter((f) => f.leagueId === league.id);
    const ids =
      league.format === 'REGIONAL_GROUPS_PLAYOFF' && club.groupId
        ? league.groups?.find((g) => g.id === club.groupId)?.clubIds ?? []
        : clubs.filter((c) => c.leagueId === league.id).map((c) => c.id);
    const tb = computeStandings(
      ids,
      league.format === 'REGIONAL_GROUPS_PLAYOFF' && club.groupId
        ? lgFixtures.filter((f) => f.groupId === club.groupId && f.stage === 'GROUP')
        : lgFixtures
    );
    const idx = tb.findIndex((r) => r.clubId === club.id);
    return { rank: idx >= 0 ? idx + 1 : 0, row: idx >= 0 ? tb[idx] : undefined };
  }, [club, league, clubs, fixtures]);

  // Unified matches across ALL competitions (League + Domestic Cup + AFC + UEFA)
  const clubMatches = useMemo(() => {
    if (!club) return [];
    const tr = getT(language).clubProfile;
    type UnifiedMatch = {
      id: string;
      matchday: number;
      compLabel: string;
      shortComp: string;
      compBadgeCls: string;
      homeClubId: string;
      awayClubId: string;
      played: boolean;
      homeGoals?: number;
      awayGoals?: number;
    };
    const list: UnifiedMatch[] = [];

    for (const f of fixtures) {
      if (f.homeClubId === club.id || f.awayClubId === club.id) {
        list.push({
          id: `lg-${f.id}`,
          matchday: f.matchday,
          compLabel: tr.compLeague,
          shortComp: tr.compLeague,
          compBadgeCls: 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300',
          homeClubId: f.homeClubId,
          awayClubId: f.awayClubId,
          played: f.played,
          homeGoals: f.homeGoals,
          awayGoals: f.awayGoals,
        });
      }
    }
    for (const cm of cupMatches) {
      if (cm.homeClubId === club.id || cm.awayClubId === club.id) {
        list.push({
          id: `cup-${cm.id}`,
          matchday: cm.matchdayTrigger,
          compLabel: `${tr.compCup} • ${cm.roundName}`,
          shortComp: tr.compCup,
          compBadgeCls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
          homeClubId: cm.homeClubId,
          awayClubId: cm.awayClubId,
          played: cm.played,
          homeGoals: cm.homeGoals,
          awayGoals: cm.awayGoals,
        });
      }
    }
    for (const tourn of afcTournaments) {
      for (const am of tourn.matches) {
        if (am.homeClubId === club.id || am.awayClubId === club.id) {
          list.push({
            id: `afc-${tourn.id}-${am.id}`,
            matchday: am.matchdayTrigger,
            compLabel: `${tourn.shortName} • ${am.roundName}`,
            shortComp: tourn.shortName,
            compBadgeCls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300',
            homeClubId: am.homeClubId,
            awayClubId: am.awayClubId,
            played: am.played,
            homeGoals: am.homeGoals,
            awayGoals: am.awayGoals,
          });
        }
      }
    }
    for (const tourn of uefaTournaments) {
      for (const um of tourn.matches) {
        if (um.homeClubId === club.id || um.awayClubId === club.id) {
          list.push({
            id: `uefa-${tourn.id}-${um.id}`,
            matchday: um.matchdayTrigger,
            compLabel: `${tourn.shortName} • ${um.roundName}`,
            shortComp: tourn.shortName,
            compBadgeCls: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300',
            homeClubId: um.homeClubId,
            awayClubId: um.awayClubId,
            played: um.played,
            homeGoals: um.homeGoals,
            awayGoals: um.awayGoals,
          });
        }
      }
    }

    return list.sort((a, b) => a.matchday - b.matchday);
  }, [club, fixtures, cupMatches, afcTournaments, uefaTournaments, language]);

  const filteredMatches = useMemo(() => {
    if (matchesFilter === 'PLAYED') return clubMatches.filter((m) => m.played);
    if (matchesFilter === 'UPCOMING') return clubMatches.filter((m) => !m.played);
    return clubMatches;
  }, [clubMatches, matchesFilter]);

  const recentForm = useMemo(() => {
    if (!club) return [];
    return clubMatches
      .filter((m) => m.played)
      .slice(-5)
      .map((m) => {
        const isHome = m.homeClubId === club.id;
        const gf = isHome ? m.homeGoals ?? 0 : m.awayGoals ?? 0;
        const ga = isHome ? m.awayGoals ?? 0 : m.homeGoals ?? 0;
        return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
      });
  }, [club, clubMatches]);

  const transferSeasons = useMemo(() => {
    if (!club) return [season];
    const set = new Set<string>([season]);
    const archived = clubTransferArchive[club.id];
    if (archived) {
      for (const sn of Object.keys(archived)) set.add(sn);
    }
    for (const tr of transferNews) {
      if (tr.toClubName === club.name || tr.fromClubName === club.name) {
        set.add(tr.season);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [club, clubTransferArchive, transferNews, season]);

  const activeTransferSeason = transferSeasons.includes(transferSeasonFilter)
    ? transferSeasonFilter
    : transferSeasons[0] ?? season;

  const clubTransfersForSeason = useMemo(() => {
    if (!club) return { incoming: [], outgoing: [], totalInFee: 0, totalOutFee: 0 };
    const archivedForSeason = clubTransferArchive[club.id]?.[activeTransferSeason] ?? [];
    const liveForSeason = transferNews.filter(
      (tr) =>
        tr.season === activeTransferSeason &&
        (tr.toClubName === club.name || tr.fromClubName === club.name)
    );
    const mergedMap = new Map<string, (typeof transferNews)[number]>();
    for (const tr of [...liveForSeason, ...archivedForSeason]) {
      if (!mergedMap.has(tr.id)) mergedMap.set(tr.id, tr);
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) => b.matchday - a.matchday);
    const incoming = merged.filter((tr) => tr.toClubName === club.name);
    const outgoing = merged.filter((tr) => tr.fromClubName === club.name);
    return {
      incoming,
      outgoing,
      totalInFee: incoming.reduce((s, item) => s + item.feeEur, 0),
      totalOutFee: outgoing.reduce((s, item) => s + item.feeEur, 0),
    };
  }, [club, clubTransferArchive, transferNews, activeTransferSeason]);

  const clubSpendCurrent = useMemo(() => {
    if (!club) {
      return {
        transferSpentEur: 0,
        transferReceivedEur: 0,
        facilitySpentEur: 0,
        wageSpentEur: 0,
      };
    }
    const tracked = clubSpendBySeason[club.id]?.[season];
    const seasonIn = transferNews
      .filter((item) => item.season === season && item.toClubName === club.name)
      .reduce((s, item) => s + item.feeEur, 0);
    const seasonOut = transferNews
      .filter((item) => item.season === season && item.fromClubName === club.name)
      .reduce((s, item) => s + item.feeEur, 0);
    return {
      transferSpentEur: Math.max(tracked?.transferSpentEur ?? 0, seasonIn),
      transferReceivedEur: Math.max(tracked?.transferReceivedEur ?? 0, seasonOut),
      facilitySpentEur: tracked?.facilitySpentEur ?? 0,
      wageSpentEur: tracked?.wageSpentEur ?? 0,
    };
  }, [club, clubSpendBySeason, transferNews, season]);

  const isOwnClub = club?.id === userClubId;

  const totalMV = useMemo(() => squad.reduce((s, p) => s + p.marketValue, 0), [squad]);
  const totalWage = useMemo(() => squad.reduce((s, p) => s + p.wage, 0), [squad]);
  const foreignCount = useMemo(
    () => (club ? squad.filter((p) => isForeignPlayer(p.nationality, club.leagueId)).length : 0),
    [club, squad]
  );
  const foreignLimit = club ? getForeignPlayerLimit(club.leagueId) : 0;

  const financeStatus = useMemo(() => {
    const tr = getT(language).clubProfile;
    if (!club) {
      return {
        label: tr.statusStable,
        cls: 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300',
      };
    }
    if (club.budget < 0) {
      return {
        label: tr.statusDeficit,
        cls: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
      };
    }
    if (club.budget >= Math.max(10_000_000, totalWage * 40)) {
      return {
        label: tr.statusRich,
        cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300',
      };
    }
    if (club.budget >= Math.max(1_000_000, totalWage * 16)) {
      return {
        label: tr.statusHealthy,
        cls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300',
      };
    }
    if (club.budget < Math.max(120_000, totalWage * 4)) {
      return {
        label: tr.statusTight,
        cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
      };
    }
    return {
      label: tr.statusStable,
      cls: 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300',
    };
  }, [club, totalWage, language]);

  const mvTrendData = useMemo(() => {
    if (!club) return [];
    const startYear = parseInt(season.split('/')[0], 10) || 2025;
    const factors = [0.78, 0.85, 0.91, 0.96, 1.0];
    return factors.map((f, idx) => {
      const y = startYear - (4 - idx);
      const valEur = Math.round((totalMV * f) / 10000) * 10000;
      return {
        season: `${String(y).slice(-2)}/${String(y + 1).slice(-2)}`,
        mvDisplay: Number(convertFromEur(valEur, currency).toFixed(0)),
      };
    });
  }, [club, season, totalMV, currency]);

  const zoneFinanceData = useMemo(() => {
    const zones = ['GK', 'DEF', 'MID', 'ATK'] as const;
    return zones.map((z) => {
      const zp = squad.filter((p) => POSITION_ZONE[p.position] === z);
      const wageEur = zp.reduce((s, p) => s + p.wage, 0);
      return {
        zone: z,
        wageDisplay: Number(convertFromEur(wageEur, currency).toFixed(0)),
      };
    });
  }, [squad, currency]);

  if (!club || !league) {
    return (
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-8 text-center space-y-3">
        <p className="text-xs text-[#475569] dark:text-zinc-400">{cp.notFound}</p>
        <button
          type="button"
          onClick={goBack}
          className={`px-4 py-2 bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A] text-xs font-bold cursor-pointer ${FOCUS_RING}`}
        >
          {cp.back}
        </button>
      </div>
    );
  }

  const country = getCountryByLeagueId(club.leagueId);
  const formDef = FORMATIONS[club.tactics.formation];
  const displayLineup = isOwnClub
    ? club.tactics.lineup
    : buildPureBestLineupForClub(club.tactics.formation, squad, club.leagueId).lineup;
  const xiOvr = Math.round(
    formDef.slots.reduce((s, slot) => {
      const p = playersById.get(displayLineup[slot.slotKey]);
      return s + (p ? p.overall : 50);
    }, 0) / 11
  );

  return (
    <div className="space-y-5">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={goBack}
          className={`px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{cp.back}</span>
        </button>
        <span className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
          {cp.headerLabel.replace('{season}', season)}
        </span>
      </div>

      {/* Hero Club Card */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        <div className="h-2 w-full" style={{ backgroundColor: club.primaryColor }} />
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <ClubBadge club={club} size="lg" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                <CompetitionLogo logoUrl={league.logoUrl} name={league.name} size="xs" />
                <CountryFlag code={country.fifaCode} size="xs" />
                <span>
                  {league.name} ({getCountryName(country.fifaCode, language)})
                </span>
                {standingInfo.rank > 0 && (
                  <span className="font-bold text-[#0F172A] dark:text-zinc-200">
                    • {cp.rankPrefix} #{standingInfo.rank}
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] dark:text-white truncate">
                {club.name}
              </h1>
              <div className="text-xs text-[#475569] dark:text-zinc-400">
                {club.city} • {club.stadiumName} (
                {(club.stadiumCapacity ?? 15000).toLocaleString(numLocale)})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-4 text-left sm:text-right w-full sm:w-auto">
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {cp.ovrXi}
              </div>
              <div className="text-lg font-mono font-black text-[#0F172A] dark:text-white tabular-nums">
                {xiOvr}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {cp.foreignPlayers}
              </div>
              <div className="text-lg font-mono font-black text-amber-700 dark:text-amber-400 tabular-nums">
                {foreignCount}
                {foreignLimit < 25 && (
                  <span className="text-xs font-normal text-[#475569] dark:text-zinc-400">
                    /{foreignLimit}
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {cp.totalMv}
              </div>
              <div className="text-base font-mono font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                {formatMoney(totalMV, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {cp.wagePerWk}
              </div>
              <div className="text-base font-mono font-black text-sky-700 dark:text-sky-400 tabular-nums">
                {formatMoney(totalWage, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {cp.reputation}
              </div>
              <div className="text-lg font-mono font-black text-[#0F172A] dark:text-white tabular-nums">
                {club.reputation}
              </div>
            </div>
          </div>
        </div>

        {/* Sub Tabs */}
        <div className="px-3 sm:px-5 border-t border-[#E2E8F0] dark:border-zinc-800 flex overflow-x-auto no-scrollbar gap-1">
          {(
            [
              ['overview', cp.tabOverview],
              ['xi', cp.tabXi.replace('{formation}', club.tactics.formation)],
              ['squad', cp.tabSquad.replace('{count}', String(squad.length))],
              ['matches', cp.tabMatches.replace('{count}', String(clubMatches.length))],
              ['transfers', cp.tabTransfers],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 sm:px-3.5 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${FOCUS_RING} ${
                tab === k
                  ? 'border-[#059669] text-[#0F172A] dark:text-white'
                  : 'border-transparent text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                {cp.financeTitle}
              </h2>
              <span
                className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase ${financeStatus.cls}`}
              >
                {financeStatus.label}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                  {cp.transferBudget}
                </div>
                <div
                  className={`text-base sm:text-lg font-mono font-black mt-1 tabular-nums ${
                    club.budget < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#059669] dark:text-emerald-400'
                  }`}
                >
                  {formatMoney(club.budget, currency)}
                </div>
                <div className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
                  {cp.activeClubFunds}
                </div>
              </div>
              <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                  {cp.weeklyWageBudget}
                </div>
                <div className="text-base sm:text-lg font-mono font-black text-[#0F172A] dark:text-white mt-1 tabular-nums">
                  {formatMoney(club.wageBudget, currency)}
                </div>
                <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5 tabular-nums">
                  {cp.wageUsed
                    .replace(
                      '{pct}',
                      String(club.wageBudget > 0 ? Math.round((totalWage / club.wageBudget) * 100) : 0)
                    )
                    .replace('{amount}', formatMoney(totalWage, currency))}
                </div>
              </div>
              <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                  {cp.squadValuation}
                </div>
                <div className="text-base sm:text-lg font-mono font-black text-[#0F172A] dark:text-white mt-1 tabular-nums">
                  {formatMoney(totalMV, currency)}
                </div>
                <div className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
                  {cp.registeredPlayers.replace('{count}', String(squad.length))}
                </div>
              </div>
              <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                  {cp.facilityLevels}
                </div>
                <div className="text-xs font-mono font-bold mt-1.5 space-y-0.5 text-[#0F172A] dark:text-white">
                  <div className="flex justify-between">
                    <span className="text-[#475569] dark:text-zinc-400 font-normal">{cp.stadium}</span>
                    <span>Lv.{club.facilities.stadium}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#475569] dark:text-zinc-400 font-normal">{cp.training}</span>
                    <span>Lv.{club.facilities.training}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#475569] dark:text-zinc-400 font-normal">{cp.academy}</span>
                    <span>Lv.{club.facilities.academy}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Season Spending Breakdown */}
            <div className="pt-3 border-t border-[#E2E8F0] dark:border-zinc-800 space-y-2">
              <div className="text-[10px] font-mono uppercase font-bold text-[#475569] dark:text-zinc-400">
                {cp.seasonSpendTitle.replace('{season}', season)}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs font-mono">
                <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                    {cp.transferSpend}
                  </div>
                  <div className="font-black text-red-600 dark:text-red-400 mt-0.5 tabular-nums">
                    -{formatMoney(clubSpendCurrent.transferSpentEur, currency)}
                  </div>
                </div>
                <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                    {cp.transferIncome}
                  </div>
                  <div className="font-black text-[#059669] dark:text-emerald-400 mt-0.5 tabular-nums">
                    +{formatMoney(clubSpendCurrent.transferReceivedEur, currency)}
                  </div>
                </div>
                <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                    {cp.facilityInvest}
                  </div>
                  <div className="font-black text-amber-700 dark:text-amber-400 mt-0.5 tabular-nums">
                    -{formatMoney(clubSpendCurrent.facilitySpentEur, currency)}
                  </div>
                </div>
                <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                    {cp.seasonWages}
                  </div>
                  <div className="font-black text-sky-700 dark:text-sky-400 mt-0.5 tabular-nums">
                    -{formatMoney(clubSpendCurrent.wageSpentEur, currency)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <ClubMvAndWageCharts
            mvTrendData={mvTrendData}
            zoneFinanceData={zoneFinanceData}
            currency={currency}
            language={language}
          />

          {/* Club OVR Trend Chart & Season Finish History */}
          {(() => {
            const historyList = clubFinishHistory[club.id] ?? [];
            const avgSquadOvrNow =
              squad.length > 0
                ? Number((squad.reduce((s, p) => s + p.overall, 0) / squad.length).toFixed(1))
                : xiOvr;
            const ovrChartData = [
              ...[...historyList].reverse().map((h) => ({
                season: h.season.replace(/^20(\d{2})\/20(\d{2})$/, '$1/$2'),
                xiOvr: h.avgXiOvr,
                squadOvr: h.avgSquadOvr,
              })),
              {
                season: `${season.replace(/^20(\d{2})\/20(\d{2})$/, '$1/$2')}*`,
                xiOvr,
                squadOvr: avgSquadOvrNow,
              },
            ];
            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <ClubOvrTrendChart
                  ovrChartData={ovrChartData}
                  clubName={club.name}
                  language={language}
                />

                <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
                  <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
                    {cp.finishHistoryTitle}
                  </h2>
                  {historyList.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#475569] dark:text-zinc-400 border border-dashed border-[#CBD5E1] dark:border-zinc-800">
                      {cp.noFinishHistory}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                            <th className="py-1.5 text-left">{cp.colSeason}</th>
                            <th className="py-1.5 text-left">{cp.colComp}</th>
                            <th className="py-1.5 text-right">{cp.colFinish}</th>
                            <th className="py-1.5 text-right">{cp.colPoints}</th>
                            <th className="py-1.5 text-right">{cp.ovrXi}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                          {historyList.map((h) => (
                            <tr key={`${h.season}-${h.leagueId}`}>
                              <td className="py-1.5 font-mono font-bold text-[#0F172A] dark:text-white">
                                {h.season}
                              </td>
                              <td className="py-1.5 text-[#475569] dark:text-zinc-300 truncate max-w-[140px]">
                                {h.leagueName}
                              </td>
                              <td className="py-1.5 text-right font-mono font-black tabular-nums">
                                <span
                                  className={
                                    h.rank === 1
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : h.rank <= 3
                                      ? 'text-[#059669] dark:text-emerald-400'
                                      : h.rank >= h.totalTeams - 2
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-[#0F172A] dark:text-white'
                                  }
                                >
                                  #{h.rank}
                                </span>
                                <span className="text-[10px] text-[#475569] dark:text-zinc-400">
                                  /{h.totalTeams}
                                </span>
                              </td>
                              <td className="py-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                                {h.points}
                              </td>
                              <td className="py-1.5 text-right font-mono font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                                {h.avgXiOvr}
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
          })()}
        </div>
      )}

      {/* TAB 2: STARTING XI */}
      {tab === 'xi' && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono uppercase text-[#475569] dark:text-zinc-400 font-bold">
              {cp.xiSummary
                .replace('{formation}', club.tactics.formation)
                .replace('{mentality}', club.tactics.mentality)
                .replace('{ovr}', String(xiOvr))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {xiMode === 'formation' && (
                <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700">
                  {(
                    [
                      { id: 'rating', label: cp.badgeSeasonStats },
                      { id: 'ovr', label: cp.badgeOvr },
                      { id: 'country', label: cp.badgeNation },
                      { id: 'age', label: cp.badgeAge },
                    ] as { id: PitchBadgeMode; label: string }[]
                  ).map((opt, idx) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setXiBadgeMode(opt.id)}
                      className={`px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${FOCUS_RING} ${
                        idx > 0 ? 'border-l border-[#CBD5E1] dark:border-zinc-700' : ''
                      } ${
                        xiBadgeMode === opt.id
                          ? 'bg-[#059669] text-white'
                          : 'text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700">
                <button
                  type="button"
                  onClick={() => setXiMode('formation')}
                  className={`px-3 py-1 text-xs font-bold cursor-pointer ${FOCUS_RING} ${
                    xiMode === 'formation'
                      ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                      : 'text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {cp.modeFormation}
                </button>
                <button
                  type="button"
                  onClick={() => setXiMode('list')}
                  className={`px-3 py-1 text-xs font-bold border-l border-[#CBD5E1] dark:border-zinc-700 cursor-pointer ${FOCUS_RING} ${
                    xiMode === 'list'
                      ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                      : 'text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {cp.modeList}
                </button>
              </div>
            </div>
          </div>

          {xiMode === 'formation' ? (
            <FormationPitchCard
              formation={club.tactics.formation}
              clubColor={club.primaryColor}
              headerIcon={<CompetitionLogo logoUrl={league.logoUrl} name={league.name} size="xs" />}
              headerTitle={
                xiBadgeMode === 'rating'
                  ? cp.pitchTitleStats
                  : xiBadgeMode === 'ovr'
                  ? cp.pitchTitleOvr
                  : xiBadgeMode === 'country'
                  ? cp.pitchTitleNation
                  : cp.pitchTitleAge
              }
              headerRight={(isOwnClub ? cp.pitchActiveXi : cp.pitchBestXi).replace(
                '{formation}',
                club.tactics.formation
              )}
              showGoalAssistPills={xiBadgeMode === 'rating'}
              interactive
              onClickSlot={(_slotKey, _pos, p) => {
                if (p) openPlayerProfile(p.id);
              }}
              getSlotInfo={(slotKey) => {
                const p = playersById.get(displayLineup[slotKey]);
                if (!p) {
                  return { badgeText: '—', badgeTone: 'neutral' };
                }
                if (xiBadgeMode === 'country') {
                  return {
                    player: p,
                    badgeText: p.nationality,
                    badgeContent: (
                      <>
                        <CountryFlag code={p.nationality} size="xs" />
                        <span className="text-[9px] font-mono">{p.nationality}</span>
                      </>
                    ),
                    badgeTone: 'dark',
                  };
                }
                if (xiBadgeMode === 'age') {
                  return {
                    player: p,
                    badgeText: `${p.age}${cp.ageShort}`,
                    badgeTone:
                      p.age <= 22 ? 'green' : p.age <= 28 ? 'sky' : p.age <= 32 ? 'orange' : 'red',
                  };
                }
                const hasRating =
                  xiBadgeMode === 'rating' &&
                  p.seasonStats.appearances > 0 &&
                  p.seasonStats.avgRating > 0;
                if (hasRating) {
                  const rtg = p.seasonStats.avgRating;
                  return {
                    player: p,
                    badgeText:
                      language === 'en' ? rtg.toFixed(2) : rtg.toFixed(2).replace('.', ','),
                    badgeTone: rtg >= 7.0 ? 'green' : rtg >= 6.45 ? 'orange' : 'red',
                    goals: p.seasonStats.goals,
                    assists: p.seasonStats.assists,
                  };
                }
                return {
                  player: p,
                  badgeText: String(p.overall),
                  badgeTone: p.overall >= 75 ? 'green' : p.overall >= 67 ? 'sky' : 'orange',
                  goals: p.seasonStats.goals,
                  assists: p.seasonStats.assists,
                };
              }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {formDef.slots.map((slot) => {
                const p = playersById.get(displayLineup[slot.slotKey]);
                if (!p) return null;
                return (
                  <button
                    key={slot.slotKey}
                    type="button"
                    onClick={() => openPlayerProfile(p.id)}
                    className={`p-3 border border-[#E2E8F0] dark:border-zinc-800 hover:border-[#059669] bg-white dark:bg-[#13161B] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${FOCUS_RING}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 shrink-0 ${ZONE_BADGE_CLASS[POSITION_ZONE[slot.position]]}`}
                        >
                          {slot.position}
                        </span>
                        <CountryFlag code={p.nationality} size="xs" />
                        <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                          {p.name}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-1 tabular-nums">
                        {p.age}
                        {cp.ageShort} • MV {formatMoney(p.marketValue, currency)}
                      </div>
                    </div>
                    <span className="text-base font-mono font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                      {p.overall}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: FULL SQUAD */}
      {tab === 'squad' && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
          {/* Search + Zone Filter Bar */}
          <div className="p-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={squadSearch}
                onChange={(e) => setSquadSearch(e.target.value)}
                placeholder={cp.searchSquadPlaceholder}
                className={`w-full pl-8 pr-7 py-1.5 bg-white dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 text-xs text-[#0F172A] dark:text-white placeholder:text-[#64748B] ${FOCUS_RING}`}
              />
              {squadSearch && (
                <button
                  type="button"
                  onClick={() => setSquadSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {(['ALL', 'GK', 'DEF', 'MID', 'ATK'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setSquadZone(z)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                    squadZone === z
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#059669] dark:border-[#059669]'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                  }`}
                >
                  {z === 'ALL' ? cp.matchesAll : z}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Sort Bar + Sharp Editorial List */}
          <div className="md:hidden">
            <div className="p-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 shrink-0 font-semibold">
                {cp.sortLabel}
              </span>
              <select
                value={squadSortBy}
                onChange={(e) => {
                  const f = e.target.value as typeof squadSortBy;
                  setSquadSortBy(f);
                  setSquadSortDir(f === 'name' || f === 'position' || f === 'age' ? 'asc' : 'desc');
                }}
                className={`flex-1 min-w-0 px-2.5 py-1.5 text-xs font-bold bg-[#F8FAFC] dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-white ${FOCUS_RING}`}
              >
                <option value="overall">OVR</option>
                <option value="marketValue">{cp.colMv}</option>
                <option value="age">{cp.colAge}</option>
                <option value="wage">{cp.colWage}</option>
                <option value="apps">{cp.colApps}</option>
                <option value="position">{cp.colPos}</option>
                <option value="nationality">{cp.colNat}</option>
                <option value="name">{cp.colPlayer}</option>
              </select>
              <button
                type="button"
                onClick={() => setSquadSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                className={`px-2.5 py-1.5 border border-[#E2E8F0] dark:border-zinc-700 bg-[#F8FAFC] dark:bg-[#0B0D10] text-xs font-mono font-bold shrink-0 cursor-pointer ${FOCUS_RING}`}
              >
                {squadSortDir === 'desc' ? '↓' : '↑'}
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {filteredSquad.map((p) => {
                const statPill =
                  squadSortBy === 'age'
                    ? { label: cp.colAge, value: `${p.age}${cp.ageShort}` }
                    : squadSortBy === 'wage'
                    ? { label: cp.colWage, value: formatMoney(p.wage, currency) }
                    : squadSortBy === 'apps'
                    ? { label: cp.colApps, value: String(p.seasonStats.appearances) }
                    : { label: 'MV', value: formatMoney(p.marketValue, currency) };
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => openPlayerProfile(p.id)}
                    className="w-full p-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-10 h-10 bg-[#0F172A] dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                        <span className="text-sm font-mono font-black leading-none tabular-nums">
                          {p.overall}
                        </span>
                        <span className="text-[8px] font-mono uppercase text-slate-300 mt-0.5">
                          {p.position}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <CountryFlag code={p.nationality} size="xs" />
                          <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                            {p.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                          <span>
                            {p.age}
                            {cp.ageShort}
                          </span>
                          <span>
                            {p.seasonStats.appearances} {cp.appsShort}
                          </span>
                          {isOwnClub ? (
                            <span className="text-[#059669] dark:text-emerald-400 font-bold">
                              POT {p.potential}
                            </span>
                          ) : scoutReports[p.id] ? (
                            <span className="text-[#059669] dark:text-emerald-400 font-bold">
                              POT {scoutReports[p.id].estimatedPotMin}–
                              {scoutReports[p.id].estimatedPotMax}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="px-2 py-1 bg-[#F8FAFC] dark:bg-zinc-800/90 border border-[#E2E8F0] dark:border-zinc-700 text-right shrink-0">
                      <div className="text-[8px] font-mono uppercase text-[#475569] dark:text-zinc-400 leading-none">
                        {statPill.label}
                      </div>
                      <div className="text-[11px] font-mono font-black tabular-nums text-[#0F172A] dark:text-white leading-tight mt-0.5">
                        {statPill.value}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 select-none">
                  <th
                    onClick={() => toggleSquadSort('nationality')}
                    className="py-2.5 pl-4 pr-1 text-left w-14 cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {cp.colNat}{' '}
                    {squadSortBy === 'nationality' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    onClick={() => toggleSquadSort('name')}
                    className="py-2.5 px-1.5 text-left cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {cp.colPlayer}{' '}
                    {squadSortBy === 'name' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    onClick={() => toggleSquadSort('position')}
                    className="py-2.5 px-1.5 text-left cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {cp.colPos}{' '}
                    {squadSortBy === 'position' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    onClick={() => toggleSquadSort('age')}
                    className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {cp.colAge} {squadSortBy === 'age' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    onClick={() => toggleSquadSort('apps')}
                    className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {cp.colApps}{' '}
                    {squadSortBy === 'apps' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    onClick={() => toggleSquadSort('overall')}
                    className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {isOwnClub ? 'OVR / POT' : 'OVR'}{' '}
                    {squadSortBy === 'overall' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    onClick={() => toggleSquadSort('marketValue')}
                    className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {cp.colMv}{' '}
                    {squadSortBy === 'marketValue' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                  <th
                    onClick={() => toggleSquadSort('wage')}
                    className="py-2.5 pl-1.5 pr-4 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {cp.colWage}{' '}
                    {squadSortBy === 'wage' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredSquad.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => openPlayerProfile(p.id)}
                    className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                  >
                    <td className="py-2 pl-4 pr-1">
                      <CountryFlag code={p.nationality} size="xs" />
                    </td>
                    <td className="py-2 px-1.5 font-bold text-[#0F172A] dark:text-white hover:underline">
                      {p.name}
                    </td>
                    <td className="py-2 px-1.5">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold ${ZONE_BADGE_CLASS[POSITION_ZONE[p.position]]}`}
                      >
                        {p.position}
                      </span>
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {p.age}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {p.seasonStats.appearances}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                      {p.overall}{' '}
                      {isOwnClub ? (
                        <span className="text-[#475569] dark:text-zinc-400 font-normal">
                          / {p.potential}
                        </span>
                      ) : scoutReports[p.id] ? (
                        <span className="text-[#059669] dark:text-emerald-400 font-normal text-[10px]">
                          (Pot {scoutReports[p.id].estimatedPotMin}–
                          {scoutReports[p.id].estimatedPotMax})
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                      {formatMoney(p.marketValue, currency)}
                    </td>
                    <td className="py-2 pl-1.5 pr-4 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-400">
                      {formatMoney(p.wage, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: MATCHES (ALL COMPETITIONS: LEAGUE + CUP + AFC + UEFA) */}
      {tab === 'matches' && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
          <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(
                [
                  ['ALL', cp.matchesAll],
                  ['PLAYED', cp.matchesPlayed],
                  ['UPCOMING', cp.matchesUpcoming],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMatchesFilter(key)}
                  className={`px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                    matchesFilter === key
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#059669] dark:border-[#059669]'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {recentForm.length > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                <span>{cp.recentForm}:</span>
                <div className="flex items-center gap-1">
                  {recentForm.map((res, i) => (
                    <span
                      key={i}
                      className={`w-5 h-5 inline-flex items-center justify-center text-[10px] font-black text-white ${
                        res === 'W'
                          ? 'bg-[#059669]'
                          : res === 'L'
                          ? 'bg-red-600'
                          : 'bg-slate-500'
                      }`}
                    >
                      {res}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
            {filteredMatches.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#475569] dark:text-zinc-400">
                {cp.noMatches.replace('{season}', season)}
              </div>
            ) : (
              filteredMatches.map((f) => {
                const isHome = f.homeClubId === club.id;
                const opp = clubMap.get(isHome ? f.awayClubId : f.homeClubId);
                if (!opp) return null;
                return (
                  <div
                    key={f.id}
                    className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <span className="font-mono text-[#475569] dark:text-zinc-400 w-8 sm:w-10 text-[11px] tabular-nums">
                        {t.nav.matchdayShortPrefix}
                        {f.matchday}
                      </span>
                      <span
                        title={f.compLabel}
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 ${f.compBadgeCls}`}
                      >
                        <span className="sm:hidden">{f.shortComp}</span>
                        <span className="hidden sm:inline truncate max-w-[140px]">
                          {f.compLabel}
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openClubProfile(opp.id)}
                      className={`flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 cursor-pointer hover:underline text-[#0F172A] dark:text-zinc-100 ${FOCUS_RING}`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-mono font-bold px-1.5 py-0.5 shrink-0 ${
                          isHome
                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {isHome ? cp.homeShort : cp.awayShort}
                      </span>
                      <ClubBadge club={opp} size="xs" />
                      <span className="font-semibold truncate">{opp.name}</span>
                    </button>
                    {f.played ? (
                      (() => {
                        const gf = isHome ? f.homeGoals ?? 0 : f.awayGoals ?? 0;
                        const ga = isHome ? f.awayGoals ?? 0 : f.homeGoals ?? 0;
                        const badgeCls =
                          gf > ga
                            ? 'bg-[#059669] text-white'
                            : gf < ga
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-500 text-white';
                        return (
                          <span
                            className={`px-2 py-0.5 font-mono font-black text-[11px] min-w-[48px] sm:min-w-[52px] text-center shrink-0 tabular-nums ${badgeCls}`}
                          >
                            {f.homeGoals}–{f.awayGoals}
                          </span>
                        );
                      })()
                    ) : (
                      <span className="font-mono text-[#475569] dark:text-zinc-400 text-[11px] min-w-[32px] sm:min-w-[52px] text-right sm:text-center shrink-0">
                        vs
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* TAB 5: TRANSFER HISTORY PER SEASON */}
      {tab === 'transfers' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                {cp.transfersTitle
                  .replace('{club}', club.name)
                  .replace('{season}', activeTransferSeason)}
              </h2>
              <p className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-0.5 tabular-nums">
                {cp.transfersSummary
                  .replace('{inCount}', String(clubTransfersForSeason.incoming.length))
                  .replace('{inFee}', formatMoney(clubTransfersForSeason.totalInFee, currency))
                  .replace('{outCount}', String(clubTransfersForSeason.outgoing.length))
                  .replace('{outFee}', formatMoney(clubTransfersForSeason.totalOutFee, currency))}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
                {cp.seasonLabel}
              </span>
              <select
                value={activeTransferSeason}
                onChange={(e) => setTransferSeasonFilter(e.target.value)}
                className={`px-2.5 py-1.5 text-xs font-mono font-bold bg-white dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white ${FOCUS_RING}`}
              >
                {transferSeasons.map((sn) => (
                  <option key={sn} value={sn}>
                    {sn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Arrivals */}
            <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-[#059669] dark:text-emerald-400">
                  {cp.transfersIn.replace('{count}', String(clubTransfersForSeason.incoming.length))}
                </span>
                <span className="text-xs font-mono font-bold text-red-600 dark:text-red-400 tabular-nums">
                  -{formatMoney(clubTransfersForSeason.totalInFee, currency)}
                </span>
              </div>
              {clubTransfersForSeason.incoming.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#475569] dark:text-zinc-400">
                  {cp.noTransfersIn.replace('{season}', activeTransferSeason)}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {clubTransfersForSeason.incoming.map((tr) => {
                    const mp =
                      players.find(
                        (p) =>
                          p.name === tr.playerName &&
                          p.position === tr.position &&
                          p.clubId === club.id
                      ) ?? players.find((p) => p.name === tr.playerName);
                    return (
                      <div
                        key={tr.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] dark:text-white truncate">
                            {mp ? (
                              <button
                                type="button"
                                onClick={() => openPlayerProfile(mp.id)}
                                className={`hover:underline cursor-pointer text-left ${FOCUS_RING}`}
                              >
                                {tr.playerName}
                              </button>
                            ) : (
                              tr.playerName
                            )}{' '}
                            <span className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                              ({tr.position})
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                            {cp.fromClub.replace('{club}', tr.fromClubName)} •{' '}
                            {tr.matchday === 0
                              ? cp.preSeason
                              : `${t.common.matchday} ${tr.matchday}`}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-red-600 dark:text-red-400 shrink-0 tabular-nums">
                          {tr.feeEur > 0 ? `-${formatMoney(tr.feeEur, currency)}` : cp.freeFee}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Departures */}
            <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-amber-700 dark:text-amber-400">
                  {cp.transfersOut.replace('{count}', String(clubTransfersForSeason.outgoing.length))}
                </span>
                <span className="text-xs font-mono font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                  +{formatMoney(clubTransfersForSeason.totalOutFee, currency)}
                </span>
              </div>
              {clubTransfersForSeason.outgoing.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#475569] dark:text-zinc-400">
                  {cp.noTransfersOut.replace('{season}', activeTransferSeason)}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {clubTransfersForSeason.outgoing.map((tr) => {
                    const mp =
                      players.find(
                        (p) => p.name === tr.playerName && p.position === tr.position
                      ) ?? players.find((p) => p.name === tr.playerName);
                    return (
                      <div
                        key={tr.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] dark:text-white truncate">
                            {mp ? (
                              <button
                                type="button"
                                onClick={() => openPlayerProfile(mp.id)}
                                className={`hover:underline cursor-pointer text-left ${FOCUS_RING}`}
                              >
                                {tr.playerName}
                              </button>
                            ) : (
                              tr.playerName
                            )}{' '}
                            <span className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                              ({tr.position})
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                            {cp.toClub.replace('{club}', tr.toClubName)} •{' '}
                            {tr.matchday === 0
                              ? cp.preSeason
                              : `${t.common.matchday} ${tr.matchday}`}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-[#059669] dark:text-emerald-400 shrink-0 tabular-nums">
                          {tr.feeEur > 0 ? `+${formatMoney(tr.feeEur, currency)}` : cp.freeFee}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
