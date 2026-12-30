'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeftRight,
  Binoculars,
  ChevronLeft,
  ChevronRight,
  FileSignature,
  Globe,
  Newspaper,
  Search,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { VisualLeaguePicker, WorldNationalityPicker } from '@/components/DbEditorPickers';
const NegotiationModal = dynamic(
  () => import('@/components/NegotiationModal').then((m) => m.NegotiationModal),
  { ssr: false }
);
import { PlayerProfileModal } from '@/components/PlayerProfileModal';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import {
  countForeignPlayers,
  EXTERNAL_CLUB_ID,
  generateAvailableScouts,
  getScoutRemainingSeasons,
  getForeignPlayerLimit,
  isForeignPlayer,
  isTransferWindowOpen,
} from '@/lib/engine/managementEngine';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { POSITIONS, type Player } from '@/lib/types/game';
import { CURRENCY_RATES, formatMoney } from '@/lib/utils/currency';
import { getCountryName, normalizeNationalityCode } from '@/lib/utils/flags';
import { POSITION_ZONE } from '@/lib/utils/positions';

const PAGE_SIZE = 15;

type SortField = 'name' | 'club' | 'position' | 'age' | 'overall' | 'potential' | 'marketValue' | 'wage';

interface TransferUiCache {
  tab: 'market' | 'contracts' | 'scouting' | 'news';
  newsFilter: 'ALL' | 'LOCAL' | 'OWN' | 'PAID' | 'LOAN' | 'FREE_AGENT';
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
  leagueFilter: string;
  natFilter: string;
  minOvr: string;
  maxOvr: string;
  minAge: string;
  maxAge: string;
  minMvInput: string;
  maxMvInput: string;
  sortBy: SortField;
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

function posZoneBadge(pos: Player['position']) {
  const z = POSITION_ZONE[pos];
  if (z === 'GK') return 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  if (z === 'DEF') return 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200';
  if (z === 'MID') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  return 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200';
}

export function TransferView() {
  const {
    currency,
    season,
    currentMatchday,
    userClubId,
    leagues,
    clubs,
    players,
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
      currency: s.currency,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      leagues: s.leagues,
      clubs: s.clubs,
      players: s.players,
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

  const initialUi = useMemo(() => loadTransferUiCache(), []);
  const [tab, setTab] = useState<'market' | 'contracts' | 'scouting' | 'news'>(initialUi.tab);
  const [newsFilter, setNewsFilter] = useState<
    'ALL' | 'LOCAL' | 'OWN' | 'PAID' | 'LOAN' | 'FREE_AGENT'
  >(initialUi.newsFilter);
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
  const availableScouts = useMemo(() => generateAvailableScouts(season), [season]);
  const [search, setSearch] = useState(initialUi.search);
  const [zoneFilter, setZoneFilter] = useState(initialUi.zoneFilter);
  const [exactPos, setExactPos] = useState<string>(initialUi.exactPos);
  const [leagueFilter, setLeagueFilter] = useState<string>(initialUi.leagueFilter); // 'ALL' | 'FREE' | <leagueId>
  const [natFilter, setNatFilter] = useState<string>(initialUi.natFilter); // 'ALL' | 'LOCAL' | 'FOREIGN' | <canonicalFifaCode>
  const [minOvr, setMinOvr] = useState<string>(initialUi.minOvr);
  const [maxOvr, setMaxOvr] = useState<string>(initialUi.maxOvr);
  const [minAge, setMinAge] = useState<string>(initialUi.minAge);
  const [maxAge, setMaxAge] = useState<string>(initialUi.maxAge);
  const [minMvInput, setMinMvInput] = useState<string>(initialUi.minMvInput);
  const [maxMvInput, setMaxMvInput] = useState<string>(initialUi.maxMvInput);
  const [sortBy, setSortBy] = useState<SortField>(initialUi.sortBy);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initialUi.sortDir);
  const [page, setPage] = useState<number>(initialUi.page);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'name' || field === 'club' || field === 'position' || field === 'age' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setZoneFilter('ALL');
    setExactPos('ALL');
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

  const [inspectPlayerId, setInspectPlayerId] = useState<string | null>(null);
  const [negoTarget, setNegoTarget] = useState<{ mode: 'buy' | 'renew'; playerId: string } | null>(
    null
  );
  const [showMobileFilters, setShowMobileFilters] = useState(initialUi.showMobileFilters);
  const [sellMsg, setSellMsg] = useState<string | null>(null);

  // Persist transfer market filters/tab/sort across page navigations (e.g. inspecting a player & coming back)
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
  const windowOpen = isTransferWindowOpen(currentMatchday);

  // All unique canonical nationalities across the entire player database (sorted alphabetically by country name)
  const allNationalities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of players) {
      const code = normalizeNationalityCode(p.nationality);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([code, count]) => ({ code, name: getCountryName(code), count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [players]);

  const mvUnitLabel = currency === 'IDR' ? 'M Rp' : currency === 'GBP' ? 'K £' : currency === 'USD' ? 'K $' : 'K €';
  const parseMvInputToEur = (raw: string): number | null => {
    const trimmed = raw.trim().replace(',', '.');
    if (!trimmed) return null;
    const val = Number(trimmed);
    if (Number.isNaN(val) || val < 0) return null;
    if (currency === 'IDR') {
      // Input in Miliar Rp (e.g. 1.5 = Rp 1,5 M) -> convert to EUR
      return (val * 1_000_000_000) / CURRENCY_RATES.IDR;
    }
    // Input in Thousands (K) -> convert to EUR
    return (val * 1_000) / CURRENCY_RATES[currency];
  };

  const foreignLimit = userClub ? getForeignPlayerLimit(userClub.leagueId) : 8;
  const foreignCount = userClub ? countForeignPlayers(players, userClub.id, userClub.leagueId) : 0;

  const filteredMarket = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minO = minOvr.trim() ? Number(minOvr) : null;
    const maxO = maxOvr.trim() ? Number(maxOvr) : null;
    const minA = minAge.trim() ? Number(minAge) : null;
    const maxA = maxAge.trim() ? Number(maxAge) : null;
    const minMvEur = parseMvInputToEur(minMvInput);
    const maxMvEur = parseMvInputToEur(maxMvInput);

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
        else if (natFilter !== 'ALL' && natFilter !== 'LOCAL' && natFilter !== 'FOREIGN' && normNat !== natFilter) {
          return false;
        }

        if (leagueFilter === 'FREE') {
          if (p.clubId !== null) return false;
        } else if (leagueFilter !== 'ALL') {
          const c = p.clubId ? clubMap.get(p.clubId) : undefined;
          if (!c || c.leagueId !== leagueFilter) return false;
        }

        if (exactPos !== 'ALL') {
          if (p.position !== exactPos && !p.secondaryPositions.includes(exactPos as Player['position'])) {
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

  if (!userClub) return null;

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

      {/* Top Status Strip: Window + Foreign Quota + Budget */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3">
        <div className="md:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3.5 sm:p-4 flex items-center gap-3">
          <span
            className={`w-3 h-3 rounded-full shrink-0 ${
              windowOpen ? 'bg-emerald-500' : 'bg-zinc-400'
            }`}
          />
          <div>
            <div className="text-sm font-bold">
              {windowOpen ? 'Bursa Transfer Dibuka' : 'Bursa Transfer Ditutup'}
            </div>
            <div className="text-[11px] text-zinc-500">
              {windowOpen
                ? `Pekan ${currentMatchday} — Transfer langsung aktif, Jual Cepat & Daftar Jual tersedia.`
                : 'Buka Pekan 1–4 & 17–20. Tetap bisa negosiasi Pra-Kontrak (pindah saat bursa buka) & Jual Cepat.'}
            </div>
          </div>
        </div>

        <div className="md:col-span-3 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
            <Globe className="w-3 h-3" /> Pendaftaran Pemain Asing
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-xl font-mono font-black ${
                registeredForeignIds.length >= foreignLimit
                  ? 'text-amber-600'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {registeredForeignIds.length} / {foreignLimit}
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              (Skuad: {foreignCount})
            </span>
          </div>
          <div className="text-[10px] text-zinc-400 mt-0.5">
            Bebas rekrut; atur daftar di Skuad saat bursa buka.
          </div>
        </div>

        <div className="md:col-span-4 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase text-zinc-500">Anggaran Kas</div>
            <div className="text-lg font-mono font-black mt-0.5">
              {formatMoney(userClub.budget, currency)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Batas Gaji/Mgg</div>
            <div className="text-sm font-mono font-bold mt-0.5">
              {formatMoney(userClub.wageBudget, currency)}
            </div>
          </div>
        </div>
      </section>

      {/* Pending Pre-Agreement Transfers Banner */}
      {pendingTransfers.length > 0 && (
        <section className="bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 rounded-2xl sm:rounded-none p-3.5 space-y-1.5 text-xs">
          <div className="text-[10px] font-mono font-bold uppercase text-sky-700 dark:text-sky-300">
            Pra-Kontrak Transfer Disepakati ({pendingTransfers.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingTransfers.map((pt) => (
              <span
                key={pt.id}
                className="px-2.5 py-1 bg-white dark:bg-[#13161B] border border-sky-200 dark:border-sky-800 font-mono text-[11px]"
              >
                <strong>{pt.playerName}</strong> ({pt.position}) → Gabung{' '}
                {pt.effectiveSeason === season
                  ? `Pekan ${pt.effectiveMatchday}`
                  : `Musim ${pt.effectiveSeason}`}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Sub Tabs — Single-row horizontal scroll on mobile */}
      <div className="flex overflow-x-auto no-scrollbar gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
        {[
          { id: 'market', label: `Bursa (${filteredMarket.length})`, icon: ArrowLeftRight },
          { id: 'contracts', label: `Jual & Kontrak (${userSquad.length})`, icon: FileSignature },
          { id: 'scouting', label: `Pencari Bakat (${hiredScouts.length}/3)`, icon: Binoculars },
          { id: 'news', label: `Berita Bursa (${transferNews.length})`, icon: Newspaper },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as 'market' | 'contracts' | 'scouting' | 'news')}
              className={`px-3 py-2 rounded-xl sm:rounded-none text-xs font-bold border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                  : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Market Tab */}
      {tab === 'market' && (
        <div className="space-y-3 sm:space-y-4">
          {/* Structured Filter Panel (Collapsible on mobile so cards show immediately!) */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1 sm:hidden">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari pemain, klub..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowMobileFilters((v) => !v)}
                className="sm:hidden px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filter
              </button>
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase text-zinc-500">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Filter Pencarian Pemain
              </div>
              <button
                onClick={resetFilters}
                className="hidden sm:inline text-[11px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 underline cursor-pointer"
              >
                Reset Filter
              </button>
            </div>

            <div className={`${showMobileFilters ? 'block' : 'hidden'} sm:block space-y-3`}>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari pemain, klub, negara..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                />
              </div>

              <VisualLeaguePicker
                leagues={leagues}
                value={leagueFilter}
                onChange={(val) => {
                  setLeagueFilter(val);
                  setPage(1);
                }}
                allowAll
                allLabel="Semua Liga & Free Agent"
                allowFreeAgent
                title="Filter Liga / Kompetisi"
              />

              <WorldNationalityPicker
                value={natFilter}
                onChange={(val) => {
                  setNatFilter(val);
                  setPage(1);
                }}
                allowAll
                allLabel={`Semua Negara (${allNationalities.length})`}
                allowLocalForeign
                localFifaCode={localFifaCode}
                options={allNationalities}
                title="Filter Negara Pemain"
              />

              <select
                value={exactPos}
                onChange={(e) => {
                  setExactPos(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-2 text-xs bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
              >
                <option value="ALL">Semua 13 Posisi</option>
                {POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    Posisi: {pos}
                  </option>
                ))}
              </select>
            </div>

            {/* Compact Quick Zone Pills + Free Min/Max Range Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-1">
                {['ALL', 'GK', 'DEF', 'MID', 'ATK'].map((z) => (
                  <button
                    key={z}
                    onClick={() => {
                      setZoneFilter(z);
                      setExactPos('ALL');
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                      zoneFilter === z && exactPos === 'ALL'
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {z}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-500">
                <label className="flex items-center gap-1">
                  OVR
                  <input
                    type="number"
                    min={40}
                    max={99}
                    placeholder="Min"
                    value={minOvr}
                    onChange={(e) => {
                      setMinOvr(e.target.value);
                      setPage(1);
                    }}
                    className="w-12 px-1.5 py-0.5 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={40}
                    max={99}
                    placeholder="Max"
                    value={maxOvr}
                    onChange={(e) => {
                      setMaxOvr(e.target.value);
                      setPage(1);
                    }}
                    className="w-12 px-1.5 py-0.5 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  />
                </label>

                <label className="flex items-center gap-1">
                  Usia
                  <input
                    type="number"
                    min={16}
                    max={45}
                    placeholder="Min"
                    value={minAge}
                    onChange={(e) => {
                      setMinAge(e.target.value);
                      setPage(1);
                    }}
                    className="w-12 px-1.5 py-0.5 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={16}
                    max={45}
                    placeholder="Max"
                    value={maxAge}
                    onChange={(e) => {
                      setMaxAge(e.target.value);
                      setPage(1);
                    }}
                    className="w-12 px-1.5 py-0.5 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  />
                </label>

                <label className="flex items-center gap-1">
                  MV ({mvUnitLabel})
                  <input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Min"
                    value={minMvInput}
                    onChange={(e) => {
                      setMinMvInput(e.target.value);
                      setPage(1);
                    }}
                    className="w-16 px-1.5 py-0.5 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Max"
                    value={maxMvInput}
                    onChange={(e) => {
                      setMaxMvInput(e.target.value);
                      setPage(1);
                    }}
                    className="w-16 px-1.5 py-0.5 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                  />
                </label>
              </div>
            </div>
            </div>
          </section>

          {/* Player Results: Game Cards on Mobile + Table on Desktop */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden">
            {/* Mobile Player Cards */}
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {pagedPlayers.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-400">
                  Tidak ada pemain yang cocok dengan filter ini.
                </div>
              ) : (
                pagedPlayers.map((p) => {
                  const club = p.clubId ? clubMap.get(p.clubId) : undefined;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setInspectPlayerId(p.id)}
                      className="p-3 flex items-center justify-between gap-2.5 active:bg-zinc-50 dark:active:bg-zinc-800/40 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                          <span className="text-sm font-mono font-black leading-none">{p.overall}</span>
                          <span className="text-[8px] font-mono text-zinc-400 mt-0.5">
                            {scoutReports[p.id]
                              ? `${scoutReports[p.id].estimatedPotMin}-${scoutReports[p.id].estimatedPotMax}`
                              : 'POT ?'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <CountryFlag code={p.nationality} size="xs" />
                            <span className="text-xs font-bold truncate max-w-[140px]">{p.name}</span>
                            <span
                              className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded shrink-0 ${posZoneBadge(
                                p.position
                              )}`}
                            >
                              {p.position}
                            </span>
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5 truncate">
                            {club ? club.name : 'Free Agent'} • {p.age}th •{' '}
                            <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                              {p.clubId === null ? 'Gratis' : formatMoney(p.marketValue, currency)}
                            </strong>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setNegoTarget({ mode: 'buy', playerId: p.id });
                        }}
                        disabled={pendingTransfers.some((pt) => pt.playerId === p.id)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 text-white text-[11px] font-black shrink-0 cursor-pointer"
                      >
                        {pendingTransfers.some((pt) => pt.playerId === p.id)
                          ? 'Pra-Kontrak'
                          : p.clubId === null
                          ? 'Rekrut'
                          : windowOpen
                          ? 'Tawar'
                          : 'Pra-Kontrak'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500 select-none">
                    <th
                      onClick={() => toggleSort('name')}
                      className="py-2.5 pl-4 pr-1 text-left cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Pemain {sortBy === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      onClick={() => toggleSort('club')}
                      className="py-2.5 px-1.5 text-left cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Klub {sortBy === 'club' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      onClick={() => toggleSort('position')}
                      className="py-2.5 px-1.5 text-left cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Posisi {sortBy === 'position' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      onClick={() => toggleSort('age')}
                      className="py-2.5 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Usia {sortBy === 'age' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      onClick={() => toggleSort('overall')}
                      className="py-2.5 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      OVR / POT {sortBy === 'overall' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      onClick={() => toggleSort('marketValue')}
                      className="py-2.5 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Market Value {sortBy === 'marketValue' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      onClick={() => toggleSort('wage')}
                      className="py-2.5 px-1.5 text-right hidden sm:table-cell cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Gaji/Mgg {sortBy === 'wage' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="py-2.5 pl-1.5 pr-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-zinc-400">
                        Tidak ada pemain yang cocok dengan filter ini.
                      </td>
                    </tr>
                  ) : (
                    pagedPlayers.map((p) => {
                      const club = p.clubId ? clubMap.get(p.clubId) : undefined;
                      const isForeign = userClub
                        ? isForeignPlayer(p.nationality, userClub.leagueId)
                        : p.nationality !== 'IDN';
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setInspectPlayerId(p.id)}
                          className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                        >
                          <td className="py-2.5 pl-4 pr-1">
                            <div className="flex items-center gap-2">
                              <CountryFlag code={p.nationality} size="sm" />
                              <span className="font-bold hover:underline">{p.name}</span>
                            </div>
                            {p.secondaryPositions.length > 0 && (
                              <div className="text-[10px] font-mono text-zinc-400">
                                Sekunder: {p.secondaryPositions.join(', ')} • Adp {p.adaptability}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-1.5">
                            {club ? (
                              <div className="flex items-center gap-1.5">
                                <ClubBadge club={club} size="xs" />
                                <span className="truncate max-w-[125px]">{club.name}</span>
                              </div>
                            ) : (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                                FREE AGENT
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-1.5">
                            <span
                              className={`text-[10px] font-mono font-black px-1.5 py-0.5 ${posZoneBadge(
                                p.position
                              )}`}
                            >
                              {p.position}
                            </span>
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">{p.age}</td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                            <strong className="text-sm">{p.overall}</strong>
                            <span className="text-zinc-400">
                              {' '}
                              /{' '}
                              {scoutReports[p.id]
                                ? `${scoutReports[p.id].estimatedPotMin}-${scoutReports[p.id].estimatedPotMax}`
                                : '?'}
                            </span>
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                            {p.clubId === null ? (
                              <span className="text-emerald-600 font-bold">Gratis</span>
                            ) : (
                              formatMoney(p.marketValue, currency)
                            )}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-zinc-500 hidden sm:table-cell">
                            {formatMoney(p.wage, currency)}
                          </td>
                          <td className="py-2.5 pl-1.5 pr-4 text-right">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setNegoTarget({ mode: 'buy', playerId: p.id });
                              }}
                              disabled={pendingTransfers.some((pt) => pt.playerId === p.id)}
                              className="px-2.5 py-1 bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-35 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {pendingTransfers.some((pt) => pt.playerId === p.id)
                                ? 'Pra-Kontrak'
                                : p.clubId === null
                                ? 'Rekrut'
                                : windowOpen
                                ? 'Negosiasi'
                                : 'Pra-Kontrak'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-zinc-500">
                Menampilkan {filteredMarket.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredMarket.length)} dari {filteredMarket.length}{' '}
                pemain
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <span className="px-2 font-bold">
                  {safePage} / {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Contracts & Sell Tab */}
      {tab === 'contracts' && (
        <div className="space-y-4">
          {/* Auto Transfer-List Criteria Panel */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <div>
                <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Auto Masuk Daftar Jual (Kriteria Skuad)
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Masukkan pemain ke Daftar Jual otomatis jika memenuhi salah satu kriteria di bawah
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoTransferListConfig.excludeStartingXi}
                    onChange={(e) =>
                      setAutoTransferListConfig({ excludeStartingXi: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  <span>Kecuali Starting XI</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const res = applyAutoTransferListNow();
                    setAutoSellMsg(res.message);
                  }}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  Terapkan Sekarang
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500">OVR ≤ (0=Off)</span>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={autoTransferListConfig.maxOvr ?? 0}
                  onChange={(e) =>
                    setAutoTransferListConfig({ maxOvr: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full p-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500">Usia ≥ (0=Off)</span>
                <input
                  type="number"
                  min={0}
                  max={45}
                  value={autoTransferListConfig.minAge ?? 0}
                  onChange={(e) =>
                    setAutoTransferListConfig({ minAge: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full p-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500">Potensi ≤ (0=Off)</span>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={autoTransferListConfig.maxPotential ?? 0}
                  onChange={(e) =>
                    setAutoTransferListConfig({
                      maxPotential: Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="w-full p-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500">Sisa Kontrak ≤ Thn</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={autoTransferListConfig.maxContractYears ?? 0}
                  onChange={(e) =>
                    setAutoTransferListConfig({
                      maxContractYears: Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="w-full p-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                />
              </label>
            </div>
            {autoSellMsg && (
              <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {autoSellMsg}
              </div>
            )}
          </section>

        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden space-y-2">
          {sellMsg && (
            <div className="mx-3 mt-3 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 text-xs font-semibold">
              {sellMsg}
            </div>
          )}
          {/* Mobile Contract Cards */}
          <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {userSquad.map((p) => {
              const isListed = transferListedIds.includes(p.id);
              const onCooldown = isPlayerOnCooldown(p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => setInspectPlayerId(p.id)}
                  className="p-3 space-y-2 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                        <span className="text-sm font-mono font-black leading-none">{p.overall}</span>
                        <span className="text-[8px] font-mono text-zinc-400 mt-0.5">{p.position}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <CountryFlag code={p.nationality} size="xs" />
                          <span className="text-xs font-bold truncate max-w-[140px]">{p.name}</span>
                          {isListed && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[9px] font-mono font-black shrink-0">
                              DAFTAR JUAL
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                          <span className={p.contractYears <= 1 ? 'text-red-600 font-black' : ''}>
                            {p.contractYears} thn
                          </span>{' '}
                          • {formatMoney(p.wage, currency)}/mgg • MV {formatMoney(p.marketValue, currency)}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setNegoTarget({ mode: 'renew', playerId: p.id });
                      }}
                      className="py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[10px] font-bold cursor-pointer"
                    >
                      Kontrak
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleList(p);
                      }}
                      disabled={onCooldown && !isListed}
                      className={`py-1.5 rounded-lg text-[10px] font-bold cursor-pointer disabled:opacity-35 ${
                        isListed
                          ? 'bg-amber-500 text-zinc-950'
                          : 'border border-amber-400 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {isListed ? 'Cabut Jual' : 'Daftar Jual'}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSell(p);
                      }}
                      disabled={onCooldown}
                      className="py-1.5 rounded-lg bg-red-600 disabled:opacity-35 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Jual (55%)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                  <th className="py-2.5 pl-4 pr-1 text-left">Pemain</th>
                  <th className="py-2.5 px-1.5 text-left">Pos</th>
                  <th className="py-2.5 px-1.5 text-right">Usia</th>
                  <th className="py-2.5 px-1.5 text-right">OVR</th>
                  <th className="py-2.5 px-1.5 text-right">Kontrak</th>
                  <th className="py-2.5 px-1.5 text-right">Gaji/Mgg</th>
                  <th className="py-2.5 px-1.5 text-right">Market Value</th>
                  <th className="py-2.5 pl-1.5 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {userSquad.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setInspectPlayerId(p.id)}
                    className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                  >
                    <td className="py-2.5 pl-4 pr-1 font-semibold">
                      <div className="flex items-center gap-2">
                        <CountryFlag code={p.nationality} size="sm" />
                        <span className="hover:underline">{p.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5">
                      <span
                        className={`text-[10px] font-mono font-black px-1.5 py-0.5 ${posZoneBadge(
                          p.position
                        )}`}
                      >
                        {p.position}
                      </span>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono">{p.age}</td>
                    <td className="py-2.5 px-1.5 text-right font-mono font-black">{p.overall}</td>
                    <td className="py-2.5 px-1.5 text-right font-mono">
                      <span className={p.contractYears <= 1 ? 'text-red-600 font-black' : ''}>
                        {p.contractYears} thn
                      </span>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono">
                      {formatMoney(p.wage, currency)}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono">
                      {formatMoney(p.marketValue, currency)}
                    </td>
                    <td className="py-2.5 pl-1.5 pr-4 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setNegoTarget({ mode: 'renew', playerId: p.id });
                          }}
                          className="px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-semibold cursor-pointer"
                        >
                          Kontrak
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleList(p);
                          }}
                          disabled={isPlayerOnCooldown(p.id) && !transferListedIds.includes(p.id)}
                          className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-35 ${
                            transferListedIds.includes(p.id)
                              ? 'bg-amber-500 text-zinc-950'
                              : 'border border-amber-500 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                          }`}
                          title="Masukkan ke Daftar Jual agar klub lain mengirim tawaran 85–120% Market Value ke Berita & Info"
                        >
                          {transferListedIds.includes(p.id) ? 'Di Daftar Jual' : '+ Daftar Jual'}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSell(p);
                          }}
                          disabled={isPlayerOnCooldown(p.id)}
                          title="Jual instan kapan saja dengan potongan 55% Market Value (untuk harga penuh gunakan Daftar Jual)"
                          className="px-2.5 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-35 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Jual Cepat (55%)
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        </div>
      )}

      {/* Scouting (Pencari Bakat) Tab */}
      {tab === 'scouting' && (
        <div className="space-y-4">
          {scoutFeedback && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 rounded-xl sm:rounded-none text-xs font-semibold">
              {scoutFeedback}
            </div>
          )}

          {/* Hired Scouts & Mission Dispatch */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Tim Pencari Bakat Klub ({hiredScouts.length}/3)
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Pencari bakat digaji mingguan. Kualitas bintang menentukan akurasi estimasi potensi pemain.
                </p>
              </div>
              <div className="text-xs font-mono">
                Total Gaji Scout:{' '}
                <strong>
                  {formatMoney(
                    hiredScouts.reduce((s, sc) => s + sc.weeklyWageEur, 0),
                    currency
                  )}
                  /mgg
                </strong>
              </div>
            </div>

            {hiredScouts.length === 0 ? (
              <div className="p-4 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
                Belum ada pencari bakat. Rekrut minimal 1 pencari bakat di bawah untuk membuka laporan potensi pemain!
              </div>
            ) : (
              <div className="space-y-3">
                {/* Search Criteria Bar */}
                <div className="p-3 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[10px] font-mono font-bold uppercase text-zinc-500">
                      Kriteria Misi Pencarian Bakat (2 Pekan)
                    </div>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      Scout 4★–5★ fokus menemukan hidden gem &amp; wonderkid berpotensi tinggi sesuai filter
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-zinc-500">ZONA</span>
                      <select
                        value={scoutZone}
                        onChange={(e) =>
                          setScoutZone(e.target.value as 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK')
                        }
                        className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 font-mono"
                      >
                        <option value="ALL">Semua</option>
                        <option value="GK">GK</option>
                        <option value="DEF">DEF</option>
                        <option value="MID">MID</option>
                        <option value="ATK">ATK</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-zinc-500">MIN USIA</span>
                      <input
                        type="number"
                        min={15}
                        max={40}
                        value={scoutMinAge}
                        onChange={(e) => setScoutMinAge(Number(e.target.value))}
                        className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-zinc-500">MAX USIA</span>
                      <select
                        value={scoutMaxAge}
                        onChange={(e) => setScoutMaxAge(Number(e.target.value))}
                        className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 font-mono"
                      >
                        <option value={19}>≤ 19 th</option>
                        <option value={21}>≤ 21 th</option>
                        <option value={23}>≤ 23 th</option>
                        <option value={26}>≤ 26 th</option>
                        <option value={35}>Bebas</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-zinc-500">MIN OVR</span>
                      <input
                        type="number"
                        min={45}
                        max={95}
                        value={scoutMinOvr}
                        onChange={(e) => setScoutMinOvr(Number(e.target.value))}
                        className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-zinc-500">MAX OVR SKRG</span>
                      <input
                        type="number"
                        min={50}
                        max={99}
                        value={scoutMaxOvr}
                        onChange={(e) => setScoutMaxOvr(Number(e.target.value))}
                        className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 font-mono"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono text-zinc-500 block">NEGARA</span>
                      <WorldNationalityPicker
                        value={scoutNationality}
                        onChange={(val) => setScoutNationality(val)}
                        allowAll
                        allLabel="Semua Negara"
                        options={allNationalities}
                        title="Pilih Negara Target Scouting"
                      />
                    </div>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-zinc-500">MAX HARGA</span>
                      <select
                        value={scoutMaxMvEur}
                        onChange={(e) => setScoutMaxMvEur(Number(e.target.value))}
                        className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 font-mono"
                      >
                        <option value={0}>Bebas</option>
                        <option value={500_000}>≤ {formatMoney(500_000, currency)}</option>
                        <option value={1_500_000}>≤ {formatMoney(1_500_000, currency)}</option>
                        <option value={5_000_000}>≤ {formatMoney(5_000_000, currency)}</option>
                        <option value={15_000_000}>≤ {formatMoney(15_000_000, currency)}</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* Hired Scout Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {hiredScouts.map((sc) => {
                    const activeTask = scoutAssignments.find((a) => a.scoutId === sc.id);
                    return (
                      <div
                        key={sc.id}
                        className="border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-3 space-y-2.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-bold text-xs">
                              <CountryFlag code={sc.nationality} size="xs" />
                              <span>{sc.name}</span>
                            </div>
                            <span className="text-[11px] font-mono font-black text-amber-500 flex items-center gap-0.5">
                              {sc.stars}
                              <Star className="w-3 h-3 fill-amber-500" />
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            Akurasi: {sc.judgingPotential}/100 • Gaji {formatMoney(sc.weeklyWageEur, currency)}/mgg
                          </div>
                          {activeTask ? (
                            <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold pt-1">
                              {activeTask.type === 'PLAYER'
                                ? `Memantau ${activeTask.targetPlayerName} (selesai P${activeTask.completesMatchday})`
                                : `Mencari bakat ${activeTask.searchZone} (selesai P${activeTask.completesMatchday})`}
                            </div>
                          ) : (
                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold pt-1">
                              Siap ditugaskan
                            </div>
                          )}
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => {
                              const res = assignScoutToSearch(sc.id, {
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
                            disabled={sc.status !== 'IDLE'}
                            className="flex-1 py-1.5 rounded-lg sm:rounded-none bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Cari Bakat
                          </button>
                          <button
                            onClick={() => fireScout(sc.id)}
                            className="px-2.5 py-1.5 rounded-lg sm:rounded-none border border-red-300 dark:border-red-800 text-red-600 text-[11px] font-bold cursor-pointer"
                          >
                            Pecat
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Hire Available Scouts */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                Rekrut Pencari Bakat Baru ({season})
              </h2>
              <span className="text-[10px] font-mono text-zinc-400">
                Daftar &amp; kualitas pencari bakat diperbarui tiap musim
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {availableScouts
                .filter((sc) => !hiredScouts.some((h) => h.id === sc.id))
                .map((sc) => (
                  <div
                    key={sc.id}
                    className="border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <CountryFlag code={sc.nationality} size="xs" />
                        <span className="truncate">{sc.name}</span>
                        <span className="text-[11px] font-mono font-black text-amber-500 shrink-0">
                          {sc.stars}★
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                        Akurasi {sc.judgingPotential}% • Gaji {formatMoney(sc.weeklyWageEur, currency)}/mgg
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400">
                        Biaya Rekrut: {formatMoney(sc.hiringFeeEur, currency)}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        const res = hireScout(sc);
                        setScoutFeedback(res.message);
                      }}
                      disabled={hiredScouts.length >= 3 || userClub.budget < sc.hiringFeeEur}
                      className="px-3 py-1.5 rounded-lg sm:rounded-none bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 disabled:opacity-35 text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Rekrut
                    </button>
                  </div>
                ))}
            </div>
          </section>

          {/* Per-Mission Scout History Archive (Valid 2 Seasons) */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Riwayat Misi Scouting ({scoutHistory.length} Misi • Berlaku 2 Musim)
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Setiap hasil pencarian/pemantauan dipisah per misi dan otomatis kedaluwarsa setelah 2 musim.
                </p>
              </div>
            </div>

            {scoutHistory.length === 0 && Object.keys(scoutReports).length === 0 ? (
              <p className="text-xs text-zinc-400">
                Belum ada laporan pencari bakat. Kirim pencari bakat dari profil pemain atau misi pencarian di atas.
              </p>
            ) : scoutHistory.length > 0 ? (
              <div className="space-y-3">
                {scoutHistory.map((mission) => {
                  const remSeasons = getScoutRemainingSeasons(mission.season, season);
                  return (
                    <div
                      key={mission.id}
                      className="border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none overflow-hidden"
                    >
                      <div className="px-3.5 py-2.5 bg-zinc-50 dark:bg-[#0F1216] border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold flex flex-wrap items-center gap-1.5">
                            <span>{mission.criteriaLabel}</span>
                            <span className="text-[10px] font-mono text-zinc-500 font-normal">
                              • {mission.scoutName} ({mission.scoutStars}★)
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400">
                            Musim {mission.season} • Pekan {mission.matchday} • {mission.reports.length} Pemain
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono font-bold shrink-0 ${
                            remSeasons >= 2
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          Valid {remSeasons} musim (s/d {mission.expiresAfterSeason})
                        </span>
                      </div>

                      {mission.reports.length === 0 ? (
                        <div className="p-3 text-xs text-zinc-400">
                          Tidak ada pemain ditemukan pada misi ini.
                        </div>
                      ) : (
                        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 px-3.5">
                          {[...mission.reports]
                            .sort((a, b) => b.estimatedPotMid - a.estimatedPotMid)
                            .map((rep) => {
                              const pl = players.find((x) => x.id === rep.playerId);
                              if (!pl) return null;
                              const c = pl.clubId ? clubMap.get(pl.clubId) : undefined;
                              return (
                                <div
                                  key={`${mission.id}-${rep.playerId}`}
                                  onClick={() => setInspectPlayerId(pl.id)}
                                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-mono font-black flex items-center justify-center shrink-0">
                                      {rep.grade}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 font-bold">
                                        <CountryFlag code={pl.nationality} size="xs" />
                                        <span className="truncate">{pl.name}</span>
                                        <span className="font-mono text-[10px] text-zinc-500">
                                          {pl.position} • {pl.age}th • OVR {pl.overall}
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-zinc-500 truncate">
                                        {c ? c.name : 'Free Agent'} • Est. Potensi{' '}
                                        <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                                          {rep.estimatedPotMin}–{rep.estimatedPotMax}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setNegoTarget({ mode: 'buy', playerId: pl.id });
                                    }}
                                    disabled={!windowOpen && pl.clubId !== null}
                                    className="px-2.5 py-1 rounded-lg sm:rounded-none bg-zinc-950 dark:bg-emerald-600 text-white disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                                  >
                                    Negosiasi
                                  </button>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {Object.values(scoutReports)
                  .sort((a, b) => b.estimatedPotMid - a.estimatedPotMid)
                  .map((rep) => {
                    const pl = players.find((x) => x.id === rep.playerId);
                    if (!pl) return null;
                    const c = pl.clubId ? clubMap.get(pl.clubId) : undefined;
                    return (
                      <div
                        key={rep.playerId}
                        onClick={() => setInspectPlayerId(pl.id)}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-mono font-black flex items-center justify-center shrink-0">
                            {rep.grade}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-bold">
                              <CountryFlag code={pl.nationality} size="xs" />
                              <span className="truncate">{pl.name}</span>
                              <span className="font-mono text-[10px] text-zinc-500">
                                {pl.position} • {pl.age}th • OVR {pl.overall}
                              </span>
                            </div>
                            <div className="text-[10px] text-zinc-500 truncate">
                              {c ? c.name : 'Free Agent'} • Est. Potensi{' '}
                              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                                {rep.estimatedPotMin}–{rep.estimatedPotMax}
                              </strong>{' '}
                              ({rep.scoutName} {rep.scoutStars}★ • Valid {getScoutRemainingSeasons(rep.season, season)} musim)
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setNegoTarget({ mode: 'buy', playerId: pl.id });
                          }}
                          disabled={!windowOpen && pl.clubId !== null}
                          className="px-2.5 py-1 rounded-lg sm:rounded-none bg-zinc-950 dark:bg-emerald-600 text-white disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                        >
                          Negosiasi
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Transfer News Tab */}
      {tab === 'news' && (() => {
        const clubByName = new Map(clubs.map((c) => [c.name, c]));
        const userCountryCode = getCountryByLeagueId(userClub.leagueId).code;
        const filteredTransferNews = transferNews.filter((item) => {
          const fromC = clubByName.get(item.fromClubName);
          const toC = clubByName.get(item.toClubName);
          if (newsFilter === 'OWN') {
            if (item.toClubName !== userClub.name && item.fromClubName !== userClub.name) {
              return false;
            }
          } else if (newsFilter === 'LOCAL') {
            const fromLocal = fromC && getCountryByLeagueId(fromC.leagueId).code === userCountryCode;
            const toLocal = toC && getCountryByLeagueId(toC.leagueId).code === userCountryCode;
            if (!fromLocal && !toLocal) return false;
          } else if (newsFilter === 'PAID') {
            if (item.feeEur <= 0 || item.type === 'LOAN') return false;
          } else if (newsFilter === 'LOAN') {
            if (item.type !== 'LOAN') return false;
          } else if (newsFilter === 'FREE_AGENT') {
            if (item.feeEur > 0 && item.type !== 'FREE_AGENT') return false;
          }
          if (newsLeagueFilter !== 'ALL') {
            if (fromC?.leagueId !== newsLeagueFilter && toC?.leagueId !== newsLeagueFilter) {
              return false;
            }
          }
          return true;
        });

        const activeNewsLeagues = leagues.filter((lg) =>
          transferNews.some((item) => {
            const fc = clubByName.get(item.fromClubName);
            const tc = clubByName.get(item.toClubName);
            return fc?.leagueId === lg.id || tc?.leagueId === lg.id;
          })
        );

        return (
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
            <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['ALL', `Semua (${transferNews.length})`],
                    ['LOCAL', 'Liga Lokal'],
                    ['OWN', 'Klub Saya'],
                    ['PAID', 'Transfer Permanen'],
                    ['LOAN', `Pinjaman (${transferNews.filter((x) => x.type === 'LOAN').length})`],
                    ['FREE_AGENT', 'Free Agent'],
                  ] as const
                ).map(([fk, label]) => (
                  <button
                    key={fk}
                    onClick={() => setNewsFilter(fk)}
                    className={`px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                      newsFilter === fk
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {activeNewsLeagues.length > 0 && (
                <div className="w-full sm:w-56">
                  <VisualLeaguePicker
                    leagues={activeNewsLeagues}
                    value={newsLeagueFilter}
                    onChange={(val) => setNewsLeagueFilter(val)}
                    allowAll
                    allLabel="Semua Liga"
                    title="Filter Liga Berita Transfer"
                  />
                </div>
              )}
            </div>

            {filteredTransferNews.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                Tidak ada aktivitas transfer yang cocok dengan filter ini.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredTransferNews.map((item) => {
                  const fromC = clubByName.get(item.fromClubName);
                  const toC = clubByName.get(item.toClubName);
                  const matchedPlayer =
                    players.find(
                      (p) =>
                        p.name === item.playerName &&
                        p.position === item.position &&
                        (toC ? p.clubId === toC.id : true)
                    ) ??
                    players.find((p) => p.name === item.playerName && p.position === item.position) ??
                    players.find((p) => p.name === item.playerName);
                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-mono text-[10px] text-zinc-400 mr-2">
                          {item.matchday === 0 ? 'Pra-Musim' : `Pekan ${item.matchday}`}
                        </span>
                        {item.type === 'LOAN' && (
                          <span className="px-1.5 py-0.5 mr-1.5 text-[9px] font-mono font-black uppercase bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                            Pinjaman
                          </span>
                        )}
                        {matchedPlayer ? (
                          <button
                            type="button"
                            onClick={() => setInspectPlayerId(matchedPlayer.id)}
                            className="font-bold hover:underline cursor-pointer text-left"
                          >
                            {item.playerName}
                          </button>
                        ) : (
                          <strong>{item.playerName}</strong>
                        )}{' '}
                        <span className="font-mono text-[10px] text-zinc-500">({item.position})</span>{' '}
                        {item.type === 'LOAN' ? 'dipinjam dari' : 'pindah dari'}{' '}
                        {fromC ? (
                          <button
                            type="button"
                            onClick={() => openClubProfile(fromC.id)}
                            className="text-zinc-500 hover:underline cursor-pointer"
                          >
                            {item.fromClubName}
                          </button>
                        ) : (
                          <span className="text-zinc-500">{item.fromClubName}</span>
                        )}{' '}
                        ke{' '}
                        {toC ? (
                          <button
                            type="button"
                            onClick={() => openClubProfile(toC.id)}
                            className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {item.toClubName}
                          </button>
                        ) : (
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {item.toClubName}
                          </strong>
                        )}
                      </div>
                      <span className="font-mono font-bold shrink-0">
                        {item.feeEur > 0 ? formatMoney(item.feeEur, currency) : 'Gratis'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}
