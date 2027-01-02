'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeftRight,
  Binoculars,
  FileSignature,
  Newspaper,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { PlayerProfileModal } from '@/components/PlayerProfileModal';
import { TransferContractsTab } from '@/components/transfers/TransferContractsTab';
import {
  TransferMarketTab,
  type MarketSortField,
} from '@/components/transfers/TransferMarketTab';
import type { PositionMatchMode } from '@/components/transfers/PositionFilterSelect';
import {
  TransferNewsTab,
  type TransferNewsFilter,
} from '@/components/transfers/TransferNewsTab';
import { TransferScoutingTab } from '@/components/transfers/TransferScoutingTab';
import { TransferStatusStrip } from '@/components/transfers/TransferStatusStrip';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import {
  countForeignPlayers,
  EXTERNAL_CLUB_ID,
  generateAvailableScouts,
  getForeignPlayerLimit,
  isTransferWindowOpen,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import { POSITIONS, type CurrencyCode, type Player } from '@/lib/types/game';
import { CURRENCY_RATES } from '@/lib/utils/currency';
import { getCountryName, normalizeNationalityCode } from '@/lib/utils/flags';
import { POSITION_ZONE } from '@/lib/utils/positions';

const NegotiationModal = dynamic(
  () => import('@/components/NegotiationModal').then((m) => m.NegotiationModal),
  { ssr: false }
);

const PAGE_SIZE = 15;

interface TransferUiCache {
  tab: 'market' | 'contracts' | 'scouting' | 'news';
  newsFilter: TransferNewsFilter;
  newsLeagueFilter: string;
  scoutZone: 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK';
  scoutMinAge: number;
  scoutMaxAge: number;
  scoutMinOvr: number;
  scoutMaxOvr: number;
  scoutNationality: string;
  scoutMaxMvEur: number;
  search: string;
  zoneFilter: string;
  exactPos: string;
  posMatchMode: PositionMatchMode;
  leagueFilter: string;
  natFilter: string;
  minOvr: string;
  maxOvr: string;
  minAge: string;
  maxAge: string;
  minMvInput: string;
  maxMvInput: string;
  sortBy: MarketSortField;
  sortDir: 'asc' | 'desc';
  page: number;
  showMobileFilters: boolean;
}

const TRANSFER_UI_STORAGE_KEY = 'pitchboss:transfer-ui-filters:v1';

const DEFAULT_TRANSFER_UI: TransferUiCache = {
  tab: 'market',
  newsFilter: 'ALL',
  newsLeagueFilter: 'ALL',
  scoutZone: 'ALL',
  scoutMinAge: 16,
  scoutMaxAge: 23,
  scoutMinOvr: 55,
  scoutMaxOvr: 74,
  scoutNationality: 'ALL',
  scoutMaxMvEur: 0,
  search: '',
  zoneFilter: 'ALL',
  exactPos: 'ALL',
  posMatchMode: 'primary',
  leagueFilter: 'ALL',
  natFilter: 'ALL',
  minOvr: '',
  maxOvr: '',
  minAge: '',
  maxAge: '',
  minMvInput: '',
  maxMvInput: '',
  sortBy: 'overall',
  sortDir: 'desc',
  page: 1,
  showMobileFilters: false,
};

let transferUiMemoryCache: TransferUiCache | null = null;

function loadTransferUiCache(): TransferUiCache {
  if (transferUiMemoryCache) return transferUiMemoryCache;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(TRANSFER_UI_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TransferUiCache>;
        transferUiMemoryCache = { ...DEFAULT_TRANSFER_UI, ...parsed };
        return transferUiMemoryCache;
      }
    } catch {
      // Ignore storage errors (private mode / quota)
    }
  }
  return DEFAULT_TRANSFER_UI;
}

function saveTransferUiCache(next: TransferUiCache): void {
  transferUiMemoryCache = next;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(TRANSFER_UI_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
}

function parseMarketValueInputToEur(raw: string, currency: CurrencyCode): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  const val = Number(trimmed);
  if (Number.isNaN(val) || val < 0) return null;
  if (currency === 'IDR') {
    return (val * 1_000_000_000) / CURRENCY_RATES.IDR;
  }
  return (val * 1_000) / CURRENCY_RATES[currency];
}

