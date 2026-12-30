'use client';

import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import { FormationPitchCard, type PitchBadgeMode } from '@/components/FormationPitchCard';
import { computeStandings } from '@/lib/competition/competitionEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { FORMATIONS } from '@/lib/constants/formations';
import { getForeignPlayerLimit, isForeignPlayer } from '@/lib/engine/managementEngine';
import { buildPureBestLineupForClub } from '@/lib/engine/matchEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import { POSITIONS } from '@/lib/types/game';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';
import { POSITION_ZONE } from '@/lib/utils/positions';

interface ClubProfileViewProps {
  clubId?: string | null;
}

export function ClubProfileView({ clubId }: ClubProfileViewProps = {}) {
  const {
    currency,
    season,
    userClubId,
    leagues,
    clubs,
    players,
    fixtures,
    cupMatches,
    afcTournaments,
    transferNews,
    clubFinishHistory,
    clubTransferArchive,
    scoutReports,
    clubSpendBySeason,
    inspectedClubId,
    goBack,
    openPlayerProfile,
    openClubProfile,
  } = useGameStore();

  const [tab, setTab] = useState<'overview' | 'xi' | 'squad' | 'matches' | 'transfers'>('overview');
  const [transferSeasonFilter, setTransferSeasonFilter] = useState<string>(season);
  const [xiMode, setXiMode] = useState<'formation' | 'list'>('formation');
  const [xiBadgeMode, setXiBadgeMode] = useState<PitchBadgeMode>('rating');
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
          return (a.seasonStats.appearances - b.seasonStats.appearances) * dir || b.overall - a.overall;
        }
        if (squadSortBy === 'marketValue') return (a.marketValue - b.marketValue) * dir;
        if (squadSortBy === 'wage') return (a.wage - b.wage) * dir;
        return (a.overall - b.overall) * dir || b.potential - a.potential;
      });
  }, [club, players, squadSortBy, squadSortDir]);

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

  const clubMatches = useMemo(() => {
    if (!club) return [];
    type UnifiedMatch = {
      id: string;
      matchday: number;
      compLabel: string;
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
          compLabel: 'Liga',
          compBadgeCls: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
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
          compLabel: `Piala • ${cm.roundName}`,
          compBadgeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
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
            compBadgeCls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
            homeClubId: am.homeClubId,
            awayClubId: am.awayClubId,
            played: am.played,
            homeGoals: am.homeGoals,
            awayGoals: am.awayGoals,
          });
        }
      }
    }

    return list.sort((a, b) => a.matchday - b.matchday);
  }, [club, fixtures, cupMatches, afcTournaments]);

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
      totalInFee: incoming.reduce((s, t) => s + t.feeEur, 0),
      totalOutFee: outgoing.reduce((s, t) => s + t.feeEur, 0),
    };
  }, [club, clubTransferArchive, transferNews, activeTransferSeason]);

  const clubSpendCurrent = useMemo(() => {
    if (!club) return { transferSpentEur: 0, transferReceivedEur: 0, facilitySpentEur: 0, wageSpentEur: 0 };
    const tracked = clubSpendBySeason[club.id]?.[season];
    const seasonIn = transferNews
      .filter((t) => t.season === season && t.toClubName === club.name)
      .reduce((s, t) => s + t.feeEur, 0);
    const seasonOut = transferNews
      .filter((t) => t.season === season && t.fromClubName === club.name)
      .reduce((s, t) => s + t.feeEur, 0);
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
    if (!club) return { label: 'Stabil', cls: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' };
    if (club.budget < 0) {
      return {
        label: 'Defisit / Krisis',
        cls: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
      };
    }
    if (club.budget >= Math.max(10_000_000, totalWage * 40)) {
      return {
        label: 'Sangat Kaya',
        cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
      };
    }
    if (club.budget >= Math.max(1_000_000, totalWage * 16)) {
      return {
        label: 'Keuangan Sehat',
        cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
      };
    }
    if (club.budget < Math.max(120_000, totalWage * 4)) {
      return {
        label: 'Ketat',
        cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
      };
    }
    return {
      label: 'Stabil',
      cls: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    };
  }, [club, totalWage]);

  // 5-season squad MV trend chart (synthesizes realistic 4 prior seasons + current live value)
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

  // Zone MV & Wage distribution chart
  const zoneFinanceData = useMemo(() => {
    const zones = ['GK', 'DEF', 'MID', 'ATK'] as const;
    return zones.map((z) => {
      const zp = squad.filter((p) => POSITION_ZONE[p.position] === z);
      const mvEur = zp.reduce((s, p) => s + p.marketValue, 0);
      const wageEur = zp.reduce((s, p) => s + p.wage, 0);
      return {
        zone: z,
        mvDisplay: Number(convertFromEur(mvEur, currency).toFixed(0)),
        wageDisplay: Number(convertFromEur(wageEur, currency).toFixed(0)),
      };
    });
  }, [squad, currency]);

  if (!club || !league) {
    return (
      <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-3">
        <p className="text-xs text-zinc-500">Klub tidak ditemukan.</p>
        <button
          onClick={goBack}
          className="px-4 py-2 bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-bold cursor-pointer"
        >
          Kembali
        </button>
      </div>
    );
  }

  const country = getCountryByLeagueId(club.leagueId);
  const formDef = FORMATIONS[club.tactics.formation];
  // For opponent AI clubs, always compute & display their pure Best Starting XI (ignoring temporary fatigue)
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
          onClick={goBack}
          className="px-3 py-1.5 text-xs font-bold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#13161B] hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali
        </button>
        <span className="text-[11px] font-mono uppercase text-zinc-500">
          Profil Klub • Musim {season}
        </span>
      </div>

      {/* Hero Club Card */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="h-2 w-full" style={{ backgroundColor: club.primaryColor }} />
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <ClubBadge club={club} size="lg" />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-500">
                <CompetitionLogo logoUrl={league.logoUrl} name={league.name} size="xs" />
                <CountryFlag code={country.fifaCode} size="xs" />
                <span>{league.name}</span>
                {standingInfo.rank > 0 && <span>• Peringkat #{standingInfo.rank}</span>}
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                {club.name}
              </h1>
              <div className="text-xs text-zinc-500">
                {club.city} • {club.stadiumName} ({(club.stadiumCapacity ?? 15000).toLocaleString('id-ID')})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-4 text-left sm:text-right w-full sm:w-auto">
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">OVR XI</div>
              <div className="text-lg font-mono font-black">{xiOvr}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">Pemain Asing</div>
              <div className="text-lg font-mono font-black text-amber-600 dark:text-amber-400">
                {foreignCount}
                <span className="text-xs font-normal text-zinc-400">/{foreignLimit}</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">Total MV</div>
              <div className="text-base font-mono font-black text-emerald-600">
                {formatMoney(totalMV, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">Gaji / Mgg</div>
              <div className="text-base font-mono font-black text-sky-600">
                {formatMoney(totalWage, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">Reputasi</div>
              <div className="text-lg font-mono font-black">{club.reputation}</div>
            </div>
          </div>
        </div>

        {/* Sub Tabs — Single-row horizontal scroll on mobile (FM Mobile style) */}
        <div className="px-3 sm:px-5 border-t border-zinc-200 dark:border-zinc-800 flex overflow-x-auto no-scrollbar gap-1">
          {(
            [
              ['overview', 'Ringkasan'],
              ['xi', `XI (${club.tactics.formation})`],
              ['squad', `Skuad (${squad.length})`],
              ['matches', `Jadwal (${clubMatches.length})`],
              ['transfers', 'Transfer'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-3 sm:px-3.5 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                tab === k
                  ? 'border-zinc-950 dark:border-emerald-400 text-zinc-950 dark:text-white'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: OVERVIEW + FINANCE + MV & WAGE CHARTS */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Club Financial Condition & Facilities */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Kondisi Keuangan &amp; Fasilitas Klub
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Ringkasan kas transfer, anggaran gaji mingguan, dan level infrastruktur {club.name}
                </p>
              </div>
              <span className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase ${financeStatus.cls}`}>
                {financeStatus.label}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Kas / Budget Transfer</div>
                <div
                  className={`text-base sm:text-lg font-mono font-black mt-1 ${
                    club.budget < 0 ? 'text-red-600' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatMoney(club.budget, currency)}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">Dana aktif klub</div>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Anggaran Gaji / Mgg</div>
                <div className="text-base sm:text-lg font-mono font-black mt-1">
                  {formatMoney(club.wageBudget, currency)}
                </div>
                <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                  Terpakai {club.wageBudget > 0 ? Math.round((totalWage / club.wageBudget) * 100) : 0}% ({formatMoney(totalWage, currency)})
                </div>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Valuasi Skuad</div>
                <div className="text-base sm:text-lg font-mono font-black mt-1">
                  {formatMoney(totalMV, currency)}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">{squad.length} pemain terdaftar</div>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Level Fasilitas</div>
                <div className="text-xs font-mono font-bold mt-1.5 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Stadion</span>
                    <span>Lv.{club.facilities.stadium}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Training</span>
                    <span>Lv.{club.facilities.training}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Akademi</span>
                    <span>Lv.{club.facilities.academy}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Season Spending Breakdown */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-[10px] font-mono uppercase font-bold text-zinc-500">
                Rincian Belanja &amp; Pengeluaran Musim {season}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs font-mono">
                <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-zinc-500 uppercase">Belanja Transfer</div>
                  <div className="font-black text-red-600 dark:text-red-400 mt-0.5">
                    -{formatMoney(clubSpendCurrent.transferSpentEur, currency)}
                  </div>
                </div>
                <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-zinc-500 uppercase">Pemasukan Jual Pemain</div>
                  <div className="font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    +{formatMoney(clubSpendCurrent.transferReceivedEur, currency)}
                  </div>
                </div>
                <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-zinc-500 uppercase">Investasi Fasilitas</div>
                  <div className="font-black text-amber-600 dark:text-amber-400 mt-0.5">
                    -{formatMoney(clubSpendCurrent.facilitySpentEur, currency)}
                  </div>
                </div>
                <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 p-2.5">
                  <div className="text-[10px] text-zinc-500 uppercase">Akumulasi Gaji Musim</div>
                  <div className="font-black text-sky-600 dark:text-sky-400 mt-0.5">
                    -{formatMoney(clubSpendCurrent.wageSpentEur, currency)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                Tren Total Market Value Skuad
              </h2>
              <p className="text-[11px] text-zinc-400">Valuasi skuad 5 musim terakhir ({currency})</p>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={mvTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="clubMvGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
                  <XAxis dataKey="season" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    width={64}
                    tickFormatter={(v) =>
                      formatMoney(Number(v) / (convertFromEur(1, currency) || 1), currency)
                    }
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatMoney(
                        Number(value ?? 0) / (convertFromEur(1, currency) || 1),
                        currency
                      ),
                      'Total MV',
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: 0,
                      borderColor: '#3f3f46',
                      backgroundColor: '#111418',
                      color: '#f4f4f5',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="mvDisplay"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fill="url(#clubMvGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                Alokasi Gaji Mingguan per Lini
              </h2>
              <p className="text-[11px] text-zinc-400">Pengeluaran gaji mingguan GK / DEF / MID / ATK ({currency})</p>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={zoneFinanceData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
                  <XAxis dataKey="zone" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    width={64}
                    tickFormatter={(v) =>
                      formatMoney(Number(v) / (convertFromEur(1, currency) || 1), currency)
                    }
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatMoney(
                        Number(value ?? 0) / (convertFromEur(1, currency) || 1),
                        currency
                      ),
                      'Gaji/Minggu',
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: 0,
                      borderColor: '#3f3f46',
                      backgroundColor: '#111418',
                      color: '#f4f4f5',
                    }}
                  />
                  <Bar dataKey="wageDisplay" fill="#0284c7" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          </div>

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
                <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div>
                    <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                      Grafik Perkembangan OVR Tim
                    </h2>
                    <p className="text-[11px] text-zinc-400">
                      Tren rata-rata OVR Starting XI &amp; Skuad {club.name} lintas musim
                    </p>
                  </div>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={ovrChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="clubXiOvrGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="clubSqOvrGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
                        <XAxis dataKey="season" tick={{ fontSize: 11 }} />
                        <YAxis domain={['dataMin - 4', 'dataMax + 3']} tick={{ fontSize: 10 }} width={36} />
                        <Tooltip
                          contentStyle={{
                            fontSize: '12px',
                            borderRadius: 0,
                            borderColor: '#3f3f46',
                            backgroundColor: '#111418',
                            color: '#f4f4f5',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="xiOvr"
                          name="OVR Starting XI"
                          stroke="#10b981"
                          strokeWidth={2.5}
                          fill="url(#clubXiOvrGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="squadOvr"
                          name="OVR Rata-rata Skuad"
                          stroke="#6366f1"
                          strokeWidth={2}
                          fill="url(#clubSqOvrGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div>
                    <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                      Riwayat Finish Liga Klub
                    </h2>
                    <p className="text-[11px] text-zinc-400">
                      Rekam jejak posisi akhir &amp; poin {club.name} di liga per musim
                    </p>
                  </div>
                  {historyList.length === 0 ? (
                    <div className="p-6 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800">
                      Belum ada riwayat akhir musim tercatat. Peringkat finish akan terekam otomatis setiap akhir musim.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                            <th className="py-1.5 text-left">Musim</th>
                            <th className="py-1.5 text-left">Kompetisi</th>
                            <th className="py-1.5 text-right">Finish</th>
                            <th className="py-1.5 text-right">Poin</th>
                            <th className="py-1.5 text-right">OVR XI</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                          {historyList.map((h) => (
                            <tr key={`${h.season}-${h.leagueId}`}>
                              <td className="py-1.5 font-mono font-bold">{h.season}</td>
                              <td className="py-1.5 text-zinc-600 dark:text-zinc-300 truncate max-w-[140px]">
                                {h.leagueName}
                              </td>
                              <td className="py-1.5 text-right font-mono font-black">
                                <span
                                  className={
                                    h.rank === 1
                                      ? 'text-amber-500'
                                      : h.rank <= 3
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : h.rank >= h.totalTeams - 2
                                      ? 'text-red-500'
                                      : ''
                                  }
                                >
                                  #{h.rank}
                                </span>
                                <span className="text-[10px] text-zinc-400">/{h.totalTeams}</span>
                              </td>
                              <td className="py-1.5 text-right font-mono">{h.points}</td>
                              <td className="py-1.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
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

      {/* TAB 2: STARTING XI (Compact FotMob-Style Formation Pitch + List Toggle) */}
      {tab === 'xi' && (
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono uppercase text-zinc-500 font-bold">
              Formasi {club.tactics.formation} • Mentalitas {club.tactics.mentality} • OVR XI {xiOvr}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {xiMode === 'formation' && (
                <div className="inline-flex border border-zinc-200 dark:border-zinc-700">
                  {(
                    [
                      { id: 'rating', label: 'Statistik Musim' },
                      { id: 'ovr', label: 'OVR' },
                      { id: 'country', label: 'Negara' },
                      { id: 'age', label: 'Umur' },
                    ] as { id: PitchBadgeMode; label: string }[]
                  ).map((opt, idx) => (
                    <button
                      key={opt.id}
                      onClick={() => setXiBadgeMode(opt.id)}
                      className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        idx > 0 ? 'border-l border-zinc-200 dark:border-zinc-700' : ''
                      } ${
                        xiBadgeMode === opt.id
                          ? 'bg-emerald-600 text-white'
                          : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="inline-flex border border-zinc-200 dark:border-zinc-700">
                <button
                  onClick={() => setXiMode('formation')}
                  className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                    xiMode === 'formation'
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  Formasi
                </button>
                <button
                  onClick={() => setXiMode('list')}
                  className={`px-3 py-1 text-xs font-bold border-l border-zinc-200 dark:border-zinc-700 cursor-pointer ${
                    xiMode === 'list'
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  Daftar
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
                  ? 'Statistik musim'
                  : xiBadgeMode === 'ovr'
                  ? 'Kekuatan XI Terbaik'
                  : xiBadgeMode === 'country'
                  ? 'Asal Negara XI'
                  : 'Usia Skuad XI'
              }
              headerRight={isOwnClub ? `XI aktif • ${club.tactics.formation}` : `XI terbaik • ${club.tactics.formation}`}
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
                    badgeText: `${p.age}th`,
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
                    badgeText: rtg.toFixed(2).replace('.', ','),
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
                    onClick={() => openPlayerProfile(p.id)}
                    className="p-3 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-emerald-400 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800">
                          {slot.position}
                        </span>
                        <CountryFlag code={p.nationality} size="xs" />
                        <span className="text-xs font-bold truncate">{p.name}</span>
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 mt-1">
                        {p.age}th • MV {formatMoney(p.marketValue, currency)}
                      </div>
                    </div>
                    <span className="text-base font-mono font-black text-emerald-600">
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
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden">
          {/* Mobile Sort Bar + FM-Style Player List */}
          <div className="md:hidden">
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase text-zinc-500 shrink-0">Urutkan:</span>
              <select
                value={squadSortBy}
                onChange={(e) => {
                  const f = e.target.value as typeof squadSortBy;
                  setSquadSortBy(f);
                  setSquadSortDir(f === 'name' || f === 'position' || f === 'age' ? 'asc' : 'desc');
                }}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
              >
                <option value="overall">OVR</option>
                <option value="marketValue">Market Value (MV)</option>
                <option value="age">Umur</option>
                <option value="wage">Gaji / Minggu</option>
                <option value="apps">Main</option>
                <option value="position">Posisi</option>
                <option value="nationality">Negara</option>
                <option value="name">Nama</option>
              </select>
              <button
                type="button"
                onClick={() => setSquadSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D10] text-xs font-mono font-bold shrink-0 cursor-pointer"
              >
                {squadSortDir === 'desc' ? '↓' : '↑'}
              </button>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {squad.map((p) => {
                const statPill =
                  squadSortBy === 'marketValue'
                    ? { label: 'MV', value: formatMoney(p.marketValue, currency) }
                    : squadSortBy === 'age'
                    ? { label: 'UMUR', value: `${p.age} th` }
                    : squadSortBy === 'wage'
                    ? { label: 'GAJI', value: `${formatMoney(p.wage, currency)}/mgg` }
                    : squadSortBy === 'apps'
                    ? { label: 'MAIN', value: String(p.seasonStats.appearances) }
                    : { label: 'MV', value: formatMoney(p.marketValue, currency) };
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => openPlayerProfile(p.id)}
                    className="w-full p-3 flex items-center justify-between gap-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                        <span className="text-sm font-mono font-black leading-none">{p.overall}</span>
                        <span className="text-[8px] font-mono uppercase text-zinc-400 mt-0.5">
                          {p.position}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <CountryFlag code={p.nationality} size="xs" />
                          <span className="text-xs font-bold truncate">{p.name}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-zinc-500">
                          <span>{p.age}th</span>
                          <span>{p.seasonStats.appearances} main</span>
                          {isOwnClub ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              POT {p.potential}
                            </span>
                          ) : scoutReports[p.id] ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              POT {scoutReports[p.id].estimatedPotMin}–{scoutReports[p.id].estimatedPotMax}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/90 text-right shrink-0">
                      <div className="text-[8px] font-mono uppercase text-zinc-500 leading-none">
                        {statPill.label}
                      </div>
                      <div className="text-[11px] font-mono font-black tabular-nums leading-tight">
                        {statPill.value}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500 select-none">
                <th
                  onClick={() => toggleSquadSort('nationality')}
                  className="py-2.5 pl-4 pr-1 text-left w-14 cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                  title="Urutkan berdasarkan bendera / negara (Asing ↔ Lokal)"
                >
                  Neg {squadSortBy === 'nationality' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => toggleSquadSort('name')}
                  className="py-2.5 px-1.5 text-left cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Pemain {squadSortBy === 'name' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => toggleSquadSort('position')}
                  className="py-2.5 px-1.5 text-left cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Posisi {squadSortBy === 'position' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => toggleSquadSort('age')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Usia {squadSortBy === 'age' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => toggleSquadSort('apps')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                  title="Jumlah penampilan musim ini"
                >
                  Main {squadSortBy === 'apps' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => toggleSquadSort('overall')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {isOwnClub ? 'OVR / POT' : 'OVR'}{' '}
                  {squadSortBy === 'overall' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => toggleSquadSort('marketValue')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Market Value {squadSortBy === 'marketValue' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => toggleSquadSort('wage')}
                  className="py-2.5 pl-1.5 pr-4 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Gaji/Mgg {squadSortBy === 'wage' ? (squadSortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
              </tr>
            </thead>
            <tbody>
              {squad.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => openPlayerProfile(p.id)}
                  className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                >
                  <td className="py-2 pl-4 pr-1">
                    <div className="flex items-center gap-1">
                      <CountryFlag code={p.nationality} size="xs" />
                    </div>
                  </td>
                  <td className="py-2 px-1.5">
                    <span className="font-bold hover:underline">{p.name}</span>
                  </td>
                  <td className="py-2 px-1.5 font-mono">{p.position}</td>
                  <td className="py-2 px-1.5 text-right font-mono">{p.age}</td>
                  <td className="py-2 px-1.5 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                    {p.seasonStats.appearances}
                  </td>
                  <td className="py-2 px-1.5 text-right font-mono font-black">
                    {p.overall}{' '}
                    {isOwnClub ? (
                      <span className="text-zinc-400 font-normal">/ {p.potential}</span>
                    ) : scoutReports[p.id] ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-normal text-[10px]">
                        (Pot {scoutReports[p.id].estimatedPotMin}–{scoutReports[p.id].estimatedPotMax})
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 px-1.5 text-right font-mono">
                    {formatMoney(p.marketValue, currency)}
                  </td>
                  <td className="py-2 pl-1.5 pr-4 text-right font-mono text-zinc-500">
                    {formatMoney(p.wage, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      )}

      {/* TAB 4: MATCHES (ALL COMPETITIONS: LEAGUE + DOMESTIC CUP + AFC) */}
      {tab === 'matches' && (
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {clubMatches.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              Belum ada jadwal pertandingan tercatat untuk klub ini di musim {season}.
            </div>
          ) : (
            clubMatches.map((f) => {
              const isHome = f.homeClubId === club.id;
              const opp = clubMap.get(isHome ? f.awayClubId : f.homeClubId);
              if (!opp) return null;
              const shortComp = f.compLabel.startsWith('Piala')
                ? 'Piala'
                : f.compLabel.includes(' • ')
                ? f.compLabel.split(' • ')[0]
                : f.compLabel;
              return (
                <div
                  key={f.id}
                  className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <span className="font-mono text-zinc-400 w-7 sm:w-9 text-[11px]">
                      P{f.matchday}
                    </span>
                    <span
                      title={f.compLabel}
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 ${f.compBadgeCls}`}
                    >
                      <span className="sm:hidden">{shortComp}</span>
                      <span className="hidden sm:inline truncate max-w-[130px]">{f.compLabel}</span>
                    </span>
                  </div>
                  <button
                    onClick={() => openClubProfile(opp.id)}
                    className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 cursor-pointer hover:underline"
                  >
                    <span
                      className={`text-[9px] sm:text-[10px] font-mono font-bold px-1 py-0.5 rounded shrink-0 ${
                        isHome
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {isHome ? 'KDG' : 'TDG'}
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
                          ? 'bg-emerald-600 text-white'
                          : gf < ga
                          ? 'bg-red-600 text-white'
                          : 'bg-zinc-500 text-white';
                      return (
                        <span className={`px-2 py-0.5 rounded sm:rounded-none font-mono font-black text-[11px] min-w-[46px] sm:min-w-[52px] text-center shrink-0 ${badgeCls}`}>
                          {f.homeGoals}–{f.awayGoals}
                        </span>
                      );
                    })()
                  ) : (
                    <span className="font-mono text-zinc-400 text-[11px] min-w-[32px] sm:min-w-[52px] text-right sm:text-center shrink-0">
                      vs
                    </span>
                  )}
                </div>
              );
            })
          )}
        </section>
      )}

      {/* TAB 5: TRANSFER HISTORY PER SEASON (IN & OUT) */}
      {tab === 'transfers' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                Riwayat Transfer {club.name} — Musim {activeTransferSeason}
              </h2>
              <p className="text-[11px] text-zinc-400">
                Total Masuk: {clubTransfersForSeason.incoming.length} (-{formatMoney(clubTransfersForSeason.totalInFee, currency)}) • Total Keluar: {clubTransfersForSeason.outgoing.length} (+{formatMoney(clubTransfersForSeason.totalOutFee, currency)})
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[10px] font-mono uppercase text-zinc-500">Musim:</span>
              <select
                value={activeTransferSeason}
                onChange={(e) => setTransferSeasonFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono font-bold bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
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
            {/* Transfer IN */}
            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
              <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-emerald-600 dark:text-emerald-400">
                  Transfer Masuk ({clubTransfersForSeason.incoming.length})
                </span>
                <span className="text-xs font-mono font-bold text-red-600 dark:text-red-400">
                  -{formatMoney(clubTransfersForSeason.totalInFee, currency)}
                </span>
              </div>
              {clubTransfersForSeason.incoming.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-400">
                  Tidak ada pemain masuk pada musim {activeTransferSeason}.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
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
                          <div className="font-bold truncate">
                            {mp ? (
                              <button
                                type="button"
                                onClick={() => openPlayerProfile(mp.id)}
                                className="hover:underline cursor-pointer text-left"
                              >
                                {tr.playerName}
                              </button>
                            ) : (
                              tr.playerName
                            )}{' '}
                            <span className="text-[10px] font-mono text-zinc-400">({tr.position})</span>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            Dari {tr.fromClubName} • {tr.matchday === 0 ? 'Pra-Musim' : `Pekan ${tr.matchday}`}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-red-600 dark:text-red-400 shrink-0">
                          {tr.feeEur > 0 ? `-${formatMoney(tr.feeEur, currency)}` : 'Gratis'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Transfer OUT */}
            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
              <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-amber-600 dark:text-amber-400">
                  Transfer Keluar ({clubTransfersForSeason.outgoing.length})
                </span>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  +{formatMoney(clubTransfersForSeason.totalOutFee, currency)}
                </span>
              </div>
              {clubTransfersForSeason.outgoing.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-400">
                  Tidak ada pemain keluar pada musim {activeTransferSeason}.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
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
                          <div className="font-bold truncate">
                            {mp ? (
                              <button
                                type="button"
                                onClick={() => openPlayerProfile(mp.id)}
                                className="hover:underline cursor-pointer text-left"
                              >
                                {tr.playerName}
                              </button>
                            ) : (
                              tr.playerName
                            )}{' '}
                            <span className="text-[10px] font-mono text-zinc-400">({tr.position})</span>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            Ke {tr.toClubName} • {tr.matchday === 0 ? 'Pra-Musim' : `Pekan ${tr.matchday}`}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                          {tr.feeEur > 0 ? `+${formatMoney(tr.feeEur, currency)}` : 'Bebas'}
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
