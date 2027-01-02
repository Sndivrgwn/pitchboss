'use client';

import { useMemo } from 'react';
import { ArrowLeftRight, Award, BarChart3, Trophy, Wallet } from 'lucide-react';
import { m } from 'motion/react';
import { useShallow } from 'zustand/react/shallow';
import { BroadcastConfetti } from '@/components/BroadcastConfetti';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE } from '@/lib/motion';
import { useGameStore } from '@/lib/store/useGameStore';
import type { CurrencyCode, StandingRow } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface SeasonRecapReportProps {
  userRank: number;
  userStandingRow?: StandingRow;
}

function formatSignedMoney(
  amountEur: number,
  sign: '+' | '-' | 'auto',
  currency: CurrencyCode
): string {
  if (amountEur === 0) return formatMoney(0, currency);
  if (sign === 'auto') {
    return `${amountEur > 0 ? '+' : ''}${formatMoney(amountEur, currency)}`;
  }
  return `${sign}${formatMoney(Math.abs(amountEur), currency)}`;
}

export function SeasonRecapReport({ userRank, userStandingRow }: SeasonRecapReportProps) {
  const {
    language,
    season,
    currency,
    userClubId,
    clubs,
    players,
    financeLedger,
    transferNews,
    cupMatches,
    uefaTournaments,
    afcTournaments,
    lastSeasonResolution,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      season: s.season,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      players: s.players,
      financeLedger: s.financeLedger,
      transferNews: s.transferNews,
      cupMatches: s.cupMatches,
      uefaTournaments: s.uefaTournaments,
      afcTournaments: s.afcTournaments,
      lastSeasonResolution: s.lastSeasonResolution,
    }))
  );

  const t = getT(language);
  const sr = t.seasonRecap;
  const isEn = language === 'en';

  const userClub = useMemo(
    () => clubs.find((c) => c.id === userClubId),
    [clubs, userClubId]
  );
  const userCountry = userClub ? getCountryByLeagueId(userClub.leagueId) : null;
  const domesticCupName = userCountry?.domesticCupName ?? t.matchday.domesticCupFallback;
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const financeSummary = useMemo(() => {
    const entries = financeLedger.filter((e) => e.season === season);
    let ticketIn = 0;
    let sponsorIn = 0;
    let bonusPrizeIn = 0;
    let transferIn = 0;
    let loanIn = 0;
    let wagesOut = 0;
    let transferOut = 0;
    let facilityOut = 0;
    let loanFineOut = 0;

    for (const e of entries) {
      if (e.amountEur >= 0) {
        if (e.category === 'TICKET') ticketIn += e.amountEur;
        else if (e.category === 'SPONSOR') sponsorIn += e.amountEur;
        else if (e.category === 'TRANSFER_IN') transferIn += e.amountEur;
        else if (e.category === 'LOAN_IN') loanIn += e.amountEur;
        else bonusPrizeIn += e.amountEur;
      } else {
        const abs = Math.abs(e.amountEur);
        if (e.category === 'WAGES') wagesOut += abs;
        else if (e.category === 'TRANSFER_OUT') transferOut += abs;
        else if (e.category === 'FACILITY' || e.category === 'OPERATIONS') facilityOut += abs;
        else loanFineOut += abs;
      }
    }

    const totalIncome = ticketIn + sponsorIn + bonusPrizeIn + transferIn + loanIn;
    const totalExpense = wagesOut + transferOut + facilityOut + loanFineOut;
    return {
      ticketIn,
      sponsorIn,
      bonusPrizeIn,
      transferIn,
      loanIn,
      wagesOut,
      transferOut,
      facilityOut,
      loanFineOut,
      totalIncome,
      totalExpense,
      netCashflow: totalIncome - totalExpense,
    };
  }, [financeLedger, season]);

  const transferSummary = useMemo(() => {
    if (!userClub) return { incoming: [], outgoing: [], spent: 0, received: 0 };
    const seasonNews = transferNews.filter((n) => n.season === season);
    const incoming = seasonNews.filter((n) => n.toClubName === userClub.name);
    const outgoing = seasonNews.filter((n) => n.fromClubName === userClub.name);
    const spent = incoming.reduce((s, n) => s + n.feeEur, 0);
    const received = outgoing.reduce((s, n) => s + n.feeEur, 0);
    return { incoming, outgoing, spent, received };
  }, [transferNews, season, userClub]);

  const squadAwards = useMemo(() => {
    if (!userClub) return null;
    const squad = players.filter((p) => p.clubId === userClub.id);
    const bestRated = [...squad]
      .filter((p) => p.seasonStats.appearances > 0)
      .sort((a, b) => b.seasonStats.avgRating - a.seasonStats.avgRating)[0];
    const topGoal = [...squad].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
    const topAssist = [...squad].sort((a, b) => b.seasonStats.assists - a.seasonStats.assists)[0];
    const cleanSheets = squad.reduce((s, p) => s + p.seasonStats.cleanSheets, 0);

    const leagueClubSet = new Set(
      clubs.filter((c) => c.leagueId === userClub.leagueId).map((c) => c.id)
    );
    const leagueTopScorer = [...players]
      .filter((p) => p.clubId && leagueClubSet.has(p.clubId))
      .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];

    return { bestRated, topGoal, topAssist, cleanSheets, leagueTopScorer };
  }, [players, clubs, userClub]);

  const academyGraduates = useMemo(() => {
    if (!userClub) return [];
    const promotedNames = new Set(
      transferNews
        .filter(
          (n) =>
            n.season === season &&
            n.type === 'PROMOTED_YOUTH' &&
            n.toClubName === userClub.name
        )
        .map((n) => n.playerName)
    );
    return players.filter(
      (p) =>
        p.clubId === userClub.id &&
        (p.academyOriginClubId === userClub.id || promotedNames.has(p.name))
    );
  }, [players, transferNews, season, userClub]);

  const cupSummary = useMemo(() => {
    const tr = getT(language).seasonRecap;
    const finalMatch = cupMatches.find((m) => m.roundIndex === 5 && m.played);
    const champName = finalMatch?.winnerId ? clubMap.get(finalMatch.winnerId)?.name : null;
    const userMatches = cupMatches
      .filter((m) => m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId))
      .sort((a, b) => b.roundIndex - a.roundIndex);
    let userStage = tr.didNotParticipate;
    let wonCup = false;
    if (userMatches.length > 0) {
      const last = userMatches[0];
      if (last.roundIndex === 5 && last.winnerId === userClubId) {
        userStage = tr.cupWinnerStage;
        wonCup = true;
      } else {
        userStage = last.roundName;
      }
    }
    return { champName, userStage, wonCup };
  }, [cupMatches, clubMap, userClubId, language]);

  // Detect Continental Championship (UEFA UCL/UEL/UECL or AFC ACLE/ACL2/ACGL)
  let continentalWin: { shortName: string; name: string } | null = null;
  if (userClubId) {
    for (const ut of uefaTournaments) {
      if (ut.id !== 'UEFA_SUPER_CUP' && ut.championId === userClubId) {
        continentalWin = { shortName: ut.shortName, name: ut.name };
        break;
      }
    }
    if (!continentalWin) {
      for (const at of afcTournaments) {
        if (at.championId === userClubId) {
          continentalWin = { shortName: at.shortName, name: at.name };
          break;
        }
      }
    }
  }

  if (!userClub || !squadAwards) return null;

  const userDivRes = lastSeasonResolution?.userCountryResolution?.divisions?.find(
    (d) => d.leagueId === userClub.leagueId
  );
  const wonLeague = userRank === 1;
  const wonPlayoffPromotion =
    !wonLeague &&
    Boolean(
      userDivRes?.playoffWinnerIds?.includes(userClub.id) ||
        userDivRes?.playoffWinnerId === userClub.id
    );
  const wonCup = cupSummary.wonCup;
  const wonContinental = Boolean(continentalWin);
  const majorTrophyCount = (wonLeague ? 1 : 0) + (wonCup ? 1 : 0) + (wonContinental ? 1 : 0);
  const hasTrophy = majorTrophyCount > 0 || wonPlayoffPromotion;

  const trophyHeadline = (() => {
    const cupUp = domesticCupName.toUpperCase();
    const contUp = continentalWin?.shortName.toUpperCase() ?? '';
    if (wonLeague && wonCup && wonContinental) {
      return isEn
        ? `HISTORIC TREBLE! LEAGUE, ${cupUp} & ${contUp} CHAMPIONS`
        : `TREBLE BERSEJARAH! JUARA LIGA, ${cupUp} & ${contUp}`;
    }
    if (wonLeague && wonContinental) {
      return isEn
        ? `DOUBLE WINNER! LEAGUE & ${contUp} CHAMPIONS`
        : `DOUBLE WINNER! JUARA LIGA & ${contUp}`;
    }
    if (wonCup && wonContinental) {
      return isEn
        ? `DOUBLE WINNER! ${cupUp} & ${contUp} CHAMPIONS`
        : `DOUBLE WINNER! JUARA ${cupUp} & ${contUp}`;
    }
    if (wonLeague && wonCup) {
      return sr.doubleWinner.replace('{cup}', cupUp);
    }
    if (wonContinental) {
      return isEn
        ? `${continentalWin!.name.toUpperCase()} CHAMPIONS ${season}!`
        : `JUARA ${continentalWin!.name.toUpperCase()} ${season}!`;
    }
    if (wonLeague) {
      return sr.leagueChamp.replace('{season}', season);
    }
    if (wonPlayoffPromotion && wonCup) {
      return sr.playoffAndCup.replace('{cup}', cupUp);
    }
    if (wonPlayoffPromotion) {
      return sr.playoffWinner.replace('{season}', season);
    }
    return sr.cupChamp.replace('{cup}', cupUp).replace('{season}', season);
  })();

  const trophyBadgeLabel =
    majorTrophyCount >= 3
      ? isEn
        ? 'TREBLE WINNERS'
        : 'JUARA TREBLE'
      : majorTrophyCount === 2
      ? isEn
        ? 'DOUBLE WINNERS'
        : 'JUARA DOUBLE'
      : wonLeague || wonCup || wonContinental
      ? sr.badgeChampions
      : sr.badgePlayoff;

  const hasTransfers =
    transferSummary.incoming.length > 0 || transferSummary.outgoing.length > 0;

  return (
    <div className="relative pt-4 border-t border-white/15 space-y-4 text-xs overflow-hidden">
      {hasTrophy && (
        <BroadcastConfetti
          colors={[userClub.primaryColor, '#F59E0B', '#10B981', '#FFFFFF']}
        />
      )}

      {/* Elevated Championship Celebration Banner */}
      {hasTrophy && (
        <m.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: BROADCAST_EASE }}
          className="relative z-20 bg-amber-500/10 border border-amber-500/40 px-5 py-4 flex flex-wrap items-center justify-between gap-3 overflow-hidden"
        >
          <span
            className="absolute left-0 top-0 bottom-0 w-1.5"
            style={{ backgroundColor: '#F59E0B' }}
          />
          <div className="flex items-center gap-3 pl-1">
            <div className="w-9 h-9 bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="font-mono font-black uppercase tracking-wider text-amber-300 text-xs sm:text-sm">
                {trophyHeadline}
              </div>
              <div className="text-[11px] font-mono text-amber-100/80 mt-0.5">
                {userClub.name} • {t.common.season} {season}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 bg-amber-400 text-slate-950 font-mono font-black text-[10px] uppercase tracking-widest shrink-0">
            {trophyBadgeLabel}
          </span>
        </m.div>
      )}

      <div className="relative z-20 text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5">
        <BarChart3 className="w-3.5 h-3.5" />
        <span>{sr.reportTitle.replace('{season}', season).replace('{club}', userClub.name)}</span>
      </div>

      <div className="relative z-20 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Finance & Cashflow Report */}
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.02, ease: BROADCAST_EASE }}
          className="bg-white/5 border border-white/10 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-slate-300 font-bold">
            <span className="flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-400" /> {sr.financeTitle}
            </span>
            <span
              className={`tabular-nums ${
                financeSummary.netCashflow >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {formatSignedMoney(financeSummary.netCashflow, 'auto', currency)}
            </span>
          </div>

          <div className="space-y-1 text-[11px] font-mono tabular-nums">
            <div className="flex justify-between text-emerald-300 font-bold">
              <span>{sr.totalIncome}</span>
              <span>{formatSignedMoney(financeSummary.totalIncome, '+', currency)}</span>
            </div>
            <div className="flex justify-between text-slate-400 pl-2">
              <span>{sr.homeTickets}</span>
              <span className="text-slate-300">
                {formatSignedMoney(financeSummary.ticketIn, '+', currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400 pl-2">
              <span>{sr.sponsorsTv}</span>
              <span className="text-slate-300">
                {formatSignedMoney(financeSummary.sponsorIn, '+', currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400 pl-2">
              <span>{sr.matchPrizes}</span>
              <span className="text-slate-300">
                {formatSignedMoney(financeSummary.bonusPrizeIn, '+', currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400 pl-2">
              <span>{sr.playerSales}</span>
              <span className="text-slate-300">
                {formatSignedMoney(financeSummary.transferIn, '+', currency)}
              </span>
            </div>

            <div className="flex justify-between text-red-300 font-bold pt-2 border-t border-white/10">
              <span>{sr.totalExpense}</span>
              <span>{formatSignedMoney(financeSummary.totalExpense, '-', currency)}</span>
            </div>
            <div className="flex justify-between text-slate-400 pl-2">
              <span>{sr.wagesOps}</span>
              <span className="text-slate-300">
                {formatSignedMoney(financeSummary.wagesOut, '-', currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400 pl-2">
              <span>{sr.transferSpend}</span>
              <span className="text-slate-300">
                {formatSignedMoney(financeSummary.transferOut, '-', currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400 pl-2">
              <span>{sr.facilityUpgrades}</span>
              <span className="text-slate-300">
                {formatSignedMoney(financeSummary.facilityOut, '-', currency)}
              </span>
            </div>
            {financeSummary.loanFineOut > 0 && (
              <div className="flex justify-between text-slate-400 pl-2">
                <span>{sr.loansFines}</span>
                <span className="text-slate-300">
                  {formatSignedMoney(financeSummary.loanFineOut, '-', currency)}
                </span>
              </div>
            )}

            <div className="flex justify-between pt-2 border-t border-white/15 font-bold text-white">
              <span>{sr.endCashBalance}</span>
              <span className={userClub.budget < 0 ? 'text-red-400' : 'text-emerald-300'}>
                {formatMoney(userClub.budget, currency)}
              </span>
            </div>
          </div>
        </m.div>

        {/* 2. Transfer Activity Report */}
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.08, ease: BROADCAST_EASE }}
          className="bg-white/5 border border-white/10 p-4 flex flex-col space-y-2.5"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-slate-300 font-bold">
            <span className="flex items-center gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" /> {sr.transferActivity}
            </span>
            <span className="tabular-nums text-slate-300">
              {sr.inOutSummary
                .replace('{inCount}', String(transferSummary.incoming.length))
                .replace('{outCount}', String(transferSummary.outgoing.length))}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[11px] pb-2 border-b border-white/10 tabular-nums">
            <div>
              <div className="text-[10px] text-slate-400">{sr.totalSpent}</div>
              <div className="font-bold text-red-300">
                {formatSignedMoney(transferSummary.spent, '-', currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">{sr.salesRevenue}</div>
              <div className="font-bold text-emerald-300">
                {formatSignedMoney(transferSummary.received, '+', currency)}
              </div>
            </div>
          </div>

          {!hasTransfers ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center space-y-2">
              <ArrowLeftRight className="w-6 h-6 text-slate-600" />
              <div className="text-xs font-semibold text-slate-300">
                {isEn ? 'No transfer activity this season' : 'Tidak ada aktivitas transfer musim ini'}
              </div>
              <p className="text-[11px] text-slate-400 max-w-[200px]">
                {isEn
                  ? 'All squad signings and sales will be summarized here.'
                  : 'Seluruh perekrutan dan penjualan pemain akan dirangkum di sini.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2 text-[11px] max-h-44 overflow-y-auto">
              <div>
                <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold mb-1">
                  {sr.arrivals.replace('{count}', String(transferSummary.incoming.length))}
                </div>
                {transferSummary.incoming.length === 0 ? (
                  <div className="text-slate-400">{sr.noArrivals}</div>
                ) : (
                  transferSummary.incoming.map((tr) => (
                    <div key={tr.id} className="flex justify-between gap-2 py-0.5">
                      <span className="truncate text-white">
                        {tr.playerName} <span className="text-slate-400">({tr.position})</span>
                      </span>
                      <span className="font-mono text-slate-200 shrink-0 tabular-nums">
                        {tr.feeEur > 0 ? formatMoney(tr.feeEur, currency) : sr.freeFee}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-1 border-t border-white/10">
                <div className="text-[10px] font-mono uppercase text-red-400 font-bold mb-1">
                  {sr.departures.replace('{count}', String(transferSummary.outgoing.length))}
                </div>
                {transferSummary.outgoing.length === 0 ? (
                  <div className="text-slate-400">{sr.noDepartures}</div>
                ) : (
                  transferSummary.outgoing.map((tr) => (
                    <div key={tr.id} className="flex justify-between gap-2 py-0.5">
                      <span className="truncate text-white">
                        {tr.playerName} <span className="text-slate-400">({tr.position})</span>
                      </span>
                      <span className="font-mono text-emerald-300 shrink-0 tabular-nums">
                        {formatSignedMoney(tr.feeEur, '+', currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </m.div>

        {/* 3. Club & League Stats / Awards */}
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.14, ease: BROADCAST_EASE }}
          className="bg-white/5 border border-white/10 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-slate-300 font-bold">
            <span className="flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" /> {sr.statsAwards}
            </span>
            <span className="text-amber-300 tabular-nums">
              {sr.rankPrefix} #{userRank || '-'}
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-slate-400">{sr.leagueRecord}</span>
              <span className="font-mono font-bold tabular-nums text-white">
                {userStandingRow
                  ? isEn
                    ? `${userStandingRow.won}W · ${userStandingRow.drawn}D · ${userStandingRow.lost}L (${userStandingRow.points} pts)`
                    : `${userStandingRow.won}M · ${userStandingRow.drawn}S · ${userStandingRow.lost}K (${userStandingRow.points} pts)`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-slate-400">{sr.goalsCs}</span>
              <span className="font-mono font-bold tabular-nums text-white">
                {userStandingRow
                  ? isEn
                    ? `${userStandingRow.goalsFor} GF / ${userStandingRow.goalsAgainst} GA`
                    : `${userStandingRow.goalsFor} GM / ${userStandingRow.goalsAgainst} GK`
                  : '—'}{' '}
                • {squadAwards.cleanSheets} CS
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-slate-400 shrink-0">{domesticCupName}</span>
              <span className="font-semibold text-amber-300 text-right">{cupSummary.userStage}</span>
            </div>
            {continentalWin && (
              <div className="flex justify-between gap-2 py-1 border-b border-white/10">
                <span className="text-slate-400 flex items-center gap-1 shrink-0">
                  <Trophy className="w-3 h-3 text-amber-400" /> {continentalWin.shortName}
                </span>
                <span className="font-semibold text-amber-300 text-right">
                  {isEn ? 'Champions' : 'Juara'}
                </span>
              </div>
            )}
            {cupSummary.champName && (
              <div className="flex justify-between gap-2 py-1 border-b border-white/10">
                <span className="text-slate-400 flex items-center gap-1 shrink-0">
                  <Trophy className="w-3 h-3 text-amber-400" />{' '}
                  {sr.cupChampLabel.replace('{cup}', domesticCupName)}
                </span>
                <span className="font-semibold text-right text-white">{cupSummary.champName}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-slate-400 shrink-0">{sr.clubPoty}</span>
              <span className="font-semibold text-right text-white tabular-nums">
                {squadAwards.bestRated
                  ? `${squadAwards.bestRated.name} (${squadAwards.bestRated.seasonStats.avgRating.toFixed(1)})`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-slate-400 shrink-0">{sr.clubTopScorer}</span>
              <span className="font-mono font-bold text-right text-white tabular-nums">
                {squadAwards.topGoal && squadAwards.topGoal.seasonStats.goals > 0
                  ? `${squadAwards.topGoal.name} (${squadAwards.topGoal.seasonStats.goals}G)`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-slate-400 shrink-0">{sr.clubTopAssists}</span>
              <span className="font-mono font-bold text-right text-white tabular-nums">
                {squadAwards.topAssist && squadAwards.topAssist.seasonStats.assists > 0
                  ? `${squadAwards.topAssist.name} (${squadAwards.topAssist.seasonStats.assists}A)`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1">
              <span className="text-slate-400 shrink-0">{sr.leagueGoldenBoot}</span>
              <span className="font-semibold text-amber-300 text-right tabular-nums">
                {squadAwards.leagueTopScorer && squadAwards.leagueTopScorer.seasonStats.goals > 0
                  ? `${squadAwards.leagueTopScorer.name} (${squadAwards.leagueTopScorer.seasonStats.goals}G)`
                  : '—'}
              </span>
            </div>
          </div>
        </m.div>
      </div>

      {/* Academy Graduates Spotlight */}
      {academyGraduates.length > 0 && (
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.24, ease: BROADCAST_EASE }}
          className="bg-white/5 border border-emerald-400/30 p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />{' '}
              {sr.academyTitle.replace('{count}', String(academyGraduates.length))}
            </div>
            <span className="text-[10px] font-mono text-slate-300">{sr.academyHint}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {academyGraduates.map((grad) => (
              <div
                key={grad.id}
                className="bg-white/5 border border-white/10 px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{grad.name}</div>
                  <div className="text-[10px] font-mono text-slate-300 tabular-nums">
                    {grad.position} • {grad.age} {sr.ageShort}
                  </div>
                </div>
                <div className="text-right font-mono shrink-0 tabular-nums">
                  <span className="font-black text-white">{grad.overall}</span>
                  <span className="text-emerald-400 font-bold"> / {grad.potential}</span>
                </div>
              </div>
            ))}
          </div>
        </m.div>
      )}
    </div>
  );
}
