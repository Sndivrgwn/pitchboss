import type { StateCreator } from 'zustand';

import {
  generateLeagueRegularFixtures,
} from '@/lib/competition/competitionEngine';

import {
  getCountryByLeagueId,
} from '@/lib/constants/countries';
import { getClubCommercialLevel } from '@/lib/engine/europeanEconomyEngine';

import {
  navigateTo,
} from '@/lib/navigation/routes';

import {
  ALL_SPONSOR_SLOTS,
  applySeasonExpectationChoice,
  autoPickBestSetPieceTakers,
  buildCountryNamePools,
  CAMPUS_BUILDING_META,
  canClubHireStaff,
  computeDynamicWageBudget,
  computeNextStadiumCapacity,
  createInitialBoardState,
  ensureClubCampusBuildings,
  ensureClubPitchQuality,
  ensureManagerProfileDefaults,
  ensureStadiumSectors,
  estimateConstructionDates,
  evaluateJobApplication,
  generateSponsorOffersForSlot,
  generateYouthProspects,
  getBoardTargetLabel,
  getCampusBuildingUpgradeCost,
  getCampusBuildingUpgradeWeeks,
  getClubCampusEffects,
  getClubStaffEffects,
  getDefaultTicketPrices,
  getEligibleRetrainPositions,
  getFacilityConstructionWeeks,
  getFacilityUpgradeCost,
  getForeignPlayerLimit,
  getForeignQuotaRules,
  getNextPitchUpgradeSpec,
  getRequiredSponsorHqTierForSlot,
  getRetrainDurationWeeks,
  getStadiumSectorUpgradeCost,
  getStadiumSectorUpgradeWeeks,
  getWeeklyMerchandiseIncome,
  isForeignPlayer,
  isSponsorSlotUnlocked,
  isTransferWindowOpen,
  MANAGER_ARCHETYPES,
  MAX_CAMPUS_BUILDING_TIER,
  MAX_FACILITY_LEVEL,
  MAX_PARALLEL_CONSTRUCTION_PROJECTS,
  MAX_PITCH_QUALITY_TIER,
  MAX_STADIUM_SECTOR_TIER,
  promoteProspectToPlayer,
  recordManagerStintChange,
  STAFF_ROLE_META,
  STADIUM_SECTOR_META,
  type BankLoan,
  type ClubNewsItem,
  type FinanceLedgerEntry,
  type SponsorContract,
  type TransferNewsItem,
} from '@/lib/engine/managementEngine';
import type { ConstructionProject, PositionTrainingProgram } from '@/lib/types/game';
import {
  simulateMatchInstant,
} from '@/lib/engine/matchEngine';

import type { GameState } from '../types';
import {
  hasPendingUserAfcMatch,
  buildBestLineupForClub,
  autoRegisterForeignPlayers,
  schedulePersist,
  clonePlayerFast,
  cloneClubFast,
} from '../storeHelpers';

export type SlicePick = Pick<GameState, 'setUserFormation' | 'setUserMentality' | 'setUserTacticalInstruction' | 'setUserSetPieceTakers' | 'autoPickUserSetPieceTakers' | 'assignPlayerToSlot' | 'setAutoPickMode' | 'autoPickUserLineup' | 'setTrainingFocus' | 'upgradeFacility' | 'upgradeStadiumSector' | 'upgradeCampusBuilding' | 'upgradePitch' | 'startPositionTraining' | 'cancelPositionTraining' | 'hireStaff' | 'fireStaff' | 'setStaffAutomation' | 'togglePlayerU21Assignment' | 'setMatchBonusConfig' | 'promoteYouthProspect' | 'releaseYouthProspect' | 'markNewsRead' | 'markAllNewsRead' | 'setTicketPriceEur' | 'setTicketPriceForComp' | 'setWageAllocationPct' | 'setSponsorTier' | 'signSponsorContract' | 'autoFillEmptySponsors' | 'acceptMidSeasonJobOffer' | 'chooseManagerArchetype' | 'upgradeManagerPerk' | 'setSeasonBoardExpectation' | 'applyForClubJob' | 'acceptRescueOffer' | 'toggleForeignRegistration' | 'takeBankLoan' | 'repayLoanEarly'>;

