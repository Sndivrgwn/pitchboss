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
  buildCountryNamePools,
  computeDynamicWageBudget,
  computeNextStadiumCapacity,
  generateSponsorOffersForSlot,
  generateYouthProspects,
  getDefaultTicketPrices,
  getFacilityUpgradeCost,
  getForeignPlayerLimit,
  getForeignQuotaRules,
  getWeeklyMerchandiseIncome,
  isForeignPlayer,
  isTransferWindowOpen,
  MAX_FACILITY_LEVEL,
  promoteProspectToPlayer,
  type BankLoan,
  type ClubNewsItem,
  type FinanceLedgerEntry,
  type SponsorContract,
  type TransferNewsItem,
} from '@/lib/engine/managementEngine';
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

export type SlicePick = Pick<GameState, 'setUserFormation' | 'setUserMentality' | 'assignPlayerToSlot' | 'setAutoPickMode' | 'autoPickUserLineup' | 'setTrainingFocus' | 'upgradeFacility' | 'promoteYouthProspect' | 'releaseYouthProspect' | 'markNewsRead' | 'markAllNewsRead' | 'setTicketPriceEur' | 'setTicketPriceForComp' | 'setWageAllocationPct' | 'setSponsorTier' | 'signSponsorContract' | 'autoFillEmptySponsors' | 'acceptMidSeasonJobOffer' | 'toggleForeignRegistration' | 'takeBankLoan' | 'repayLoanEarly'>;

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
    const { userClubId, clubs, season } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (club.facilityUpgradedSeason?.[key] === season) {
      return {
        ok: false,
        message: 'Fasilitas ini sudah di-upgrade musim ini. Maksimal 1× upgrade per tahun/musim untuk setiap fasilitas.',
      };
    }
    const currentLevel =
      key === 'commercial' ? getClubCommercialLevel(club) : club.facilities[key];
    const cost = getFacilityUpgradeCost(key, currentLevel);
    if (cost === null) {
      return { ok: false, message: `Fasilitas sudah mencapai Level maksimal (${MAX_FACILITY_LEVEL}).` };
    }
    if (club.budget < cost) return { ok: false, message: 'Anggaran klub tidak mencukupi.' };

    const updatedClubs = clubs.map((c) => {
      if (c.id !== userClubId) return c;
      const nextFacilities = { ...c.facilities, [key]: currentLevel + 1 };
      return {
        ...c,
        budget: c.budget - cost,
        stadiumCapacity:
          key === 'stadium'
            ? computeNextStadiumCapacity(c.stadiumCapacity ?? 15000, currentLevel)
            : c.stadiumCapacity,
        facilities: nextFacilities,
        facilityUpgradedSeason: {
          ...(c.facilityUpgradedSeason ?? {}),
          [key]: season,
        },
      };
    });

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-fac-${Date.now()}`,
      season: get().season,
      matchday: get().currentMatchday,
      category: 'FACILITY',
      label: `Upgrade ${key === 'stadium' ? 'Stadion' : key === 'training' ? 'Training Ground' : 'Youth Academy'} Lv.${currentLevel + 1}`,
      amountEur: -cost,
    };

    set({
      clubs: updatedClubs,
      financeLedger: [ledgerEntry, ...get().financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return { ok: true, message: `Berhasil upgrade ke Level ${currentLevel + 1}!` };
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
    const current = get().sponsorContracts;
    if (current[offer.slot]) {
      return {
        ok: false,
        message: 'Slot sponsor ini sudah terikat kontrak dan tidak dapat diubah hingga kontrak berakhir.',
      };
    }
    set({
      sponsorContracts: {
        ...current,
        [offer.slot]: { ...offer, signedSeason: get().season },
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

    for (const slot of ALL_SPONSOR_SLOTS) {
      if (nextContracts[slot]) continue;
      const offers = generateSponsorOffersForSlot(
        userClub,
        slot,
        trophyCount,
        s.season,
        seasonNumber,
        clubRankMult,
        userLeague?.name,
        tier1League?.name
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
          ? `${signedCount} slot sponsor kosong berhasil diisi otomatis (${strategy})!`
          : 'Semua slot sponsor sudah terisi.',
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
    const nextManager = {
      ...s.managerProfile,
      clubsManaged: s.managerProfile.clubsManaged.includes(targetClub.name)
        ? s.managerProfile.clubsManaged
        : [...s.managerProfile.clubsManaged, targetClub.name],
    };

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
