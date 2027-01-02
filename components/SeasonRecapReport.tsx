'use client';

import { useMemo } from 'react';
import { ArrowLeftRight, Award, BarChart3, Trophy, Wallet } from 'lucide-react';
import { m } from 'motion/react';
import { BroadcastConfetti } from '@/components/BroadcastConfetti';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { BROADCAST_EASE } from '@/lib/motion';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import type { StandingRow } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface SeasonRecapReportProps {
  userRank: number;
  userStandingRow?: StandingRow;
}

export function SeasonRecapReport({ userRank, userStandingRow }: SeasonRecapReportProps) {
  const {
    season,
    currency,
    userClubId,
    clubs,
    players,
    financeLedger,
    transferNews,
    cupMatches,
    lastSeasonResolution,
  } = useGameStore(
    useShallow((s) => ({
      season: s.season,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      players: s.players,
      financeLedger: s.financeLedger,
      transferNews: s.transferNews,
      cupMatches: s.cupMatches,
      lastSeasonResolution: s.lastSeasonResolution,
    }))
  );

  const userClub = useMemo(
    () => clubs.find((c) => c.id === userClubId),
    [clubs, userClubId]
  );
  const userCountry = userClub ? getCountryByLeagueId(userClub.leagueId) : null;
  const domesticCupName = userCountry?.domesticCupName ?? 'Piala Domestik';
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
    const finalMatch = cupMatches.find((m) => m.roundIndex === 5 && m.played);
    const champName = finalMatch?.winnerId ? clubMap.get(finalMatch.winnerId)?.name : null;
    const userMatches = cupMatches
      .filter((m) => m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId))
      .sort((a, b) => b.roundIndex - a.roundIndex);
    let userStage = 'Tidak Berpartisipasi';
    if (userMatches.length > 0) {
      const last = userMatches[0];
      userStage =
        last.roundIndex === 5 && last.winnerId === userClubId
          ? 'Juara Piala Domestik'
          : last.roundName;
    }
    return { champName, userStage };
  }, [cupMatches, clubMap, userClubId]);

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
  const wonCup = cupSummary.userStage === 'Juara Piala Domestik';
  const hasTrophy = wonLeague || wonCup || wonPlayoffPromotion;
  const trophyHeadline =
    wonLeague && wonCup
      ? `DOUBLE WINNER! JUARA LIGA & ${domesticCupName.toUpperCase()}`
      : wonLeague
      ? `JUARA LIGA MUSIM ${season}!`
      : wonPlayoffPromotion && wonCup
      ? `PROMOSI LEWAT PLAYOFF & JUARA ${domesticCupName.toUpperCase()}!`
      : wonPlayoffPromotion
      ? `JUARA PLAYOFF PROMOSI MUSIM ${season}!`
      : `JUARA ${domesticCupName.toUpperCase()} ${season}!`;
  const trophyBadgeLabel = wonLeague || wonCup ? 'CHAMPIONS' : 'PLAYOFF WINNER';

  return (
    <div className="relative pt-4 border-t border-white/15 space-y-4 text-xs overflow-hidden">
      {hasTrophy && (
        <BroadcastConfetti
          colors={[userClub.primaryColor, '#F59E0B', '#10B981', '#FFFFFF']}
        />
      )}

      {hasTrophy && (
        <m.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: BROADCAST_EASE }}
          className="relative z-20 bg-white/10 border border-amber-400/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 overflow-hidden"
        >
          <span
            className="absolute left-0 top-0 bottom-0 w-1.5"
            style={{ backgroundColor: userClub.primaryColor }}
          />
          <div className="flex items-center gap-2.5 pl-1.5">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-mono font-black uppercase tracking-wider text-amber-300 text-xs">
              {trophyHeadline}
            </span>
          </div>
          <span className="px-2 py-0.5 bg-amber-400 text-zinc-950 font-mono font-black text-[10px] uppercase tracking-widest">
            {trophyBadgeLabel}
          </span>
        </m.div>
      )}

      <div className="relative z-20 text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5">
        <BarChart3 className="w-3.5 h-3.5" />
        Laporan Lengkap Musim {season} — {userClub.name}
      </div>

      <div className="relative z-20 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Finance & Cashflow Report */}
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.02, ease: BROADCAST_EASE }}
          className="bg-white/5 border border-white/10 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-zinc-400 font-bold">
            <span className="flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-400" /> Keuangan &amp; Arus Kas
            </span>
            <span
              className={
                financeSummary.netCashflow >= 0 ? 'text-emerald-400' : 'text-red-400'
              }
            >
              {financeSummary.netCashflow >= 0 ? '+' : ''}
              {formatMoney(financeSummary.netCashflow, currency)}
            </span>
          </div>

          <div className="space-y-1 text-[11px] font-mono">
            <div className="flex justify-between text-emerald-300 font-bold">
              <span>Total Pemasukan</span>
              <span>+{formatMoney(financeSummary.totalIncome, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-400 pl-2">
              <span>Tiket Kandang</span>
              <span>+{formatMoney(financeSummary.ticketIn, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-400 pl-2">
              <span>Sponsor &amp; Hak Siar</span>
              <span>+{formatMoney(financeSummary.sponsorIn, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-400 pl-2">
              <span>Bonus Laga &amp; Hadiah</span>
              <span>+{formatMoney(financeSummary.bonusPrizeIn, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-400 pl-2">
              <span>Penjualan Pemain</span>
              <span>+{formatMoney(financeSummary.transferIn, currency)}</span>
            </div>

            <div className="flex justify-between text-red-300 font-bold pt-2 border-t border-white/10">
              <span>Total Pengeluaran</span>
              <span>-{formatMoney(financeSummary.totalExpense, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-400 pl-2">
              <span>Gaji &amp; Operasional</span>
              <span>-{formatMoney(financeSummary.wagesOut, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-400 pl-2">
              <span>Belanja Transfer</span>
              <span>-{formatMoney(financeSummary.transferOut, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-400 pl-2">
              <span>Upgrade Fasilitas</span>
              <span>-{formatMoney(financeSummary.facilityOut, currency)}</span>
            </div>
            {financeSummary.loanFineOut > 0 && (
              <div className="flex justify-between text-zinc-400 pl-2">
                <span>Cicilan Bank &amp; Denda</span>
                <span>-{formatMoney(financeSummary.loanFineOut, currency)}</span>
              </div>
            )}

            <div className="flex justify-between pt-2 border-t border-white/15 font-bold text-white">
              <span>Saldo Kas Akhir Musim</span>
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
          className="bg-white/5 border border-white/10 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-zinc-400 font-bold">
            <span className="flex items-center gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" /> Aktivitas Transfer
            </span>
            <span>
              {transferSummary.incoming.length} Masuk • {transferSummary.outgoing.length} Keluar
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[11px] pb-2 border-b border-white/10">
            <div>
              <div className="text-[10px] text-zinc-400">Total Belanja</div>
              <div className="font-bold text-red-300">
                -{formatMoney(transferSummary.spent, currency)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-400">Hasil Penjualan</div>
              <div className="font-bold text-emerald-300">
                +{formatMoney(transferSummary.received, currency)}
              </div>
            </div>
          </div>

          <div className="space-y-2 text-[11px] max-h-40 overflow-y-auto">
            <div>
              <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold mb-1">
                Pemain Masuk ({transferSummary.incoming.length})
              </div>
              {transferSummary.incoming.length === 0 ? (
                <div className="text-zinc-500">Tidak ada rekrutan baru.</div>
              ) : (
                transferSummary.incoming.map((tr) => (
                  <div key={tr.id} className="flex justify-between gap-2 py-0.5">
                    <span className="truncate">
                      {tr.playerName} <span className="text-zinc-400">({tr.position})</span>
                    </span>
                    <span className="font-mono text-zinc-300 shrink-0">
                      {tr.feeEur > 0 ? formatMoney(tr.feeEur, currency) : 'Gratis'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-1 border-t border-white/10">
              <div className="text-[10px] font-mono uppercase text-red-400 font-bold mb-1">
                Pemain Keluar ({transferSummary.outgoing.length})
              </div>
              {transferSummary.outgoing.length === 0 ? (
                <div className="text-zinc-500">Tidak ada pemain dijual.</div>
              ) : (
                transferSummary.outgoing.map((tr) => (
                  <div key={tr.id} className="flex justify-between gap-2 py-0.5">
                    <span className="truncate">
                      {tr.playerName} <span className="text-zinc-400">({tr.position})</span>
                    </span>
                    <span className="font-mono text-emerald-300 shrink-0">
                      +{formatMoney(tr.feeEur, currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </m.div>

        {/* 3. Club & League Stats / Awards */}
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.14, ease: BROADCAST_EASE }}
          className="bg-white/5 border border-white/10 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-zinc-400 font-bold">
            <span className="flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" /> Statistik &amp; Penghargaan
            </span>
            <span className="text-amber-300">Peringkat #{userRank || '-'}</span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-zinc-400">Rekor Liga</span>
              <span className="font-mono font-bold">
                {userStandingRow
                  ? `${userStandingRow.won}M · ${userStandingRow.drawn}S · ${userStandingRow.lost}K (${userStandingRow.points} pts)`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-zinc-400">Gol &amp; Clean Sheet</span>
              <span className="font-mono font-bold">
                {userStandingRow
                  ? `${userStandingRow.goalsFor} GM / ${userStandingRow.goalsAgainst} GK`
                  : '—'}{' '}
                • {squadAwards.cleanSheets} CS
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-zinc-400 shrink-0">{domesticCupName}</span>
              <span className="font-semibold text-amber-300 text-right">{cupSummary.userStage}</span>
            </div>
            {cupSummary.champName && (
              <div className="flex justify-between gap-2 py-1 border-b border-white/10">
                <span className="text-zinc-400 flex items-center gap-1 shrink-0">
                  <Trophy className="w-3 h-3 text-amber-400" /> Juara {domesticCupName}
                </span>
                <span className="font-semibold text-right">{cupSummary.champName}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-zinc-400 shrink-0">Pemain Terbaik Klub</span>
              <span className="font-semibold text-right">
                {squadAwards.bestRated
                  ? `${squadAwards.bestRated.name} (${squadAwards.bestRated.seasonStats.avgRating.toFixed(1)})`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-zinc-400 shrink-0">Top Skor Klub</span>
              <span className="font-mono font-bold text-right">
                {squadAwards.topGoal && squadAwards.topGoal.seasonStats.goals > 0
                  ? `${squadAwards.topGoal.name} (${squadAwards.topGoal.seasonStats.goals}G)`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-white/10">
              <span className="text-zinc-400 shrink-0">Top Assist Klub</span>
              <span className="font-mono font-bold text-right">
                {squadAwards.topAssist && squadAwards.topAssist.seasonStats.assists > 0
                  ? `${squadAwards.topAssist.name} (${squadAwards.topAssist.seasonStats.assists}A)`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1">
              <span className="text-zinc-400 shrink-0">Sepatu Emas Liga</span>
              <span className="font-semibold text-amber-300 text-right">
                {squadAwards.leagueTopScorer && squadAwards.leagueTopScorer.seasonStats.goals > 0
                  ? `${squadAwards.leagueTopScorer.name} (${squadAwards.leagueTopScorer.seasonStats.goals}G)`
                  : '—'}
              </span>
            </div>
          </div>
        </m.div>
      </div>

      {/* Academy Graduates Spotlight (Promoted Youth with Revealed Potential) */}
      {academyGraduates.length > 0 && (
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.24, ease: BROADCAST_EASE }}
          className="bg-white/5 border border-emerald-400/30 p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Lulusan Akademi di Tim Utama ({academyGraduates.length})
            </div>
            <span className="text-[10px] font-mono text-zinc-400">
              Potensi selalu terbuka selama di klub
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {academyGraduates.map((grad) => (
              <div
                key={grad.id}
                className="bg-white/5 border border-white/10 px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{grad.name}</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {grad.position} • {grad.age} thn
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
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
