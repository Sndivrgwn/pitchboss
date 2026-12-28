'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  FileSignature,
  Globe,
  Newspaper,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { PlayerProfileModal } from '@/components/PlayerProfileModal';
import {
  AFC_ZONE_LABELS,
  AFC_ZONES_ORDER,
  getCountryByLeagueId,
} from '@/lib/constants/countries';
import {
  countForeignPlayers,
  getForeignPlayerLimit,
  isForeignPlayer,
  isTransferWindowOpen,
} from '@/lib/engine/managementEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import { POSITIONS, type Player } from '@/lib/types/game';
import { CURRENCY_RATES, formatMoney } from '@/lib/utils/currency';
import { getCountryName, normalizeNationalityCode } from '@/lib/utils/flags';
import { POSITION_ZONE } from '@/lib/utils/positions';

const PAGE_SIZE = 15;

type SortField = 'name' | 'club' | 'position' | 'age' | 'overall' | 'potential' | 'marketValue' | 'wage';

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
    currentMatchday,
    userClubId,
    leagues,
    clubs,
    players,
    registeredForeignIds,
    transferNews,
    sellUserPlayer,
  } = useGameStore();

  const [tab, setTab] = useState<'market' | 'contracts' | 'news'>('market');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [exactPos, setExactPos] = useState<string>('ALL');
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL'); // 'ALL' | 'FREE' | <leagueId>
  const [natFilter, setNatFilter] = useState<string>('ALL'); // 'ALL' | 'LOCAL' | 'FOREIGN' | <canonicalFifaCode>
  const [minOvr, setMinOvr] = useState<string>('');
  const [maxOvr, setMaxOvr] = useState<string>('');
  const [minAge, setMinAge] = useState<string>('');
  const [maxAge, setMaxAge] = useState<string>('');
  const [minMvInput, setMinMvInput] = useState<string>('');
  const [maxMvInput, setMaxMvInput] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortField>('overall');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState<number>(1);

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
  const [sellMsg, setSellMsg] = useState<string | null>(null);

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
        if (p.clubId === userClubId) return false;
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
        if (sortBy === 'potential') return (a.potential - b.potential) * dir || b.overall - a.overall;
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
    setTimeout(() => setSellMsg(null), 3000);
  };

  return (
    <div className="space-y-5">
      <PlayerProfileModal playerId={inspectPlayerId} onClose={() => setInspectPlayerId(null)} />

      {/* Top Status Strip: Window + Foreign Quota + Budget */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex items-center gap-3">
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
                ? `Pekan ${currentMatchday} — Bebas beli, jual, dan rekrut Free Agent.`
                : 'Buka kembali Pekan 1–4 & 17–20. Hanya Free Agent yang tersedia.'}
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

      {/* Sub Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        {[
          { id: 'market', label: `Bursa Pemain (${filteredMarket.length})`, icon: ArrowLeftRight },
          { id: 'contracts', label: `Jual & Kontrak (${userSquad.length})`, icon: FileSignature },
          { id: 'news', label: `Berita Bursa (${transferNews.length})`, icon: Newspaper },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as 'market' | 'contracts' | 'news')}
              className={`px-3.5 py-2 text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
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
        <div className="space-y-4">
          {/* Structured Filter Panel */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase text-zinc-500">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Filter Pencarian Pemain
              </div>
              <button
                onClick={resetFilters}
                className="text-[11px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 underline cursor-pointer"
              >
                Reset Filter
              </button>
            </div>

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

              <select
                value={leagueFilter}
                onChange={(e) => {
                  setLeagueFilter(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-2 text-xs bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
              >
                <option value="ALL">Semua Liga & Free Agent</option>
                <option value="FREE">Free Agent (Tanpa Klub)</option>
                {AFC_ZONES_ORDER.map((z) => {
                  const zoneLeagues = leagues.filter((lg) => {
                    const ct = getCountryByLeagueId(lg.id);
                    return ct.zone === z;
                  });
                  if (zoneLeagues.length === 0) return null;
                  return (
                    <optgroup key={z} label={AFC_ZONE_LABELS[z]}>
                      {zoneLeagues.map((lg) => (
                        <option key={lg.id} value={lg.id}>
                          {lg.country} — {lg.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>

              <select
                value={natFilter}
                onChange={(e) => {
                  setNatFilter(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-2 text-xs bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
              >
                <option value="ALL">Semua Negara ({allNationalities.length})</option>
                <option value="LOCAL">Pemain Lokal ({localFifaCode})</option>
                <option value="FOREIGN">Semua Pemain Asing</option>
                <optgroup label="Pilih Negara Spesifik">
                  {allNationalities.map((n) => (
                    <option key={n.code} value={n.code}>
                      {n.name} ({n.count})
                    </option>
                  ))}
                </optgroup>
              </select>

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
          </section>

          {/* Player Results Table + Pagination */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
            <div className="overflow-x-auto">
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
                            <span className="text-zinc-400"> / {p.potential}</span>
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
                                setInspectPlayerId(p.id);
                              }}
                              className="px-2.5 py-1 bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {p.clubId === null ? 'Rekrut' : 'Profil / Tawar'}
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
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 space-y-2">
          {sellMsg && (
            <div className="mx-3 mt-3 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 text-xs font-semibold">
              {sellMsg}
            </div>
          )}
          <div className="overflow-x-auto">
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
                            setInspectPlayerId(p.id);
                          }}
                          className="px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-semibold cursor-pointer"
                        >
                          Kontrak
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSell(p);
                          }}
                          disabled={!windowOpen}
                          className="px-2.5 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-35 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Jual
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Transfer News Tab */}
      {tab === 'news' && (
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          {transferNews.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              Belum ada aktivitas transfer musim ini.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {transferNews.map((item) => (
                <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono text-[10px] text-zinc-400 mr-2">
                      Pekan {item.matchday}
                    </span>
                    <strong>{item.playerName}</strong>{' '}
                    <span className="font-mono text-[10px] text-zinc-500">({item.position})</span>{' '}
                    pindah dari <span className="text-zinc-500">{item.fromClubName}</span> ke{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {item.toClubName}
                    </strong>
                  </div>
                  <span className="font-mono font-bold shrink-0">
                    {item.feeEur > 0 ? formatMoney(item.feeEur, currency) : 'Gratis'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
