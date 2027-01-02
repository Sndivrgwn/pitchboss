'use client';

import { Fragment, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  GripVertical,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { CountryFlag } from '@/components/CountryFlag';
import { FormationPitchCard, type PitchBadgeMode } from '@/components/FormationPitchCard';
import { SquadKpiStrip } from '@/components/squad/SquadKpiStrip';
import { SquadTacticsBar } from '@/components/squad/SquadTacticsBar';
import { FORMATIONS } from '@/lib/constants/formations';
import {
  getForeignQuotaRules,
  isForeignPlayer,
  isTransferWindowOpen,
  MIN_SQUAD_SIZE,
  type AutoPickMode,
} from '@/lib/engine/managementEngine';
import {
  autoPickBestSetPieceTakers,
  TACTICAL_INSTRUCTION_META,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import {
  TACTICAL_INSTRUCTIONS,
  type TacticalInstruction,
} from '@/lib/types/game';
import { useGameStore } from '@/lib/store/useGameStore';
import { showBroadcastToast } from '@/lib/store/useToastStore';
import type { FormationId, Player, Position } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';
import {
  getEffectiveSlotRating,
  getPositionFit,
  POSITION_ZONE,
} from '@/lib/utils/positions';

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
  | 'age'
  | 'overall'
  | 'adaptability'
  | 'stamina'
  | 'appearances'
  | 'marketValue'
  | 'contractYears'
  | 'wage'
  | 'rating';

function SquadSortHeader({
  label,
  k,
  activeSortKey,
  onToggleSort,
  align = 'right',
  extraCls = '',
}: {
  label: string;
  k: SortKey;
  activeSortKey: SortKey;
  onToggleSort: (key: SortKey) => void;
  align?: 'left' | 'right';
  extraCls?: string;
}) {
  return (
    <th className={`py-2.5 px-1.5 ${align === 'left' ? 'text-left' : 'text-right'} ${extraCls}`}>
      <button
        type="button"
        onClick={() => onToggleSort(k)}
        className={`inline-flex items-center gap-0.5 hover:text-[#0F172A] dark:hover:text-white cursor-pointer ${
          activeSortKey === k
            ? 'text-[#0F172A] dark:text-emerald-400 font-black'
            : 'text-[#475569] dark:text-zinc-400'
        }`}
      >
        <span>{label}</span>
        <ArrowUpDown className="w-2.5 h-2.5 opacity-70" />
      </button>
    </th>
  );
}

export function SquadTacticsView() {
  const {
    language,
    currency,
    currentMatchday,
    userClubId,
    clubs,
    players,
    afcTournaments,
    uefaTournaments,
    registeredForeignIds,
    autoPickMode,
    setUserFormation,
    setUserMentality,
    setUserTacticalInstruction,
    setUserSetPieceTakers,
    autoPickUserSetPieceTakers,
    assignPlayerToSlot,
    setAutoPickMode,
    autoPickUserLineup,
    toggleForeignRegistration,
    openPlayerProfile,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      players: s.players,
      afcTournaments: s.afcTournaments,
      uefaTournaments: s.uefaTournaments,
      registeredForeignIds: s.registeredForeignIds,
      autoPickMode: s.autoPickMode,
      setUserFormation: s.setUserFormation,
      setUserMentality: s.setUserMentality,
      setUserTacticalInstruction: s.setUserTacticalInstruction,
      setUserSetPieceTakers: s.setUserSetPieceTakers,
      autoPickUserSetPieceTakers: s.autoPickUserSetPieceTakers,
      assignPlayerToSlot: s.assignPlayerToSlot,
      setAutoPickMode: s.setAutoPickMode,
      autoPickUserLineup: s.autoPickUserLineup,
      toggleForeignRegistration: s.toggleForeignRegistration,
      openPlayerProfile: s.openPlayerProfile,
    }))
  );
  const t = getT(language);
  const sq = t.squad;
  const d = t.dashboard;

  const [mobilePane, setMobilePane] = useState<'pitch' | 'squad'>('pitch');
  const [pitchBadgeMode, setPitchBadgeMode] = useState<PitchBadgeMode>('ovr');
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);
  const [regMsg, setRegMsg] = useState<string | null>(null);
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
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
  const totalWeeklyWages = useMemo(
    () => squad.reduce((sum, p) => sum + p.wage, 0),
    [squad]
  );

  const activeFormation: FormationId = userClub?.tactics.formation ?? '4-3-3';
  const formDef = FORMATIONS[activeFormation];
  const lineup = useMemo(() => userClub?.tactics.lineup ?? {}, [userClub]);
  const benchSet = useMemo(() => new Set(userClub?.tactics.bench ?? []), [userClub]);

  const { starterSlotOrder, starterSlotByPlayerId } = useMemo(() => {
    const order = new Map<string, number>();
    const slotByPid = new Map<string, string>();
    formDef.slots.forEach((slot, idx) => {
      const pid = lineup[slot.slotKey];
      if (pid) {
        slotByPid.set(pid, slot.slotKey);
        order.set(pid, idx);
      }
    });
    return { starterSlotOrder: order, starterSlotByPlayerId: slotByPid };
  }, [formDef, lineup]);

  const handleToggleSort = (key: SortKey) => {
    if (sortKey === key) {
      if (key === 'default') return;
      setSortDir((dir) => (dir === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'position' || key === 'age' ? 'asc' : 'desc');
    }
  };

  const filteredAndSortedSquad = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = squad.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.position.toLowerCase().includes(q)) {
        return false;
      }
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
        case 'age':
          return (a.age - b.age) * mult || b.overall - a.overall;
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
  }, [squad, posFilter, searchQuery, sortKey, sortDir, starterSlotOrder, benchSet]);

  // Group counts for section dividers when using default grouping
  const groupCounts = useMemo(() => {
    let xi = 0;
    let sub = 0;
    let res = 0;
    for (const p of filteredAndSortedSquad) {
      if (starterSlotByPlayerId.has(p.id)) xi += 1;
      else if (benchSet.has(p.id)) sub += 1;
      else res += 1;
    }
    return { xi, sub, res };
  }, [filteredAndSortedSquad, starterSlotByPlayerId, benchSet]);

  const isNextMatchContinental = useMemo(
    () =>
      Boolean(userClubId) &&
      (afcTournaments.some((tr) =>
        tr.matches.some(
          (m) =>
            !m.played &&
            m.matchdayTrigger === currentMatchday &&
            (m.homeClubId === userClubId || m.awayClubId === userClubId)
        )
      ) ||
        uefaTournaments.some((tr) =>
          tr.matches.some(
            (m) =>
              !m.played &&
              m.matchdayTrigger === currentMatchday &&
              (m.homeClubId === userClubId || m.awayClubId === userClubId)
          )
        )),
    [afcTournaments, uefaTournaments, currentMatchday, userClubId]
  );

  if (!userClub) return null;

  // Compute Starting XI OVR, line averages & fit counts
  const xiStats = (() => {
    let ovrSum = 0;
    let effSum = 0;
    let stamSum = 0;
    let outOfPos = 0;
    let tiredXi = 0;
    let count = 0;
    let atkS = 0,
      atkC = 0;
    let midS = 0,
      midC = 0;
    let defS = 0,
      defC = 0;

    for (const slot of formDef.slots) {
      const pid = lineup[slot.slotKey];
      const p = pid ? playersById.get(pid) : undefined;
      if (!p) continue;
      count += 1;
      ovrSum += p.overall;
      const eff = getEffectiveSlotRating(p, slot.position);
      effSum += eff;
      stamSum += p.stamina;
      if (p.stamina < 65) tiredXi += 1;
      const fit = getPositionFit(p, slot.position);
      if (fit.fit === 'OUT_OF_POSITION' || fit.fit === 'EMERGENCY_GK') outOfPos += 1;

      const z = POSITION_ZONE[slot.position];
      if (z === 'DEF') {
        defS += eff;
        defC += 1;
      } else if (z === 'MID') {
        midS += eff;
        midC += 1;
      } else if (z === 'ATK') {
        atkS += eff;
        atkC += 1;
      }
    }
    return {
      xiOvr: count ? Math.round(ovrSum / count) : 0,
      xiEff: count ? Math.round(effSum / count) : 0,
      avgStamina: count ? Math.round(stamSum / count) : 0,
      tiredXi,
      outOfPos,
      atkAvg: atkC ? Math.round(atkS / atkC) : 0,
      midAvg: midC ? Math.round(midS / midC) : 0,
      defAvg: defC ? Math.round(defS / defC) : 0,
    };
  })();

  const selectedSlotDef = selectedSlotKey
    ? formDef.slots.find((s) => s.slotKey === selectedSlotKey)
    : undefined;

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

  const regForeignSet = new Set(registeredForeignIds);
  const windowOpen = isTransferWindowOpen(currentMatchday);
  const fRules = getForeignQuotaRules(userClub.leagueId);
  const foreignLimit = fRules.maxRegistered;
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
    if (
      !isNextMatchContinental &&
      isForeignPlayer(p.nationality, userClub.leagueId) &&
      !regForeignSet.has(p.id)
    ) {
      return;
    }
    assignPlayerToSlot(targetSlotKey, draggedPlayerId);
    setSelectedSlotKey(null);
  };

  const getAutoPickLabel = (mode: AutoPickMode): string => {
    switch (mode) {
      case 'OVR':
        return d.autoOvr;
      case 'FRESHNESS':
        return d.autoFresh;
      case 'YOUTH':
        return d.autoYouth;
      case 'FORM':
        return d.autoForm;
      case 'LEAST_PLAYED':
        return d.autoLeastPlayed;
      case 'BALANCED':
        return d.autoBalanced;
    }
  };

  const handleApplyAutoPick = (modeOverride?: AutoPickMode) => {
    const mode = modeOverride ?? autoPickMode;
    if (modeOverride) setAutoPickMode(modeOverride);
    autoPickUserLineup(mode);
    setSelectedSlotKey(null);
    showBroadcastToast({
      title: sq.autoXiToastTitle,
      message: sq.autoXiToastMsg.replace('{mode}', getAutoPickLabel(mode)),
      tone: 'info',
      accentColor: userClub.primaryColor,
    });
  };

  const expiringCount = squad.filter((p) => p.contractYears <= 1).length;
  const squadBelowMin = squad.length < MIN_SQUAD_SIZE;

  const getGroupKey = (p: Player): 'XI' | 'SUB' | 'RES' => {
    if (starterSlotByPlayerId.has(p.id)) return 'XI';
    if (benchSet.has(p.id)) return 'SUB';
    return 'RES';
  };

  const getGroupTitle = (g: 'XI' | 'SUB' | 'RES'): string => {
    if (g === 'XI') return `${sq.groupStartingXi} (${groupCounts.xi})`;
    if (g === 'SUB') return `${sq.groupSubstitutes} (${groupCounts.sub})`;
    return `${sq.groupReserves} (${groupCounts.res})`;
  };

  const showGroupDividers = sortKey === 'default';

  const pitchModeTabs: { id: PitchBadgeMode; label: string }[] = [
    { id: 'ovr', label: sq.modeOvr },
    { id: 'stamina', label: sq.modeStamina },
    { id: 'rating', label: sq.modeSeasonStats },
    { id: 'country', label: sq.modeNation },
    { id: 'age', label: sq.modeAge },
  ];

  const pitchHeaderTitle =
    pitchBadgeMode === 'rating'
      ? sq.modeSeasonStats
      : pitchBadgeMode === 'stamina'
      ? sq.pitchTitleStamina
      : pitchBadgeMode === 'country'
      ? sq.pitchTitleCountry
      : pitchBadgeMode === 'age'
      ? sq.pitchTitleAge
      : sq.pitchTitle;

  const renderStatusBadge = (
    p: Player,
    isForeign: boolean,
    isLeagueRegistered: boolean
  ) => (
    <div className="inline-flex items-center justify-end gap-1 flex-wrap">
      {p.injuryWeeks > 0 ? (
        <span className="text-[11px] font-mono px-2 py-0.5 bg-[#FEE2E2] text-[#DC2626] dark:bg-red-950/70 dark:text-red-300 font-bold">
          {sq.injuredBadge} ({p.injuryWeeks}
          {sq.wkShort})
        </span>
      ) : p.suspendedMatches > 0 ? (
        <span className="text-[11px] font-mono px-2 py-0.5 bg-[#FEF3C7] text-[#B45309] dark:bg-amber-950/70 dark:text-amber-300 font-bold">
          {sq.suspendedBadge}
        </span>
      ) : null}

      {isForeign && !isLeagueRegistered ? (
        windowOpen ? (
          <button
            type="button"
            onClick={() => handleToggleReg(p.id)}
            className="text-[11px] font-mono px-2 py-0.5 border border-amber-500 text-amber-800 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300 font-bold cursor-pointer"
          >
            {sq.registerBtn}
          </button>
        ) : (
          <span className="text-[11px] font-mono px-2 py-0.5 bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 font-semibold">
            {sq.unregistered}
          </span>
        )
      ) : isForeign && isLeagueRegistered && windowOpen ? (
        <button
          type="button"
          onClick={() => handleToggleReg(p.id)}
          className="text-[11px] font-mono px-2 py-0.5 bg-[#ECFDF5] text-[#059669] border border-emerald-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 font-bold cursor-pointer"
        >
          ✓ {sq.registered}
        </button>
      ) : p.injuryWeeks === 0 && p.suspendedMatches === 0 ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 bg-[#ECFDF5] text-[#059669] dark:bg-emerald-950/50 dark:text-emerald-300 font-bold">
          <Check className="w-3 h-3 shrink-0" />
          <span>{sq.fitOk}</span>
        </span>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Minimum Squad Size Warning */}
      {squadBelowMin && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 border-l-4 border-l-red-600 px-4 py-3 text-xs font-semibold text-red-950 dark:text-red-100"
        >
          {sq.squadShortageAlert
            .replace('{current}', String(squad.length))
            .replace('{min}', String(MIN_SQUAD_SIZE))}
        </div>
      )}

      {/* 5 Focused Single-Context KPI Cards */}
      <SquadKpiStrip
        language={language}
        currency={currency}
        squadCount={squad.length}
        expiringCount={expiringCount}
        xiOvr={xiStats.xiOvr}
        xiEff={xiStats.xiEff}
        avgStamina={xiStats.avgStamina}
        tiredCount={xiStats.tiredXi}
        outOfPos={xiStats.outOfPos}
        totalMarketValue={totalMarketValue}
        totalWeeklyWages={totalWeeklyWages}
        atkAvg={xiStats.atkAvg}
        midAvg={xiStats.midAvg}
        defAvg={xiStats.defAvg}
      />

      {/* Tactics Control Bar (Formation + Mentality + Trade-Off Hint + Auto-Pick) */}
      <SquadTacticsBar
        language={language}
        formation={userClub.tactics.formation}
        mentality={userClub.tactics.mentality}
        autoPickMode={autoPickMode}
        onSelectFormation={(fid) => {
          setUserFormation(fid);
          setSelectedSlotKey(null);
        }}
        onSelectMentality={setUserMentality}
        onChangeAutoPickMode={(mode) => handleApplyAutoPick(mode)}
        onApplyAutoPick={() => handleApplyAutoPick()}
      />

      {/* Point 2: Tactical Instructions & Set-Piece Takers Strip */}
      {(() => {
        const curInst: TacticalInstruction = userClub.tactics.instruction ?? 'BALANCED';
        const curMeta = TACTICAL_INSTRUCTION_META[curInst];
        const autoBest = autoPickBestSetPieceTakers(squad, userClub.tactics.lineup);
        const takers = userClub.tactics.setPieceTakers ?? autoBest;
        const outfieldSquad = squad
          .filter((p) => p.position !== 'GK')
          .sort((a, b) => b.overall - a.overall);
        const isEn = language === 'en';

        return (
          <section className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-800 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Tactical Instruction Picker */}
            <div className="lg:col-span-7 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-black uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
                  {isEn ? 'Tactical Instruction' : 'Instruksi Taktik Cepat'}
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {isEn ? curMeta.proEn : curMeta.proId}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TACTICAL_INSTRUCTIONS.map((inst) => {
                  const meta = TACTICAL_INSTRUCTION_META[inst];
                  const active = curInst === inst;
                  return (
                    <button
                      key={inst}
                      type="button"
                      onClick={() => setUserTacticalInstruction(inst)}
                      className={`px-2.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-amber-400 dark:text-zinc-950 dark:border-amber-400'
                          : 'bg-white dark:bg-[#171B22] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {isEn ? meta.labelEn : meta.labelId}
                    </button>
                  );
                })}
              </div>
              <div className="text-[10px] text-amber-700 dark:text-amber-400 font-mono">
                {isEn ? 'Trade-off:' : 'Konsekuensi:'} {isEn ? curMeta.conEn : curMeta.conId}
              </div>
            </div>

            {/* Set-Piece Takers */}
            <div className="lg:col-span-5 lg:border-l border-[#E2E8F0] dark:border-zinc-800 lg:pl-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-black uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
                  {isEn ? 'Set-Piece Takers' : 'Eksekutor Bola Mati'}
                </span>
                <button
                  type="button"
                  onClick={autoPickUserSetPieceTakers}
                  className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[#0F172A] dark:text-zinc-200 cursor-pointer"
                >
                  {isEn ? 'Auto-Pick' : 'Pilih Terbaik'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'penaltyTakerId', label: isEn ? 'Penalty' : 'Penalti' },
                    { key: 'freeKickTakerId', label: 'Free Kick' },
                    { key: 'cornerTakerId', label: 'Corner' },
                  ] as const
                ).map((item) => (
                  <label key={item.key} className="block space-y-0.5">
                    <span className="text-[9px] font-mono uppercase font-bold text-[#64748B] dark:text-zinc-400">
                      {item.label}
                    </span>
                    <select
                      value={takers[item.key] ?? ''}
                      onChange={(e) =>
                        setUserSetPieceTakers({ [item.key]: e.target.value || undefined })
                      }
                      className="w-full px-1.5 py-1 text-[11px] font-bold bg-slate-50 dark:bg-[#171B22] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white truncate"
                    >
                      {outfieldSquad.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.overall})
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          </section>
        );
      })()}

      {/* Mobile Segmented Switcher: Pitch vs Squad List (< 768px) */}
      <div className="md:hidden grid grid-cols-2 gap-1 bg-slate-200/90 dark:bg-zinc-900 p-1">
        <button
          type="button"
          onClick={() => setMobilePane('pitch')}
          className={`min-h-[40px] py-2 text-xs font-black transition-colors cursor-pointer ${
            mobilePane === 'pitch'
              ? 'bg-white dark:bg-[#1B222C] text-[#0F172A] dark:text-white shadow-xs'
              : 'text-[#475569] dark:text-zinc-400'
          }`}
        >
          {sq.tabPitch} ({userClub.tactics.formation})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('squad')}
          className={`min-h-[40px] py-2 text-xs font-black transition-colors cursor-pointer ${
            mobilePane === 'squad'
              ? 'bg-white dark:bg-[#1B222C] text-[#0F172A] dark:text-white shadow-xs'
              : 'text-[#475569] dark:text-zinc-400'
          }`}
        >
          {sq.tabSquadList} ({squad.length})
          {selectedSlotDef ? ` • ${sq.swapSlot} ${selectedSlotDef.position}` : ''}
        </button>
      </div>

      {/* Main Split: Sticky Left Pitch (>=1280px) + Right Squad Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Drag & Drop Pitch (Sticky on Desktop) */}
        <section
          className={`xl:col-span-4 xl:sticky xl:top-20 self-start bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3.5 ${
            mobilePane === 'squad' ? 'hidden md:block' : 'block'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {sq.pitchTitle} ({userClub.tactics.formation})
            </h2>
            {selectedSlotDef && (
              <button
                type="button"
                onClick={() => setSelectedSlotKey(null)}
                className="text-xs font-bold text-red-700 dark:text-red-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{sq.cancelSelect}</span>
              </button>
            )}
          </div>

          {/* Pitch Badge Mode Switcher */}
          <div className="flex justify-center">
            <div className="inline-flex flex-wrap border border-[#CBD5E1] dark:border-zinc-700">
              {pitchModeTabs.map((opt, idx) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPitchBadgeMode(opt.id)}
                  className={`px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    idx > 0 ? 'border-l border-[#CBD5E1] dark:border-zinc-700' : ''
                  } ${
                    pitchBadgeMode === opt.id
                      ? 'bg-[#059669] text-white'
                      : 'text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <FormationPitchCard
            formation={userClub.tactics.formation}
            language={language}
            clubColor={userClub.primaryColor}
            headerTitle={pitchHeaderTitle}
            headerRight={`${userClub.tactics.formation} • ${sq.effShort} ${xiStats.xiEff}`}
            interactive
            draggableNodes
            showPositionSubtag
            showGoalAssistPills={pitchBadgeMode === 'rating'}
            selectedSlotKey={selectedSlotKey}
            dragOverSlotKey={dragOverSlotKey}
            onDragStartSlot={(e, _slotKey, p) => handleDragStartPlayer(e, p.id)}
            onDragOverSlot={(_e, slotKey) => {
              if (dragOverSlotKey !== slotKey) setDragOverSlotKey(slotKey);
            }}
            onDragLeaveSlot={(slotKey) => {
              if (dragOverSlotKey === slotKey) setDragOverSlotKey(null);
            }}
            onDropSlot={(e, slotKey) => handleDropOnSlot(e, slotKey)}
            onClickSlot={(slotKey) => {
              if (selectedSlotKey === slotKey) {
                setSelectedSlotKey(null);
              } else {
                setSelectedSlotKey(slotKey);
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setMobilePane('squad');
                }
              }
            }}
            getSlotInfo={(slotKey, position) => {
              const pid = lineup[slotKey];
              const p = pid ? playersById.get(pid) : undefined;
              if (!p) {
                return { badgeText: '—', badgeTone: 'neutral' };
              }
              const fitRes = getPositionFit(p, position);
              if (pitchBadgeMode === 'stamina') {
                const stm = Math.round(p.stamina);
                return {
                  player: p,
                  badgeText: `${stm}%`,
                  badgeTone: stm >= 78 ? 'green' : stm >= 65 ? 'orange' : 'red',
                  fit: fitRes.fit,
                  lowStamina: p.stamina < 65,
                };
              }
              if (pitchBadgeMode === 'country') {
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
                  fit: fitRes.fit,
                  lowStamina: p.stamina < 65,
                };
              }
              if (pitchBadgeMode === 'age') {
                return {
                  player: p,
                  badgeText: `${p.age}${sq.yrShort}`,
                  badgeTone:
                    p.age <= 22 ? 'green' : p.age <= 28 ? 'sky' : p.age <= 32 ? 'orange' : 'red',
                  fit: fitRes.fit,
                  lowStamina: p.stamina < 65,
                };
              }
              if (
                pitchBadgeMode === 'rating' &&
                p.seasonStats.appearances > 0 &&
                p.seasonStats.avgRating > 0
              ) {
                const rtg = p.seasonStats.avgRating;
                return {
                  player: p,
                  badgeText: rtg.toFixed(1),
                  badgeTone: rtg >= 7.0 ? 'green' : rtg >= 6.45 ? 'orange' : 'red',
                  fit: fitRes.fit,
                  lowStamina: p.stamina < 65,
                  goals: p.seasonStats.goals,
                  assists: p.seasonStats.assists,
                };
              }
              const effRating = Math.round(getEffectiveSlotRating(p, position));
              const badgeTone =
                fitRes.fit === 'NATURAL'
                  ? 'green'
                  : fitRes.fit === 'SECONDARY'
                  ? 'sky'
                  : fitRes.fit === 'ADEQUATE'
                  ? 'orange'
                  : 'red';
              return {
                player: p,
                badgeText: String(effRating),
                badgeTone,
                fit: fitRes.fit,
                lowStamina: p.stamina < 65,
                goals: p.seasonStats.goals,
                assists: p.seasonStats.assists,
              };
            }}
          />

          {/* Position Fit Legend */}
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1.5 text-[11px] font-mono text-[#475569] dark:text-zinc-400 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
              {sq.fitNatural} (100%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" />
              {sq.fitSecondary} (88–97%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
              {sq.fitAdequate} (78–86%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
              {sq.fitOut}
            </span>
          </div>
        </section>

        {/* Right: Sortable & Draggable Squad Table */}
        <section
          className={`xl:col-span-8 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden ${
            mobilePane === 'pitch' ? 'hidden md:block' : 'block'
          }`}
        >
          {/* Table Header Controls: Position Filters, Search, Foreign Quota & Registration Status */}
          <div className="p-3.5 border-b border-[#E2E8F0] dark:border-zinc-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Position Filters + Reset */}
              <div className="flex flex-wrap gap-1 items-center">
                {(['ALL', 'GK', 'DEF', 'MID', 'ATK'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={posFilter === f}
                    onClick={() => setPosFilter(f)}
                    className={`px-2.5 py-1 text-xs font-mono font-bold border transition-colors cursor-pointer ${
                      posFilter === f
                        ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                        : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {f === 'ALL' ? sq.filterAll : f}
                  </button>
                ))}
                {sortKey !== 'default' && (
                  <button
                    type="button"
                    onClick={() => setSortKey('default')}
                    className="px-2.5 py-1 text-[11px] font-mono font-bold border border-emerald-600 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                  >
                    {sq.resetSort}
                  </button>
                )}
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-48">
                <Search className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={sq.searchPlaceholder}
                  aria-label={sq.searchPlaceholder}
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 placeholder:text-[#64748B]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={sq.cancelSelect}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Foreign Registration Context Strip (Co-located in Squad Table header) */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <div className="flex flex-wrap items-center gap-2">
                {isNextMatchContinental ? (
                  <span className="px-2 py-0.5 bg-sky-50 text-sky-800 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800 font-bold">
                    {sq.continentalUnlimited}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 bg-slate-100 text-[#0F172A] border border-[#E2E8F0] dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700 font-bold tabular-nums">
                    {sq.foreignQuota}: {registeredForeignIds.length}/{foreignLimit} • XI{' '}
                    {foreignInXI}/{fRules.maxOnPitch}
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 border font-bold ${
                    windowOpen
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1] dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {sq.foreignReg}: {windowOpen ? sq.regOpen : sq.regLocked}
                </span>
              </div>

              {regMsg && (
                <div className="font-bold text-emerald-700 dark:text-emerald-400">{regMsg}</div>
              )}
            </div>

            {/* Swap Slot Active Banner */}
            {selectedSlotDef && (
              <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-amber-950 dark:text-amber-200">
                  {sq.swapBanner.replace('{pos}', `${selectedSlotDef.position} (${selectedSlotDef.slotKey})`)}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSlotKey(null)}
                  className="px-2 py-1 text-[11px] font-bold bg-amber-200/80 hover:bg-amber-300 text-amber-950 dark:bg-amber-900 dark:text-amber-100 shrink-0 cursor-pointer"
                >
                  {sq.cancelSelect}
                </button>
              </div>
            )}

            {/* Mobile Sort-By Bar */}
            <div className="md:hidden flex items-center gap-2 pt-1 w-full">
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <span className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400 shrink-0">
                  {sq.sortBy}:
                </span>
                <select
                  value={sortKey}
                  onChange={(e) => {
                    const next = e.target.value as SortKey;
                    setSortKey(next);
                    setSortDir(
                      next === 'name' || next === 'position' || next === 'age' ? 'asc' : 'desc'
                    );
                  }}
                  aria-label={sq.sortBy}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-bold bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
                >
                  <option value="default">{sq.sortDefault}</option>
                  <option value="overall">{sq.ovr}</option>
                  <option value="age">{sq.age}</option>
                  <option value="marketValue">{sq.value}</option>
                  <option value="wage">{sq.wage}</option>
                  <option value="stamina">{sq.stamina}</option>
                  <option value="appearances">{sq.appsShort}</option>
                  <option value="contractYears">{sq.contractShort}</option>
                  <option value="rating">{sq.modeSeasonStats}</option>
                  <option value="adaptability">{sq.adapt}</option>
                  <option value="position">{sq.pos}</option>
                  <option value="name">{sq.player}</option>
                </select>
              </div>
              {sortKey !== 'default' && (
                <button
                  type="button"
                  onClick={() => setSortDir((dir) => (dir === 'desc' ? 'asc' : 'desc'))}
                  className="px-2.5 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 bg-slate-50 dark:bg-[#0B0D10] text-xs font-mono font-bold text-[#0F172A] dark:text-zinc-100 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>{sortDir === 'desc' ? sq.sortDesc : sq.sortAsc}</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile Player Cards (< 768px) with Section Dividers */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-zinc-800/80">
            {filteredAndSortedSquad.map((p, idx) => {
              const group = getGroupKey(p);
              const prevGroup = idx > 0 ? getGroupKey(filteredAndSortedSquad[idx - 1]) : null;
              const renderDivider = showGroupDividers && group !== prevGroup;

              const slotKey = starterSlotByPlayerId.get(p.id);
              const isBench = benchSet.has(p.id);
              const isForeign = isForeignPlayer(p.nationality, userClub.leagueId);
              const isLeagueRegistered = !isForeign || regForeignSet.has(p.id);
              const isRegistered = isNextMatchContinental || isLeagueRegistered;
              const canPlay = p.injuryWeeks === 0 && p.suspendedMatches === 0 && isRegistered;
              const previewFit = selectedSlotDef ? getPositionFit(p, selectedSlotDef.position) : null;
              const previewEff = selectedSlotDef
                ? Math.round(getEffectiveSlotRating(p, selectedSlotDef.position))
                : null;
              const isGoodFitHighlight =
                Boolean(selectedSlotDef) &&
                canPlay &&
                (previewFit?.fit === 'NATURAL' || previewFit?.fit === 'SECONDARY');

              return (
                <Fragment key={p.id}>
                  {renderDivider && (
                    <div className="px-3.5 py-2 bg-[#F8FAFC] dark:bg-[#0F1319] border-y border-[#E2E8F0] dark:border-zinc-800 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                      {getGroupTitle(group)}
                    </div>
                  )}
                  <div
                    className={`p-3 flex items-center justify-between gap-2 transition-colors ${
                      isGoodFitHighlight
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : slotKey
                        ? 'bg-emerald-50/30 dark:bg-emerald-950/15'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openPlayerProfile(p.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className={`w-10 h-10 flex flex-col items-center justify-center shrink-0 ${
                          canPlay
                            ? 'bg-[#0F172A] dark:bg-zinc-800 text-white'
                            : 'bg-slate-200 dark:bg-zinc-800/80 text-[#475569] dark:text-zinc-400'
                        }`}
                      >
                        <span className="text-sm font-mono font-black leading-none tabular-nums">
                          {p.overall}
                        </span>
                        <span className="text-[9px] font-mono uppercase opacity-80 mt-0.5">
                          {p.position}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <CountryFlag code={p.nationality} size="xs" />
                          <span
                            className={`text-xs font-bold truncate ${
                              canPlay
                                ? 'text-[#0F172A] dark:text-white'
                                : 'text-[#64748B] dark:text-zinc-400'
                            }`}
                          >
                            {p.name}
                          </span>
                          <span
                            className={`text-[9px] font-mono font-bold px-1 py-0.5 shrink-0 ${
                              slotKey
                                ? 'bg-[#059669] text-white'
                                : isBench
                                ? 'bg-slate-200 dark:bg-zinc-700 text-[#0F172A] dark:text-zinc-100'
                                : 'bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-400'
                            }`}
                          >
                            {slotKey ? 'XI' : isBench ? sq.badgeSub : sq.badgeRes}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] font-mono text-[#475569] dark:text-zinc-400 flex-wrap tabular-nums">
                          <span>
                            {p.age}
                            {sq.yrShort}
                          </span>
                          <span
                            className={
                              p.stamina < 60
                                ? 'text-red-700 dark:text-red-400 font-bold'
                                : p.stamina < 75
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            }
                          >
                            {Math.round(p.stamina)}%
                          </span>
                          <span
                            className={
                              p.contractYears <= 1
                                ? 'text-red-700 dark:text-red-400 font-bold'
                                : ''
                            }
                          >
                            {p.contractYears} {sq.yrShort}
                          </span>
                        </div>
                      </div>
                    </button>

                    <div className="shrink-0">
                      {selectedSlotDef ? (
                        <button
                          type="button"
                          onClick={() => handleAssign(p.id)}
                          disabled={!canPlay}
                          className="min-h-[36px] px-3 py-1.5 bg-[#059669] hover:bg-[#047857] text-white text-xs font-mono font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>
                            {previewEff} • {Math.round((previewFit?.multiplier ?? 1) * 100)}%
                          </span>
                        </button>
                      ) : (
                        renderStatusBadge(p, isForeign, isLeagueRegistered)
                      )}
                    </div>
                  </div>
                </Fragment>
              );
            })}
          </div>

          {/* Desktop & Tablet Sortable Table (>= 768px) with Section Dividers */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-slate-50/70 dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                  <SquadSortHeader
                    label={sq.player}
                    k="name"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                    align="left"
                    extraCls="pl-3"
                  />
                  <SquadSortHeader
                    label={sq.pos}
                    k="position"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                    align="left"
                  />
                  <th className="py-2.5 px-1.5 text-left hidden 2xl:table-cell">{sq.secPos}</th>
                  <SquadSortHeader
                    label={sq.ovr}
                    k="overall"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                  />
                  <SquadSortHeader
                    label={sq.stamina}
                    k="stamina"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                  />
                  <SquadSortHeader
                    label={sq.appsShort}
                    k="appearances"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                  />
                  <SquadSortHeader
                    label={sq.contractShort}
                    k="contractYears"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                  />
                  <SquadSortHeader
                    label={sq.value}
                    k="marketValue"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                    extraCls="hidden sm:table-cell"
                  />
                  <SquadSortHeader
                    label={sq.rtgShort}
                    k="rating"
                    activeSortKey={sortKey}
                    onToggleSort={handleToggleSort}
                    extraCls="hidden lg:table-cell"
                  />
                  <th className="py-2.5 pl-1.5 pr-3 text-right">{sq.status}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSortedSquad.map((p, idx) => {
                  const group = getGroupKey(p);
                  const prevGroup = idx > 0 ? getGroupKey(filteredAndSortedSquad[idx - 1]) : null;
                  const renderDivider = showGroupDividers && group !== prevGroup;

                  const slotKey = starterSlotByPlayerId.get(p.id);
                  const isBench = benchSet.has(p.id);
                  const isForeign = isForeignPlayer(p.nationality, userClub.leagueId);
                  const isLeagueRegistered = !isForeign || regForeignSet.has(p.id);
                  const isRegistered = isNextMatchContinental || isLeagueRegistered;
                  const canPlay = p.injuryWeeks === 0 && p.suspendedMatches === 0 && isRegistered;
                  const previewFit = selectedSlotDef
                    ? getPositionFit(p, selectedSlotDef.position)
                    : null;
                  const previewEff = selectedSlotDef
                    ? Math.round(getEffectiveSlotRating(p, selectedSlotDef.position))
                    : null;
                  const isGoodFitHighlight =
                    Boolean(selectedSlotDef) &&
                    canPlay &&
                    (previewFit?.fit === 'NATURAL' || previewFit?.fit === 'SECONDARY');

                  return (
                    <Fragment key={p.id}>
                      {renderDivider && (
                        <tr className="bg-[#F8FAFC] dark:bg-[#0F1319] border-y border-[#E2E8F0] dark:border-zinc-800">
                          <td
                            colSpan={10}
                            className="py-1.5 px-3 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400"
                          >
                            {getGroupTitle(group)}
                          </td>
                        </tr>
                      )}
                      <tr
                        draggable={canPlay}
                        onDragStart={(e) => canPlay && handleDragStartPlayer(e, p.id)}
                        className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors ${
                          canPlay ? 'cursor-pointer' : ''
                        } ${
                          isGoodFitHighlight
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                            : slotKey
                            ? 'bg-emerald-50/30 dark:bg-emerald-950/15'
                            : ''
                        }`}
                      >
                        <td className="py-2.5 pl-2.5 pr-1">
                          <div className="flex items-center gap-1.5">
                            <GripVertical
                              className={`w-3.5 h-3.5 shrink-0 ${
                                canPlay
                                  ? 'text-slate-400 dark:text-zinc-600 cursor-grab active:cursor-grabbing'
                                  : 'text-slate-200 dark:text-zinc-800'
                              }`}
                            />
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 shrink-0 ${
                                slotKey
                                  ? 'bg-[#059669] text-white'
                                  : isBench
                                  ? 'bg-slate-200 dark:bg-zinc-700 text-[#0F172A] dark:text-zinc-100'
                                  : 'bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-400'
                              }`}
                            >
                              {slotKey ? 'XI' : isBench ? sq.badgeSub : sq.badgeRes}
                            </span>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openPlayerProfile(p.id)}
                                className={`font-bold hover:underline text-left flex items-center gap-1.5 cursor-pointer ${
                                  canPlay
                                    ? 'text-[#0F172A] dark:text-white'
                                    : 'text-[#64748B] dark:text-zinc-400'
                                }`}
                              >
                                <CountryFlag code={p.nationality} size="sm" />
                                <span className="truncate max-w-[140px]">{p.name}</span>
                              </button>
                              <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                                {p.age}
                                {sq.yrShort} • {sq.adpShort} {p.adaptability}
                                {p.seasonStats.appearances > 0
                                  ? ` • ${p.seasonStats.goals}G ${p.seasonStats.assists}A`
                                  : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td
                          className={`py-2.5 px-1.5 font-mono font-bold ${
                            canPlay
                              ? 'text-[#0F172A] dark:text-zinc-100'
                              : 'text-[#64748B] dark:text-zinc-400'
                          }`}
                        >
                          {p.position}
                        </td>
                        <td className="py-2.5 px-1.5 font-mono text-[11px] text-[#475569] dark:text-zinc-400 hidden 2xl:table-cell">
                          {p.secondaryPositions.length > 0 ? p.secondaryPositions.join(', ') : '—'}
                        </td>
                        <td
                          className={`py-2.5 px-1.5 text-right font-mono font-black tabular-nums ${
                            canPlay
                              ? 'text-[#0F172A] dark:text-white'
                              : 'text-[#64748B] dark:text-zinc-400'
                          }`}
                        >
                          {p.overall}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                          <span
                            className={
                              p.stamina < 60
                                ? 'text-red-700 dark:text-red-400 font-bold'
                                : p.stamina < 75
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            }
                          >
                            {Math.round(p.stamina)}%
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                          <span className="font-bold">
                            {p.seasonStats.starts ?? p.seasonStats.appearances}
                          </span>
                          <span className="text-[#475569] dark:text-zinc-400">
                            /{p.seasonStats.subAppearances ?? 0}
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                          <span
                            className={
                              p.contractYears <= 1
                                ? 'text-red-700 dark:text-red-400 font-black'
                                : 'text-[#475569] dark:text-zinc-400'
                            }
                          >
                            {p.contractYears} {sq.yrShort}
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300 hidden sm:table-cell">
                          {formatMoney(p.marketValue, currency)}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono tabular-nums hidden lg:table-cell">
                          {p.seasonStats.avgRating > 0 ? (
                            <span className="font-bold text-[#0F172A] dark:text-zinc-100">
                              {p.seasonStats.avgRating.toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-[#64748B] dark:text-zinc-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pl-1.5 pr-3 text-right">
                          {selectedSlotDef ? (
                            <button
                              type="button"
                              onClick={() => handleAssign(p.id)}
                              disabled={!canPlay}
                              className="px-2.5 py-1 bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>
                                {previewEff} • {Math.round((previewFit?.multiplier ?? 1) * 100)}%
                              </span>
                            </button>
                          ) : (
                            renderStatusBadge(p, isForeign, isLeagueRegistered)
                          )}
                        </td>
                      </tr>
                    </Fragment>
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
