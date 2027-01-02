'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowLeft, Binoculars, Calendar, FileSignature } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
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
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Player } from '@/lib/types/game';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';
import { POSITION_ZONE } from '@/lib/utils/positions';

const NegotiationModal = dynamic(
  () => import('@/components/NegotiationModal').then((m) => m.NegotiationModal),
  { ssr: false }
);

const PlayerProfileCharts = dynamic(
  () => import('@/components/PlayerProfileCharts').then((m) => m.PlayerProfileCharts),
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

function buildPlayerFinanceTimeline(
  player: Player,
  currentSeason: string,
  history: PlayerClubHistoryEntry[]
) {
  const startYear = parseInt(currentSeason.split('/')[0], 10) || 2025;
  const points: { season: string; ovr: number; mvEur: number; wageEur: number }[] = [];

  const recordedBySeason = new Map<
    string,
    { season: string; ovr: number; mvEur: number; wageEur: number }
  >();
  const recorded = [...history].reverse();
  for (const h of recorded) {
    if (h.season === currentSeason) continue;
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

  const neededPast = Math.max(0, 4 - points.length);
  const pastSynthetic: { season: string; ovr: number; mvEur: number; wageEur: number }[] = [];
  for (let back = neededPast; back >= 1; back--) {
    const pastAge = player.age - back;
    if (pastAge < 16) continue;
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
    language,
    currency,
    season,
    currentMatchday,
    userClubId,
    leagues,
    clubs,
    players,
    fixtures,
    afcTournaments,
    uefaTournaments,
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
      afcTournaments: s.afcTournaments,
      uefaTournaments: s.uefaTournaments,
      playerHistory: s.playerHistory,
      transferListedIds: s.transferListedIds,
      recentlySignedPlayers: s.recentlySignedPlayers,
      pendingTransfers: s.pendingTransfers,
      hiredScouts: s.hiredScouts,
      scoutAssignments: s.scoutAssignments,
      scoutReports: s.scoutReports,
      inspectedPlayerId: s.inspectedPlayerId,
      inspectedPlayerInitialMode: s.inspectedPlayerInitialMode,
      goBack: s.goBack,
      openClubProfile: s.openClubProfile,
      setActiveTab: s.setActiveTab,
      sellUserPlayer: s.sellUserPlayer,
      loanOutPlayer: s.loanOutPlayer,
      recallLoanedPlayer: s.recallLoanedPlayer,
      exerciseLoanBuyOption: s.exerciseLoanBuyOption,
      toggleTransferList: s.toggleTransferList,
      assignScoutToPlayer: s.assignScoutToPlayer,
    }))
  );

  const t = getT(language);
  const pp = t.playerProfile;

  const activePlayerId = playerId ?? inspectedPlayerId;
  const effectiveInitialMode = initialMode ?? inspectedPlayerInitialMode;
  const player = players.find((p) => p.id === activePlayerId);
  const club = player?.clubId ? clubs.find((c) => c.id === player.clubId) : undefined;
  const clubLeague = club ? leagues.find((l) => l.id === club.leagueId) : undefined;
  const clubAfcTournament = useMemo(
    () => (club ? findClubAfcTournament(afcTournaments, club.id) : undefined),
    [afcTournaments, club]
  );
  const clubUefaTournament = useMemo(() => {
    if (!club) return undefined;
    return uefaTournaments.find(
      (tr) =>
        tr.id !== 'UEFA_SUPER_CUP' &&
        tr.matches.some((m) => m.homeClubId === club.id || m.awayClubId === club.id)
    );
  }, [uefaTournaments, club]);

  const clubByName = useMemo(() => new Map(clubs.map((c) => [c.name, c])), [clubs]);
  const userClub = clubs.find((c) => c.id === userClubId);
  const isOwnPlayer = player?.clubId === userClubId;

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

  // Keyed state avoids synchronous setState inside useEffect when switching inspected players
  const defaultNegoMode: 'buy' | 'renew' | null =
    effectiveInitialMode === 'renew'
      ? 'renew'
      : effectiveInitialMode === 'buy'
      ? 'buy'
      : null;
  const stateKey = `${activePlayerId ?? ''}:${effectiveInitialMode}`;
  const [negoState, setNegoState] = useState<{
    key: string;
    mode: 'buy' | 'renew' | null;
    dealType: 'PERMANENT' | 'LOAN';
  }>({
    key: stateKey,
    mode: defaultNegoMode,
    dealType: 'PERMANENT',
  });
  const negoMode = negoState.key === stateKey ? negoState.mode : defaultNegoMode;
  const negoDealType = negoState.key === stateKey ? negoState.dealType : 'PERMANENT';

  const openNego = (mode: 'buy' | 'renew' | null, dealType: 'PERMANENT' | 'LOAN' = 'PERMANENT') => {
    setNegoState({ key: stateKey, mode, dealType });
  };

  const [sellMsg, setSellMsg] = useState<{ key: string; text: string } | null>(null);
  const [confirmQuickSell, setConfirmQuickSell] = useState(false);
  const [scoutMsg, setScoutMsg] = useState<{ key: string; text: string } | null>(null);

  const visibleSellMsg = sellMsg?.key === stateKey ? sellMsg.text : null;
  const visibleScoutMsg = scoutMsg?.key === stateKey ? scoutMsg.text : null;

  const history = useMemo(
    () => (player ? playerHistory[player.id] ?? [] : []),
    [player, playerHistory]
  );

  const displayCareerHistory = useMemo(() => {
    if (!player) return [] as (PlayerClubHistoryEntry & { isOngoing?: boolean })[];
    const currentClubName = player.clubId
      ? clubs.find((c) => c.id === player.clubId)?.name ?? 'Club'
      : 'Free Agent';

    const bySeason = new Map<string, (PlayerClubHistoryEntry & { isOngoing?: boolean })[]>();
    for (const h of [...history].reverse()) {
      const list = bySeason.get(h.season) ?? [];
      list.push(h);
      bySeason.set(h.season, list);
    }

    // Always include the live ongoing season row when the player belongs to a club or has appearances
    if (player.clubId || player.seasonStats.appearances > 0) {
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

  if (!player) {
    return (
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-8 text-center space-y-3">
        <p className="text-xs text-[#475569] dark:text-zinc-400">{pp.notFound}</p>
        <button
          type="button"
          onClick={goBack}
          className={`px-4 py-2 bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A] text-xs font-bold cursor-pointer ${FOCUS_RING}`}
        >
          {pp.back}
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
    setScoutMsg({ key: stateKey, text: res.message });
  };

  const handleSell = () => {
    const res = sellUserPlayer(player.id);
    setConfirmQuickSell(false);
    setSellMsg({ key: stateKey, text: res.message });
  };

  const handleToggleList = () => {
    const res = toggleTransferList(player.id);
    setSellMsg({ key: stateKey, text: res.message });
  };

  const primaryZone = POSITION_ZONE[player.position];
  const baseAttrRows: { zone: 'ATK' | 'MID' | 'DEF' | 'GK'; label: string; val: number }[] = [
    { zone: 'ATK', label: pp.attrAtk, val: player.stats.atk },
    { zone: 'MID', label: pp.attrMid, val: player.stats.mid },
    { zone: 'DEF', label: pp.attrDef, val: player.stats.def },
    { zone: 'GK', label: pp.attrGk, val: player.stats.gk },
  ];
  const attrRows = [
    ...baseAttrRows.filter((r) => r.zone === primaryZone),
    ...baseAttrRows.filter((r) => r.zone !== primaryZone),
  ];

  const potLabel = isOwnPlayer
    ? `POT ${player.potential}`
    : scoutReport
    ? `POT ${scoutReport.estimatedPotMin}-${scoutReport.estimatedPotMax}`
    : 'POT ?';

  return (
    <div className="space-y-5">
      {negoMode !== null && (
        <NegotiationModal
          open={true}
          mode={negoMode}
          initialDealType={negoDealType}
          playerId={player.id}
          onClose={() => openNego(null, 'PERMANENT')}
        />
      )}

      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={goBack}
          className={`px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{pp.back}</span>
        </button>
        <span className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
          {pp.headerLabel.replace('{season}', season)}
        </span>
      </div>

      {/* Hero Identity Card */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: club?.primaryColor ?? '#059669' }}
        />
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] flex flex-col items-center justify-center shrink-0">
              <span className="text-2xl font-mono font-black leading-none tabular-nums">
                {player.overall}
              </span>
              <span className="text-[9px] font-mono opacity-80 mt-0.5 tabular-nums">{potLabel}</span>
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CountryFlag code={player.nationality} size="md" />
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] dark:text-white truncate">
                  {player.name}
                </h1>
                <span
                  className={`px-2 py-0.5 text-[11px] font-mono font-bold ${ZONE_BADGE_CLASS[POSITION_ZONE[player.position]]}`}
                >
                  {player.position}
                </span>
                {player.secondaryPositions.length > 0 && (
                  <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                    ({player.secondaryPositions.join(', ')})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-zinc-400">
                <span>{getCountryName(player.nationality, language)}</span>
                <span>•</span>
                <span>{pp.yearsOld.replace('{age}', String(player.age))}</span>
                <span>•</span>
                {club ? (
                  <button
                    type="button"
                    onClick={() => openClubProfile(club.id)}
                    className={`inline-flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-zinc-100 hover:underline cursor-pointer ${FOCUS_RING}`}
                  >
                    <ClubBadge club={club} size="xs" />
                    <span>{club.name}</span>
                  </button>
                ) : (
                  <span className="font-bold text-[#059669] dark:text-emerald-400">Free Agent</span>
                )}
                {isForeign && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300 font-bold">
                    {pp.foreignBadge}
                  </span>
                )}
                {isOwnPlayer && player.academyOriginClubId === userClubId && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300 font-bold">
                    {pp.academyGraduate}
                  </span>
                )}
                {player.loanInfo && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300 font-bold">
                    {pp.loanedFrom
                      .replace('{club}', player.loanInfo.fromClubName)
                      .replace('{season}', player.loanInfo.endSeason)}
                  </span>
                )}
              </div>

              {/* Active Competitions (Domestic League + AFC / UEFA) */}
              {(clubLeague || clubAfcTournament || clubUefaTournament) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {clubLeague && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 text-[11px] font-semibold text-[#0F172A] dark:text-zinc-200">
                      <CompetitionLogo
                        logoUrl={clubLeague.logoUrl}
                        name={clubLeague.name}
                        size="xs"
                      />
                      <span>{clubLeague.name}</span>
                    </span>
                  )}
                  {clubAfcTournament && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-sky-900 dark:text-sky-300">
                      <CompetitionLogo
                        logoUrl={
                          clubAfcTournament.logoUrl ||
                          `/logos/competitions/${clubAfcTournament.id.toLowerCase()}.webp`
                        }
                        name={clubAfcTournament.name}
                        size="xs"
                      />
                      <span>{clubAfcTournament.shortName}</span>
                    </span>
                  )}
                  {clubUefaTournament && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold text-indigo-900 dark:text-indigo-300">
                      <CompetitionLogo
                        logoUrl={`/logos/competitions/${clubUefaTournament.id.toLowerCase()}.webp`}
                        name={clubUefaTournament.name}
                        size="xs"
                      />
                      <span>{clubUefaTournament.shortName}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-[#E2E8F0] dark:border-zinc-800 text-left sm:text-right w-full sm:w-auto">
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {pp.marketValue}
              </div>
              <div className="text-base font-mono font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                {formatMoney(player.marketValue, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {pp.wagePerWk}
              </div>
              <div className="text-base font-mono font-black text-[#0F172A] dark:text-white tabular-nums">
                {formatMoney(player.wage, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                {pp.contractLeft}
              </div>
              <div
                className={`text-base font-mono font-black tabular-nums ${
                  player.contractYears <= 1
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[#0F172A] dark:text-white'
                }`}
              >
                {player.clubId
                  ? pp.yearsUnit.replace('{years}', String(player.contractYears))
                  : pp.freeAgentStatus}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Attributes & Condition */}
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
              {pp.attributesTitle}
            </h2>
            <div className="space-y-2.5">
              {attrRows.map((r) => {
                const isPrimaryAttr = r.zone === primaryZone;
                const barCls =
                  r.val >= 75
                    ? 'bg-[#059669]'
                    : r.val >= 50
                    ? 'bg-amber-500'
                    : 'bg-slate-400 dark:bg-zinc-600';
                const valCls =
                  r.val >= 75
                    ? 'text-[#059669] dark:text-emerald-400'
                    : r.val >= 50
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-[#475569] dark:text-zinc-400';

                return (
                  <div
                    key={r.label}
                    className={`space-y-1 ${
                      isPrimaryAttr
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 px-2.5 py-2 -mx-2.5 border-l-2 border-[#059669]'
                        : ''
                    }`}
                  >
                    <div className="flex justify-between items-center text-xs text-[#0F172A] dark:text-zinc-200">
                      <span className="font-medium flex items-center gap-1.5">
                        <span>{r.label}</span>
                        {isPrimaryAttr && (
                          <span className="text-[9px] font-mono uppercase px-1 py-0.5 bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                            {pp.primaryAttrTag}
                          </span>
                        )}
                      </span>
                      <span className={`font-mono font-black tabular-nums ${valCls}`}>
                        {r.val}
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 dark:bg-zinc-800">
                      <div
                        className={`h-full transition-[width] duration-300 ${barCls}`}
                        style={{ width: `${Math.min(100, r.val)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#E2E8F0] dark:border-zinc-800 text-center text-xs">
              <div className="p-2 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
                <div className="text-[10px] font-mono font-semibold text-[#475569] dark:text-zinc-400">
                  {pp.adaptability}
                </div>
                <div className="font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  {player.adaptability}
                </div>
              </div>
              <div className="p-2 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
                <div className="text-[10px] font-mono font-semibold text-[#475569] dark:text-zinc-400">
                  {pp.stamina}
                </div>
                <div className="font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  {player.stamina}%
                </div>
              </div>
              <div className="p-2 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
                <div className="text-[10px] font-mono font-semibold text-[#475569] dark:text-zinc-400">
                  {pp.morale}
                </div>
                <div className="font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  {player.morale}
                </div>
              </div>
            </div>
          </section>

          {/* Season Stats */}
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
              {pp.seasonStatsTitle.replace('{season}', season)}
            </h2>
            <div className="grid grid-cols-5 gap-2 text-center text-xs">
              {[
                { label: pp.statApps, value: String(player.seasonStats.appearances) },
                { label: pp.statGoals, value: String(player.seasonStats.goals) },
                { label: pp.statAssists, value: String(player.seasonStats.assists) },
                { label: pp.statCs, value: String(player.seasonStats.cleanSheets) },
                {
                  label: pp.statRating,
                  value:
                    player.seasonStats.avgRating > 0
                      ? player.seasonStats.avgRating.toFixed(1)
                      : '–',
                  highlight: true,
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="p-2 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800"
                >
                  <div className="text-[10px] font-mono font-semibold text-[#475569] dark:text-zinc-400">
                    {s.label}
                  </div>
                  <div
                    className={`font-mono font-black mt-0.5 tabular-nums ${
                      s.highlight
                        ? 'text-[#059669] dark:text-emerald-400'
                        : 'text-[#0F172A] dark:text-white'
                    }`}
                  >
                    {s.value}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Contract & Transfer Actions */}
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400 flex items-center gap-1.5">
              <FileSignature className="w-3.5 h-3.5" />
              <span>{pp.actionsTitle}</span>
            </h2>

            {visibleSellMsg && (
              <div className="p-2.5 text-xs border bg-[#F8FAFC] dark:bg-zinc-900 border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100">
                {visibleSellMsg}
              </div>
            )}

            {isOwnPlayer ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => openNego('renew', 'PERMANENT')}
                  className={`w-full py-2.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-[#059669] dark:hover:bg-[#047857] text-white text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
                >
                  {pp.renewContract}
                </button>

                {confirmQuickSell ? (
                  <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-red-800 dark:text-red-300">
                      {pp.confirmQuickSell.replace(
                        '{amount}',
                        formatMoney(Math.round(player.marketValue * 0.55), currency)
                      )}
                    </span>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmQuickSell(false)}
                        className={`px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-xs font-bold text-[#0F172A] dark:text-zinc-200 cursor-pointer ${FOCUS_RING}`}
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={handleSell}
                        className={`px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer ${FOCUS_RING}`}
                      >
                        {t.common.continue}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleToggleList}
                      disabled={onSellCooldown && !isTransferListed}
                      className={`py-2 text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer ${FOCUS_RING} ${
                        isTransferListed
                          ? 'bg-amber-500 text-slate-950'
                          : 'border border-amber-500 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                      }`}
                    >
                      {isTransferListed ? pp.removeTransferList : pp.addTransferList}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmQuickSell(true)}
                      disabled={onSellCooldown}
                      className={`py-2 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer ${FOCUS_RING}`}
                    >
                      {pp.quickSell}
                    </button>
                  </div>
                )}

                {!player.loanInfo ? (
                  <button
                    type="button"
                    onClick={() => {
                      const res = loanOutPlayer(player.id);
                      setSellMsg({ key: stateKey, text: res.message });
                    }}
                    disabled={!windowOpen}
                    className={`w-full py-2 text-xs font-bold transition-colors ${FOCUS_RING} ${
                      windowOpen
                        ? 'border border-sky-400 dark:border-sky-700 text-sky-800 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer'
                        : 'bg-slate-50 dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 text-slate-400 dark:text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    {windowOpen ? pp.loanOutBtn : pp.loanOutClosed}
                  </button>
                ) : player.loanInfo.optionToBuyEur ? (
                  <button
                    type="button"
                    onClick={() => {
                      const res = exerciseLoanBuyOption(player.id);
                      setSellMsg({ key: stateKey, text: res.message });
                    }}
                    className={`w-full py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
                  >
                    {pp.exerciseBuyOption.replace(
                      '{amount}',
                      formatMoney(player.loanInfo.optionToBuyEur, currency)
                    )}
                  </button>
                ) : null}

                {onSellCooldown && (
                  <p className="text-[11px] text-[#475569] dark:text-zinc-400">
                    {pp.cooldownHint.replace('{md}', String(signedInfo?.matchday ?? 1))}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => openNego('buy', 'PERMANENT')}
                  disabled={Boolean(pendingTransfer)}
                  className={`w-full py-2.5 bg-[#059669] hover:bg-[#047857] disabled:opacity-40 text-white text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
                >
                  {pendingTransfer
                    ? pp.preContractAgreed.replace(
                        '{when}',
                        pendingTransfer.effectiveSeason === season
                          ? `${t.common.matchday} ${pendingTransfer.effectiveMatchday}`
                          : `${t.common.season} ${pendingTransfer.effectiveSeason}`
                      )
                    : player.clubId === null
                    ? pp.signFreeAgent
                    : windowOpen
                    ? pp.startNegotiation
                    : pp.proposePreContract}
                </button>
                {player.loanInfo && player.loanInfo.fromClubId === userClubId && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = recallLoanedPlayer(player.id);
                      setSellMsg({ key: stateKey, text: res.message });
                    }}
                    className={`w-full py-2 border border-amber-400 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
                  >
                    {pp.recallLoan.replace('{club}', player.loanInfo.toClubName)}
                  </button>
                )}
                {player.clubId !== null && !player.loanInfo && !pendingTransfer && (
                  <button
                    type="button"
                    onClick={() => openNego('buy', 'LOAN')}
                    disabled={!windowOpen}
                    className={`w-full py-2 text-xs font-bold transition-colors ${FOCUS_RING} ${
                      windowOpen
                        ? 'border border-sky-400 dark:border-sky-700 text-sky-800 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer'
                        : 'bg-slate-50 dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 text-slate-400 dark:text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    {windowOpen
                      ? pp.proposeLoan.replace(
                          '{amount}',
                          formatMoney(getLoanFeeEur(player), currency)
                        )
                      : pp.loanClosed}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Scout Report — Only shown for non-own players whose potential is hidden */}
          {!isOwnPlayer && (
            <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400 flex items-center gap-1.5">
                  <Binoculars className="w-3.5 h-3.5" />
                  <span>{pp.scoutReportTitle}</span>
                </h2>
                {scoutReport && (
                  <span className="px-2 py-0.5 text-[10px] font-mono font-black bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
                    {pp.gradePrefix} {scoutReport.grade}
                  </span>
                )}
              </div>

              {visibleScoutMsg && (
                <div className="p-2.5 text-xs border bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200">
                  {visibleScoutMsg}
                </div>
              )}

              {scoutReport ? (
                <div className="p-3 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#475569] dark:text-zinc-400">{pp.estPotential}</span>
                    <strong className="font-mono text-sm text-[#059669] dark:text-emerald-400 tabular-nums">
                      {scoutReport.estimatedPotMin} – {scoutReport.estimatedPotMax}
                    </strong>
                  </div>
                  <p className="text-[#475569] dark:text-zinc-300 leading-relaxed">
                    {scoutReport.summary}
                  </p>
                  <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 pt-1">
                    {pp.scoutedBy
                      .replace('{scout}', scoutReport.scoutName)
                      .replace('{stars}', String(scoutReport.scoutStars))
                      .replace('{season}', scoutReport.season)
                      .replace('{md}', String(scoutReport.matchday))}{' '}
                    •{' '}
                    <span className="text-[#059669] dark:text-emerald-400 font-bold">
                      {pp.validMoreSeasons.replace(
                        '{count}',
                        String(getScoutRemainingSeasons(scoutReport.season, season))
                      )}
                    </span>
                  </div>
                </div>
              ) : pendingScoutTask ? (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                  {pp.scoutingInProgress
                    .replace('{scout}', pendingScoutTask.scoutName)
                    .replace('{stars}', String(pendingScoutTask.scoutStars))
                    .replace('{md}', String(pendingScoutTask.completesMatchday))}
                </div>
              ) : (
                <p className="text-xs text-[#475569] dark:text-zinc-400">{pp.notScoutedYet}</p>
              )}

              {!pendingScoutTask &&
                (idleScouts.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {idleScouts.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => handleDispatchScout(sc.id)}
                        className={`px-3 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:text-[#0F172A] text-white text-[11px] font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
                      >
                        {pp.sendScoutBtn
                          .replace('{scout}', sc.name)
                          .replace('{stars}', String(sc.stars))}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab('transfers')}
                    className={`w-full py-2 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-[11px] font-bold text-[#0F172A] dark:text-zinc-200 transition-colors cursor-pointer ${FOCUS_RING}`}
                  >
                    {hiredScouts.length === 0 ? pp.hireScoutsBtn : pp.allScoutsBusy}
                  </button>
                ))}
            </section>
          )}
        </div>

        {/* Right Column: Charts + Career History */}
        <div className="lg:col-span-7 space-y-5">
          <PlayerProfileCharts
            chartData={chartData}
            overall={player.overall}
            marketValueEur={player.marketValue}
            wageEur={player.wage}
            currency={currency}
            language={language}
          />

          {/* Career History Table */}
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
              {pp.careerHistoryTitle}
            </h2>
            {displayCareerHistory.length === 0 ? (
              <div className="py-8 px-4 text-center border border-dashed border-[#CBD5E1] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] space-y-1.5">
                <Calendar className="w-5 h-5 mx-auto text-[#64748B] dark:text-zinc-500" />
                <p className="text-xs font-semibold text-[#475569] dark:text-zinc-300">
                  {pp.noCareerHistory}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-zinc-400">
                  {pp.noCareerHistoryHint}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                      <th className="py-2 text-left">{pp.colSeason}</th>
                      <th className="py-2 text-left">{pp.colClub}</th>
                      <th className="py-2 text-right">OVR</th>
                      <th className="py-2 text-right">{pp.colApps}</th>
                      <th className="py-2 text-right">{pp.colGoals}</th>
                      <th className="py-2 text-right">{pp.colAst}</th>
                      <th className="py-2 text-right">{pp.colRtg}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayCareerHistory.map((h, i) => {
                      const histClub = clubByName.get(h.clubName);
                      return (
                        <tr
                          key={`${h.season}-${h.clubName}-${i}`}
                          className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0"
                        >
                          <td className="py-2 font-mono text-[#0F172A] dark:text-zinc-200">
                            {h.season}
                          </td>
                          <td className="py-2 font-semibold text-[#0F172A] dark:text-white">
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              {histClub ? (
                                <button
                                  type="button"
                                  onClick={() => openClubProfile(histClub.id)}
                                  className={`inline-flex items-center gap-1.5 hover:underline cursor-pointer text-left ${FOCUS_RING}`}
                                >
                                  <ClubBadge club={histClub} size="xs" />
                                  <span>{h.clubName}</span>
                                </button>
                              ) : (
                                <span>{h.clubName}</span>
                              )}
                              {h.isOngoing && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold">
                                  {pp.activeStint}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 text-right font-mono font-black text-amber-700 dark:text-amber-400 tabular-nums">
                            {h.overall ?? '–'}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                            {h.appearances}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                            {h.goals}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                            {h.assists}
                          </td>
                          <td className="py-2 text-right font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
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
