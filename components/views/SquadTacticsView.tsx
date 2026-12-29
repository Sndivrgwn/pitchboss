'use client';

import { useMemo, useState } from 'react';
import { ArrowUpDown, GripVertical, RefreshCw, Sparkles, X } from 'lucide-react';
import { CountryFlag } from '@/components/CountryFlag';
import { PlayerProfileModal } from '@/components/PlayerProfileModal';
import { FORMATIONS } from '@/lib/constants/formations';
import {
  countForeignPlayers,
  getForeignQuotaRules,
  isForeignPlayer,
  isTransferWindowOpen,
  MIN_SQUAD_SIZE,
  type AutoPickMode,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import {
  FORMATION_IDS,
  type FormationId,
  type Mentality,
  type Player,
  type Position,
} from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';
import { getEffectiveSlotRating, getPositionFit, type PositionFitResult } from '@/lib/utils/positions';

const POSITION_ORDER: Record<Position, number> = {
  GK: 1,
  LB: 2,
  CB: 3,
  RB: 4,
  CDM: 5,
  CM: 6,
  LM: 7,
  RM: 8,
  CAM: 9,
  LW: 10,
  RW: 11,
  CF: 12,
  ST: 13,
};

type SortKey =
  | 'default'
  | 'name'
  | 'position'
  | 'overall'
  | 'adaptability'
  | 'stamina'
  | 'appearances'
  | 'marketValue'
  | 'contractYears'
  | 'wage'
  | 'rating';

function fitBadgeStyle(fit: PositionFitResult['fit']) {
  switch (fit) {
    case 'NATURAL':
      return 'bg-emerald-600 text-white border-emerald-700';
    case 'SECONDARY':
      return 'bg-sky-600 text-white border-sky-700';
    case 'ADEQUATE':
      return 'bg-amber-500 text-zinc-950 border-amber-600';
    case 'OUT_OF_POSITION':
    case 'EMERGENCY_GK':
      return 'bg-red-600 text-white border-red-700';
  }
}

const AUTO_PICK_OPTIONS: { id: AutoPickMode; label: string; short: string }[] = [
  { id: 'OVR', label: 'OVR Terbaik', short: 'OVR' },
  { id: 'FRESHNESS', label: 'Kesegaran (Stamina)', short: 'Segar' },
  { id: 'YOUTH', label: 'Usia Muda (Potensi)', short: 'Muda' },
  { id: 'FORM', label: 'Performa & Rating', short: 'Form' },
  { id: 'LEAST_PLAYED', label: 'Main Paling Sedikit', short: 'Rotasi' },
  { id: 'BALANCED', label: 'Seimbang', short: 'Seimbang' },
];

export function SquadTacticsView() {
  const {
    language,
    currency,
    currentMatchday,
    userClubId,
    clubs,
    players,
    afcTournaments,
    registeredForeignIds,
    autoPickMode,
    setUserFormation,
    setUserMentality,
    assignPlayerToSlot,
    setAutoPickMode,
    autoPickUserLineup,
    toggleForeignRegistration,
  } = useGameStore();
  const t = getT(language);

  const [mobilePane, setMobilePane] = useState<'pitch' | 'squad'>('pitch');
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);
  const [inspectPlayerId, setInspectPlayerId] = useState<string | null>(null);
  const [regMsg, setRegMsg] = useState<string | null>(null);
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const userClub = clubs.find((c) => c.id === userClubId);
  const squad = useMemo(
    () => players.filter((p) => p.clubId === userClubId),
    [players, userClubId]
  );

  const playersById = useMemo(
    () => new Map<string, Player>(squad.map((p) => [p.id, p])),
    [squad]
  );

  const totalMarketValue = useMemo(
    () => squad.reduce((sum, p) => sum + p.marketValue, 0),
    [squad]
  );

  if (!userClub) return null;

  const formDef = FORMATIONS[userClub.tactics.formation];
  const lineup = userClub.tactics.lineup;
  const benchSet = new Set(userClub.tactics.bench);

  const starterSlotOrder = new Map<string, number>();
  const starterSlotByPlayerId = new Map<string, string>();
  formDef.slots.forEach((slot, idx) => {
    const pid = lineup[slot.slotKey];
    if (pid) {
      starterSlotByPlayerId.set(pid, slot.slotKey);
      starterSlotOrder.set(pid, idx);
    }
  });

  // Compute Starting XI OVR & pre-match penalty warnings
  const xiStats = (() => {
    let ovrSum = 0;
    let effSum = 0;
    let stamSum = 0;
    let outOfPos = 0;
    let count = 0;
    for (const slot of formDef.slots) {
      const pid = lineup[slot.slotKey];
      const p = pid ? playersById.get(pid) : undefined;
      if (!p) continue;
      count += 1;
      ovrSum += p.overall;
      effSum += getEffectiveSlotRating(p, slot.position);
      stamSum += p.stamina;
      const fit = getPositionFit(p, slot.position);
      if (fit.fit === 'OUT_OF_POSITION' || fit.fit === 'EMERGENCY_GK') outOfPos += 1;
    }
    return {
      xiOvr: count ? Math.round(ovrSum / count) : 0,
      xiEff: count ? Math.round(effSum / count) : 0,
      avgStamina: count ? Math.round(stamSum / count) : 0,
      outOfPos,
    };
  })();

  const selectedSlotDef = selectedSlotKey
    ? formDef.slots.find((s) => s.slotKey === selectedSlotKey)
    : undefined;

  const handleToggleSort = (key: SortKey) => {
    if (sortKey === key) {
      if (key === 'default') return;
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'position' ? 'asc' : 'desc');
    }
  };

  const filteredAndSortedSquad = useMemo(() => {
    const filtered = squad.filter((p) => {
      if (posFilter === 'ALL') return true;
      if (posFilter === 'DEF') return ['LB', 'RB', 'CB'].includes(p.position);
      if (posFilter === 'MID') return ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.position);
      if (posFilter === 'ATK') return ['LW', 'RW', 'CF', 'ST'].includes(p.position);
      return p.position === posFilter;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortKey === 'default') {
        const aIsXI = starterSlotOrder.has(a.id);
        const bIsXI = starterSlotOrder.has(b.id);
        if (aIsXI && bIsXI) {
          return (starterSlotOrder.get(a.id) ?? 99) - (starterSlotOrder.get(b.id) ?? 99);
        }
        if (aIsXI !== bIsXI) return aIsXI ? -1 : 1;

        const aIsBench = benchSet.has(a.id);
        const bIsBench = benchSet.has(b.id);
        if (aIsBench !== bIsBench) return aIsBench ? -1 : 1;

        const posDiff = POSITION_ORDER[a.position] - POSITION_ORDER[b.position];
        if (posDiff !== 0) return posDiff;
        return b.overall - a.overall;
      }

      const mult = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'name':
          return a.name.localeCompare(b.name) * mult;
        case 'position':
          return (POSITION_ORDER[a.position] - POSITION_ORDER[b.position]) * mult;
        case 'overall':
          return (a.overall - b.overall) * mult;
        case 'adaptability':
          return (a.adaptability - b.adaptability) * mult;
        case 'stamina':
          return (a.stamina - b.stamina) * mult;
        case 'appearances':
          return (a.seasonStats.appearances - b.seasonStats.appearances) * mult;
        case 'marketValue':
          return (a.marketValue - b.marketValue) * mult;
        case 'contractYears':
          return (a.contractYears - b.contractYears) * mult;
        case 'wage':
          return (a.wage - b.wage) * mult;
        case 'rating':
          return (a.seasonStats.avgRating - b.seasonStats.avgRating) * mult;
      }
    });
    return sorted;
  }, [squad, posFilter, sortKey, sortDir, starterSlotOrder, benchSet]);

  const handleAssign = (playerId: string) => {
    if (!selectedSlotKey) return;
    assignPlayerToSlot(selectedSlotKey, playerId);
    setSelectedSlotKey(null);
    setMobilePane('pitch');
  };

  const handleDragStartPlayer = (e: React.DragEvent, playerId: string) => {
    e.dataTransfer.setData('text/plain', playerId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const isNextMatchAfc = useMemo(
    () =>
      afcTournaments.some((tr) =>
        tr.matches.some(
          (m) =>
            !m.played &&
            m.matchdayTrigger === currentMatchday &&
            (m.homeClubId === userClub.id || m.awayClubId === userClub.id)
        )
      ),
    [afcTournaments, currentMatchday, userClub.id]
  );

  const regForeignSet = new Set(registeredForeignIds);
  const windowOpen = isTransferWindowOpen(currentMatchday);
  const fRules = getForeignQuotaRules(userClub.leagueId);
  const foreignLimit = fRules.maxRegistered;
  const totalForeignInSquad = countForeignPlayers(players, userClub.id, userClub.leagueId);
  const foreignInXI = Object.values(lineup).filter((pid) => {
    const p = playersById.get(pid);
    return p && isForeignPlayer(p.nationality, userClub.leagueId);
  }).length;

  const handleToggleReg = (pid: string) => {
    const res = toggleForeignRegistration(pid);
    setRegMsg(res.message);
    setTimeout(() => setRegMsg(null), 2800);
  };

  const handleDropOnSlot = (e: React.DragEvent, targetSlotKey: string) => {
    e.preventDefault();
    setDragOverSlotKey(null);
    const draggedPlayerId = e.dataTransfer.getData('text/plain');
    if (!draggedPlayerId) return;
    const p = playersById.get(draggedPlayerId);
    if (!p || p.injuryWeeks > 0 || p.suspendedMatches > 0) return;
    if (!isNextMatchAfc && isForeignPlayer(p.nationality, userClub.leagueId) && !regForeignSet.has(p.id)) return;
    assignPlayerToSlot(targetSlotKey, draggedPlayerId);
    setSelectedSlotKey(null);
  };

  const mentalities: { id: Mentality; label: string }[] = [
    { id: 'DEF', label: t.squad.mentalityDef },
    { id: 'BAL', label: t.squad.mentalityBal },
    { id: 'ATT', label: t.squad.mentalityAtt },
  ];

  const SortHeader = ({
    label,
    k,
    align = 'right',
    extraCls = '',
  }: {
    label: string;
    k: SortKey;
    align?: 'left' | 'right';
    extraCls?: string;
  }) => (
    <th className={`py-2 px-1.5 ${align === 'left' ? 'text-left' : 'text-right'} ${extraCls}`}>
      <button
        onClick={() => handleToggleSort(k)}
        className={`inline-flex items-center gap-0.5 hover:text-zinc-950 dark:hover:text-white cursor-pointer ${
          sortKey === k ? 'text-zinc-950 dark:text-emerald-400 font-black' : ''
        }`}
      >
        {label}
        <ArrowUpDown className="w-2.5 h-2.5 opacity-60" />
      </button>
    </th>
  );

  const expiringCount = squad.filter((p) => p.contractYears <= 1).length;
  const squadBelowMin = squad.length < MIN_SQUAD_SIZE;

  return (
    <div className="space-y-3 sm:space-y-5">
      <PlayerProfileModal playerId={inspectPlayerId} onClose={() => setInspectPlayerId(null)} />
      {squadBelowMin && (
        <div className="bg-red-50 dark:bg-red-950/50 border-l-4 border-l-red-600 rounded-r-xl sm:rounded-none px-3.5 py-2.5 text-xs font-semibold text-red-900 dark:text-red-100">
          Jumlah skuad di bawah batas minimal kompetisi ({squad.length} / min. {MIN_SQUAD_SIZE}{' '}
          pemain). Rekrut Free Agent atau promosikan pemain akademi sebelum bertanding!
        </div>
      )}
      {/* Compact Game HUD Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-3">
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-2.5 sm:p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Skuad</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span
              className={`text-lg sm:text-xl font-mono font-black tabular-nums ${
                squadBelowMin ? 'text-red-600' : ''
              }`}
            >
              {squad.length}
            </span>
            <span className="text-[10px] font-mono text-zinc-500">min.{MIN_SQUAD_SIZE}</span>
          </div>
          <div className="text-[10px] font-mono text-zinc-400 truncate">
            {expiringCount > 0 ? (
              <span className="text-amber-600 font-bold">{expiringCount} habis kontrak</span>
            ) : (
              'Kontrak aman'
            )}
          </div>
        </div>
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-2.5 sm:p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">OVR XI</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-lg sm:text-xl font-mono font-black tabular-nums">{xiStats.xiOvr}</span>
            <span className="text-[10px] sm:text-[11px] font-mono text-zinc-500">
              Eff <strong className="text-emerald-600 dark:text-emerald-400">{xiStats.xiEff}</strong>
            </span>
          </div>
          <div className="text-[10px] font-mono text-zinc-400 truncate">
            {xiStats.outOfPos === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400">Posisi ideal</span>
            ) : (
              <span className="text-red-600 font-bold">{xiStats.outOfPos} salah posisi</span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-2.5 sm:p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Stamina XI</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span
              className={`text-lg sm:text-xl font-mono font-black tabular-nums ${
                xiStats.avgStamina < 65 ? 'text-red-600' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {xiStats.avgStamina}%
            </span>
            {xiStats.avgStamina < 65 && (
              <span className="text-[10px] font-mono text-red-600 font-bold">Lelah</span>
            )}
          </div>
          <div className="text-[10px] font-mono text-zinc-400 truncate">
            {isNextMatchAfc ? (
              <span className="text-sky-500 font-bold">AFC: Asing Bebas</span>
            ) : (
              <>
                Asing {registeredForeignIds.length}/{foreignLimit} • XI {foreignInXI}/{fRules.maxOnPitch}
              </>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-2.5 sm:p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Nilai Skuad</div>
          <div className="mt-0.5 text-base sm:text-xl font-mono font-black tabular-nums truncate">
            {formatMoney(totalMarketValue, currency)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400 truncate">
            {totalForeignInSquad} pemain asing
          </div>
        </div>

        <div className="hidden lg:block bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-3.5">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Kesesuaian Posisi</div>
          <div className="mt-0.5 text-sm font-mono font-bold">
            {xiStats.outOfPos === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400">Semua Sesuai Posisi</span>
            ) : (
              <span className="text-red-600">{xiStats.outOfPos} Pemain di Luar Posisi Alami</span>
            )}
          </div>
        </div>
      </section>

      {/* Top Tactic Control Bar + Auto-Pick Preset Selector */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Formation (horizontal scroll on mobile) */}
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">
                {t.squad.formation}
              </div>
              <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
                {FORMATION_IDS.map((fid: FormationId) => (
                  <button
                    key={fid}
                    onClick={() => {
                      setUserFormation(fid);
                      setSelectedSlotKey(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg sm:rounded-none text-xs font-mono font-bold border shrink-0 transition-colors cursor-pointer ${
                      userClub.tactics.formation === fid
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {fid}
                  </button>
                ))}
              </div>
            </div>

            {/* Mentality */}
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">
                {t.squad.mentality}
              </div>
              <div className="grid grid-cols-3 sm:flex gap-1">
                {mentalities.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setUserMentality(m.id)}
                    className={`px-2.5 py-1.5 rounded-lg sm:rounded-none text-xs font-semibold border transition-colors cursor-pointer ${
                      userClub.tactics.mentality === m.id
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Configurable Auto-Pick Best XI */}
          <div className="flex items-stretch gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800 lg:border-t-0 lg:pt-0">
            <select
              value={autoPickMode}
              onChange={(e) => {
                const next = e.target.value as AutoPickMode;
                setAutoPickMode(next);
                autoPickUserLineup(next);
                setSelectedSlotKey(null);
              }}
              aria-label="Kriteria XI Terbaik Otomatis"
              className="flex-1 lg:flex-none px-2.5 py-2 rounded-xl sm:rounded-none text-xs font-bold bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 cursor-pointer"
            >
              {AUTO_PICK_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  Auto XI: {opt.label}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                autoPickUserLineup(autoPickMode);
                setSelectedSlotKey(null);
              }}
              className="px-3.5 py-2 rounded-xl sm:rounded-none bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Terapkan</span>
            </button>
          </div>
        </div>
      </section>

      {/* Mobile Game Segmented Switcher: Pitch vs Squad List */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 bg-zinc-200/80 dark:bg-zinc-900 p-1 rounded-xl">
        <button
          onClick={() => setMobilePane('pitch')}
          className={`py-2 rounded-lg text-xs font-black transition-colors cursor-pointer ${
            mobilePane === 'pitch'
              ? 'bg-white dark:bg-[#1B222C] text-zinc-950 dark:text-white shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Lapangan ({userClub.tactics.formation})
        </button>
        <button
          onClick={() => setMobilePane('squad')}
          className={`py-2 rounded-lg text-xs font-black transition-colors cursor-pointer ${
            mobilePane === 'squad'
              ? 'bg-white dark:bg-[#1B222C] text-zinc-950 dark:text-white shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Daftar Skuad ({squad.length})
          {selectedSlotDef ? ` • Tukar ${selectedSlotDef.position}` : ''}
        </button>
      </div>

      {/* Main Split: Drag & Drop Tactical Pitch + Sortable Squad Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Interactive Drag & Drop Pitch */}
        <section
          className={`lg:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 sm:p-4 space-y-3 ${
            mobilePane === 'squad' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                {t.squad.pitchTitle} ({userClub.tactics.formation})
              </h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Drag &amp; drop pemain ke slot lapangan, atau klik slot untuk menukar.
              </p>
            </div>
            {selectedSlotDef && (
              <button
                onClick={() => setSelectedSlotKey(null)}
                className="text-xs font-semibold text-red-600 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                {t.squad.cancelSelect}
              </button>
            )}
          </div>

          {/* Pitch Canvas */}
          <div className="relative w-full aspect-[3/4] bg-[#166534] dark:bg-[#114826] border-2 border-emerald-900/40 overflow-hidden select-none">
            <div className="absolute inset-3 border border-white/25 pointer-events-none" />
            <div className="absolute left-3 right-3 top-1/2 h-px bg-white/25 pointer-events-none" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/25 pointer-events-none" />
            <div className="absolute left-1/2 top-3 -translate-x-1/2 w-36 h-12 border border-t-0 border-white/25 pointer-events-none" />
            <div className="absolute left-1/2 bottom-3 -translate-x-1/2 w-36 h-12 border border-b-0 border-white/25 pointer-events-none" />

            {/* 11 Draggable & Droppable Player Nodes */}
            {formDef.slots.map((slot) => {
              const pid = lineup[slot.slotKey];
              const p = pid ? playersById.get(pid) : undefined;
              const isSelected = selectedSlotKey === slot.slotKey;
              const isDragOver = dragOverSlotKey === slot.slotKey;
              const fitRes = p ? getPositionFit(p, slot.position) : null;
              const effRating = p ? Math.round(getEffectiveSlotRating(p, slot.position)) : 0;

              return (
                <div
                  key={slot.slotKey}
                  draggable={Boolean(p)}
                  onDragStart={(e) => p && handleDragStartPlayer(e, p.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverSlotKey !== slot.slotKey) setDragOverSlotKey(slot.slotKey);
                  }}
                  onDragLeave={() => {
                    if (dragOverSlotKey === slot.slotKey) setDragOverSlotKey(null);
                  }}
                  onDrop={(e) => handleDropOnSlot(e, slot.slotKey)}
                  onClick={() => {
                    if (isSelected) {
                      setSelectedSlotKey(null);
                    } else {
                      setSelectedSlotKey(slot.slotKey);
                      // On mobile, tapping a pitch slot switches right to squad list for easy 1-tap swap
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setMobilePane('squad');
                      }
                    }
                  }}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing transition-transform ${
                    isSelected || isDragOver ? 'scale-115 z-20' : 'z-10 hover:scale-105'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-full border-2 flex flex-col items-center justify-center shadow-sm ${
                      isDragOver
                        ? 'bg-amber-300 text-zinc-950 border-white ring-4 ring-white/70'
                        : isSelected
                        ? 'bg-white text-zinc-950 border-amber-400 ring-4 ring-amber-400/50'
                        : fitRes
                        ? fitBadgeStyle(fitRes.fit)
                        : 'bg-zinc-800 text-white border-zinc-600'
                    }`}
                  >
                    <span className="text-[11px] font-mono font-black leading-none">
                      {effRating}
                    </span>
                    <span className="text-[8px] font-mono uppercase leading-none mt-0.5 opacity-90">
                      {slot.position}
                    </span>
                  </div>
                  <span className="mt-1 px-1.5 py-0.5 bg-zinc-950/85 text-white text-[10px] font-semibold leading-none max-w-[98px] inline-flex items-center gap-1">
                    {p && <CountryFlag code={p.nationality} size="xs" />}
                    <span className="truncate">{p ? p.name.split(' ').slice(-1)[0] : 'Kosong'}</span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* Position Fit Legend */}
          <div className="flex flex-wrap gap-3 text-[10px] font-mono text-zinc-500 pt-1">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
              {t.squad.fitNatural} (100%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" />
              {t.squad.fitSecondary} (88-97%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
              {t.squad.fitAdequate} (78-86%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
              {t.squad.fitOut}
            </span>
          </div>
        </section>

        {/* Sortable & Draggable Squad Table (Desktop) + Game Cards (Mobile) */}
        <section
          className={`lg:col-span-7 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden ${
            mobilePane === 'pitch' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1 items-center">
              {['ALL', 'GK', 'DEF', 'MID', 'ATK'].map((f) => (
                <button
                  key={f}
                  onClick={() => setPosFilter(f)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                    posFilter === f
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {f}
                </button>
              ))}
              {sortKey !== 'default' && (
                <button
                  onClick={() => setSortKey('default')}
                  className="px-2 py-1 text-[10px] font-mono border border-emerald-500 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  Reset Urutan (XI: GK→ST)
                </button>
              )}
              <span className="text-[10px] font-mono px-2 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                Pendaftaran Asing: {windowOpen ? 'DIBUKA' : 'TERKUNCI'}
              </span>
            </div>

            {regMsg && (
              <div className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                {regMsg}
              </div>
            )}

            {selectedSlotDef && (
              <div className="text-xs font-mono bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 px-2.5 py-1 font-bold">
                {t.squad.selectedSlot}: {selectedSlotDef.position} ({selectedSlotDef.slotKey})
              </div>
            )}

            {/* Mobile Sort-By Bar */}
            <div className="md:hidden flex items-center gap-2 pt-1">
              <div className="flex items-center gap-1.5 flex-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 shrink-0">
                  Urutkan:
                </span>
                <select
                  value={sortKey}
                  onChange={(e) => {
                    const next = e.target.value as SortKey;
                    setSortKey(next);
                    setSortDir(next === 'name' || next === 'position' ? 'asc' : 'desc');
                  }}
                  aria-label="Urutkan daftar skuad"
                  className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                >
                  <option value="default">Default (XI → Cadangan)</option>
                  <option value="overall">OVR</option>
                  <option value="stamina">Stamina</option>
                  <option value="appearances">Main (Starter/Cadangan)</option>
                  <option value="position">Posisi</option>
                  <option value="name">Nama</option>
                  <option value="marketValue">Market Value</option>
                  <option value="wage">Gaji</option>
                  <option value="contractYears">Sisa Kontrak</option>
                  <option value="rating">Rating Musim</option>
                  <option value="adaptability">Adaptabilitas</option>
                </select>
              </div>
              {sortKey !== 'default' && (
                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D10] text-xs font-mono font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  {sortDir === 'desc' ? 'Tinggi ↓' : 'Rendah ↑'}
                </button>
              )}
            </div>
          </div>

          {/* Mobile Game-Style Player Cards */}
          <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {filteredAndSortedSquad.map((p) => {
              const slotKey = starterSlotByPlayerId.get(p.id);
              const isBench = benchSet.has(p.id);
              const isForeign = isForeignPlayer(p.nationality, userClub.leagueId);
              const isRegistered = isNextMatchAfc || !isForeign || regForeignSet.has(p.id);
              const canPlay = p.injuryWeeks === 0 && p.suspendedMatches === 0 && isRegistered;
              const previewFit = selectedSlotDef ? getPositionFit(p, selectedSlotDef.position) : null;

              return (
                <div
                  key={p.id}
                  className={`p-3 flex items-center justify-between gap-2.5 ${
                    slotKey ? 'bg-emerald-50/40 dark:bg-emerald-950/15' : ''
                  } ${!canPlay ? 'opacity-65' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => setInspectPlayerId(p.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                      <span className="text-sm font-mono font-black leading-none">{p.overall}</span>
                      <span className="text-[8px] font-mono uppercase text-zinc-400 mt-0.5">
                        {p.position}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <CountryFlag code={p.nationality} size="xs" />
                        <span className="text-xs font-bold truncate max-w-[140px]">{p.name}</span>
                        <span
                          className={`text-[9px] font-mono font-bold px-1 py-0.5 rounded shrink-0 ${
                            slotKey
                              ? 'bg-emerald-600 text-white'
                              : isBench
                              ? 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {slotKey ? 'XI' : isBench ? 'CDG' : 'RES'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-zinc-500">
                        <span>{p.age}th</span>
                        <span
                          className={
                            p.stamina < 60
                              ? 'text-red-600 font-bold'
                              : p.stamina < 75
                              ? 'text-amber-600'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          STM {Math.round(p.stamina)}%
                        </span>
                        <span className={p.contractYears <= 1 ? 'text-red-600 font-bold' : ''}>
                          {p.contractYears}thn
                        </span>
                        <span
                          title="Starter / Dari Cadangan"
                          className="text-zinc-700 dark:text-zinc-300 font-semibold"
                        >
                          {p.seasonStats.starts ?? p.seasonStats.appearances}/
                          {p.seasonStats.subAppearances ?? 0}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="shrink-0">
                    {selectedSlotDef ? (
                      <button
                        onClick={() => handleAssign(p.id)}
                        disabled={!canPlay}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-mono font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {Math.round((previewFit?.multiplier ?? 1) * 100)}%
                      </button>
                    ) : p.injuryWeeks > 0 ? (
                      <span className="text-[10px] font-mono px-2 py-1 rounded bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 font-bold">
                        Cedera ({p.injuryWeeks}m)
                      </span>
                    ) : p.suspendedMatches > 0 ? (
                      <span className="text-[10px] font-mono px-2 py-1 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
                        Skors
                      </span>
                    ) : !isRegistered ? (
                      <button
                        type="button"
                        onClick={() => handleToggleReg(p.id)}
                        disabled={!windowOpen}
                        className="text-[10px] font-mono px-2 py-1 rounded border border-amber-500 text-amber-700 dark:text-amber-300 font-bold cursor-pointer disabled:opacity-50"
                      >
                        {windowOpen ? '+ Daftar' : 'Non-Reg'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setInspectPlayerId(p.id)}
                        className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[10px] font-bold cursor-pointer"
                      >
                        Profil
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                  <SortHeader label={t.squad.player} k="name" align="left" extraCls="pl-3" />
                  <SortHeader label={t.squad.pos} k="position" align="left" />
                  <th className="py-2 px-1.5 text-left hidden xl:table-cell">{t.squad.secPos}</th>
                  <SortHeader label={t.squad.ovr} k="overall" />
                  <SortHeader label={t.squad.stamina} k="stamina" />
                  <SortHeader label="Main" k="appearances" />
                  <SortHeader label="Kontrak" k="contractYears" />
                  <SortHeader label={t.squad.value} k="marketValue" extraCls="hidden sm:table-cell" />
                  <SortHeader label="Rtg" k="rating" extraCls="hidden md:table-cell" />
                  <th className="py-2 pl-1.5 pr-3 text-right">{t.squad.status}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSortedSquad.map((p) => {
                  const slotKey = starterSlotByPlayerId.get(p.id);
                  const isBench = benchSet.has(p.id);
                  const isForeign = isForeignPlayer(p.nationality, userClub.leagueId);
                  const isRegistered = isNextMatchAfc || !isForeign || regForeignSet.has(p.id);
                  const canPlay = p.injuryWeeks === 0 && p.suspendedMatches === 0 && isRegistered;
                  const previewFit = selectedSlotDef
                    ? getPositionFit(p, selectedSlotDef.position)
                    : null;

                  return (
                    <tr
                      key={p.id}
                      draggable={canPlay}
                      onDragStart={(e) => canPlay && handleDragStartPlayer(e, p.id)}
                      className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 ${
                        canPlay ? 'cursor-grab active:cursor-grabbing' : 'opacity-65'
                      } ${slotKey ? 'bg-emerald-50/40 dark:bg-emerald-950/15' : ''}`}
                    >
                      <td className="py-2 pl-2.5 pr-1">
                        <div className="flex items-center gap-1.5">
                          <GripVertical className="w-3 h-3 text-zinc-300 dark:text-zinc-600 shrink-0" />
                          <span
                            className={`text-[9px] font-mono font-bold px-1 py-0.5 shrink-0 ${
                              slotKey
                                ? 'bg-emerald-600 text-white'
                                : isBench
                                ? 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200'
                                : 'text-zinc-400'
                            }`}
                          >
                            {slotKey ? 'XI' : isBench ? 'CDG' : 'RES'}
                          </span>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setInspectPlayerId(p.id)}
                              className="font-semibold hover:underline text-left flex items-center gap-1.5 cursor-pointer"
                            >
                              <CountryFlag code={p.nationality} size="sm" />
                              <span className="truncate max-w-[130px]">{p.name}</span>
                            </button>
                            <div className="text-[10px] font-mono text-zinc-400">
                              {p.age}th • Adp {p.adaptability}
                              {p.seasonStats.appearances > 0
                                ? ` • ${p.seasonStats.goals}G ${p.seasonStats.assists}A`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-1.5 font-mono font-bold">{p.position}</td>
                      <td className="py-2 px-1.5 font-mono text-[10px] text-zinc-500 hidden xl:table-cell">
                        {p.secondaryPositions.length > 0 ? p.secondaryPositions.join(', ') : '—'}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono font-black tabular-nums">
                        {p.overall}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                        <span
                          className={
                            p.stamina < 60
                              ? 'text-red-600 font-bold'
                              : p.stamina < 75
                              ? 'text-amber-600'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {Math.round(p.stamina)}%
                        </span>
                      </td>
                      <td
                        title="Starter / Dari Cadangan"
                        className="py-2 px-1.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300"
                      >
                        <span className="font-bold">
                          {p.seasonStats.starts ?? p.seasonStats.appearances}
                        </span>
                        <span className="text-zinc-400">
                          /{p.seasonStats.subAppearances ?? 0}
                        </span>
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                        <span
                          className={
                            p.contractYears <= 1
                              ? 'text-red-600 font-black'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }
                        >
                          {p.contractYears} th
                        </span>
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300 hidden sm:table-cell">
                        {formatMoney(p.marketValue, currency)}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums hidden md:table-cell">
                        {p.seasonStats.avgRating > 0 ? (
                          <span className="font-bold">{p.seasonStats.avgRating.toFixed(1)}</span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="py-2 pl-1.5 pr-3 text-right">
                        {selectedSlotDef ? (
                          <button
                            onClick={() => handleAssign(p.id)}
                            disabled={!canPlay}
                            className="px-2 py-1 bg-zinc-950 dark:bg-emerald-600 text-white text-[10px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <RefreshCw className="w-2.5 h-2.5" />
                            {Math.round((previewFit?.multiplier ?? 1) * 100)}%
                          </button>
                        ) : p.injuryWeeks > 0 ? (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 font-bold">
                            {t.squad.injuredBadge} ({p.injuryWeeks}m)
                          </span>
                        ) : p.suspendedMatches > 0 ? (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
                            {t.squad.suspendedBadge}
                          </span>
                        ) : !isRegistered ? (
                          <button
                            type="button"
                            onClick={() => handleToggleReg(p.id)}
                            disabled={!windowOpen}
                            className="text-[10px] font-mono px-1.5 py-0.5 border border-amber-500 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950 font-bold cursor-pointer disabled:opacity-50"
                            title={
                              windowOpen
                                ? 'Klik untuk mendaftarkan pemain asing ini'
                                : 'Pendaftaran terkunci di luar bursa transfer'
                            }
                          >
                            {windowOpen ? '+ Daftarkan' : 'Tdk Terdaftar'}
                          </button>
                        ) : isForeign && windowOpen ? (
                          <button
                            type="button"
                            onClick={() => handleToggleReg(p.id)}
                            className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-red-100 hover:text-red-700 font-bold cursor-pointer"
                            title="Klik untuk mencabut pendaftaran pemain asing ini"
                          >
                            Terdaftar
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono text-zinc-400">{t.squad.fitOk}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
