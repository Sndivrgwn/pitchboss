'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ArrowUpCircle,
  Building2,
  Dumbbell,
  GraduationCap,
  History,
  Landmark,
  Lock,
  Search,
  Ticket,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
const ClubAnalyticsCharts = dynamic(
  () => import('@/components/ClubAnalyticsCharts').then((m) => m.ClubAnalyticsCharts),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 w-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 animate-pulse" />
    ),
  }
);
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { computeAfcCoefficientRankings } from '@/lib/competition/afcCoefficientEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import {
  ALL_SPONSOR_SLOTS,
  computeNextStadiumCapacity,
  estimateMatchAttendance,
  generateSponsorOffersForSlot,
  getFacilityUpgradeCost,
  getSponsorSlotLabel,
  getWeeklyBroadcastIncome,
  getWeeklyClubOperationsCost,
  getWeeklyFacilityUpkeep,
  getWeeklyMerchandiseIncome,
  MAX_ACADEMY_SIZE,
  MAX_FACILITY_LEVEL,
  MAX_STADIUM_CAPACITY,
  SPONSOR_SLOTS_META,
  type FacilityKey,
  type SponsorCategory,
  type SponsorContract,
  type SponsorSlotType,
  type TrainingFocus,
} from '@/lib/engine/managementEngine';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

const TRAINING_OPTIONS: { id: TrainingFocus; title: string; desc: string }[] = [
  {
    id: 'BALANCED',
    title: 'Seimbang',
    desc: 'Perkembangan merata untuk seluruh pemain muda & menjaga kebugaran tim.',
  },
  {
    id: 'PHYSICAL',
    title: 'Fisik & Stamina',
    desc: 'Pemulihan stamina mingguan ekstra (+4%) & ketahanan di menit akhir.',
  },
  {
    id: 'ATTACK',
    title: 'Serangan',
    desc: 'Mempercepat peningkatan atribut ATK penyerang & gelandang serang.',
  },
  {
    id: 'DEFENSE',
    title: 'Pertahanan',
    desc: 'Mempercepat peningkatan atribut DEF & GK bek, gelandang bertahan, serta kiper.',
  },
  {
    id: 'TACTICS',
    title: 'Taktik & Adaptasi',
    desc: 'Meningkatkan atribut MID serta adaptability pemain untuk posisi sekunder.',
  },
];

