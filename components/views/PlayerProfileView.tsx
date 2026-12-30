'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Binoculars, FileSignature } from 'lucide-react';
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
import { NegotiationModal } from '@/components/NegotiationModal';
import { findClubAfcTournament } from '@/lib/competition/afcContinentalEngine';
import {
  computeGlobalMarketValue,
  computeRealisticWeeklyWage,
  getLoanFeeEur,
  getScoutRemainingSeasons,
  isForeignPlayer,
  isTransferWindowOpen,
  type PlayerClubHistoryEntry,
} from '@/lib/engine/managementEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Player } from '@/lib/types/game';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';

function buildPlayerFinanceTimeline(
  player: Player,
  currentSeason: string,
  history: PlayerClubHistoryEntry[]
) {
  const startYear = parseInt(currentSeason.split('/')[0], 10) || 2025;
  const points: { season: string; ovr: number; mvEur: number; wageEur: number }[] = [];

  // Recorded real career seasons (oldest -> newest), deduplicated by season (keeps latest stint per season for charts)
  const recordedBySeason = new Map<string, { season: string; ovr: number; mvEur: number; wageEur: number }>();
  const recorded = [...history].reverse();
  for (const h of recorded) {
    if (h.season === currentSeason) continue; // Current season is appended as the live endpoint below
    if (h.marketValueEur && h.wageEur) {
      recordedBySeason.set(h.season, {
        season: h.season,
        ovr: h.overall ?? player.overall,
        mvEur: h.marketValueEur,
        wageEur: h.wageEur,
      });
    }
  }
  for (const pt of recordedBySeason.values()) {
    points.push(pt);
  }

  // If fewer than 4 historical points exist (e.g. Season 1), synthesize realistic prior curve from age & OVR
  const neededPast = Math.max(0, 4 - points.length);
  const pastSynthetic: { season: string; ovr: number; mvEur: number; wageEur: number }[] = [];
  for (let back = neededPast; back >= 1; back--) {
    const pastAge = player.age - back;
    if (pastAge < 16) continue;
    // Younger players grew into current OVR; older players were slightly higher in their prime
    const pastOvr =
      player.age <= 24
        ? Math.max(46, player.overall - back * 2)
        : player.age >= 32
        ? Math.min(91, player.overall + back)
        : Math.max(46, player.overall - Math.round(back * 0.7));
    const mvEur = computeGlobalMarketValue(pastOvr, pastAge, player.position, player.potential);
    const wageEur = computeRealisticWeeklyWage(mvEur, pastOvr);
    const y = startYear - back - points.length;
    pastSynthetic.push({
      season: `${String(y).slice(-2)}/${String(y + 1).slice(-2)}`,
      ovr: pastOvr,
      mvEur,
      wageEur,
    });
  }

  return [
    ...pastSynthetic,
    ...points.map((pt) => ({
      ...pt,
      season: pt.season.includes('/')
        ? `${pt.season.split('/')[0].slice(-2)}/${pt.season.split('/')[1].slice(-2)}`
        : pt.season,
    })),
    {
      season: `${String(startYear).slice(-2)}/${String(startYear + 1).slice(-2)}`,
      ovr: player.overall,
      mvEur: player.marketValue,
      wageEur: player.wage,
    },
  ];
}

interface PlayerProfileViewProps {
  playerId?: string | null;
  initialMode?: 'none' | 'renew' | 'buy';
}