export const createTacticsClubSlice: StateCreator<GameState, [], [], SlicePick> = (set, get) => ({
  setUserFormation: (formation) => {
    const { userClubId, clubs, players, registeredForeignIds, afcTournaments, currentMatchday } = get();
    if (!userClubId) return;
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return;
    const squad = players.filter((p) => p.clubId === userClubId);
    const isAfcNext = hasPendingUserAfcMatch(afcTournaments, currentMatchday, userClubId);
    const { lineup, bench } = buildBestLineupForClub(
      formation,
      squad,
      club.leagueId,
      new Set(registeredForeignIds),
      isAfcNext
    );

    set({
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, formation, lineup, bench } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setUserMentality: (mentality) => {
    const { userClubId, clubs } = get();
    if (!userClubId) return;
    set({
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, mentality } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setUserTacticalInstruction: (instruction) => {
    const { userClubId, clubs } = get();
    if (!userClubId) return;
    set({
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, instruction } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setUserSetPieceTakers: (takers) => {
    const { userClubId, clubs } = get();
    if (!userClubId) return;
    set({
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? {
              ...c,
              tactics: {
                ...c.tactics,
                setPieceTakers: { ...(c.tactics.setPieceTakers ?? {}), ...takers },
              },
            }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  autoPickUserSetPieceTakers: () => {
    const { userClubId, clubs, players } = get();
    if (!userClubId) return;
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return;
    const squad = players.filter((p) => p.clubId === userClubId);
    const best = autoPickBestSetPieceTakers(squad, club.tactics.lineup);
    set({
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, setPieceTakers: best } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  assignPlayerToSlot: (slotKey, playerId) => {
    const { userClubId, clubs, players, registeredForeignIds, afcTournaments, currentMatchday } = get();
    if (!userClubId) return;
    const userClub = clubs.find((c) => c.id === userClubId);
    const targetP = players.find((p) => p.id === playerId);
    if (!userClub || !targetP) return;
    const isAfcNext = hasPendingUserAfcMatch(afcTournaments, currentMatchday, userClubId);

    // Domestic league foreign rules apply only when NOT preparing for an AFC international match
    if (!isAfcNext) {
      if (
        isForeignPlayer(targetP.nationality, userClub.leagueId) &&
        !registeredForeignIds.includes(targetP.id)
      ) {
        return; // Unregistered foreign player cannot be placed in Starting XI
      }

      // Enforce max foreign players on pitch simultaneously
      const rules = getForeignQuotaRules(userClub.leagueId);
      const prevId = userClub.tactics.lineup[slotKey];
      const prevP = prevId ? players.find((p) => p.id === prevId) : undefined;
      const alreadyInXI = Object.values(userClub.tactics.lineup).includes(playerId);
      if (
        !alreadyInXI &&
        isForeignPlayer(targetP.nationality, userClub.leagueId) &&
        (!prevP || !isForeignPlayer(prevP.nationality, userClub.leagueId))
      ) {
        const currentForeignInXI = Object.values(userClub.tactics.lineup).filter((pid) => {
          const pl = players.find((x) => x.id === pid);
          return pl && isForeignPlayer(pl.nationality, userClub.leagueId);
        }).length;
        if (currentForeignInXI >= rules.maxOnPitch) {
          return; // Cannot exceed max foreign players on pitch
        }
      }
    }

    set({
      clubs: clubs.map((c) => {
        if (c.id !== userClubId) return c;
        const lineup = { ...c.tactics.lineup };
        const bench = [...c.tactics.bench];
        const prevPlayerInSlot = lineup[slotKey];

        // If playerId is already in another starting slot, swap them!
        const existingSlotEntry = Object.entries(lineup).find(([, pid]) => pid === playerId);
        if (existingSlotEntry) {
          const [otherSlotKey] = existingSlotEntry;
          lineup[slotKey] = playerId;
          if (prevPlayerInSlot) {
            lineup[otherSlotKey] = prevPlayerInSlot;
          }
        } else {
          lineup[slotKey] = playerId;
          const bIdx = bench.indexOf(playerId);
          if (bIdx !== -1) {
            if (prevPlayerInSlot) {
              bench[bIdx] = prevPlayerInSlot;
            } else {
              bench.splice(bIdx, 1);
            }
          } else if (prevPlayerInSlot && !bench.includes(prevPlayerInSlot)) {
            bench.unshift(prevPlayerInSlot);
          }
        }

        return {
          ...c,
          tactics: { ...c.tactics, lineup, bench: bench.slice(0, 9) },
        };
      }),
    });
  },

  setAutoPickMode: (autoPickMode) => {
    set({ autoPickMode });
    schedulePersist(() => get().persistCurrentCareer());
  },

  autoPickUserLineup: (modeOverride) => {
    const {
      userClubId,
      clubs,
      players,
      registeredForeignIds,
      afcTournaments,
      currentMatchday,
      autoPickMode,
    } = get();
    if (!userClubId) return;
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return;
    const squad = players.filter((p) => p.clubId === userClubId);
    const isAfcNext = hasPendingUserAfcMatch(afcTournaments, currentMatchday, userClubId);
    const chosenMode = modeOverride ?? autoPickMode;
    const { lineup, bench } = buildBestLineupForClub(
      club.tactics.formation,
      squad,
      club.leagueId,
      new Set(registeredForeignIds),
      isAfcNext,
      chosenMode
    );

    set({
      autoPickMode: chosenMode,
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, lineup, bench } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setTrainingFocus: (trainingFocus) => {
    set({ trainingFocus });
    schedulePersist(() => get().persistCurrentCareer());
  },

  upgradeFacility: (key) => {
    const {
      userClubId,
      clubs,
      season,
      currentMatchday,
      constructionProjects,
      fixtures,
      language,
    } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (constructionProjects.length >= MAX_PARALLEL_CONSTRUCTION_PROJECTS) {
      return {
        ok: false,
        message: `Maksimal ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} proyek konstruksi berjalan bersamaan. Tunggu proyek aktif selesai.`,
      };
    }
    if (
      constructionProjects.some(
        (p) => p.targetType === 'FACILITY' && p.facilityKey === key && p.remainingWeeks > 0
      )
    ) {
      return {
        ok: false,
        message: 'Fasilitas ini sedang dalam proses pembangunan.',
      };
    }
    const currentLevel =
      key === 'commercial' ? getClubCommercialLevel(club) : club.facilities[key];
    const cost = getFacilityUpgradeCost(key, currentLevel);
    if (cost === null) {
      return {
        ok: false,
        message: `Fasilitas sudah mencapai Level maksimal (${MAX_FACILITY_LEVEL}).`,
      };
    }
    if (club.budget < cost) return { ok: false, message: 'Anggaran klub tidak mencukupi.' };

    const totalWeeks = getFacilityConstructionWeeks(key, currentLevel);
    const leagueFixtures = fixtures.filter((f) => f.leagueId === club.leagueId);
    const totalMatchdays = Math.max(
      28,
      leagueFixtures.reduce((m, f) => Math.max(m, f.matchday), 34)
    );
    const { startedDateLabel, estimatedCompletionLabel } = estimateConstructionDates(
      season,
      currentMatchday,
      totalWeeks,
      totalMatchdays,
      language
    );

    const facLabel =
      key === 'stadium'
        ? 'Stadion'
        : key === 'training'
        ? 'Training Ground'
        : key === 'commercial'
        ? 'Penjualan & Merchandise'
        : 'Youth Academy';

    const project: ConstructionProject = {
      id: `proj-fac-${key}-${Date.now()}`,
      targetType: 'FACILITY',
      facilityKey: key,
      label: `${facLabel} Lv.${currentLevel + 1}`,
      fromLevel: currentLevel,
      toLevel: currentLevel + 1,
      totalWeeks,
      remainingWeeks: totalWeeks,
      startedSeason: season,
      startedMatchday: currentMatchday,
      startedDateLabel,
      estimatedCompletionLabel,
      costEur: cost,
    };

    const updatedClubs = clubs.map((c) =>
      c.id === userClubId ? { ...c, budget: c.budget - cost } : c
    );

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-fac-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'FACILITY',
      label: `Proyek ${project.label} (${totalWeeks} pekan)`,
      amountEur: -cost,
    };

    set({
      clubs: updatedClubs,
      constructionProjects: [...constructionProjects, project],
      financeLedger: [ledgerEntry, ...get().financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `Konstruksi ${project.label} dimulai! Estimasi selesai: ${estimatedCompletionLabel} (${totalWeeks} pekan).`,
    };
  },

  upgradeStadiumSector: (sectorId) => {
    const {
      userClubId,
      clubs,
      season,
      currentMatchday,
      constructionProjects,
      fixtures,
      language,
    } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (constructionProjects.length >= MAX_PARALLEL_CONSTRUCTION_PROJECTS) {
      return {
        ok: false,
        message: `Maksimal ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} proyek konstruksi berjalan bersamaan. Tunggu proyek aktif selesai.`,
      };
    }
    if (
      constructionProjects.some(
        (p) => p.targetType === 'STADIUM_SECTOR' && p.sectorId === sectorId && p.remainingWeeks > 0
      )
    ) {
      return {
        ok: false,
        message: 'Sektor stadion ini sedang dalam proses renovasi.',
      };
    }

    const sectors = ensureStadiumSectors(club);
    const currentTier = sectors[sectorId];
    const cost = getStadiumSectorUpgradeCost(sectorId, currentTier);
    if (cost === null || currentTier >= MAX_STADIUM_SECTOR_TIER) {
      return {
        ok: false,
        message: `Sektor ini sudah mencapai Tier maksimal (Tier ${MAX_STADIUM_SECTOR_TIER}).`,
      };
    }
    if (club.budget < cost) {
      return { ok: false, message: 'Anggaran klub tidak mencukupi untuk renovasi sektor ini.' };
    }

    const totalWeeks = getStadiumSectorUpgradeWeeks(sectorId, currentTier);
    const leagueFixtures = fixtures.filter((f) => f.leagueId === club.leagueId);
    const totalMatchdays = Math.max(
      28,
      leagueFixtures.reduce((m, f) => Math.max(m, f.matchday), 34)
    );
    const { startedDateLabel, estimatedCompletionLabel } = estimateConstructionDates(
      season,
      currentMatchday,
      totalWeeks,
      totalMatchdays,
      language
    );

    const meta = STADIUM_SECTOR_META[sectorId];
    const sectorName = language === 'en' ? meta.labelEn : meta.labelId;
    const project: ConstructionProject = {
      id: `proj-stad-${sectorId}-${Date.now()}`,
      targetType: 'STADIUM_SECTOR',
      sectorId,
      label: `${sectorName} Tier ${currentTier + 1}`,
      fromLevel: currentTier,
      toLevel: currentTier + 1,
      totalWeeks,
      remainingWeeks: totalWeeks,
      startedSeason: season,
      startedMatchday: currentMatchday,
      startedDateLabel,
      estimatedCompletionLabel,
      costEur: cost,
    };

    const updatedClubs = clubs.map((c) =>
      c.id === userClubId
        ? {
            ...c,
            budget: c.budget - cost,
            stadiumSectors: c.stadiumSectors ?? sectors,
          }
        : c
    );

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-stad-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'FACILITY',
      label: `Renovasi ${project.label} (${totalWeeks} pekan)`,
      amountEur: -cost,
    };

    set({
      clubs: updatedClubs,
      constructionProjects: [...constructionProjects, project],
      financeLedger: [ledgerEntry, ...get().financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `Renovasi ${project.label} dimulai! Sektor ditutup sementara hingga ${estimatedCompletionLabel} (${totalWeeks} pekan).`,
    };
  },

  upgradePitch: () => {
    const {
      userClubId,
      clubs,
      season,
      currentMatchday,
      constructionProjects,
      fixtures,
      language,
    } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (constructionProjects.length >= MAX_PARALLEL_CONSTRUCTION_PROJECTS) {
      return {
        ok: false,
        message: `Maksimal ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} proyek konstruksi berjalan bersamaan.`,
      };
    }
    if (constructionProjects.some((p) => p.targetType === 'PITCH' && p.remainingWeeks > 0)) {
      return { ok: false, message: 'Lapangan sedang dalam proses renovasi rumput.' };
    }
    const currentTier = ensureClubPitchQuality(club);
    const nextSpec = getNextPitchUpgradeSpec(currentTier);
    if (!nextSpec || currentTier >= MAX_PITCH_QUALITY_TIER) {
      return { ok: false, message: `Kualitas lapangan sudah mencapai Tier maksimal (${MAX_PITCH_QUALITY_TIER}).` };
    }
    if (club.budget < nextSpec.upgradeCostEur) {
      return { ok: false, message: 'Anggaran kas klub tidak mencukupi untuk upgrade lapangan.' };
    }

    const totalWeeks = nextSpec.upgradeWeeks;
    const leagueFixtures = fixtures.filter((f) => f.leagueId === club.leagueId);
    const totalMatchdays = Math.max(
      28,
      leagueFixtures.reduce((m, f) => Math.max(m, f.matchday), 34)
    );
    const { startedDateLabel, estimatedCompletionLabel } = estimateConstructionDates(
      season,
      currentMatchday,
      totalWeeks,
      totalMatchdays,
      language
    );

    const pitchName = language === 'en' ? nextSpec.labelEn : nextSpec.labelId;
    const project: ConstructionProject = {
      id: `proj-pitch-${Date.now()}`,
      targetType: 'PITCH',
      label: `${language === 'en' ? 'Pitch' : 'Lapangan'}: ${pitchName} (Tier ${nextSpec.tier})`,
      fromLevel: currentTier,
      toLevel: nextSpec.tier,
      totalWeeks,
      remainingWeeks: totalWeeks,
      startedSeason: season,
      startedMatchday: currentMatchday,
      startedDateLabel,
      estimatedCompletionLabel,
      costEur: nextSpec.upgradeCostEur,
    };

    const updatedClubs = clubs.map((c) =>
      c.id === userClubId
        ? { ...c, budget: c.budget - nextSpec.upgradeCostEur, pitchQuality: currentTier }
        : c
    );

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-pitch-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'FACILITY',
      label: `Renovasi ${project.label} (${totalWeeks} pekan)`,
      amountEur: -nextSpec.upgradeCostEur,
    };

    set({
      clubs: updatedClubs,
      constructionProjects: [...constructionProjects, project],
      financeLedger: [ledgerEntry, ...get().financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `Renovasi ${project.label} dimulai! Estimasi selesai: ${estimatedCompletionLabel} (${totalWeeks} pekan).`,
    };
  },

  upgradeCampusBuilding: (buildingId) => {
    const {
      userClubId,
      clubs,
      season,
      currentMatchday,
      constructionProjects,
      fixtures,
      language,
    } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (constructionProjects.length >= MAX_PARALLEL_CONSTRUCTION_PROJECTS) {
      return {
        ok: false,
        message: `Maksimal ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} proyek konstruksi berjalan bersamaan.`,
      };
    }
    if (
      constructionProjects.some(
        (p) => p.targetType === 'CAMPUS_BUILDING' && p.buildingId === buildingId && p.remainingWeeks > 0
      )
    ) {
      return { ok: false, message: 'Gedung ini sedang dalam proses pembangunan.' };
    }
    const buildings = ensureClubCampusBuildings(club);
    const currentTier = buildings[buildingId];
    const cost = getCampusBuildingUpgradeCost(buildingId, currentTier);
    if (cost === null || currentTier >= MAX_CAMPUS_BUILDING_TIER) {
      return { ok: false, message: `Gedung sudah mencapai Tier maksimal (${MAX_CAMPUS_BUILDING_TIER}).` };
    }
    if (club.budget < cost) {
      return { ok: false, message: 'Anggaran kas klub tidak mencukupi.' };
    }

    const totalWeeks = getCampusBuildingUpgradeWeeks(buildingId, currentTier);
    const leagueFixtures = fixtures.filter((f) => f.leagueId === club.leagueId);
    const totalMatchdays = Math.max(
      28,
      leagueFixtures.reduce((m, f) => Math.max(m, f.matchday), 34)
    );
    const { startedDateLabel, estimatedCompletionLabel } = estimateConstructionDates(
      season,
      currentMatchday,
      totalWeeks,
      totalMatchdays,
      language
    );

    const meta = CAMPUS_BUILDING_META[buildingId];
    const bName = language === 'en' ? meta.labelEn : meta.labelId;
    const project: ConstructionProject = {
      id: `proj-bldg-${buildingId}-${Date.now()}`,
      targetType: 'CAMPUS_BUILDING',
      buildingId,
      label: `${bName} Tier ${currentTier + 1}`,
      fromLevel: currentTier,
      toLevel: currentTier + 1,
      totalWeeks,
      remainingWeeks: totalWeeks,
      startedSeason: season,
      startedMatchday: currentMatchday,
      startedDateLabel,
      estimatedCompletionLabel,
      costEur: cost,
    };

    const updatedClubs = clubs.map((c) =>
      c.id === userClubId
        ? { ...c, budget: c.budget - cost, campusBuildings: c.campusBuildings ?? buildings }
        : c
    );

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-bldg-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'FACILITY',
      label: `Proyek ${project.label} (${totalWeeks} pekan)`,
      amountEur: -cost,
    };

    set({
      clubs: updatedClubs,
      constructionProjects: [...constructionProjects, project],
      financeLedger: [ledgerEntry, ...get().financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `Konstruksi ${project.label} dimulai! Estimasi selesai: ${estimatedCompletionLabel} (${totalWeeks} pekan).`,
    };
  },

  startPositionTraining: (playerId, targetPosition) => {
    const {
      userClubId,
      clubs,
      players,
      season,
      currentMatchday,
      fixtures,
      language,
      positionTrainingPrograms,
    } = get();
    const club = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!club || !player) return { ok: false, message: 'Pemain tidak ditemukan di skuad.' };

    const { retrainMaxSlots } = getClubCampusEffects(club);
    if (positionTrainingPrograms.length >= retrainMaxSlots) {
      return {
        ok: false,
        message: `Maksimal ${retrainMaxSlots} program latihan posisi aktif (upgrade Pusat Analitik & Taktik untuk slot ekstra).`,
      };
    }
    if (positionTrainingPrograms.some((pr) => pr.playerId === playerId)) {
      return { ok: false, message: `${player.name} sedang menjalani latihan posisi alternatif.` };
    }
    const eligible = getEligibleRetrainPositions(player);
    if (!eligible.includes(targetPosition)) {
      return {
        ok: false,
        message: `Stat ${player.name} belum memenuhi syarat untuk berlatih di posisi ${targetPosition}.`,
      };
    }

    const totalWeeks = getRetrainDurationWeeks(player, targetPosition, club);
    const leagueFixtures = fixtures.filter((f) => f.leagueId === club.leagueId);
    const totalMatchdays = Math.max(
      28,
      leagueFixtures.reduce((m, f) => Math.max(m, f.matchday), 34)
    );
    const { startedDateLabel, estimatedCompletionLabel } = estimateConstructionDates(
      season,
      currentMatchday,
      totalWeeks,
      totalMatchdays,
      language
    );

    const prog: PositionTrainingProgram = {
      id: `retrain-${playerId}-${targetPosition}-${Date.now()}`,
      playerId,
      playerName: player.name,
      targetPosition,
      totalWeeks,
      remainingWeeks: totalWeeks,
      startedSeason: season,
      startedMatchday: currentMatchday,
      startedDateLabel,
      estimatedCompletionLabel,
    };

    set({
      positionTrainingPrograms: [...positionTrainingPrograms, prog],
    });
    schedulePersist(() => get().persistCurrentCareer(), 800);
    return {
      ok: true,
      message: `${player.name} mulai berlatih posisi ${targetPosition} (${totalWeeks} pekan, estimasi selesai ${estimatedCompletionLabel}).`,
    };
  },

  cancelPositionTraining: (programId) => {
    set({
      positionTrainingPrograms: get().positionTrainingPrograms.filter((p) => p.id !== programId),
    });
    schedulePersist(() => get().persistCurrentCareer(), 800);
  },

  hireStaff: (staffId) => {
    const s = get();
    const club = s.clubs.find((c) => c.id === s.userClubId);
    const candidate = s.availableStaff.find((m) => m.id === staffId);
    if (!club || !candidate) return { ok: false, message: 'Kandidat staf tidak ditemukan.' };

    const check = canClubHireStaff(club, candidate);
    if (!check.ok) return { ok: false, message: check.reason ?? 'Tidak dapat merekrut staf ini.' };

    const updatedClubs = s.clubs.map((c) =>
      c.id === s.userClubId ? { ...c, budget: c.budget - candidate.hiringFeeEur } : c
    );
    const roleLabel =
      s.language === 'en'
        ? STAFF_ROLE_META[candidate.role].labelEn
        : STAFF_ROLE_META[candidate.role].labelId;

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-staff-${Date.now()}`,
      season: s.season,
      matchday: s.currentMatchday,
      category: 'OPERATIONS',
      label: `Rekrut Staf (${roleLabel}): ${candidate.name} (OVR ${candidate.ovr})`,
      amountEur: -candidate.hiringFeeEur,
    };

    set({
      clubs: updatedClubs,
      clubStaff: { ...s.clubStaff, [candidate.role]: candidate },
      availableStaff: s.availableStaff.filter((m) => m.id !== staffId),
      financeLedger: [ledgerEntry, ...s.financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1000);
    return {
      ok: true,
      message: `${candidate.name} (OVR ${candidate.ovr}) resmi bergabung sebagai ${roleLabel}!`,
    };
  },

  fireStaff: (role) => {
    const s = get();
    if (!s.clubStaff[role]) return;
    const nextStaff = { ...s.clubStaff };
    delete nextStaff[role];
    set({ clubStaff: nextStaff });
    schedulePersist(() => get().persistCurrentCareer(), 800);
  },

  setStaffAutomation: (patch) => {
    const cur = get().staffAutomation;
    const next = {
      ...cur,
      ...patch,
      dofMaxBudgetSharePct: Math.max(
        10,
        Math.min(60, Math.round(patch.dofMaxBudgetSharePct ?? cur.dofMaxBudgetSharePct))
      ),
    };
    set({ staffAutomation: next });
    schedulePersist(() => get().persistCurrentCareer(), 600);
  },

  togglePlayerU21Assignment: (playerId) => {
    const cur = get().u21AssignedPlayerIds;
    const exists = cur.includes(playerId);
    const next = exists ? cur.filter((id) => id !== playerId) : [...cur, playerId];
    set({ u21AssignedPlayerIds: next });
    schedulePersist(() => get().persistCurrentCareer(), 600);
  },

  setMatchBonusConfig: (config) => {
    const clamped = {
      preset: config.preset,
      winBonusPct: Math.max(0, Math.min(35, Math.round(config.winBonusPct))),
      drawBonusPct: Math.max(0, Math.min(15, Math.round(config.drawBonusPct))),
      cleanSheetBonusPct: Math.max(0, Math.min(10, Math.round(config.cleanSheetBonusPct))),
    };
    set({ matchBonusConfig: clamped });
    schedulePersist(() => get().persistCurrentCareer(), 600);
  },

  promoteYouthProspect: (prospectId) => {
    const { userClubId, youthProspects, players, clubs, season, currentMatchday, transferNews } =
      get();
    if (!userClubId) return;
    const prospect = youthProspects.find((y) => y.id === prospectId);
    const club = clubs.find((c) => c.id === userClubId);
    if (!prospect || !club) return;

    const newPlayer = promoteProspectToPlayer(prospect, userClubId);
    const newsItem: TransferNewsItem = {
      id: `youth-promo-${prospect.id}`,
      season,
      matchday: currentMatchday,
      playerName: newPlayer.name,
      position: newPlayer.position,
      fromClubName: `Akademi ${club.shortCode}`,
      toClubName: club.name,
      feeEur: 0,
      type: 'PROMOTED_YOUTH',
    };

    set({
      players: [...players, newPlayer],
      youthProspects: youthProspects.filter((y) => y.id !== prospectId),
      transferNews: [newsItem, ...transferNews].slice(0, 60),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
  },

  releaseYouthProspect: (prospectId) => {
    set({
      youthProspects: get().youthProspects.filter((y) => y.id !== prospectId),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
  },

  markNewsRead: (newsId) => {
    set({
      newsItems: get().newsItems.map((n) => (n.id === newsId ? { ...n, read: true } : n)),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  markAllNewsRead: () => {
    set({
      newsItems: get().newsItems.map((n) => ({ ...n, read: true })),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setTicketPriceEur: (price) => {
    const clamped = Math.max(3.0, Math.min(45.0, Number(price.toFixed(2))));
    set((s) => ({
      ticketPriceEur: clamped,
      ticketPrices: { ...s.ticketPrices, league: clamped },
    }));
    schedulePersist(() => get().persistCurrentCareer());
  },

  setTicketPriceForComp: (comp, price) => {
    const maxCap = comp === 'international' ? 250.0 : comp === 'cup' ? 180.0 : 160.0;
    const clamped = Math.max(3.0, Math.min(maxCap, Number(price.toFixed(2))));
    set((s) => ({
      ticketPriceEur: comp === 'league' ? clamped : s.ticketPriceEur,
      ticketPrices: { ...s.ticketPrices, [comp]: clamped },
    }));
    schedulePersist(() => get().persistCurrentCareer());
  },

  setWageAllocationPct: (pct) => {
    const clamped = Math.max(10, Math.min(80, Math.round(pct)));
    const s = get();
    const clubs = s.clubs.map(cloneClubFast);
    const userClub = clubs.find((c) => c.id === s.userClubId);
    if (userClub) {
      const squad = s.players.filter((p) => p.clubId === userClub.id);
      const activeSponsors = Object.values(s.sponsorContracts).filter(
        (sc): sc is SponsorContract => Boolean(sc)
      );
      const weeklySponsor = activeSponsors.reduce((sum, sc) => sum + sc.weeklyIncomeEur, 0);
      const weeklyMerch = getWeeklyMerchandiseIncome(
        userClub,
        squad,
        s.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0)
      );
      const estIncome = weeklySponsor + weeklyMerch + 25_000;
      userClub.wageBudget = computeDynamicWageBudget(userClub.budget, clamped, estIncome);
    }
    set({ wageAllocationPct: clamped, clubs });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setSponsorTier: (sponsorTier) => {
    set({ sponsorTier });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
  },

  signSponsorContract: (offer) => {
    const s = get();
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (userClub && !isSponsorSlotUnlocked(userClub, offer.slot)) {
      const reqTier = getRequiredSponsorHqTierForSlot(offer.slot);
      return {
        ok: false,
        message: `Slot sponsor ini terkunci. Upgrade Kantor Pusat Sponsor (HQ) ke Tier ${reqTier} di tab Stadion & Upgrade.`,
      };
    }
    const current = s.sponsorContracts;
    if (current[offer.slot]) {
      return {
        ok: false,
        message: 'Slot sponsor ini sudah terikat kontrak dan tidak dapat diubah hingga kontrak berakhir.',
      };
    }
    set({
      sponsorContracts: {
        ...current,
        [offer.slot]: { ...offer, signedSeason: s.season },
      },
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `Kontrak sponsor dengan ${offer.brandName} resmi ditandatangani selama ${offer.durationSeasons} musim!`,
    };
  },

  autoFillEmptySponsors: (strategy) => {
    const s = get();
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (!userClub) return { signedCount: 0, message: 'Klub tidak ditemukan.' };
    const trophyCount = s.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0);
    const seasonNumber = s.seasonHistory.length + 1;
    const clubRankMult = s.clubRankings.find((r) => r.clubId === userClub.id)?.sponsorMultiplier ?? 1.0;
    const idx = strategy === 'SAFE' ? 0 : strategy === 'BALANCED' ? 1 : 2;
    const nextContracts = { ...s.sponsorContracts };
    let signedCount = 0;

    const userLeague = s.leagues.find((l) => l.id === userClub.leagueId);
    const userCountry = getCountryByLeagueId(userClub.leagueId);
    const tier1League = s.leagues.find((l) => l.id === userCountry.tier1LeagueId);

    const commMult = getClubStaffEffects(s.clubStaff).commercialSponsorMult;
    for (const slot of ALL_SPONSOR_SLOTS) {
      if (nextContracts[slot]) continue;
      if (!isSponsorSlotUnlocked(userClub, slot)) continue;
      const offers = generateSponsorOffersForSlot(
        userClub,
        slot,
        trophyCount,
        s.season,
        seasonNumber,
        clubRankMult,
        userLeague?.name,
        tier1League?.name,
        undefined,
        commMult
      );
      const chosen = offers[idx] ?? offers[0];
      if (chosen) {
        nextContracts[slot] = { ...chosen, signedSeason: s.season };
        signedCount += 1;
      }
    }

    if (signedCount > 0) {
      set({ sponsorContracts: nextContracts });
      schedulePersist(() => get().persistCurrentCareer(), 1200);
    }
    return {
      signedCount,
      message:
        signedCount > 0
          ? `${signedCount} slot sponsor terbuka berhasil diisi otomatis (${strategy})!`
          : 'Semua slot sponsor yang terbuka sudah terisi.',
    };
  },

  acceptMidSeasonJobOffer: async (offerId) => {
    const s = get();
    const offer = s.jobOffers.find((j) => j.id === offerId);
    if (!offer) return { ok: false, message: 'Tawaran kerja tidak ditemukan.' };
    const newClub = s.clubs.find((c) => c.id === offer.clubId);
    if (!newClub) return { ok: false, message: 'Klub tujuan tidak ditemukan.' };

    const leagues = structuredClone(s.leagues);
    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    let fixtures = structuredClone(s.fixtures);

    // If the new club's league wasn't simulated yet this season, generate its fixtures & simulate up to currentMatchday - 1
    const newLeague = leagues.find((l) => l.id === newClub.leagueId);
    if (newLeague && !fixtures.some((f) => f.leagueId === newLeague.id)) {
      const lgClubs = clubs.filter((c) => c.leagueId === newLeague.id);
      const newLgFixtures = generateLeagueRegularFixtures(
        newLeague,
        lgClubs.map((c) => c.id)
      );
      const clubsMap = new Map(clubs.map((c) => [c.id, c]));
      for (const f of newLgFixtures) {
        if (f.matchday < s.currentMatchday) {
          const hc = clubsMap.get(f.homeClubId);
          const ac = clubsMap.get(f.awayClubId);
          if (hc && ac) {
            const res = simulateMatchInstant(
              hc,
              ac,
              players.filter((p) => p.clubId === hc.id),
              players.filter((p) => p.clubId === ac.id)
            );
            f.played = true;
            f.homeGoals = res.homeGoals;
            f.awayGoals = res.awayGoals;
          }
        }
      }
      fixtures = [...fixtures, ...newLgFixtures];
    }

    const targetClub = clubs.find((c) => c.id === offer.clubId)!;
    buildCountryNamePools(players);
    const nextRegForeign = autoRegisterForeignPlayers(players, targetClub.id, targetClub.leagueId);
    const nextProspects = generateYouthProspects(targetClub, 4, Date.now() % 1000);
    const nextTicketPrices = getDefaultTicketPrices(targetClub.leagueId);
    const exitReason = offer.isRescueOffer ? 'SACKED' : 'HIRED_AWAY';
    const nextManager = recordManagerStintChange(
      ensureManagerProfileDefaults(s.managerProfile, s.clubs.find((c) => c.id === s.userClubId), s.leagues.find((l) => l.id === newClub.leagueId), s.season),
      targetClub,
      offer.leagueName,
      s.season,
      exitReason
    );
    const nextBoard = createInitialBoardState(
      targetClub,
      newLeague,
      clubs.filter((c) => c.leagueId === targetClub.leagueId),
      s.season,
      { graceMatches: 5, decided: true }
    );

    const moveNews: ClubNewsItem = {
      id: `news-job-move-${Date.now()}`,
      season: s.season,
      matchday: s.currentMatchday,
      category: 'CLUB',
      title: `RESMI: ${nextManager.name} Tangani ${targetClub.name}!`,
      body: `${targetClub.name} (${offer.leagueName}) resmi menunjuk ${nextManager.name} di tengah musim ${s.season} untuk memimpin klub meraih target baru.`,
      isBreaking: true,
      read: false,
      relatedClubId: targetClub.id,
    };

    set({
      userClubId: targetClub.id,
      leagues,
      clubs,
      players,
      fixtures,
      sponsorContracts: {},
      bankLoans: [],
      incomingOffers: [],
      transferListedIds: [],
      youthProspects: nextProspects,
      registeredForeignIds: nextRegForeign,
      ticketPrices: nextTicketPrices,
      ticketPriceEur: nextTicketPrices.league,
      jobOffers: [],
      appliedJobClubIds: [],
      boardState: nextBoard,
      managerProfile: nextManager,
      consecutiveDeficitSeasons: 0,
      newsItems: [moveNews, ...s.newsItems].slice(0, 80),
      activeTab: 'dashboard',
    });

    await get().persistCurrentCareer();
    navigateTo('/dashboard');
    return {
      ok: true,
      message: `Selamat! Anda resmi melatih ${targetClub.name} (${offer.leagueName}) mulai Pekan ${s.currentMatchday}!`,
    };
  },

  chooseManagerArchetype: (archetype) => {
    const s = get();
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    const userLeague = s.leagues.find((l) => l.id === userClub?.leagueId);
    const base = ensureManagerProfileDefaults(s.managerProfile, userClub, userLeague, s.season);
    set({
      managerProfile: {
        ...base,
        archetype,
      },
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  upgradeManagerPerk: (perkId) => {
    const s = get();
    const isEn = s.language === 'en';
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    const userLeague = s.leagues.find((l) => l.id === userClub?.leagueId);
    const base = ensureManagerProfileDefaults(s.managerProfile, userClub, userLeague, s.season);
    if (!base.archetype) {
      return {
        ok: false,
        message: isEn ? 'Choose a coaching archetype first.' : 'Pilih gaya kepelatihan terlebih dahulu.',
      };
    }
    const archMeta = MANAGER_ARCHETYPES[base.archetype];
    const allPerks = Object.values(MANAGER_ARCHETYPES).flatMap((a) => a.perks);
    const perkMeta = allPerks.find((p) => p.id === perkId);
    if (!perkMeta) {
      return {
        ok: false,
        message: isEn ? 'Perk not found.' : 'Perk tidak ditemukan.',
      };
    }
    const isPrimaryPerk = archMeta.perks.some((p) => p.id === perkId);
    const primarySpent = archMeta.perks.reduce((sum, p) => sum + (base.perks?.[p.id] ?? 0), 0);
    if (!isPrimaryPerk && primarySpent < 9) {
      return {
        ok: false,
        message: isEn
          ? 'Max all 3 primary archetype perks (9 pts) first to unlock Cross-Discipline Perks.'
          : 'Maksimalkan 3 perk utama gaya kepelatihan Anda (9 poin) terlebih dahulu untuk membuka Perk Lintas Disiplin.',
      };
    }
    const curTier = base.perks?.[perkId] ?? 0;
    if (curTier >= perkMeta.maxTier) {
      return {
        ok: false,
        message: isEn ? 'Perk is already at max tier.' : 'Perk sudah mencapai tier maksimal.',
      };
    }
    if ((base.skillPoints ?? 0) <= 0) {
      return {
        ok: false,
        message: isEn ? 'No Manager Skill Points available.' : 'Poin Skill Manajer tidak mencukupi.',
      };
    }
    set({
      managerProfile: {
        ...base,
        skillPoints: (base.skillPoints ?? 1) - 1,
        perks: {
          ...(base.perks ?? {}),
          [perkId]: curTier + 1,
        },
      },
    });
    schedulePersist(() => get().persistCurrentCareer());
    return {
      ok: true,
      message: isEn
        ? `${perkMeta.nameEn} upgraded to Tier ${curTier + 1}!`
        : `${perkMeta.nameId} ditingkatkan ke Tier ${curTier + 1}!`,
    };
  },

  setSeasonBoardExpectation: (choice) => {
    const s = get();
    const isEn = s.language === 'en';
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (!userClub || !s.boardState) {
      return { ok: false, message: isEn ? 'Board state unavailable.' : 'Data direksi tidak tersedia.' };
    }
    const userLeague = s.leagues.find((l) => l.id === userClub.leagueId);
    const { nextBoard, budgetBonusEur } = applySeasonExpectationChoice(
      s.boardState,
      choice,
      userClub,
      userLeague
    );

    const nextClubs = s.clubs.map((c) =>
      c.id === userClub.id && budgetBonusEur > 0
        ? { ...c, budget: c.budget + budgetBonusEur }
        : c
    );
    const nextLedger: FinanceLedgerEntry[] =
      budgetBonusEur > 0
        ? [
            {
              id: `board-ambitious-${s.season}-${Date.now()}`,
              season: s.season,
              matchday: s.currentMatchday,
              category: 'PRIZE' as const,
              label: `Tambahan Anggaran Direksi (Target Ambisius: ${getBoardTargetLabel(nextBoard.activeTarget, 'id')})`,
              amountEur: budgetBonusEur,
            },
            ...s.financeLedger,
          ].slice(0, 120)
        : s.financeLedger;

    const targetNews: ClubNewsItem = {
      id: `news-board-target-${s.season}-${Date.now()}`,
      season: s.season,
      matchday: s.currentMatchday,
      category: 'CLUB',
      title:
        choice === 'AMBITIOUS'
          ? `Direksi Setujui Target Ambisius: ${getBoardTargetLabel(nextBoard.activeTarget, 'id')}`
          : `Target Resmi Direksi Musim ${s.season}: ${getBoardTargetLabel(nextBoard.activeTarget, 'id')}`,
      body:
        choice === 'AMBITIOUS'
          ? `Anda memilih ekspektasi Ambisius. Direksi mengucurkan tambahan dana transfer, namun tekanan evaluasi musim ini akan jauh lebih ketat.`
          : `Anda menyepakati target standar direksi untuk musim ${s.season}. Fokus menjaga stabilitas performa dan kas klub.`,
      isBreaking: choice === 'AMBITIOUS',
      read: false,
      relatedClubId: userClub.id,
    };

    set({
      clubs: nextClubs,
      boardState: nextBoard,
      financeLedger: nextLedger,
      newsItems: [targetNews, ...s.newsItems].slice(0, 80),
    });
    schedulePersist(() => get().persistCurrentCareer());
    return {
      ok: true,
      message: isEn
        ? `Board expectation confirmed: ${getBoardTargetLabel(nextBoard.activeTarget, 'en')}`
        : `Ekspektasi direksi dikonfirmasi: ${getBoardTargetLabel(nextBoard.activeTarget, 'id')}`,
    };
  },

  applyForClubJob: (vacancyId) => {
    const s = get();
    const isEn = s.language === 'en';
    const vacancy = (s.jobVacancies ?? []).find((v) => v.id === vacancyId);
    if (!vacancy) {
      return { ok: false, accepted: false, message: isEn ? 'Vacancy no longer available.' : 'Lowongan sudah tidak tersedia.' };
    }
    const appliedIds = s.appliedJobClubIds ?? [];
    if (appliedIds.includes(vacancy.clubId)) {
      return { ok: false, accepted: false, message: isEn ? 'You already applied to this club.' : 'Anda sudah melamar ke klub ini.' };
    }
    const result = evaluateJobApplication(vacancy, s.managerProfile);
    const nextApplied = [...appliedIds, vacancy.clubId];
    const nextOffers = result.accepted && result.offer
      ? [result.offer, ...s.jobOffers.filter((o) => o.clubId !== vacancy.clubId)]
      : s.jobOffers;
    const appNews: ClubNewsItem = {
      id: `news-job-app-${vacancy.clubId}-${Date.now()}`,
      season: s.season,
      matchday: s.currentMatchday,
      category: 'CLUB',
      title: result.accepted
        ? `TAWARAN RESMI: ${vacancy.clubName} Terima Lamaran Anda!`
        : `Lamaran ke ${vacancy.clubName} Ditolak`,
      body: isEn ? result.messageEn : result.messageId,
      isBreaking: result.accepted,
      read: false,
      relatedClubId: vacancy.clubId,
    };

    set({
      appliedJobClubIds: nextApplied,
      jobOffers: nextOffers,
      newsItems: [appNews, ...s.newsItems].slice(0, 80),
    });
    schedulePersist(() => get().persistCurrentCareer());
    return {
      ok: true,
      accepted: result.accepted,
      message: isEn ? result.messageEn : result.messageId,
    };
  },

  acceptRescueOffer: async (offerId) => {
    const s = get();
    const rescue = s.boardState?.rescueOffers.find((o) => o.id === offerId);
    if (!rescue) {
      return { ok: false, message: 'Tawaran penyelamat tidak ditemukan.' };
    }
    // Temporarily inject into jobOffers so acceptMidSeasonJobOffer handles full club switch cleanly
    set({
      jobOffers: [rescue, ...s.jobOffers.filter((o) => o.id !== rescue.id)],
    });
    return get().acceptMidSeasonJobOffer(rescue.id);
  },

  toggleForeignRegistration: (playerId) => {
    const { userClubId, clubs, players, fixtures, season, currentMatchday, registeredForeignIds } = get();
    const regClub = clubs.find((c) => c.id === userClubId);
    const regTotalMds = regClub
      ? fixtures
          .filter((f) => f.leagueId === regClub.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP'))
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38
      : 38;
    if (!isTransferWindowOpen(currentMatchday, season, regTotalMds, regClub?.leagueId)) {
      return {
        ok: false,
        message: 'Pendaftaran pemain asing hanya dapat diubah saat Bursa Transfer dibuka (1 Jul – 1 Sep & 1 Jan – 1 Feb).',
      };
    }
    const club = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!club || !player || !isForeignPlayer(player.nationality, club.leagueId)) {
      return { ok: false, message: 'Pemain asing tidak ditemukan.' };
    }

    const isRegistered = registeredForeignIds.includes(playerId);
    if (isRegistered) {
      const nextReg = registeredForeignIds.filter((id) => id !== playerId);
      // Also remove from lineup/bench if currently selected
      const nextClubs = clubs.map((c) => {
        if (c.id !== userClubId) return c;
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === playerId) delete nextLineup[k];
        }
        return {
          ...c,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== playerId),
          },
        };
      });
      set({ clubs: nextClubs, registeredForeignIds: nextReg });
      get().autoPickUserLineup();
      schedulePersist(() => get().persistCurrentCareer(), 1200);
      return { ok: true, message: `${player.name} dicabut dari daftar pemain asing.` };
    } else {
      const limit = getForeignPlayerLimit(club.leagueId);
      if (registeredForeignIds.length >= limit) {
        return {
          ok: false,
          message: `Kuota pendaftaran pemain asing penuh (${registeredForeignIds.length}/${limit}). Cabut pemain asing lain terlebih dahulu.`,
        };
      }
      set({ registeredForeignIds: [...registeredForeignIds, playerId] });
      schedulePersist(() => get().persistCurrentCareer(), 1200);
      return { ok: true, message: `${player.name} resmi didaftarkan untuk kompetisi!` };
    }
  },

  takeBankLoan: (principalEur, weeks) => {
    const { userClubId, clubs, bankLoans, season, currentMatchday, financeLedger } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (bankLoans.length >= 2) {
      return { ok: false, message: 'Maksimal 2 pinjaman bank aktif secara bersamaan.' };
    }
    const totalWithInterest = Math.round(principalEur * 1.1);
    const weeklyInstallmentEur = Math.ceil(totalWithInterest / weeks);
    const loan: BankLoan = {
      id: `loan-${Date.now()}`,
      principalEur,
      remainingEur: totalWithInterest,
      weeklyInstallmentEur,
      weeksLeft: weeks,
    };

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-loan-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'LOAN_IN',
      label: `Pinjaman Bank (${weeks} pekan, bunga 10%)`,
      amountEur: principalEur,
    };

    set({
      clubs: clubs.map((c) =>
        c.id === userClubId ? { ...c, budget: c.budget + principalEur } : c
      ),
      bankLoans: [...bankLoans, loan],
      financeLedger: [ledgerEntry, ...financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return { ok: true, message: 'Dana pinjaman bank berhasil masuk ke kas klub!' };
  },

  repayLoanEarly: (loanId) => {
    const { userClubId, clubs, bankLoans, season, currentMatchday, financeLedger } = get();
    const club = clubs.find((c) => c.id === userClubId);
    const loan = bankLoans.find((l) => l.id === loanId);
    if (!club || !loan) return { ok: false, message: 'Pinjaman tidak ditemukan.' };
    if (club.budget < loan.remainingEur) {
      return { ok: false, message: 'Kas klub belum cukup untuk melunasi sisa pinjaman.' };
    }
    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-repay-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'LOAN_REPAY',
      label: 'Pelunasan penuh pinjaman bank',
      amountEur: -loan.remainingEur,
    };
    set({
      clubs: clubs.map((c) =>
        c.id === userClubId ? { ...c, budget: c.budget - loan.remainingEur } : c
      ),
      bankLoans: bankLoans.filter((l) => l.id !== loanId),
      financeLedger: [ledgerEntry, ...financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return { ok: true, message: 'Pinjaman bank berhasil dilunasi!' };
  },
});