export function ClubManagementView() {
  const {
    currency,
    season,
    userClubId,
    leagues,
    clubs,
    players,
    fixtures,
    trainingFocus,
    youthProspects,
    ticketPrices,
    wageAllocationPct,
    sponsorContracts,
    bankLoans,
    financeLedger,
    seasonHistory,
    managerProfile,
    afcTournaments,
    afcCoefficients,
    clubRankings,
    hiredScouts,
    consecutiveDeficitSeasons,
    setTrainingFocus,
    upgradeFacility,
    promoteYouthProspect,
    releaseYouthProspect,
    setTicketPriceForComp,
    setWageAllocationPct,
    signSponsorContract,
    autoFillEmptySponsors,
    takeBankLoan,
    repayLoanEarly,
  } = useGameStore(
    useShallow((s) => ({
      currency: s.currency,
      season: s.season,
      userClubId: s.userClubId,
      leagues: s.leagues,
      clubs: s.clubs,
      players: s.players,
      fixtures: s.fixtures,
      trainingFocus: s.trainingFocus,
      youthProspects: s.youthProspects,
      ticketPrices: s.ticketPrices,
      wageAllocationPct: s.wageAllocationPct,
      sponsorContracts: s.sponsorContracts,
      bankLoans: s.bankLoans,
      financeLedger: s.financeLedger,
      seasonHistory: s.seasonHistory,
      managerProfile: s.managerProfile,
      afcTournaments: s.afcTournaments,
      afcCoefficients: s.afcCoefficients,
      clubRankings: s.clubRankings,
      hiredScouts: s.hiredScouts,
      consecutiveDeficitSeasons: s.consecutiveDeficitSeasons,
      setTrainingFocus: s.setTrainingFocus,
      upgradeFacility: s.upgradeFacility,
      promoteYouthProspect: s.promoteYouthProspect,
      releaseYouthProspect: s.releaseYouthProspect,
      setTicketPriceForComp: s.setTicketPriceForComp,
      setWageAllocationPct: s.setWageAllocationPct,
      signSponsorContract: s.signSponsorContract,
      autoFillEmptySponsors: s.autoFillEmptySponsors,
      takeBankLoan: s.takeBankLoan,
      repayLoanEarly: s.repayLoanEarly,
    }))
  );

  const [tab, setTab] = useState<'finance' | 'operations' | 'history'>('finance');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [browsingSlot, setBrowsingSlot] = useState<SponsorSlotType | null>(null);
  const [sponsorCat, setSponsorCat] = useState<SponsorCategory>('JERSEY');

  const userClub = clubs.find((c) => c.id === userClubId);
  const userLeague = leagues.find((l) => l.id === userClub?.leagueId);
  const squad = useMemo(
    () => players.filter((p) => p.clubId === userClubId),
    [players, userClubId]
  );

  const recentForm = useMemo(() => {
    if (!userClubId) return [] as ('W' | 'D' | 'L')[];
    return fixtures
      .filter((f) => f.played && (f.homeClubId === userClubId || f.awayClubId === userClubId))
      .slice(-5)
      .map((f) => {
        const isH = f.homeClubId === userClubId;
        const gf = isH ? f.homeGoals ?? 0 : f.awayGoals ?? 0;
        const ga = isH ? f.awayGoals ?? 0 : f.homeGoals ?? 0;
        return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
      });
  }, [fixtures, userClubId]);

  const trophyCount = useMemo(
    () => seasonHistory.reduce((s, h) => s + h.trophies.length, 0),
    [seasonHistory]
  );

  const ledgerTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const e of financeLedger) {
      if (e.amountEur >= 0) income += e.amountEur;
      else expense += Math.abs(e.amountEur);
    }
    return { income, expense, net: income - expense };
  }, [financeLedger]);

  const afcRankings = useMemo(
    () => computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs),
    [afcCoefficients, afcTournaments, clubs]
  );

  if (!userClub) return null;

  const weeklyWages = squad.reduce((s, p) => s + p.wage, 0);
  const weeklyLoanPay = bankLoans.reduce((s, l) => s + l.weeklyInstallmentEur, 0);
  const weeklyFacilityUpkeep = getWeeklyFacilityUpkeep(userClub);
  const weeklyClubOps = getWeeklyClubOperationsCost(userClub, squad.length, youthProspects.length);
  const activeSponsorsList = Object.values(sponsorContracts).filter(
    (sc): sc is SponsorContract => Boolean(sc)
  );
  const seasonNumber = seasonHistory.length + 1;
  const userClubRanking = clubRankings.find((r) => r.clubId === userClub.id);
  const clubRankMult = userClubRanking?.sponsorMultiplier ?? 1.0;

  const weeklySponsorTotal = activeSponsorsList.reduce((s, sc) => s + sc.weeklyIncomeEur, 0);
  const userCountry = getCountryByLeagueId(userClub.leagueId);
  const afcRow = afcRankings.find((r) => r.countryCode === userCountry.code);
  const afcRank = afcRow?.overallRank ?? 8;
  const sameLeagueClubs = clubs.filter((c) => c.leagueId === userClub.leagueId);
  const avgLeagueRep =
    sameLeagueClubs.length > 0
      ? sameLeagueClubs.reduce((s, c) => s + c.reputation, 0) / sameLeagueClubs.length
      : userClub.reputation;

  const weeklyBroadcast = getWeeklyBroadcastIncome(userClub, seasonNumber, afcRank, avgLeagueRep);
  const weeklyMerchandise = getWeeklyMerchandiseIncome(userClub, squad, trophyCount);
  const weeklyScoutWages = hiredScouts.reduce((s, sc) => s + sc.weeklyWageEur, 0);
  const attendance = estimateMatchAttendance(userClub, ticketPrices.league, recentForm, trophyCount, 'LEAGUE');
  const cupAttendance = estimateMatchAttendance(userClub, ticketPrices.cup, recentForm, trophyCount, 'CUP');
  const intlAttendance = estimateMatchAttendance(userClub, ticketPrices.international, recentForm, trophyCount, 'INTERNATIONAL');
  const avgWeeklyTicketEst = Math.round(attendance.ticketRevenueEur * 0.5);
  const estWeeklyIncome =
    weeklySponsorTotal + weeklyBroadcast + weeklyMerchandise + avgWeeklyTicketEst;
  const estWeeklyExpense =
    weeklyWages + weeklyLoanPay + weeklyFacilityUpkeep + weeklyClubOps + weeklyScoutWages;
  const estWeeklyNet = estWeeklyIncome - estWeeklyExpense;
  const emptySponsorCount = ALL_SPONSOR_SLOTS.filter((slot) => !sponsorContracts[slot]).length;
  const wageUsagePct = userClub.wageBudget > 0 ? Math.round((weeklyWages / userClub.wageBudget) * 100) : 0;

  const flash = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handleUpgrade = (key: FacilityKey) => {
    flash(upgradeFacility(key).message);
  };

  const facilityCards: {
    key: FacilityKey;
    title: string;
    icon: typeof Building2;
    level: number;
    benefit: string;
    nextPreview?: string;
  }[] = [
    {
      key: 'stadium',
      title: 'Stadion',
      icon: Building2,
      level: userClub.facilities.stadium,
      benefit: `Kapasitas ${(userClub.stadiumCapacity ?? 15000).toLocaleString('id-ID')} / ${MAX_STADIUM_CAPACITY.toLocaleString('id-ID')} • Est. ${attendance.expectedFans.toLocaleString('id-ID')} penonton/laga.`,
      nextPreview:
        userClub.facilities.stadium < MAX_FACILITY_LEVEL
          ? `Lv.${userClub.facilities.stadium + 1}: kapasitas naik ke ${computeNextStadiumCapacity(
              userClub.stadiumCapacity ?? 15000,
              userClub.facilities.stadium
            ).toLocaleString('id-ID')}`
          : undefined,
    },
    {
      key: 'training',
      title: 'Training Ground',
      icon: Dumbbell,
      level: userClub.facilities.training,
      benefit: `Pemulihan stamina +${15 + Math.round(userClub.facilities.training * 1.15)}%/pekan & peluang berkembang ${(4 + userClub.facilities.training).toFixed(0)}%/pekan.`,
      nextPreview:
        userClub.facilities.training < MAX_FACILITY_LEVEL
          ? `Lv.${userClub.facilities.training + 1}: pemulihan +${15 + Math.round((userClub.facilities.training + 1) * 1.15)}% & latihan lebih tajam`
          : undefined,
    },
    {
      key: 'academy',
      title: 'Youth Academy',
      icon: GraduationCap,
      level: userClub.facilities.academy,
      benefit: `Standar potensi akademi ${Math.round(58 + (userClub.facilities.academy - 1) * 1.05)}–${Math.round(66 + (userClub.facilities.academy - 1) * 1.1)} • Peluang wonderkid 90+: ${(0.5 + (userClub.facilities.academy - 1) * 0.45).toFixed(1)}%.`,
      nextPreview:
        userClub.facilities.academy < MAX_FACILITY_LEVEL
          ? `Lv.${userClub.facilities.academy + 1}: standar potensi & peluang wonderkid meningkat`
          : undefined,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Bankruptcy Risk Warning */}
      {(userClub.budget < 0 || consecutiveDeficitSeasons > 0) && (
        <div className="bg-red-50 dark:bg-red-950/50 border-l-4 border-l-red-600 p-4 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-red-800 dark:text-red-200 uppercase font-mono">
              Peringatan Keuangan Klub ({consecutiveDeficitSeasons}/2 Musim Defisit)
            </div>
            <p className="text-red-900 dark:text-red-100 mt-0.5">
              {consecutiveDeficitSeasons >= 1
                ? 'Klub sudah mengalami defisit 1 musim! Jika akhir musim ini kas tetap minus, klub akan dinyatakan pailit (Game Over). Ajukan pinjaman bank, naikkan harga tiket, atau jual pemain.'
                : 'Kas klub sedang minus! Segera seimbangkan anggaran sebelum akhir musim agar tidak masuk hitungan musim defisit.'}
            </p>
          </div>
        </div>
      )}

      {/* Top Financial Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
            <Wallet className="w-3 h-3" /> Kas Klub Aktif
          </div>
          <div
            className={`mt-1 text-xl font-mono font-black tabular-nums ${
              userClub.budget < 0 ? 'text-red-600' : ''
            }`}
          >
            {formatMoney(userClub.budget, currency)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400">
            Defisit berturut: {consecutiveDeficitSeasons}/2 musim
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Est. Pendapatan / Mgg</div>
          <div className="mt-1 text-xl font-mono font-black tabular-nums text-emerald-600 dark:text-emerald-400">
            +{formatMoney(estWeeklyIncome, currency)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400">
            Sponsor + TV (#{afcRank} AFC) + Merch + Tiket
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500">Est. Pengeluaran / Mgg</div>
          <div className="mt-1 text-xl font-mono font-black tabular-nums text-red-600 dark:text-red-400">
            -{formatMoney(estWeeklyExpense, currency)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400">
            Neto:{' '}
            <strong className={estWeeklyNet >= 0 ? 'text-emerald-600' : 'text-red-600'}>
              {estWeeklyNet >= 0 ? '+' : ''}
              {formatMoney(estWeeklyNet, currency)}/mgg
            </strong>
          </div>
        </div>

        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
            <Users className="w-3 h-3" /> Est. Penonton Kandang
          </div>
          <div className="mt-1 text-xl font-mono font-black tabular-nums">
            {attendance.expectedFans.toLocaleString('id-ID')}
          </div>
          <div className="text-[10px] font-mono text-zinc-400">
            {attendance.occupancyPct}% terisi • +{formatMoney(attendance.ticketRevenueEur, currency)}
          </div>
        </div>
      </section>

      {/* Sub Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {[
            { id: 'finance', label: 'Keuangan & Sponsor', icon: Landmark },
            { id: 'operations', label: 'Latihan & Akademi', icon: Dumbbell },
            { id: 'history', label: `Sejarah (${seasonHistory.length})`, icon: History },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as 'finance' | 'operations' | 'history')}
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
        {feedbackMsg && (
          <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
            {feedbackMsg}
          </span>
        )}
      </div>

      {/* TAB 1: FINANCE, TICKETS, SPONSORS, BANK LOANS & LEDGER */}
      {tab === 'finance' && (
        <div className="space-y-5">
          {/* Editorial Recharts Analytics */}
          <ClubAnalyticsCharts />

          {/* Weekly Cashflow Projection Breakdown */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                Proyeksi Arus Kas Mingguan
              </h3>
              <span
                className={`text-xs font-mono font-black px-2 py-0.5 ${
                  estWeeklyNet >= 0
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                }`}
              >
                Proyeksi Neto: {estWeeklyNet >= 0 ? '+' : ''}
                {formatMoney(estWeeklyNet, currency)} / mgg
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase font-bold text-emerald-600">
                  Estimasi Pemasukan / Minggu
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Sponsor Aktif ({activeSponsorsList.length}/{ALL_SPONSOR_SLOTS.length} slot)</span>
                  <span className="font-mono font-bold">
                    +{formatMoney(weeklySponsorTotal, currency)}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Hak Siar TV Liga (Rank #{afcRank} AFC)</span>
                  <span className="font-mono font-bold">
                    +{formatMoney(weeklyBroadcast, currency)}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Merchandise &amp; Penjualan Jersey</span>
                  <span className="font-mono font-bold">
                    +{formatMoney(weeklyMerchandise, currency)}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Rata-rata Tiket Kandang (50% pekan)</span>
                  <span className="font-mono font-bold">
                    +{formatMoney(avgWeeklyTicketEst, currency)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 font-bold text-emerald-600 dark:text-emerald-400">
                  <span>Total Estimasi Pemasukan</span>
                  <span className="font-mono">+{formatMoney(estWeeklyIncome, currency)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase font-bold text-red-600">
                  Estimasi Pengeluaran / Minggu
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Gaji Skuad ({squad.length} pemain)</span>
                  <span className="font-mono font-bold">-{formatMoney(weeklyWages, currency)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Cicilan Pinjaman Bank ({bankLoans.length} aktif)</span>
                  <span className="font-mono font-bold">
                    -{formatMoney(weeklyLoanPay, currency)}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Perawatan Fasilitas &amp; Stadion</span>
                  <span className="font-mono font-bold">
                    -{formatMoney(weeklyFacilityUpkeep, currency)}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                  <span>Staf Pelatih, Medis, Akademi &amp; Operasional</span>
                  <span className="font-mono font-bold">
                    -{formatMoney(weeklyClubOps, currency)}
                  </span>
                </div>
                {weeklyScoutWages > 0 && (
                  <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                    <span>Gaji Pencari Bakat ({hiredScouts.length} scout)</span>
                    <span className="font-mono font-bold">
                      -{formatMoney(weeklyScoutWages, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1 font-bold text-red-600 dark:text-red-400">
                  <span>Total Estimasi Pengeluaran</span>
                  <span className="font-mono">-{formatMoney(estWeeklyExpense, currency)}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Annual (Full-Season) Cashflow Projection */}
          {(() => {
            const seasonWeeks = userLeague?.tier === 1 ? 34 : 26;
            const annualOpsIncome = estWeeklyIncome * seasonWeeks;
            const annualOpsExpense = estWeeklyExpense * seasonWeeks;
            const sponsorSeasonBonuses = activeSponsorsList.reduce(
              (s, sc) => s + sc.seasonBonusEur,
              0
            );
            const estMeritPrize =
              userLeague?.tier === 1
                ? Math.round((userLeague.championPrizeEur ?? 400_000) * 0.55)
                : Math.round((userLeague?.promotionBonusEur ?? 250_000) * 0.45);
            const userAfcTourn = afcTournaments.find((t) =>
              t.groups.some((g) => g.clubIds.includes(userClub.id))
            );
            const estAfcBonus = userAfcTourn?.prizeParticipationEur ?? 0;
            const totalAnnualIncome =
              annualOpsIncome + sponsorSeasonBonuses + estMeritPrize + estAfcBonus;
            const annualNet = totalAnnualIncome - annualOpsExpense;
            const estEndOfSeasonCash = userClub.budget + annualNet;

            return (
              <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                  <div>
                    <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                      Proyeksi Arus Kas Tahunan (1 Musim • ~{seasonWeeks} Pekan)
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Estimasi kas setahun penuh termasuk hadiah liga, bonus target sponsor, dan kompetisi AFC
                    </p>
                  </div>
                  <span
                    className={`text-xs font-mono font-black px-2 py-0.5 ${
                      annualNet >= 0
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    }`}
                  >
                    Proyeksi Tahunan: {annualNet >= 0 ? '+' : ''}
                    {formatMoney(annualNet, currency)} / thn
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase font-bold text-emerald-600">
                      Estimasi Pendapatan Tahunan
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                      <span>Operasional Mingguan ({seasonWeeks} pekan)</span>
                      <span className="font-mono font-bold">
                        +{formatMoney(annualOpsIncome, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                      <span>Potensi Bonus Target Sponsor ({activeSponsorsList.length} kontrak)</span>
                      <span className="font-mono font-bold">
                        +{formatMoney(sponsorSeasonBonuses, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                      <span>Estimasi Hadiah Posisi / Merit Liga</span>
                      <span className="font-mono font-bold">
                        +{formatMoney(estMeritPrize, currency)}
                      </span>
                    </div>
                    {estAfcBonus > 0 && (
                      <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                        <span>Hadiah Partisipasi {userAfcTourn?.shortName}</span>
                        <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                          +{formatMoney(estAfcBonus, currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-1 font-bold text-emerald-600 dark:text-emerald-400">
                      <span>Total Potensi Pemasukan Tahunan</span>
                      <span className="font-mono">+{formatMoney(totalAnnualIncome, currency)}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase font-bold text-zinc-500">
                      Ringkasan Beban &amp; Saldo Akhir Musim
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                      <span>Total Pengeluaran Operasional ({seasonWeeks} pekan)</span>
                      <span className="font-mono font-bold text-red-600 dark:text-red-400">
                        -{formatMoney(annualOpsExpense, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                      <span>Selisih Operasional Mingguan × {seasonWeeks}</span>
                      <span
                        className={`font-mono font-bold ${
                          annualOpsIncome - annualOpsExpense >= 0
                            ? 'text-emerald-600'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {annualOpsIncome - annualOpsExpense >= 0 ? '+' : ''}
                        {formatMoney(annualOpsIncome - annualOpsExpense, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/70">
                      <span>Kas Saat Ini</span>
                      <span className="font-mono font-bold">
                        {formatMoney(userClub.budget, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 font-black">
                      <span>Estimasi Kas Akhir Musim</span>
                      <span
                        className={`font-mono ${
                          estEndOfSeasonCash >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatMoney(estEndOfSeasonCash, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Dynamic Wage Budget Allocation from Cash % */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Alokasi Anggaran Gaji Otomatis dari Kas Klub
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Atur persentase kas &amp; pemasukan yang dialokasikan ke anggaran gaji mingguan (selaras dengan Auto-Renew kontrak).
                </p>
              </div>
              <span className="font-mono font-black text-sm px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800">
                {wageAllocationPct}% → {formatMoney(userClub.wageBudget, currency)} / mgg
              </span>
            </div>

            <input
              type="range"
              min={10}
              max={80}
              step={5}
              value={wageAllocationPct}
              onChange={(e) => setWageAllocationPct(Number(e.target.value))}
              className="w-full accent-emerald-600"
            />

            <div className="grid grid-cols-3 gap-2 text-xs font-mono">
              <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
                <div className="text-[10px] text-zinc-500 uppercase">Gaji Skuad Aktif</div>
                <div className="font-black mt-0.5">{formatMoney(weeklyWages, currency)}/mgg</div>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
                <div className="text-[10px] text-zinc-500 uppercase">Batas Anggaran Gaji</div>
                <div className="font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatMoney(userClub.wageBudget, currency)}/mgg
                </div>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 p-2.5">
                <div className="text-[10px] text-zinc-500 uppercase">Pemakaian Gaji</div>
                <div
                  className={`font-black mt-0.5 ${
                    wageUsagePct > 100
                      ? 'text-red-600'
                      : wageUsagePct > 85
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {wageUsagePct}% ({userClub.wageBudget - weeklyWages >= 0 ? 'Sisa ' : 'Over '}
                  {formatMoney(Math.abs(userClub.wageBudget - weeklyWages), currency)})
                </div>
              </div>
            </div>
          </section>

          {/* Ticket Pricing per Competition & Dynamic Attendance + Bank Loans */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Competition-Specific Ticket Pricing */}
            <section className="lg:col-span-7 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-zinc-500">
                  <Ticket className="w-4 h-4 text-emerald-600" /> Harga Tiket per Kompetisi &amp; Estimasi Penonton
                </div>
                <span className="text-[10px] font-mono text-zinc-400">
                  Kapasitas {attendance.capacity.toLocaleString('id-ID')}
                </span>
              </div>

              {(
                [
                  {
                    key: 'league' as const,
                    label: 'Liga Domestik',
                    price: ticketPrices.league,
                    min: 3.0,
                    max: 35.0,
                    est: attendance,
                  },
                  {
                    key: 'cup' as const,
                    label: 'Piala Domestik',
                    price: ticketPrices.cup,
                    min: 3.0,
                    max: 40.0,
                    est: cupAttendance,
                  },
                  {
                    key: 'international' as const,
                    label: 'Kompetisi Internasional (AFC)',
                    price: ticketPrices.international,
                    min: 4.0,
                    max: 60.0,
                    est: intlAttendance,
                  },
                ]
              ).map((row) => (
                <div
                  key={row.key}
                  className="border border-zinc-200 dark:border-zinc-800 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold">{row.label}</span>
                    <span className="font-mono font-black">
                      {formatMoney(row.price, currency, false)}{' '}
                      <span className="text-[10px] font-normal text-zinc-400">
                        (Ideal ~{formatMoney(row.est.idealPriceEur, currency, false)})
                      </span>
                    </span>
                  </div>
                  <input
                    type="range"
                    min={row.min}
                    max={row.max}
                    step={0.5}
                    value={row.price}
                    onChange={(e) => setTicketPriceForComp(row.key, Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-zinc-500">
                      Est. Penonton:{' '}
                      <strong
                        className={
                          row.est.occupancyPct < 25
                            ? 'text-red-600'
                            : row.est.occupancyPct >= 75
                            ? 'text-emerald-600'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }
                      >
                        {row.est.expectedFans.toLocaleString('id-ID')} ({row.est.occupancyPct}%)
                      </strong>
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      +{formatMoney(row.est.ticketRevenueEur, currency)} / laga
                    </span>
                  </div>
                </div>
              ))}

              <p className="text-[11px] text-zinc-500">
                Elastisitas realistis: memasang harga terlalu mahal di atas harga ideal membuat stadion sepi dan menurunkan total pendapatan tiket. Laga AFC memiliki daya tarik &amp; harga ideal lebih tinggi!
              </p>
            </section>

            {/* Bank Loans */}
            <section className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-zinc-500">
                  <Landmark className="w-4 h-4 text-amber-500" /> Pinjaman Bank (Bunga 10%)
                </div>
                <span className="text-[11px] font-mono text-zinc-500">
                  Aktif: {bankLoans.length} / 2
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { amt: 150_000, wks: 15, label: 'Kecil' },
                  { amt: 350_000, wks: 20, label: 'Menengah' },
                  { amt: 700_000, wks: 28, label: 'Besar' },
                ].map((opt) => (
                  <button
                    key={opt.amt}
                    onClick={() => flash(takeBankLoan(opt.amt, opt.wks).message)}
                    disabled={bankLoans.length >= 2}
                    className="p-2.5 border border-zinc-200 dark:border-zinc-700 hover:border-zinc-950 dark:hover:border-emerald-400 text-left disabled:opacity-35 cursor-pointer"
                  >
                    <div className="text-[10px] font-mono uppercase text-zinc-500">{opt.label}</div>
                    <div className="font-mono font-black text-xs mt-0.5">
                      +{formatMoney(opt.amt, currency)}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                      {opt.wks} pekan
                    </div>
                  </button>
                ))}
              </div>

              {bankLoans.length > 0 ? (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border-t border-zinc-200 dark:border-zinc-800 pt-2 text-xs">
                  {bankLoans.map((l) => (
                    <div key={l.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold">
                          Sisa: {formatMoney(l.remainingEur, currency)}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          Cicilan {formatMoney(l.weeklyInstallmentEur, currency)}/mgg • {l.weeksLeft}{' '}
                          pekan lagi
                        </div>
                      </div>
                      <button
                        onClick={() => flash(repayLoanEarly(l.id).message)}
                        disabled={userClub.budget < l.remainingEur}
                        className="px-2.5 py-1 bg-zinc-950 dark:bg-emerald-600 disabled:opacity-35 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Lunasi
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-400">Tidak ada pinjaman bank aktif.</p>
              )}
            </section>
          </div>

          {/* Tiered 12-Slot Sponsor Contracts Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                  Kontrak Sponsor Klub ({activeSponsorsList.length}/{ALL_SPONSOR_SLOTS.length} Slot Aktif • +{formatMoney(weeklySponsorTotal, currency)}/mgg)
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Slot terbagi menjadi Jersey &amp; Kit (5), Komersial &amp; Stadion (4), serta Media &amp; Supplier (3).
                </p>
              </div>
              {emptySponsorCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase text-zinc-500">
                    Isi {emptySponsorCount} Slot Kosong:
                  </span>
                  {(
                    [
                      ['SAFE', 'Aman'],
                      ['BALANCED', 'Seimbang'],
                      ['AMBITIOUS', 'Ambisius'],
                    ] as const
                  ).map(([strat, lbl]) => (
                    <button
                      key={strat}
                      onClick={() => flash(autoFillEmptySponsors(strat).message)}
                      className="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      Auto {lbl}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'JERSEY' as const, label: 'Jersey & Kit (5)' },
                  { id: 'COMMERCIAL' as const, label: 'Komersial & Stadion (4)' },
                  { id: 'MEDIA' as const, label: 'Media & Supplier (3)' },
                ]
              ).map((c) => {
                const catSlots = SPONSOR_SLOTS_META.filter((m) => m.category === c.id);
                const filled = catSlots.filter((m) => Boolean(sponsorContracts[m.slot])).length;
                return (
                  <button
                    key={c.id}
                    onClick={() => setSponsorCat(c.id)}
                    className={`px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                      sponsorCat === c.id
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                        : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {c.label} • {filled}/{catSlots.length}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {SPONSOR_SLOTS_META.filter((m) => m.category === sponsorCat).map((meta) => {
                const slot = meta.slot;
                const signed = sponsorContracts[slot];
                return (
                  <div
                    key={slot}
                    className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
                        <span className="text-[11px] font-mono font-bold uppercase">
                          {meta.label}
                        </span>
                        {signed ? (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-zinc-950 text-white dark:bg-emerald-600 inline-flex items-center gap-1 shrink-0">
                            <Lock className="w-2.5 h-2.5" />
                            {signed.remainingSeasons} Thn
                          </span>
                        ) : (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 shrink-0">
                            KOSONG
                          </span>
                        )}
                      </div>

                      {signed ? (
                        <div className="space-y-1.5 text-xs">
                          <div className="font-bold text-sm">{signed.brandName}</div>
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="text-zinc-500">Mingguan:</span>
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              +{formatMoney(signed.weeklyIncomeEur, currency)}
                            </strong>
                          </div>
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="text-zinc-500">Bonus Target:</span>
                            <strong>+{formatMoney(signed.seasonBonusEur, currency)}</strong>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                            Target: <strong className="text-zinc-800 dark:text-zinc-200">{signed.targetLabel}</strong>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-500 py-1 leading-relaxed">
                          {meta.shortDesc}
                        </p>
                      )}
                    </div>

                    {!signed && (
                      <button
                        onClick={() => setBrowsingSlot(slot)}
                        className="w-full py-2 bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Cari Tawaran
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Sponsor Offers Modal */}
          {browsingSlot && !sponsorContracts[browsingSlot] && (
            <div
              className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-4"
              onClick={() => setBrowsingSlot(null)}
            >
              <div
                className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 w-full max-w-3xl p-5 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-zinc-500">
                      Tawaran Kontrak Sponsor
                    </div>
                    <h3 className="text-base font-bold">{getSponsorSlotLabel(browsingSlot)}</h3>
                    <p className="text-xs text-zinc-500">
                      Pilih 1 tawaran. Nilai sponsor dipengaruhi peringkat klubmu
                      {userClubRanking
                        ? ` (Rank #${userClubRanking.overallRank} • Tier ${userClubRanking.tier} • ${userClubRanking.sponsorMultiplier.toFixed(2)}×)`
                        : ''}
                      .
                    </p>
                  </div>
                  <button
                    onClick={() => setBrowsingSlot(null)}
                    className="p-1.5 border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(() => {
                    const userInAfcElite = afcTournaments.some(
                      (t) =>
                        (t.id === 'ACLE' || t.id === 'ACL2') &&
                        t.groups.some((g) => g.clubIds.includes(userClub.id))
                    );
                    const isIntlEligible =
                      userClub.reputation >= 76 ||
                      (userClubRanking ? userClubRanking.overallRank <= 30 : false) ||
                      userInAfcElite ||
                      trophyCount >= 3;
                    return generateSponsorOffersForSlot(
                      userClub,
                      browsingSlot,
                      trophyCount,
                      season,
                      seasonNumber,
                      clubRankMult,
                      leagues.find((l) => l.id === userClub.leagueId)?.name,
                      leagues.find((l) => l.id === getCountryByLeagueId(userClub.leagueId).tier1LeagueId)?.name,
                      isIntlEligible
                    );
                  })().map(
                    (offer) => (
                      <div
                        key={offer.id}
                        className={`border p-4 flex flex-col justify-between gap-4 ${
                          offer.scope === 'INTERNATIONAL'
                            ? 'border-sky-400 dark:border-sky-600 bg-sky-50/40 dark:bg-sky-950/20'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <span className="font-bold text-sm block truncate">
                                {offer.brandName}
                              </span>
                              {offer.scope && (
                                <span
                                  className={`inline-block text-[9px] font-mono font-black uppercase px-1.5 py-0.5 ${
                                    offer.scope === 'INTERNATIONAL'
                                      ? 'bg-sky-600 text-white'
                                      : offer.scope === 'REGIONAL'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                                  }`}
                                >
                                  {offer.scope === 'INTERNATIONAL'
                                    ? '★ INTERNASIONAL'
                                    : offer.scope === 'REGIONAL'
                                    ? 'REGIONAL ASIA'
                                    : `NASIONAL • ${getCountryByLeagueId(userClub.leagueId).fifaCode}`}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 font-bold shrink-0">
                              {offer.durationSeasons} Musim
                            </span>
                          </div>
                          <div className="text-xs font-mono space-y-1">
                            <div className="flex justify-between">
                              <span className="text-zinc-500">Mingguan:</span>
                              <strong className="text-emerald-600 dark:text-emerald-400">
                                +{formatMoney(offer.weeklyIncomeEur, currency)}
                              </strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-zinc-500">Bonus Target:</span>
                              <strong>+{formatMoney(offer.seasonBonusEur, currency)}</strong>
                            </div>
                          </div>
                          <div className="text-[11px] font-mono text-zinc-500 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                            Target:{' '}
                            <strong className="text-zinc-900 dark:text-zinc-100">
                              {offer.targetLabel}
                            </strong>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            flash(signSponsorContract(offer).message);
                            setBrowsingSlot(null);
                          }}
                          className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Tanda Tangani ({offer.durationSeasons} Thn)
                        </button>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Finance Ledger History */}
          {/* Trophy Cabinet (All Competitions: League, Domestic Cup & AFC International) */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase text-zinc-500">
                Lemari Trofi Manajer (Liga, Piala Domestik &amp; Internasional)
              </span>
              <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                {managerProfile.trophies.length} Trofi
              </span>
            </div>
            {managerProfile.trophies.length === 0 ? (
              <p className="text-xs text-zinc-400">
                Belum ada trofi yang diraih. Juara Liga, Piala Domestik, dan Kompetisi AFC akan tercatat otomatis di sini.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {managerProfile.trophies.map((tr, i) => (
                  <span
                    key={`${tr}-${i}`}
                    className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    {tr}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono font-bold uppercase text-zinc-500">
                Rincian Buku Kas ({financeLedger.length} transaksi)
              </span>
              <div className="flex gap-4 text-xs font-mono">
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  Masuk: +{formatMoney(ledgerTotals.income, currency)}
                </span>
                <span className="text-red-600 dark:text-red-400 font-bold">
                  Keluar: -{formatMoney(ledgerTotals.expense, currency)}
                </span>
              </div>
            </div>

            {financeLedger.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-400">
                Belum ada transaksi tercatat. Mainkan pertandingan pertama untuk melihat arus kas.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 max-h-[340px] overflow-y-auto">
                {financeLedger.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[10px] text-zinc-400 w-14 shrink-0">
                        Pekan {entry.matchday}
                      </span>
                      <span className="truncate">{entry.label}</span>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        entry.amountEur >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {entry.amountEur >= 0 ? '+' : ''}
                      {formatMoney(entry.amountEur, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: TRAINING, FACILITIES & YOUTH ACADEMY */}
      {tab === 'operations' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                Fokus Latihan Mingguan (Training Ground Lv.{userClub.facilities.training})
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Diterapkan otomatis setiap selesai pekan pertandingan.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {TRAINING_OPTIONS.map((opt) => {
                const active = trainingFocus === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setTrainingFocus(opt.id)}
                    className={`text-left p-3 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-500'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.title}</div>
                    <p
                      className={`text-[11px] mt-1 leading-snug ${
                        active ? 'text-zinc-200' : 'text-zinc-500'
                      }`}
                    >
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-bold uppercase text-zinc-500">
                  Fasilitas Klub
                </span>
                <span className="text-zinc-500 ml-2">
                  Batas upgrade: 1× per fasilitas setiap musim/tahun (maks. 3 upgrade/tahun).
                </span>
              </div>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                Terpakai musim ini:{' '}
                {
                  (['stadium', 'training', 'academy'] as FacilityKey[]).filter(
                    (k) => userClub.facilityUpgradedSeason?.[k] === season
                  ).length
                }
                /3
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {facilityCards.map((fc) => {
                const Icon = fc.icon;
                const cost = getFacilityUpgradeCost(fc.key, fc.level);
                const upgradedThisSeason = userClub.facilityUpgradedSeason?.[fc.key] === season;
                const canAfford = cost !== null && userClub.budget >= cost && !upgradedThisSeason;
                return (
                  <div
                    key={fc.key}
                    className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-bold text-sm">
                          <Icon className="w-4 h-4 text-emerald-600" />
                          {fc.title}
                        </div>
                        <span className="font-mono font-black text-xs px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800">
                          Lv.{fc.level} / {MAX_FACILITY_LEVEL}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 w-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 transition-all"
                            style={{ width: `${Math.min(100, (fc.level / MAX_FACILITY_LEVEL) * 100)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] font-mono text-zinc-400">
                          <span>Lv.1</span>
                          <span>{Math.round((fc.level / MAX_FACILITY_LEVEL) * 100)}%</span>
                          <span>Lv.{MAX_FACILITY_LEVEL}</span>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-500 leading-relaxed">{fc.benefit}</p>
                      {fc.nextPreview && (
                        <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                          {fc.nextPreview}
                        </p>
                      )}
                    </div>

                    {cost !== null ? (
                      upgradedThisSeason ? (
                        <div className="text-center py-2 px-2 text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30">
                          Sudah Di-upgrade Musim Ini (1×/Tahun)
                        </div>
                      ) : (
                        <button
                          onClick={() => handleUpgrade(fc.key)}
                          disabled={!canAfford}
                          className="w-full py-2 bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-35 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          Upgrade ke Lv.{fc.level + 1} ({formatMoney(cost, currency)})
                        </button>
                      )
                    ) : (
                      <div className="text-center py-2 text-xs font-mono font-bold text-emerald-600 border border-emerald-200 dark:border-emerald-900">
                        LEVEL MAKSIMAL
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Trophy Cabinet (All Competitions: League, Domestic Cup & AFC International) */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase text-zinc-500">
                Lemari Trofi Manajer (Liga, Piala Domestik &amp; Internasional)
              </span>
              <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                {managerProfile.trophies.length} Trofi
              </span>
            </div>
            {managerProfile.trophies.length === 0 ? (
              <p className="text-xs text-zinc-400">
                Belum ada trofi yang diraih. Juara Liga, Piala Domestik, dan Kompetisi AFC akan tercatat otomatis di sini.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {managerProfile.trophies.map((tr, i) => (
                  <span
                    key={`${tr}-${i}`}
                    className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    {tr}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                Akademi Pemain Muda ({youthProspects.length} / {MAX_ACADEMY_SIZE})
              </h2>
              <span className="text-[10px] sm:text-[11px] font-mono text-zinc-500">
                +4 prospek/musim • Usia 22 otomatis promosi
              </span>
            </div>
            {youthProspects.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-400">
                Angkatan akademi baru (+4 pemain) akan hadir pada awal musim berikutnya.
              </div>
            ) : (
              <>
                {/* Mobile FM-Style Squad List for Academy */}
                <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {[...youthProspects]
                    .sort((a, b) => b.potential - a.potential || b.overall - a.overall)
                    .map((y) => (
                      <div
                        key={y.id}
                        className="p-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                            <span className="text-sm font-mono font-black leading-none">
                              {y.overall}
                            </span>
                            <span className="text-[8px] font-mono uppercase text-zinc-400 mt-0.5">
                              {y.position}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold truncate">{y.name}</span>
                              {y.age >= 21 && (
                                <span className="text-[9px] font-mono font-bold px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shrink-0">
                                  Auto ↑
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-zinc-500">
                              <span>{y.age}th</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                POT {y.potential}
                              </span>
                              <span>ADP {y.adaptability}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => promoteYouthProspect(y.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-[0.98]"
                          >
                            <UserPlus className="w-3 h-3" /> Promosi
                          </button>
                          <button
                            onClick={() => releaseYouthProspect(y.id)}
                            title="Buang pemain dari akademi"
                            aria-label="Buang pemain dari akademi"
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-red-600 hover:border-red-300 dark:hover:border-red-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>

                {/* Desktop Squad-Style Table for Academy */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                        <th className="py-2 pl-4 pr-1.5 text-left">Pemain</th>
                        <th className="py-2 px-1.5 text-left">Pos</th>
                        <th className="py-2 px-1.5 text-right">Usia</th>
                        <th className="py-2 px-1.5 text-right">OVR</th>
                        <th className="py-2 px-1.5 text-right">Potensi</th>
                        <th className="py-2 px-1.5 text-right">Adp</th>
                        <th className="py-2 pl-1.5 pr-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...youthProspects]
                        .sort((a, b) => b.potential - a.potential || b.overall - a.overall)
                        .map((y) => (
                          <tr
                            key={y.id}
                            className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                          >
                            <td className="py-2.5 pl-4 pr-1.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold">{y.name}</span>
                                {y.age >= 21 && (
                                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                    Otomatis promosi musim depan
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-1.5 font-mono font-bold">{y.position}</td>
                            <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-zinc-500">
                              {y.age} th
                            </td>
                            <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums">
                              {y.overall}
                            </td>
                            <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                              {y.potential}
                            </td>
                            <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-zinc-500">
                              {y.adaptability}
                            </td>
                            <td className="py-2.5 pl-1.5 pr-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => promoteYouthProspect(y.id)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <UserPlus className="w-3 h-3" /> Promosikan
                                </button>
                                <button
                                  onClick={() => releaseYouthProspect(y.id)}
                                  title="Buang pemain dari akademi"
                                  className="px-2 py-1 border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-red-600 hover:border-red-300 dark:hover:border-red-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" /> Buang
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: MANAGER PROFILE, SEASON HISTORY & TROPHY CABINET */}
      {tab === 'history' && (
        <div className="space-y-5">
          {/* Manager RPG Profile Card */}
          <section className="bg-zinc-950 text-white border border-zinc-800 p-5 grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
            <div className="col-span-2 sm:col-span-2">
              <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
                Profil Manajer • Level {managerProfile.level}
              </div>
              <div className="text-lg font-black mt-0.5">{managerProfile.name}</div>
              <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                XP {managerProfile.xp} • Reputasi {managerProfile.reputation}/100
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-400">Laga Dilatih</div>
              <div className="text-lg font-mono font-black mt-0.5">
                {managerProfile.matchesManaged}
              </div>
              <div className="text-[10px] font-mono text-zinc-400">
                {managerProfile.wins}M · {managerProfile.draws}S · {managerProfile.losses}K
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-400">Win Rate</div>
              <div className="text-lg font-mono font-black text-emerald-400 mt-0.5">
                {managerProfile.matchesManaged > 0
                  ? `${Math.round((managerProfile.wins / managerProfile.matchesManaged) * 100)}%`
                  : '0%'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-400">Trofi Pribadi</div>
              <div className="text-lg font-mono font-black text-amber-400 mt-0.5">
                {managerProfile.trophies.length} Trofi
              </div>
              <div className="text-[10px] text-zinc-400 truncate">
                {managerProfile.clubsManaged.join(', ')}
              </div>
            </div>
          </section>

          {/* Trophy Cabinet (All Competitions: League, Domestic Cup & AFC International) */}
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase text-zinc-500">
                Lemari Trofi Manajer (Liga, Piala Domestik &amp; Internasional)
              </span>
              <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                {managerProfile.trophies.length} Trofi
              </span>
            </div>
            {managerProfile.trophies.length === 0 ? (
              <p className="text-xs text-zinc-400">
                Belum ada trofi yang diraih. Juara Liga, Piala Domestik, dan Kompetisi AFC akan tercatat otomatis di sini.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {managerProfile.trophies.map((tr, i) => (
                  <span
                    key={`${tr}-${i}`}
                    className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    {tr}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase text-zinc-500">
              Riwayat Musim Klub
            </span>
            <span className="text-xs font-mono font-bold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <Trophy className="w-4 h-4" /> Total Trofi: {trophyCount}
            </span>
          </div>

          {seasonHistory.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              Belum ada musim yang selesai. Selesaikan musim berjalan untuk mencatat sejarah peringkat dan trofi klub!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                    <th className="py-2.5 pl-4 pr-1 text-left">Musim</th>
                    <th className="py-2.5 px-1.5 text-left">Kompetisi</th>
                    <th className="py-2.5 px-1.5 text-right">Posisi</th>
                    <th className="py-2.5 px-1.5 text-right">M-S-K</th>
                    <th className="py-2.5 px-1.5 text-right">Poin</th>
                    <th className="py-2.5 px-1.5 text-left">Status &amp; Trofi</th>
                    <th className="py-2.5 pl-1.5 pr-4 text-right">Kas Akhir</th>
                  </tr>
                </thead>
                <tbody>
                  {seasonHistory.map((h) => (
                    <tr
                      key={h.season}
                      className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0"
                    >
                      <td className="py-2.5 pl-4 pr-1 font-mono font-bold">{h.season}</td>
                      <td className="py-2.5 px-1.5">
                        <div className="inline-flex items-center gap-1.5">
                          <CompetitionLogo
                            logoUrl={leagues.find((l) => l.id === h.leagueId)?.logoUrl}
                            name={h.leagueName}
                            size="xs"
                          />
                          <span>{h.leagueName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-black">
                        #{h.position}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono">
                        {h.won}-{h.drawn}-{h.lost}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-bold">{h.points}</td>
                      <td className="py-2.5 px-1.5">
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 mr-1.5 ${
                            h.outcome === 'JUARA'
                              ? 'bg-amber-400 text-zinc-950'
                              : h.outcome === 'PROMOSI'
                              ? 'bg-emerald-600 text-white'
                              : h.outcome === 'DEGRADASI'
                              ? 'bg-red-600 text-white'
                              : 'bg-zinc-200 dark:bg-zinc-700'
                          }`}
                        >
                          {h.outcome}
                        </span>
                        {h.trophies.length > 0 && (
                          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                            {h.trophies.join(', ')}
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 pl-1.5 pr-4 text-right font-mono font-bold ${
                          h.endingBudgetEur < 0 ? 'text-red-600' : ''
                        }`}
                      >
                        {formatMoney(h.endingBudgetEur, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </div>
      )}
    </div>
  );
}