export function PlayerProfileView({ playerId, initialMode }: PlayerProfileViewProps = {}) {
  const {
    currency,
    season,
    currentMatchday,
    userClubId,
    leagues,
    clubs,
    players,
    afcTournaments,
    playerHistory,
    transferListedIds,
    recentlySignedPlayers,
    pendingTransfers,
    hiredScouts,
    scoutAssignments,
    scoutReports,
    inspectedPlayerId,
    inspectedPlayerInitialMode,
    goBack,
    openClubProfile,
    setActiveTab,
    sellUserPlayer,
    loanOutPlayer,
    recallLoanedPlayer,
    exerciseLoanBuyOption,
    toggleTransferList,
    assignScoutToPlayer,
  } = useGameStore();

  const activePlayerId = playerId ?? inspectedPlayerId;
  const effectiveInitialMode = initialMode ?? inspectedPlayerInitialMode;
  const player = players.find((p) => p.id === activePlayerId);
  const club = player?.clubId ? clubs.find((c) => c.id === player.clubId) : undefined;
  const clubLeague = club ? leagues.find((l) => l.id === club.leagueId) : undefined;
  const clubAfcTournament = useMemo(
    () => (club ? findClubAfcTournament(afcTournaments, club.id) : undefined),
    [afcTournaments, club]
  );
  const clubByName = useMemo(() => new Map(clubs.map((c) => [c.name, c])), [clubs]);
  const userClub = clubs.find((c) => c.id === userClubId);
  const isOwnPlayer = player?.clubId === userClubId;
  const windowOpen = isTransferWindowOpen(currentMatchday);

  const [negoMode, setNegoMode] = useState<'buy' | 'renew' | null>(
    effectiveInitialMode === 'renew'
      ? 'renew'
      : effectiveInitialMode === 'buy'
      ? 'buy'
      : null
  );
  useEffect(() => {
    setNegoMode(
      effectiveInitialMode === 'renew'
        ? 'renew'
        : effectiveInitialMode === 'buy'
        ? 'buy'
        : null
    );
  }, [activePlayerId, effectiveInitialMode]);
  const [negoDealType, setNegoDealType] = useState<'PERMANENT' | 'LOAN'>('PERMANENT');
  const [sellMsg, setSellMsg] = useState<string | null>(null);
  const [scoutMsg, setScoutMsg] = useState<string | null>(null);

  const history = useMemo(
    () => (player ? playerHistory[player.id] ?? [] : []),
    [player, playerHistory]
  );

  // Display career history ordered by season (newest -> oldest),
  // and WITHIN the same season ordered chronologically: Club 1 first, then Club 2!
  // If the player moved mid-season in the current ongoing season, also show their ongoing Club 2 stint right after Club 1.
  const displayCareerHistory = useMemo(() => {
    if (!player) return [] as (PlayerClubHistoryEntry & { isOngoing?: boolean })[];
    const hasCurrentSeasonMidStint = history.some((h) => h.season === season);
    const currentClubName = player.clubId
      ? clubs.find((c) => c.id === player.clubId)?.name ?? 'Klub'
      : 'Free Agent';

    const bySeason = new Map<string, (PlayerClubHistoryEntry & { isOngoing?: boolean })[]>();
    // `history` is stored newest-first, so iterating in reverse restores chronological order (Club 1 -> Club 2) within each season
    for (const h of [...history].reverse()) {
      const list = bySeason.get(h.season) ?? [];
      list.push(h);
      bySeason.set(h.season, list);
    }

    if (hasCurrentSeasonMidStint) {
      const list = bySeason.get(season) ?? [];
      list.push({
        season,
        clubName: currentClubName,
        overall: player.overall,
        appearances: player.seasonStats.appearances,
        goals: player.seasonStats.goals,
        assists: player.seasonStats.assists,
        avgRating: player.seasonStats.avgRating,
        marketValueEur: player.marketValue,
        wageEur: player.wage,
        isOngoing: true,
      });
      bySeason.set(season, list);
    }

    const sortedSeasons = Array.from(bySeason.keys()).sort((a, b) => b.localeCompare(a));
    const flattened: (PlayerClubHistoryEntry & { isOngoing?: boolean })[] = [];
    for (const s of sortedSeasons) {
      flattened.push(...(bySeason.get(s) ?? []));
    }
    return flattened;
  }, [player, history, season, clubs]);

  const chartData = useMemo(() => {
    if (!player) return [];
    const timeline = buildPlayerFinanceTimeline(player, season, history);
    return timeline.map((pt) => ({
      season: pt.season,
      ovr: pt.ovr,
      mvEur: pt.mvEur,
      wageEur: pt.wageEur,
      mvDisplay: Number(convertFromEur(pt.mvEur, currency).toFixed(0)),
      wageDisplay: Number(convertFromEur(pt.wageEur, currency).toFixed(0)),
    }));
  }, [player, season, history, currency]);

  useEffect(() => {
    if (!player) return;
    setNegoMode(
      inspectedPlayerInitialMode === 'renew'
        ? 'renew'
        : inspectedPlayerInitialMode === 'buy'
        ? 'buy'
        : null
    );
    setSellMsg(null);
  }, [player?.id, inspectedPlayerInitialMode]);

  if (!player) {
    return (
      <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-3">
        <p className="text-xs text-zinc-500">Pemain tidak ditemukan.</p>
        <button
          onClick={goBack}
          className="px-4 py-2 bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-bold cursor-pointer"
        >
          Kembali
        </button>
      </div>
    );
  }

  const isForeign = userClub
    ? isForeignPlayer(player.nationality, userClub.leagueId)
    : player.nationality !== 'IDN';

  const isTransferListed = transferListedIds.includes(player.id);
  const signedInfo = recentlySignedPlayers[player.id];
  const onSellCooldown = Boolean(
    signedInfo && signedInfo.season === season && currentMatchday - signedInfo.matchday < 12
  );

  const pendingTransfer = pendingTransfers.find((pt) => pt.playerId === player.id);
  const scoutReport = scoutReports[player.id];
  const pendingScoutTask = scoutAssignments.find(
    (a) => a.type === 'PLAYER' && a.targetPlayerId === player.id
  );
  const idleScouts = hiredScouts.filter((s) => s.status === 'IDLE');

  const handleDispatchScout = (scoutId: string) => {
    const res = assignScoutToPlayer(scoutId, player.id);
    setScoutMsg(res.message);
  };

  const handleSell = () => {
    const res = sellUserPlayer(player.id);
    setSellMsg(res.message);
  };

  const handleToggleList = () => {
    const res = toggleTransferList(player.id);
    setSellMsg(res.message);
  };

  const attrRows = [
    { label: 'Serangan (ATK)', val: player.stats.atk },
    { label: 'Tengah (MID)', val: player.stats.mid },
    { label: 'Bertahan (DEF)', val: player.stats.def },
    { label: 'Kiper (GK)', val: player.stats.gk },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <NegotiationModal
        open={negoMode !== null}
        mode={negoMode ?? 'buy'}
        initialDealType={negoDealType}
        playerId={player.id}
        onClose={() => {
          setNegoMode(null);
          setNegoDealType('PERMANENT');
        }}
      />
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
          Profil Pemain • Musim {season}
        </span>
      </div>

      {/* Hero Identity Card */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: club?.primaryColor ?? '#059669' }}
        />
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex flex-col items-center justify-center shrink-0">
              <span className="text-2xl font-mono font-black leading-none">{player.overall}</span>
              <span className="text-[9px] font-mono opacity-75 mt-0.5">
                {scoutReport
                  ? `POT ${scoutReport.estimatedPotMin}-${scoutReport.estimatedPotMax}`
                  : 'POT ?'}
              </span>
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CountryFlag code={player.nationality} size="md" />
                <h1 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                  {player.name}
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-zinc-100 dark:bg-zinc-800">
                  {player.position}
                </span>
                {player.secondaryPositions.length > 0 && (
                  <span className="text-[11px] font-mono text-zinc-500">
                    ({player.secondaryPositions.join(', ')})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                <span>{getCountryName(player.nationality)}</span>
                <span>•</span>
                <span>{player.age} tahun</span>
                <span>•</span>
                {club ? (
                  <button
                    onClick={() => openClubProfile(club.id)}
                    className="inline-flex items-center gap-1.5 font-bold text-zinc-900 dark:text-zinc-100 hover:underline cursor-pointer"
                  >
                    <ClubBadge club={club} size="xs" />
                    {club.name}
                  </button>
                ) : (
                  <span className="font-bold text-emerald-600">Free Agent</span>
                )}
                {isForeign && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
                    Asing
                  </span>
                )}
                {player.loanInfo && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 font-bold">
                    Pinjaman dari {player.loanInfo.fromClubName} (s.d. {player.loanInfo.endSeason})
                  </span>
                )}
              </div>
              {/* Active Competitions this player's club participates in */}
              {(clubLeague || clubAfcTournament) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {clubLeague && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold">
                      <CompetitionLogo
                        logoUrl={clubLeague.logoUrl}
                        name={clubLeague.name}
                        size="xs"
                      />
                      <span>{clubLeague.name}</span>
                    </span>
                  )}
                  {clubAfcTournament && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                      <CompetitionLogo
                        logoUrl={`/logos/competitions/${clubAfcTournament.id.toLowerCase()}.png`}
                        name={clubAfcTournament.name}
                        size="xs"
                      />
                      <span>{clubAfcTournament.shortName}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-zinc-100 dark:border-zinc-800 text-right">
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">Market Value</div>
              <div className="text-base font-mono font-black text-emerald-600">
                {formatMoney(player.marketValue, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">Gaji / Minggu</div>
              <div className="text-base font-mono font-black">
                {formatMoney(player.wage, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">Sisa Kontrak</div>
              <div
                className={`text-base font-mono font-black ${
                  player.contractYears <= 1 ? 'text-red-600' : ''
                }`}
              >
                {player.clubId ? `${player.contractYears} Tahun` : 'Bebas'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Attributes, Season Stats, Actions, Career History */}
        <div className="lg:col-span-5 space-y-5">
          {/* Attributes & Condition */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
              Atribut &amp; Kondisi
            </h2>
            <div className="space-y-2">
              {attrRows.map((r) => (
                <div key={r.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{r.label}</span>
                    <span className="font-mono font-black">{r.val}</span>
                  </div>
                  <div className="h-1.5 bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className="h-full bg-emerald-600"
                      style={{ width: `${Math.min(100, r.val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-center text-xs">
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">ADAPTABILITAS</div>
                <div className="font-mono font-black mt-0.5">{player.adaptability}</div>
              </div>
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">STAMINA</div>
                <div className="font-mono font-black mt-0.5">{player.stamina}%</div>
              </div>
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">MORALE</div>
                <div className="font-mono font-black mt-0.5">{player.morale}</div>
              </div>
            </div>
          </section>

          {/* Season Stats */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
              Statistik Musim {season}
            </h2>
            <div className="grid grid-cols-5 gap-2 text-center text-xs">
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">LAGA</div>
                <div className="font-mono font-black mt-0.5">{player.seasonStats.appearances}</div>
              </div>
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">GOL</div>
                <div className="font-mono font-black mt-0.5">{player.seasonStats.goals}</div>
              </div>
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">ASSIST</div>
                <div className="font-mono font-black mt-0.5">{player.seasonStats.assists}</div>
              </div>
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">CS</div>
                <div className="font-mono font-black mt-0.5">{player.seasonStats.cleanSheets}</div>
              </div>
              <div className="p-2 bg-zinc-50 dark:bg-[#0F1216]">
                <div className="text-[10px] font-mono text-zinc-500">RATING</div>
                <div className="font-mono font-black text-emerald-600 mt-0.5">
                  {player.seasonStats.avgRating > 0 ? player.seasonStats.avgRating.toFixed(1) : '–'}
                </div>
              </div>
            </div>
          </section>

          {/* Contract & Transfer Actions */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-zinc-500 flex items-center gap-1.5">
              <FileSignature className="w-3.5 h-3.5" />
              Aksi Kontrak &amp; Transfer
            </h2>

            {sellMsg && (
              <div className="p-2.5 text-xs border bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 rounded-lg">
                {sellMsg}
              </div>
            )}

            {isOwnPlayer ? (
              <div className="space-y-2">
                <button
                  onClick={() => setNegoMode('renew')}
                  className="w-full py-2.5 bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold rounded-lg sm:rounded-none cursor-pointer"
                >
                  Negosiasi Perpanjangan Kontrak
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleToggleList}
                    disabled={onSellCooldown && !isTransferListed}
                    className={`py-2 text-xs font-bold rounded-lg sm:rounded-none disabled:opacity-40 cursor-pointer ${
                      isTransferListed
                        ? 'bg-amber-500 text-zinc-950'
                        : 'border border-amber-500 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                    }`}
                  >
                    {isTransferListed ? 'Cabut Daftar Jual' : '+ Daftar Jual'}
                  </button>
                  <button
                    onClick={handleSell}
                    disabled={onSellCooldown}
                    className="py-2 border border-red-300 dark:border-red-800 text-red-600 text-xs font-bold rounded-lg sm:rounded-none disabled:opacity-40 cursor-pointer"
                  >
                    Jual Cepat (55% MV)
                  </button>
                </div>
                {!player.loanInfo ? (
                  <button
                    onClick={() => {
                      const res = loanOutPlayer(player.id);
                      setSellMsg(res.message);
                    }}
                    disabled={!windowOpen}
                    className="w-full py-2 border border-sky-400 dark:border-sky-700 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-bold rounded-lg sm:rounded-none disabled:opacity-40 cursor-pointer"
                  >
                    {windowOpen ? 'Pinjamkan ke Klub Lain (1 Musim)' : 'Pinjamkan (Bursa Transfer Tutup)'}
                  </button>
                ) : player.loanInfo.optionToBuyEur ? (
                  <button
                    onClick={() => {
                      const res = exerciseLoanBuyOption(player.id);
                      setSellMsg(res.message);
                    }}
                    className="w-full py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg sm:rounded-none cursor-pointer"
                  >
                    Tebus Opsi Beli Permanen ({formatMoney(player.loanInfo.optionToBuyEur, currency)})
                  </button>
                ) : null}
                {onSellCooldown && (
                  <p className="text-[11px] text-zinc-500">
                    Pemain baru direkrut (Pekan {signedInfo?.matchday}). Baru bisa masuk Daftar Jual / dijual pada bursa transfer berikutnya.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  onClick={() => {
                    setNegoDealType('PERMANENT');
                    setNegoMode('buy');
                  }}
                  disabled={Boolean(pendingTransfer)}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-lg sm:rounded-none cursor-pointer"
                >
                  {pendingTransfer
                    ? `Pra-Kontrak Disepakati (Gabung ${
                        pendingTransfer.effectiveSeason === season
                          ? `Pekan ${pendingTransfer.effectiveMatchday}`
                          : `Musim ${pendingTransfer.effectiveSeason}`
                      })`
                    : player.clubId === null
                    ? 'Negosiasi Rekrut Free Agent'
                    : windowOpen
                    ? 'Mulai Negosiasi Transfer / Pinjaman'
                    : 'Ajukan Pra-Kontrak Transfer (Gabung Bursa Berikutnya)'}
                </button>
                {player.loanInfo && player.loanInfo.fromClubId === userClubId && (
                  <button
                    onClick={() => {
                      const res = recallLoanedPlayer(player.id);
                      setSellMsg(res.message);
                    }}
                    className="w-full py-2 border border-amber-400 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-bold rounded-lg sm:rounded-none cursor-pointer"
                  >
                    Tarik Kembali dari Pinjaman ({player.loanInfo.toClubName})
                  </button>
                )}
                {player.clubId !== null && !player.loanInfo && !pendingTransfer && (
                  <button
                    onClick={() => {
                      setNegoDealType('LOAN');
                      setNegoMode('buy');
                    }}
                    disabled={!windowOpen}
                    className="w-full py-2 border border-sky-400 dark:border-sky-700 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-bold rounded-lg sm:rounded-none disabled:opacity-40 cursor-pointer"
                  >
                    {windowOpen
                      ? `Ajukan Pinjaman 1 Musim (Mulai ${formatMoney(getLoanFeeEur(player), currency)})`
                      : 'Pinjam Pemain (Bursa Transfer Tutup)'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Laporan Pencari Bakat (Hidden Potential System) */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-mono font-bold uppercase text-zinc-500 flex items-center gap-1.5">
                <Binoculars className="w-3.5 h-3.5" />
                Laporan Pencari Bakat
              </h2>
              {scoutReport && (
                <span className="px-2 py-0.5 text-[10px] font-mono font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  GRADE {scoutReport.grade}
                </span>
              )}
            </div>

            {scoutMsg && (
              <div className="p-2.5 text-xs border bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 rounded-lg">
                {scoutMsg}
              </div>
            )}

            {isOwnPlayer && player.academyOriginClubId === userClubId ? (
              <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                    Lulusan Akademi Klub (Potensi Terbuka)
                  </span>
                  <strong className="font-mono text-sm text-emerald-600 dark:text-emerald-400">
                    POT {player.potential}
                  </strong>
                </div>
                <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  Pelatih akademi mengetahui secara pasti batas potensi perkembangan pemain ini ({player.potential}) selama ia masih membela klubmu.
                </p>
              </div>
            ) : scoutReport ? (
              <div className="p-3 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">Estimasi Potensi:</span>
                  <strong className="font-mono text-sm text-emerald-600 dark:text-emerald-400">
                    {scoutReport.estimatedPotMin} – {scoutReport.estimatedPotMax}
                  </strong>
                </div>
                <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {scoutReport.summary}
                </p>
                <div className="text-[10px] font-mono text-zinc-400 pt-1">
                  Dipantau oleh {scoutReport.scoutName} ({scoutReport.scoutStars}★) • Musim{' '}
                  {scoutReport.season} P{scoutReport.matchday} •{' '}
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    Valid {getScoutRemainingSeasons(scoutReport.season, season)} musim lagi
                  </span>
                </div>
              </div>
            ) : pendingScoutTask ? (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                <strong>{pendingScoutTask.scoutName} ({pendingScoutTask.scoutStars}★)</strong> sedang memantau pemain ini. Laporan selesai pada <strong>Pekan {pendingScoutTask.completesMatchday}</strong>.
              </div>
            ) : (
              <p className="text-xs text-zinc-500">
                Potensi asli pemain ini belum diketahui. Kirim pencari bakat untuk menilai potensi dan kualitas perkembangannya.
              </p>
            )}

            {!pendingScoutTask && (
              idleScouts.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {idleScouts.map((sc) => (
                    <button
                      key={sc.id}
                      onClick={() => handleDispatchScout(sc.id)}
                      className="px-3 py-1.5 rounded-lg sm:rounded-none bg-zinc-950 hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Kirim {sc.name} ({sc.stars}★)
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  onClick={() => setActiveTab('transfers')}
                  className="w-full py-2 rounded-lg sm:rounded-none border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-bold cursor-pointer"
                >
                  {hiredScouts.length === 0
                    ? 'Rekrut Pencari Bakat di Menu Transfer →'
                    : 'Semua Pencari Bakat Sedang Bertugas'}
                </button>
              )
            )}
          </section>
        </div>

        {/* Right Column: OVR History Chart + Market Value Chart + Weekly Wage Chart + Career History */}
        <div className="lg:col-span-7 space-y-5">
          {/* OVR History Chart */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Riwayat Perkembangan OVR
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Tren Overall Rating pemain dari musim ke musim
                </p>
              </div>
              <span className="text-sm font-mono font-black text-amber-600 dark:text-amber-400">
                OVR {player.overall}
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ovrGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d97706" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
                  <XAxis dataKey="season" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    width={36}
                    domain={[(min: number) => Math.max(40, min - 3), (max: number) => Math.min(99, max + 3)]}
                  />
                  <Tooltip
                    formatter={(value) => [`OVR ${value}`, 'Overall']}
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
                    dataKey="ovr"
                    stroke="#d97706"
                    strokeWidth={2.5}
                    fill="url(#ovrGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Market Value History Chart */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Riwayat Market Value
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Perkembangan nilai pasar pemain dari musim ke musim ({currency})
                </p>
              </div>
              <span className="text-sm font-mono font-black text-emerald-600">
                {formatMoney(player.marketValue, currency)}
              </span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="mvGrad" x1="0" y1="0" x2="0" y2="1">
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
                      'Market Value',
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
                    fill="url(#mvGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Weekly Wage History Chart */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Riwayat Gaji Mingguan
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Tren gaji kontrak per minggu ({currency})
                </p>
              </div>
              <span className="text-sm font-mono font-black text-sky-600">
                {formatMoney(player.wage, currency)}/mgg
              </span>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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

          {/* Career History Table */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
              Riwayat Karier per Musim
            </h2>
            {displayCareerHistory.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Riwayat musim akan tercatat otomatis setelah musim berjalan berakhir atau saat pemain pindah klub di tengah musim.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                      <th className="py-2 text-left">Musim</th>
                      <th className="py-2 text-left">Klub</th>
                      <th className="py-2 text-right">OVR</th>
                      <th className="py-2 text-right">Laga</th>
                      <th className="py-2 text-right">Gol</th>
                      <th className="py-2 text-right">Ast</th>
                      <th className="py-2 text-right">Rtg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayCareerHistory.map((h, i) => {
                      const histClub = clubByName.get(h.clubName);
                      return (
                        <tr
                          key={`${h.season}-${h.clubName}-${i}`}
                          className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0"
                        >
                          <td className="py-2 font-mono">{h.season}</td>
                          <td className="py-2 font-semibold">
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              {histClub ? (
                                <button
                                  onClick={() => openClubProfile(histClub.id)}
                                  className="inline-flex items-center gap-1.5 hover:underline cursor-pointer text-left"
                                >
                                  <ClubBadge club={histClub} size="xs" />
                                  <span>{h.clubName}</span>
                                </button>
                              ) : (
                                <span>{h.clubName}</span>
                              )}
                              {h.isOngoing && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                  Aktif
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 text-right font-mono font-black text-amber-600 dark:text-amber-400">
                            {h.overall ?? '–'}
                          </td>
                          <td className="py-2 text-right font-mono">{h.appearances}</td>
                          <td className="py-2 text-right font-mono">{h.goals}</td>
                          <td className="py-2 text-right font-mono">{h.assists}</td>
                          <td className="py-2 text-right font-mono font-bold">
                            {h.appearances > 0 ? h.avgRating.toFixed(1) : '–'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
