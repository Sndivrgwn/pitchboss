'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Building2, Dumbbell, History, Landmark, ShieldCheck } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBoardCareerTab } from '@/components/club/ClubBoardCareerTab';
import { ClubFinanceTab } from '@/components/club/ClubFinanceTab';
import { ClubHistoryTab } from '@/components/club/ClubHistoryTab';
import { ClubKpiStrip } from '@/components/club/ClubKpiStrip';
import { ClubOperationsTab } from '@/components/club/ClubOperationsTab';
import { ClubStadiumUpgradesTab } from '@/components/club/ClubStadiumUpgradesTab';
import { computeAfcCoefficientRankings } from '@/lib/competition/afcCoefficientEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import {
  estimateMatchAttendance,
  getClubStaffEffects,
  getWeeklyBroadcastIncome,
  getWeeklyClubOperationsCost,
  getWeeklyFacilityUpkeep,
  getWeeklyMerchandiseIncome,
  type SponsorContract,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';

export function ClubManagementView() {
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
    trainingFocus,
    youthProspects,
    ticketPrices,
    wageAllocationPct,
    matchBonusConfig,
    constructionProjects,
    positionTrainingPrograms,
    clubStaff,
    availableStaff,
    staffAutomation,
    youthLeague,
    u21AssignedPlayerIds,
    sponsorContracts,
    bankLoans,
    financeLedger,
    seasonHistory,
    managerProfile,
    boardState,
    jobOffers,
    jobVacancies,
    appliedJobClubIds,
    dynamicRivalries,
    afcTournaments,
    afcCoefficients,
    clubRankings,
    hiredScouts,
    consecutiveDeficitSeasons,
    setTrainingFocus,
    upgradeStadiumSector,
    upgradeCampusBuilding,
    upgradePitch,
    startPositionTraining,
    cancelPositionTraining,
    hireStaff,
    fireStaff,
    setStaffAutomation,
    togglePlayerU21Assignment,
    setMatchBonusConfig,
    promoteYouthProspect,
    releaseYouthProspect,
    setTicketPriceForComp,
    setWageAllocationPct,
    signSponsorContract,
    autoFillEmptySponsors,
    takeBankLoan,
    repayLoanEarly,
    chooseManagerArchetype,
    upgradeManagerPerk,
    applyForClubJob,
    acceptMidSeasonJobOffer,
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
      trainingFocus: s.trainingFocus,
      youthProspects: s.youthProspects,
      ticketPrices: s.ticketPrices,
      wageAllocationPct: s.wageAllocationPct,
      matchBonusConfig: s.matchBonusConfig,
      constructionProjects: s.constructionProjects,
      positionTrainingPrograms: s.positionTrainingPrograms,
      clubStaff: s.clubStaff,
      availableStaff: s.availableStaff,
      staffAutomation: s.staffAutomation,
      youthLeague: s.youthLeague,
      u21AssignedPlayerIds: s.u21AssignedPlayerIds,
      sponsorContracts: s.sponsorContracts,
      bankLoans: s.bankLoans,
      financeLedger: s.financeLedger,
      seasonHistory: s.seasonHistory,
      managerProfile: s.managerProfile,
      boardState: s.boardState ?? null,
      jobOffers: s.jobOffers ?? [],
      jobVacancies: s.jobVacancies ?? [],
      appliedJobClubIds: s.appliedJobClubIds ?? [],
      dynamicRivalries: s.dynamicRivalries ?? {},
      afcTournaments: s.afcTournaments,
      afcCoefficients: s.afcCoefficients,
      clubRankings: s.clubRankings,
      hiredScouts: s.hiredScouts,
      consecutiveDeficitSeasons: s.consecutiveDeficitSeasons,
      setTrainingFocus: s.setTrainingFocus,
      upgradeStadiumSector: s.upgradeStadiumSector,
      upgradeCampusBuilding: s.upgradeCampusBuilding,
      upgradePitch: s.upgradePitch,
      startPositionTraining: s.startPositionTraining,
      cancelPositionTraining: s.cancelPositionTraining,
      hireStaff: s.hireStaff,
      fireStaff: s.fireStaff,
      setStaffAutomation: s.setStaffAutomation,
      togglePlayerU21Assignment: s.togglePlayerU21Assignment,
      setMatchBonusConfig: s.setMatchBonusConfig,
      promoteYouthProspect: s.promoteYouthProspect,
      releaseYouthProspect: s.releaseYouthProspect,
      setTicketPriceForComp: s.setTicketPriceForComp,
      setWageAllocationPct: s.setWageAllocationPct,
      signSponsorContract: s.signSponsorContract,
      autoFillEmptySponsors: s.autoFillEmptySponsors,
      takeBankLoan: s.takeBankLoan,
      repayLoanEarly: s.repayLoanEarly,
      chooseManagerArchetype: s.chooseManagerArchetype,
      upgradeManagerPerk: s.upgradeManagerPerk,
      applyForClubJob: s.applyForClubJob,
      acceptMidSeasonJobOffer: s.acceptMidSeasonJobOffer,
    }))
  );

  const cl = getT(language).club;
  const isEn = language === 'en';
  const [tab, setTab] = useState<'finance' | 'stadium' | 'operations' | 'board_career' | 'history'>('finance');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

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
  const staffEffects = getClubStaffEffects(clubStaff);
  const weeklyScoutWages =
    hiredScouts.reduce((s, sc) => s + sc.weeklyWageEur, 0) +
    staffEffects.totalWeeklyStaffWagesEur;
  const totalMatchdays = Math.max(
    28,
    fixtures
      .filter((f) => f.leagueId === userClub.leagueId)
      .reduce((m, f) => Math.max(m, f.matchday), 34)
  );
  const attendance = estimateMatchAttendance(
    userClub,
    ticketPrices.league,
    recentForm,
    trophyCount,
    'LEAGUE',
    constructionProjects
  );
  const cupAttendance = estimateMatchAttendance(
    userClub,
    ticketPrices.cup,
    recentForm,
    trophyCount,
    'CUP',
    constructionProjects
  );
  const intlAttendance = estimateMatchAttendance(
    userClub,
    ticketPrices.international,
    recentForm,
    trophyCount,
    'INTERNATIONAL',
    constructionProjects
  );
  const avgWeeklyTicketEst = Math.round(attendance.ticketRevenueEur * 0.5);
  const estWeeklyIncome =
    weeklySponsorTotal + weeklyBroadcast + weeklyMerchandise + avgWeeklyTicketEst;
  const estWeeklyExpense =
    weeklyWages + weeklyLoanPay + weeklyFacilityUpkeep + weeklyClubOps + weeklyScoutWages;
  const estWeeklyNet = estWeeklyIncome - estWeeklyExpense;
  const wageUsagePct =
    userClub.wageBudget > 0 ? Math.round((weeklyWages / userClub.wageBudget) * 100) : 0;

  const flash = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  return (
    <div className="space-y-5">
      {/* Bankruptcy Risk Warning */}
      {(userClub.budget < 0 || consecutiveDeficitSeasons > 0) && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 border-l-4 border-l-red-600 p-4 flex items-start gap-3 text-xs"
        >
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-red-900 dark:text-red-200 uppercase font-mono">
              {cl.deficitWarningTitle.replace('{count}', String(consecutiveDeficitSeasons))}
            </div>
            <p className="text-red-950 dark:text-red-100 mt-0.5 leading-relaxed">
              {consecutiveDeficitSeasons >= 1 ? cl.deficitWarningCritical : cl.deficitWarningMild}
            </p>
          </div>
        </div>
      )}

      {/* 4 Non-Duplicate KPI Cards (with Prominent Club Cash Balance) */}
      <ClubKpiStrip
        language={language}
        currency={currency}
        clubBudget={userClub.budget}
        estWeeklyNet={estWeeklyNet}
        estWeeklyIncome={estWeeklyIncome}
        estWeeklyExpense={estWeeklyExpense}
        consecutiveDeficitSeasons={consecutiveDeficitSeasons}
        wageUsagePct={wageUsagePct}
        expectedFans={attendance.expectedFans}
        occupancyPct={attendance.occupancyPct}
        ticketRevenueEur={attendance.ticketRevenueEur}
      />

      {/* Sub Tabs (4 focused tabs: Finance, Stadium & Upgrades, Training & Academy, History) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-2.5">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'finance', label: cl.tabFinance, icon: Landmark },
              {
                id: 'stadium',
                label: isEn ? 'Stadium & Upgrades' : 'Stadion & Upgrade',
                icon: Building2,
              },
              {
                id: 'operations',
                label: isEn ? 'Training, U-21 & Staff' : 'Latihan, U-21 & Staf',
                icon: Dumbbell,
              },
              {
                id: 'board_career',
                label: isEn ? 'Board & Career' : 'Direksi & Karier',
                icon: ShieldCheck,
              },
              { id: 'history', label: `${cl.tabHistory} (${seasonHistory.length})`, icon: History },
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

        {feedbackMsg && (
          <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {feedbackMsg}
          </span>
        )}
      </div>

      {/* Tab 1: Finance & Sponsors */}
      {tab === 'finance' && (
        <ClubFinanceTab
          language={language}
          currency={currency}
          season={season}
          seasonNumber={seasonNumber}
          userClub={userClub}
          userLeague={userLeague}
          leagues={leagues}
          sameLeagueClubCount={sameLeagueClubs.length}
          squadCount={squad.length}
          hiredScoutsCount={hiredScouts.length}
          trophyCount={trophyCount}
          afcRank={afcRank}
          afcTournaments={afcTournaments}
          userClubRanking={userClubRanking}
          clubRankMult={clubRankMult}
          weeklySponsorTotal={weeklySponsorTotal}
          weeklyBroadcast={weeklyBroadcast}
          weeklyMerchandise={weeklyMerchandise}
          avgWeeklyTicketEst={avgWeeklyTicketEst}
          estWeeklyIncome={estWeeklyIncome}
          weeklyWages={weeklyWages}
          weeklyLoanPay={weeklyLoanPay}
          weeklyFacilityUpkeep={weeklyFacilityUpkeep}
          weeklyClubOps={weeklyClubOps}
          weeklyScoutWages={weeklyScoutWages}
          estWeeklyExpense={estWeeklyExpense}
          estWeeklyNet={estWeeklyNet}
          wageAllocationPct={wageAllocationPct}
          wageUsagePct={wageUsagePct}
          matchBonusConfig={matchBonusConfig}
          ticketPrices={ticketPrices}
          attendance={attendance}
          cupAttendance={cupAttendance}
          intlAttendance={intlAttendance}
          bankLoans={bankLoans}
          sponsorContracts={sponsorContracts}
          financeLedger={financeLedger}
          ledgerTotals={ledgerTotals}
          onSetWageAllocationPct={setWageAllocationPct}
          onSetMatchBonusConfig={setMatchBonusConfig}
          onSetTicketPrice={setTicketPriceForComp}
          onTakeBankLoan={(amt, wks) => flash(takeBankLoan(amt, wks).message)}
          onRepayLoanEarly={(id) => flash(repayLoanEarly(id).message)}
          onSignSponsor={(offer) => flash(signSponsorContract(offer).message)}
          onAutoFillSponsors={(strat) => flash(autoFillEmptySponsors(strat).message)}
        />
      )}

      {/* Tab 2: 4-Campus 2.5D Stadium, Training, Academy & Commercial Upgrades */}
      {tab === 'stadium' && (
        <ClubStadiumUpgradesTab
          language={language}
          currency={currency}
          season={season}
          currentMatchday={currentMatchday}
          totalMatchdays={totalMatchdays}
          userClub={userClub}
          constructionProjects={constructionProjects}
          onUpgradeStadiumSector={(sec) => flash(upgradeStadiumSector(sec).message)}
          onUpgradeCampusBuilding={(bid) => flash(upgradeCampusBuilding(bid).message)}
          onUpgradePitch={() => flash(upgradePitch().message)}
        />
      )}

      {/* Tab 3: Training, Position Retraining, U-21 Youth League & Club Staff */}
      {tab === 'operations' && (
        <ClubOperationsTab
          language={language}
          currency={currency}
          userClub={userClub}
          clubs={clubs}
          squad={squad}
          trainingFocus={trainingFocus}
          youthProspects={youthProspects}
          youthLeague={youthLeague}
          u21AssignedPlayerIds={u21AssignedPlayerIds}
          positionTrainingPrograms={positionTrainingPrograms}
          clubStaff={clubStaff}
          availableStaff={availableStaff}
          staffAutomation={staffAutomation}
          onSetTrainingFocus={setTrainingFocus}
          onStartPositionTraining={(pid, pos) => flash(startPositionTraining(pid, pos).message)}
          onCancelPositionTraining={cancelPositionTraining}
          onPromoteYouth={promoteYouthProspect}
          onReleaseYouth={releaseYouthProspect}
          onToggleU21Assign={togglePlayerU21Assignment}
          onHireStaff={(sid) => flash(hireStaff(sid).message)}
          onFireStaff={fireStaff}
          onSetStaffAutomation={setStaffAutomation}
        />
      )}

      {/* Tab 4: Board & Career */}
      {tab === 'board_career' && (
        <ClubBoardCareerTab
          language={language}
          currency={currency}
          userClub={userClub}
          userLeague={userLeague}
          clubs={clubs}
          boardState={boardState}
          managerProfile={managerProfile}
          jobOffers={jobOffers}
          jobVacancies={jobVacancies}
          appliedJobClubIds={appliedJobClubIds}
          dynamicRivalries={dynamicRivalries}
          onChooseArchetype={chooseManagerArchetype}
          onUpgradePerk={upgradeManagerPerk}
          onApplyForJob={applyForClubJob}
          onAcceptJobOffer={acceptMidSeasonJobOffer}
          onFeedback={flash}
        />
      )}

      {/* Tab 5: History & Manager Profile */}
      {tab === 'history' && (
        <ClubHistoryTab
          language={language}
          currency={currency}
          managerProfile={managerProfile}
          seasonHistory={seasonHistory}
          trophyCount={trophyCount}
          leagues={leagues}
        />
      )}
    </div>
  );
}