export function TransferView() {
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
    registeredForeignIds,
    transferListedIds,
    autoTransferListConfig,
    recentlySignedPlayers,
    pendingTransfers,
    hiredScouts,
    scoutAssignments,
    scoutReports,
    scoutHistory,
    transferNews,
    sellUserPlayer,
    toggleTransferList,
    setAutoTransferListConfig,
    applyAutoTransferListNow,
    hireScout,
    fireScout,
    assignScoutToSearch,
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
      registeredForeignIds: s.registeredForeignIds,
      transferListedIds: s.transferListedIds,
      autoTransferListConfig: s.autoTransferListConfig,
      recentlySignedPlayers: s.recentlySignedPlayers,
      pendingTransfers: s.pendingTransfers,
      hiredScouts: s.hiredScouts,
      scoutAssignments: s.scoutAssignments,
      scoutReports: s.scoutReports,
      scoutHistory: s.scoutHistory,
      transferNews: s.transferNews,
      sellUserPlayer: s.sellUserPlayer,
      toggleTransferList: s.toggleTransferList,
      setAutoTransferListConfig: s.setAutoTransferListConfig,
      applyAutoTransferListNow: s.applyAutoTransferListNow,
      hireScout: s.hireScout,
      fireScout: s.fireScout,
      assignScoutToSearch: s.assignScoutToSearch,
      openClubProfile: s.openClubProfile,
    }))
  );
  const tr = getT(language).transfers;

  const initialUi = useMemo(() => loadTransferUiCache(), []);
  const [tab, setTab] = useState<'market' | 'contracts' | 'scouting' | 'news'>(initialUi.tab);
  const [newsFilter, setNewsFilter] = useState<TransferNewsFilter>(initialUi.newsFilter);
  const [newsLeagueFilter, setNewsLeagueFilter] = useState<string>(initialUi.newsLeagueFilter);
  const [scoutZone, setScoutZone] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK'>(
    initialUi.scoutZone
  );
  const [scoutMinAge, setScoutMinAge] = useState<number>(initialUi.scoutMinAge);
  const [scoutMaxAge, setScoutMaxAge] = useState<number>(initialUi.scoutMaxAge);
  const [scoutMinOvr, setScoutMinOvr] = useState<number>(initialUi.scoutMinOvr);
  const [scoutMaxOvr, setScoutMaxOvr] = useState<number>(initialUi.scoutMaxOvr);
  const [scoutNationality, setScoutNationality] = useState<string>(initialUi.scoutNationality);
  const [scoutMaxMvEur, setScoutMaxMvEur] = useState<number>(initialUi.scoutMaxMvEur);
  const [scoutFeedback, setScoutFeedback] = useState<string | null>(null);
  const [autoSellMsg, setAutoSellMsg] = useState<string | null>(null);
  const [sellMsg, setSellMsg] = useState<string | null>(null);

  const [search, setSearch] = useState(initialUi.search);
  const [zoneFilter, setZoneFilter] = useState(initialUi.zoneFilter);
  const [exactPos, setExactPos] = useState<string>(initialUi.exactPos);
  const [posMatchMode, setPosMatchMode] = useState<PositionMatchMode>(
    initialUi.posMatchMode ?? 'primary'
  );
  const [leagueFilter, setLeagueFilter] = useState<string>(initialUi.leagueFilter);
  const [natFilter, setNatFilter] = useState<string>(initialUi.natFilter);
  const [minOvr, setMinOvr] = useState<string>(initialUi.minOvr);
  const [maxOvr, setMaxOvr] = useState<string>(initialUi.maxOvr);
  const [minAge, setMinAge] = useState<string>(initialUi.minAge);
  const [maxAge, setMaxAge] = useState<string>(initialUi.maxAge);
  const [minMvInput, setMinMvInput] = useState<string>(initialUi.minMvInput);
  const [maxMvInput, setMaxMvInput] = useState<string>(initialUi.maxMvInput);
  const [sortBy, setSortBy] = useState<MarketSortField>(initialUi.sortBy);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initialUi.sortDir);
  const [page, setPage] = useState<number>(initialUi.page);
  const [showMobileFilters, setShowMobileFilters] = useState(initialUi.showMobileFilters);

  const [inspectPlayerId, setInspectPlayerId] = useState<string | null>(null);
  const [negoTarget, setNegoTarget] = useState<{ mode: 'buy' | 'renew'; playerId: string } | null>(
    null
  );

  const availableScouts = useMemo(() => generateAvailableScouts(season), [season]);

  useEffect(() => {
    saveTransferUiCache({
      tab,
      newsFilter,
      newsLeagueFilter,
      scoutZone,
      scoutMinAge,
      scoutMaxAge,
      scoutMinOvr,
      scoutMaxOvr,
      scoutNationality,
      scoutMaxMvEur,
      search,
      zoneFilter,
      exactPos,
      posMatchMode,
      leagueFilter,
      natFilter,
      minOvr,
      maxOvr,
      minAge,
      maxAge,
      minMvInput,
      maxMvInput,
      sortBy,
      sortDir,
      page,
      showMobileFilters,
    });
  }, [
    tab,
    newsFilter,
    newsLeagueFilter,
    scoutZone,
    scoutMinAge,
    scoutMaxAge,
    scoutMinOvr,
    scoutMaxOvr,
    scoutNationality,
    scoutMaxMvEur,
    search,
    zoneFilter,
    exactPos,
    posMatchMode,
    leagueFilter,
    natFilter,
    minOvr,
    maxOvr,
    minAge,
    maxAge,
    minMvInput,
    maxMvInput,
    sortBy,
    sortDir,
    page,
    showMobileFilters,
  ]);

  const userClub = clubs.find((c) => c.id === userClubId);
  const userCountry = userClub ? getCountryByLeagueId(userClub.leagueId) : null;
  const localFifaCode = normalizeNationalityCode(userCountry?.fifaCode ?? 'IDN');
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const userLeagueTotalMds = useMemo(() => {
    if (!userClub) return 38;
    const maxMd = fixtures
      .filter(
        (f) => f.leagueId === userClub.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
      )
      .reduce((m, f) => Math.max(m, f.matchday), 0);
    return maxMd > 0 ? maxMd : 38;
  }, [fixtures, userClub]);

  const windowOpen = isTransferWindowOpen(
    currentMatchday,
    season,
    userLeagueTotalMds,
    userClub?.leagueId
  );

  const allNationalities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of players) {
      const code = normalizeNationalityCode(p.nationality);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([code, count]) => ({ code, name: getCountryName(code, language), count }))
      .sort((a, b) => a.name.localeCompare(b.name, language === 'en' ? 'en' : 'id'));
  }, [players, language]);

  const mvUnitLabel =
    currency === 'IDR' ? 'M Rp' : currency === 'GBP' ? 'K £' : currency === 'USD' ? 'K $' : 'K €';

  const foreignLimit = userClub ? getForeignPlayerLimit(userClub.leagueId) : 8;
  const foreignCount = userClub ? countForeignPlayers(players, userClub.id, userClub.leagueId) : 0;

  const filteredMarket = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minO = minOvr.trim() ? Number(minOvr) : null;
    const maxO = maxOvr.trim() ? Number(maxOvr) : null;
    const minA = minAge.trim() ? Number(minAge) : null;
    const maxA = maxAge.trim() ? Number(maxAge) : null;
    const minMvEur = parseMarketValueInputToEur(minMvInput, currency);
    const maxMvEur = parseMarketValueInputToEur(maxMvInput, currency);

    return players
      .filter((p) => {
        if (p.clubId === userClubId || p.clubId === EXTERNAL_CLUB_ID) return false;
        if (minO !== null && !Number.isNaN(minO) && p.overall < minO) return false;
        if (maxO !== null && !Number.isNaN(maxO) && p.overall > maxO) return false;
        if (minA !== null && !Number.isNaN(minA) && p.age < minA) return false;
        if (maxA !== null && !Number.isNaN(maxA) && p.age > maxA) return false;
        if (minMvEur !== null && p.marketValue < minMvEur) return false;
        if (maxMvEur !== null && p.marketValue > maxMvEur) return false;

        const normNat = normalizeNationalityCode(p.nationality);
        if (natFilter === 'LOCAL' && normNat !== localFifaCode) return false;
        else if (natFilter === 'FOREIGN' && normNat === localFifaCode) return false;
        else if (
          natFilter !== 'ALL' &&
          natFilter !== 'LOCAL' &&
          natFilter !== 'FOREIGN' &&
          normNat !== natFilter
        ) {
          return false;
        }

        if (leagueFilter === 'FREE') {
          if (p.clubId !== null) return false;
        } else if (leagueFilter !== 'ALL') {
          const c = p.clubId ? clubMap.get(p.clubId) : undefined;
          if (!c || c.leagueId !== leagueFilter) return false;
        }

        if (exactPos !== 'ALL') {
          const matchesPrimary = p.position === exactPos;
          const matchesSecondary =
            posMatchMode === 'include_secondary' &&
            p.secondaryPositions.includes(exactPos as Player['position']);
          if (!matchesPrimary && !matchesSecondary) {
            return false;
          }
        } else if (zoneFilter !== 'ALL') {
          if (POSITION_ZONE[p.position] !== zoneFilter) return false;
        }

        if (q) {
          const clubName = p.clubId ? clubMap.get(p.clubId)?.name.toLowerCase() ?? '' : 'free agent';
          const countryName = getCountryName(p.nationality).toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            clubName.includes(q) ||
            countryName.includes(q) ||
            p.nationality.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1;
        if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
        if (sortBy === 'club') {
          const ca = a.clubId ? clubMap.get(a.clubId)?.name ?? '' : 'ZZZ Free Agent';
          const cb = b.clubId ? clubMap.get(b.clubId)?.name ?? '' : 'ZZZ Free Agent';
          return ca.localeCompare(cb) * dir;
        }
        if (sortBy === 'position') {
          return (POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position)) * dir;
        }
        if (sortBy === 'age') return (a.age - b.age) * dir || b.overall - a.overall;
        if (sortBy === 'marketValue') return (a.marketValue - b.marketValue) * dir;
        if (sortBy === 'wage') return (a.wage - b.wage) * dir;
        if (sortBy === 'potential') {
          const pa = scoutReports[a.id]?.estimatedPotMid ?? 0;
          const pb = scoutReports[b.id]?.estimatedPotMid ?? 0;
          return (pa - pb) * dir || b.overall - a.overall;
        }
        return (a.overall - b.overall) * dir || b.potential - a.potential;
      });
  }, [
    players,
    userClubId,
    search,
    zoneFilter,
    exactPos,
    posMatchMode,
    leagueFilter,
    natFilter,
    minOvr,
    maxOvr,
    minAge,
    maxAge,
    minMvInput,
    maxMvInput,
    currency,
    sortBy,
    sortDir,
    clubMap,
    localFifaCode,
    scoutReports,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredMarket.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPlayers = filteredMarket.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const userSquad = useMemo(
    () =>
      players
        .filter((p) => p.clubId === userClubId)
        .sort((a, b) => a.contractYears - b.contractYears || b.overall - a.overall),
    [players, userClubId]
  );

  const totalWeeklyWages = useMemo(
    () => userSquad.reduce((sum, p) => sum + p.wage, 0),
    [userSquad]
  );

  if (!userClub) return null;

  const toggleSort = (field: MarketSortField) => {
    if (sortBy === field) {
      setSortDir((dir) => (dir === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir(
        field === 'name' || field === 'club' || field === 'position' || field === 'age'
          ? 'asc'
          : 'desc'
      );
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setZoneFilter('ALL');
    setExactPos('ALL');
    setPosMatchMode('primary');
    setLeagueFilter('ALL');
    setNatFilter('ALL');
    setMinOvr('');
    setMaxOvr('');
    setMinAge('');
    setMaxAge('');
    setMinMvInput('');
    setMaxMvInput('');
    setPage(1);
  };

  const handleSell = (p: Player) => {
    const res = sellUserPlayer(p.id);
    setSellMsg(res.message);
    setTimeout(() => setSellMsg(null), 3500);
  };

  const handleToggleList = (p: Player) => {
    const res = toggleTransferList(p.id);
    setSellMsg(res.message);
    setTimeout(() => setSellMsg(null), 3500);
  };

  const isPlayerOnCooldown = (playerId: string) => {
    const s = recentlySignedPlayers[playerId];
    return Boolean(s && s.season === season && currentMatchday - s.matchday < 12);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <PlayerProfileModal playerId={inspectPlayerId} onClose={() => setInspectPlayerId(null)} />
      {negoTarget !== null && (
        <NegotiationModal
          open={true}
          mode={negoTarget.mode}
          playerId={negoTarget.playerId}
          onClose={() => setNegoTarget(null)}
        />
      )}

      {/* Top Status Strip: Window + Foreign Registration + Wage Room & Summary */}
      <TransferStatusStrip
        language={language}
        currency={currency}
        currentMatchday={currentMatchday}
        windowOpen={windowOpen}
        registeredForeignCount={registeredForeignIds.length}
        foreignLimit={foreignLimit}
        totalForeignInSquad={foreignCount}
        wageBudget={userClub.wageBudget}
        totalWeeklyWages={totalWeeklyWages}
        listedCount={transferListedIds.length}
        pendingCount={pendingTransfers.length}
      />

      {/* Pending Pre-Agreement Transfers Banner */}
      {pendingTransfers.length > 0 && (
        <section className="bg-sky-50/80 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 p-3.5 space-y-2 text-xs">
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-900 dark:text-sky-300">
            {tr.pendingBannerTitle.replace('{count}', String(pendingTransfers.length))}
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingTransfers.map((pt) => (
              <span
                key={pt.id}
                className="px-2.5 py-1 bg-white dark:bg-[#13161B] border border-sky-200 dark:border-sky-800 font-mono text-[11px] text-[#0F172A] dark:text-zinc-100"
              >
                <strong>{pt.playerName}</strong> ({pt.position}) →{' '}
                {pt.effectiveSeason === season
                  ? tr.joinsMatchday.replace('{md}', String(pt.effectiveMatchday))
                  : tr.joinsSeason.replace('{season}', pt.effectiveSeason)}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Sub Tabs */}
      <div className="flex overflow-x-auto no-scrollbar gap-1.5 border-b border-[#E2E8F0] dark:border-zinc-800 pb-2.5">
        {(
          [
            {
              id: 'market',
              label: `${tr.tabMarket} (${filteredMarket.length})`,
              icon: ArrowLeftRight,
            },
            {
              id: 'contracts',
              label: `${tr.tabContracts} (${userSquad.length})`,
              icon: FileSignature,
            },
            {
              id: 'scouting',
              label: `${tr.tabScouting} (${hiredScouts.length}/3)`,
              icon: Binoculars,
            },
            {
              id: 'news',
              label: `${tr.tabNews} (${transferNews.length})`,
              icon: Newspaper,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] px-3.5 py-2 text-xs font-bold border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                  : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Transfer Market */}
      {tab === 'market' && (
        <TransferMarketTab
          language={language}
          currency={currency}
          userClubBudgetEur={userClub.budget}
          windowOpen={windowOpen}
          leagues={leagues}
          allNationalities={allNationalities}
          localFifaCode={localFifaCode}
          clubMap={clubMap}
          scoutReports={scoutReports}
          pendingTransfers={pendingTransfers}
          pagedPlayers={pagedPlayers}
          totalFilteredCount={filteredMarket.length}
          safePage={safePage}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          search={search}
          zoneFilter={zoneFilter}
          exactPos={exactPos}
          posMatchMode={posMatchMode}
          leagueFilter={leagueFilter}
          natFilter={natFilter}
          minOvr={minOvr}
          maxOvr={maxOvr}
          minAge={minAge}
          maxAge={maxAge}
          minMvInput={minMvInput}
          maxMvInput={maxMvInput}
          mvUnitLabel={mvUnitLabel}
          sortBy={sortBy}
          sortDir={sortDir}
          showMobileFilters={showMobileFilters}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          onZoneChange={(val) => {
            setZoneFilter(val);
            setExactPos('ALL');
            setPage(1);
          }}
          onExactPosChange={(val) => {
            setExactPos(val);
            setPage(1);
          }}
          onPosMatchModeChange={(mode) => {
            setPosMatchMode(mode);
            setPage(1);
          }}
          onLeagueChange={(val) => {
            setLeagueFilter(val);
            setPage(1);
          }}
          onNatChange={(val) => {
            setNatFilter(val);
            setPage(1);
          }}
          onMinOvrChange={(val) => {
            setMinOvr(val);
            setPage(1);
          }}
          onMaxOvrChange={(val) => {
            setMaxOvr(val);
            setPage(1);
          }}
          onMinAgeChange={(val) => {
            setMinAge(val);
            setPage(1);
          }}
          onMaxAgeChange={(val) => {
            setMaxAge(val);
            setPage(1);
          }}
          onMinMvChange={(val) => {
            setMinMvInput(val);
            setPage(1);
          }}
          onMaxMvChange={(val) => {
            setMaxMvInput(val);
            setPage(1);
          }}
          onToggleMobileFilters={() => setShowMobileFilters((v) => !v)}
          onResetFilters={resetFilters}
          onToggleSort={toggleSort}
          onPageChange={setPage}
          onInspectPlayer={setInspectPlayerId}
          onNegotiateBuy={(pid) => setNegoTarget({ mode: 'buy', playerId: pid })}
        />
      )}

      {/* Tab 2: Sell & Contracts */}
      {tab === 'contracts' && (
        <TransferContractsTab
          language={language}
          currency={currency}
          userSquad={userSquad}
          transferListedIds={transferListedIds}
          autoTransferListConfig={autoTransferListConfig}
          autoSellMsg={autoSellMsg}
          sellMsg={sellMsg}
          isPlayerOnCooldown={isPlayerOnCooldown}
          onUpdateAutoConfig={setAutoTransferListConfig}
          onApplyAutoList={() => {
            const res = applyAutoTransferListNow();
            setAutoSellMsg(res.message);
          }}
          onInspectPlayer={setInspectPlayerId}
          onRenewContract={(pid) => setNegoTarget({ mode: 'renew', playerId: pid })}
          onToggleList={handleToggleList}
          onQuickSell={handleSell}
        />
      )}

      {/* Tab 3: Scouting */}
      {tab === 'scouting' && (
        <TransferScoutingTab
          language={language}
          currency={currency}
          season={season}
          userClubBudgetEur={userClub.budget}
          windowOpen={windowOpen}
          hiredScouts={hiredScouts}
          availableScouts={availableScouts}
          scoutAssignments={scoutAssignments}
          scoutReports={scoutReports}
          scoutHistory={scoutHistory}
          players={players}
          clubMap={clubMap}
          allNationalities={allNationalities}
          scoutZone={scoutZone}
          scoutMinAge={scoutMinAge}
          scoutMaxAge={scoutMaxAge}
          scoutMinOvr={scoutMinOvr}
          scoutMaxOvr={scoutMaxOvr}
          scoutNationality={scoutNationality}
          scoutMaxMvEur={scoutMaxMvEur}
          scoutFeedback={scoutFeedback}
          onScoutZoneChange={setScoutZone}
          onScoutMinAgeChange={setScoutMinAge}
          onScoutMaxAgeChange={setScoutMaxAge}
          onScoutMinOvrChange={setScoutMinOvr}
          onScoutMaxOvrChange={setScoutMaxOvr}
          onScoutNationalityChange={setScoutNationality}
          onScoutMaxMvEurChange={setScoutMaxMvEur}
          onDispatchScout={(scoutId) => {
            const res = assignScoutToSearch(scoutId, {
              searchZone: scoutZone,
              minAge: scoutMinAge > 15 ? scoutMinAge : undefined,
              maxAge: scoutMaxAge < 35 ? scoutMaxAge : undefined,
              minOvr: scoutMinOvr > 45 ? scoutMinOvr : undefined,
              maxOvr: scoutMaxOvr < 99 ? scoutMaxOvr : undefined,
              nationality: scoutNationality !== 'ALL' ? scoutNationality : undefined,
              maxMarketValueEur: scoutMaxMvEur > 0 ? scoutMaxMvEur : undefined,
            });
            setScoutFeedback(res.message);
          }}
          onFireScout={fireScout}
          onHireScout={(sc) => {
            const res = hireScout(sc);
            setScoutFeedback(res.message);
          }}
          onInspectPlayer={setInspectPlayerId}
          onNegotiateBuy={(pid) => setNegoTarget({ mode: 'buy', playerId: pid })}
        />
      )}

      {/* Tab 4: Transfer News */}
      {tab === 'news' && (
        <TransferNewsTab
          language={language}
          currency={currency}
          userClub={userClub}
          leagues={leagues}
          clubs={clubs}
          players={players}
          transferNews={transferNews}
          newsFilter={newsFilter}
          newsLeagueFilter={newsLeagueFilter}
          onNewsFilterChange={setNewsFilter}
          onNewsLeagueFilterChange={setNewsLeagueFilter}
          onInspectPlayer={setInspectPlayerId}
          onInspectClub={openClubProfile}
        />
      )}
    </div>
  );
}
