import type { StateCreator } from 'zustand';

import {
  applyPlayerReleasePromise,
  handleRejectedBigClubOffer,
} from '@/lib/engine/globalProgressionEngine';

import {
  countForeignPlayers,
  evaluateAutoTransferListIds,
  evaluateBiddingWarResolution,
  evaluateClubTransferBid,
  evaluateIncomingOfferCounter,
  evaluateLoanInOffer,
  evaluatePlayerContractOffer,
  evaluateSparkBiddingWar,
  EXTERNAL_CLUB_ID,
  generateDeadlineDayHourBatch,
  getExpectedRenewalWage,
  getForeignPlayerLimit,
  getForeignQuotaRules,
  getFreeAgentSigningBonusEur,
  getLoanFeeEur,
  hasReachedSeasonClubLimit,
  isForeignPlayer,
  isTransferWindowOpen,
  maybeTriggerBuyBiddingWar,
  MIN_SQUAD_SIZE,
  pickLoanDestinationClub,
  recordMidSeasonClubStint,
  type ClubNewsItem,
  type FinanceLedgerEntry,
  type IncomingTransferOffer,
  type PendingTransfer,
  type PlayerClubHistoryEntry,
  type ScoutAssignment,
  type TransferNegotiationResult,
  type TransferNewsItem,
} from '@/lib/engine/managementEngine';

import type { GameState } from '../types';
import {
  incrementSeasonLabel,
  schedulePersist,
  clonePlayerFast,
  cloneClubFast,
} from '../storeHelpers';

export type SlicePick = Pick<GameState, 'attemptTransfer' | 'sellUserPlayer' | 'loanInPlayer' | 'loanOutPlayer' | 'recallLoanedPlayer' | 'exerciseLoanBuyOption' | 'toggleTransferList' | 'renewPlayerContract' | 'acceptIncomingOffer' | 'rejectIncomingOffer' | 'setPlayerReleasePromise' | 'counterIncomingOffer' | 'sparkOfferBiddingWar' | 'resolveActiveBiddingWar' | 'cancelActiveBiddingWar' | 'injectDeadlineDayOffers' | 'advanceDeadlineDayHour' | 'claimDeadlineDayBargain' | 'markDeadlineDayCompleted' | 'hireScout' | 'fireScout' | 'assignScoutToPlayer' | 'assignScoutToSearch' | 'setAutoTransferListConfig' | 'applyAutoTransferListNow' | 'setAutoRenewConfig' | 'runAutoRenewExpiringContracts'>;

export const createTransferScoutSlice: StateCreator<GameState, [], [], SlicePick> = (set, get) => ({
  attemptTransfer: (playerId, offerFeeEur, offerWageEur, years = 3, squadRole = 'FIRST_TEAM', releaseClauseEur, bypassBiddingWar = false, agreedClubFee = false) => {
    const {
      userClubId,
      clubs,
      players,
      currentMatchday,
      season,
      transferNews,
      newsItems,
      pendingTransfers,
    } = get();
    const buyer = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId);
    if (!buyer || !player) return { accepted: false, reason: 'Data pemain tidak ditemukan.' };
    if (player.clubId === buyer.id) return { accepted: false, reason: 'Pemain sudah di klub Anda.' };
    if (player.loanInfo) {
      return {
        accepted: false,
        reason: `${player.name} sedang menjalani masa pinjaman di ${player.loanInfo.toClubName} dan tidak bisa dibeli langsung saat ini.`,
      };
    }
    if (pendingTransfers.some((pt) => pt.playerId === player.id)) {
      return {
        accepted: false,
        reason: `${player.name} sudah terikat pra-kontrak transfer dan sedang menunggu bursa dibuka.`,
      };
    }

    const userLeagueTotalMds =
      get().fixtures
        .filter((f) => f.leagueId === buyer.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP'))
        .reduce((m, f) => Math.max(m, f.matchday), 0) || 38;
    const isFreeAgent = player.clubId === null;
    const windowOpen = isTransferWindowOpen(currentMatchday, season, userLeagueTotalMds, buyer.leagueId);
    // FIFA RSTP Art. 5.3: max 2 clubs per season for immediate transfers (pre-agreements for next season are allowed!)
    const isNextSeasonPreAgreement = !isFreeAgent && !windowOpen && currentMatchday >= 17;
    if (
      !isNextSeasonPreAgreement &&
      hasReachedSeasonClubLimit(player.id, player.clubId, season, get().playerHistory)
    ) {
      return {
        accepted: false,
        reason: `${player.name} sudah membela 2 klub di musim ${season} (batas maksimal FIFA: 2 klub per musim). Rekrut kembali di musim depan.`,
      };
    }
    const seller = player.clubId ? clubs.find((c) => c.id === player.clubId) : undefined;
    if (!isFreeAgent && !agreedClubFee) {
      const clubCheck = evaluateClubTransferBid(player, seller, buyer, offerFeeEur);
      if (!clubCheck.accepted) return clubCheck;
    } else if (!isFreeAgent && agreedClubFee && offerFeeEur > buyer.budget) {
      return {
        accepted: false,
        reason: 'Anggaran kas klub tidak mencukupi untuk biaya transfer ini.',
      };
    }
    const playerCheck = evaluatePlayerContractOffer(
      player,
      buyer,
      offerWageEur,
      years,
      squadRole,
      false,
      releaseClauseEur
    );
    if (!playerCheck.accepted) return playerCheck;

    // Point 3: Rival AI Hijack / Bidding War on hot targets (unless already resolved via BiddingWarModal)
    if (!bypassBiddingWar) {
      const war = maybeTriggerBuyBiddingWar({
        player,
        buyerClub: buyer,
        sellerClub: seller,
        allClubs: clubs,
        offerFeeEur: isFreeAgent ? 0 : offerFeeEur,
        offerWageEur,
        years,
        squadRole,
        releaseClauseEur,
      });
      if (war) {
        set({ activeBiddingWar: war });
        return {
          accepted: false,
          reason: `PERANG TAWARAN! ${war.rivalClubName} ikut membajak ${player.name}. Selesaikan negosiasi di layar Perang Tawaran!`,
        };
      }
    }

    const signingCostEur = isFreeAgent ? getFreeAgentSigningBonusEur(player) : offerFeeEur;

    // PRE-AGREEMENT TRANSFER: buying a contracted player outside the open window -> stays at seller until next window!
    if (!isFreeAgent && !windowOpen && seller) {
      const effectiveSeason = currentMatchday < 17 ? season : incrementSeasonLabel(season);
      const effectiveMatchday = currentMatchday < 17 ? 17 : 1;
      const arrivalLabel =
        effectiveSeason === season
          ? `Pekan ${effectiveMatchday}`
          : `awal musim ${effectiveSeason}`;

      const pt: PendingTransfer = {
        id: `pt-${Date.now()}-${player.id}`,
        playerId: player.id,
        playerName: player.name,
        position: player.position,
        fromClubId: seller.id,
        fromClubName: seller.name,
        toClubId: buyer.id,
        toClubName: buyer.name,
        feeEur: offerFeeEur,
        wageEur: offerWageEur,
        contractYears: years,
        effectiveSeason,
        effectiveMatchday,
      };

      const updatedClubs = clubs.map((c) => {
        if (c.id === buyer.id) return { ...c, budget: c.budget - offerFeeEur };
        if (c.id === seller.id) return { ...c, budget: c.budget + offerFeeEur };
        return c;
      });

      const preNews: ClubNewsItem = {
        id: `news-pre-${Date.now()}-${player.id}`,
        season,
        matchday: currentMatchday,
        category: 'TRANSFER',
        title: `PRA-KONTRAK: ${player.name} Akan Gabung ${buyer.name}`,
        body: `${buyer.name} mencapai kesepakatan dengan ${seller.name} untuk ${player.name} (${player.position}, OVR ${player.overall}). Ia akan tetap membela ${seller.name} hingga bursa transfer dibuka (${arrivalLabel}).`,
        isBreaking: player.overall >= 72 || offerFeeEur >= 400_000,
        read: true,
        relatedPlayerId: player.id,
        relatedClubId: buyer.id,
      };

      const preLedger = [
        {
          id: `fin-prebuy-${Date.now()}`,
          season,
          matchday: currentMatchday,
          category: 'TRANSFER_OUT' as const,
          label: `Pra-kontrak transfer: ${player.name} (gabung ${arrivalLabel})`,
          amountEur: -offerFeeEur,
        },
        ...get().financeLedger,
      ].slice(0, 120);

      set({
        clubs: updatedClubs,
        pendingTransfers: [pt, ...pendingTransfers],
        newsItems: [preNews, ...newsItems].slice(0, 80),
        financeLedger: preLedger,
      });
      schedulePersist(() => get().persistCurrentCareer(), 1200);
      return {
        accepted: true,
        reason: `Pra-kontrak disepakati! ${player.name} tetap bermain di ${seller.name} dan resmi bergabung ke ${buyer.name} pada ${arrivalLabel}.`,
      };
    }

    const result: TransferNegotiationResult = {
      accepted: true,
      reason: isFreeAgent
        ? `${player.name} resmi bergabung sebagai Free Agent selama ${years} tahun!`
        : `Kesepakatan tercapai! ${player.name} resmi pindah dari ${seller?.name ?? 'klub asal'} ke ${buyer.name}.`,
    };

    // Auto-register newly signed foreign player ONLY if registration slot is still available & window is open
    const nextRegForeign = [...get().registeredForeignIds];
    if (
      isForeignPlayer(player.nationality, buyer.leagueId) &&
      windowOpen &&
      nextRegForeign.length < getForeignPlayerLimit(buyer.leagueId) &&
      !nextRegForeign.includes(player.id)
    ) {
      nextRegForeign.push(player.id);
    }

    const updatedClubs = clubs.map((c) => {
      if (c.id === buyer.id) {
        return { ...c, budget: c.budget - signingCostEur };
      }
      if (seller && c.id === seller.id) {
        // Remove sold player from seller lineup/bench
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === player.id) delete nextLineup[k];
        }
        return {
          ...c,
          budget: c.budget + offerFeeEur,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== player.id),
          },
        };
      }
      return c;
    });

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...get().playerHistory };
    const updatedPlayers = players.map((p) => {
      if (p.id !== player.id) return p;
      const cloned = clonePlayerFast(p);
      if (seller) {
        recordMidSeasonClubStint(cloned, seller.name, season, currentMatchday, nextPlayerHistory);
      }
      return {
        ...cloned,
        clubId: buyer.id,
        loanInfo: undefined,
        wage: offerWageEur,
        contractYears: years,
        releaseClauseEur: releaseClauseEur && releaseClauseEur > 0 ? releaseClauseEur : undefined,
        morale: Math.min(100, cloned.morale + 8),
      };
    });

    const newsItem: TransferNewsItem = {
      id: `tr-user-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      playerName: player.name,
      position: player.position,
      fromClubName: seller ? seller.name : 'Free Agent',
      toClubName: buyer.name,
      feeEur: isFreeAgent ? 0 : offerFeeEur,
      type: isFreeAgent ? 'FREE_AGENT' : 'TRANSFER',
    };

    const clubNews: ClubNewsItem = {
      id: `news-tr-in-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER',
      title: `RESMI: ${player.name} Bergabung ke ${buyer.name}`,
      body: isFreeAgent
        ? `${buyer.name} resmi mengamankan jasa ${player.name} (${player.position}, OVR ${player.overall}) secara bebas transfer dengan kontrak ${years} tahun.`
        : `${buyer.name} resmi mendatangkan ${player.name} (${player.position}, OVR ${player.overall}) dari ${seller?.name ?? 'klub asal'} dengan kontrak ${years} tahun.`,
      isBreaking: player.overall >= 72 || offerFeeEur >= 400_000,
      read: true,
      relatedPlayerId: player.id,
      relatedClubId: buyer.id,
    };

    const newLedger =
      signingCostEur > 0
        ? [
            {
              id: `fin-buy-${Date.now()}`,
              season,
              matchday: currentMatchday,
              category: 'TRANSFER_OUT' as const,
              label: isFreeAgent
                ? `Biaya Tanda Tangan Free Agent: ${player.name}`
                : `Transfer masuk: ${player.name}`,
              amountEur: -signingCostEur,
            },
            ...get().financeLedger,
          ].slice(0, 120)
        : get().financeLedger;

    set({
      clubs: updatedClubs,
      players: updatedPlayers,
      playerHistory: nextPlayerHistory,
      registeredForeignIds: nextRegForeign,
      recentlySignedPlayers: {
        ...get().recentlySignedPlayers,
        [player.id]: { season, matchday: currentMatchday },
      },
      transferNews: [newsItem, ...transferNews].slice(0, 60),
      newsItems: [clubNews, ...newsItems].slice(0, 80),
      financeLedger: newLedger,
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return result;
  },

  sellUserPlayer: (playerId) => {
    const {
      userClubId,
      clubs,
      players,
      currentMatchday,
      season,
      transferNews,
      recentlySignedPlayers,
      transferListedIds,
    } = get();
    const club = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!club || !player) return { ok: false, message: 'Pemain tidak ditemukan.' };
    if (player.loanInfo) {
      return { ok: false, message: 'Pemain pinjaman tidak bisa dijual. Kembalikan atau tunggu masa pinjaman berakhir.' };
    }

    // Anti-Flip Cooldown: newly signed player cannot be sold in the same transfer window (< 12 matchdays)
    const signedInfo = recentlySignedPlayers[player.id];
    if (signedInfo && signedInfo.season === season && currentMatchday - signedInfo.matchday < 12) {
      return {
        ok: false,
        message: `${player.name} baru saja direkrut (Pekan ${signedInfo.matchday}). Baru bisa dijual pada bursa transfer berikutnya.`,
      };
    }

    const clubSquad = players.filter((p) => p.clubId === userClubId);
    if (clubSquad.length <= 20) {
      return { ok: false, message: `Skuad terlalu tipis (minimal 20 pemain untuk melepas; butuh ${MIN_SQUAD_SIZE} pemain untuk bertanding).` };
    }

    // Quick Sell gives 55% of Market Value (use Daftar Jual for 85-120% MV via incoming offers!)
    const feeEur = Math.max(10_000, Math.round((player.marketValue * 0.55) / 5000) * 5000);
    // Find an AI club that can afford this player, otherwise sold permanently abroad (NEVER back to Free Agent!)
    const aiBuyer = clubs.find(
      (c) => c.id !== userClubId && c.budget >= feeEur * 1.4
    );

    const updatedClubs = clubs.map((c) => {
      if (c.id === userClubId) {
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === player.id) delete nextLineup[k];
        }
        return {
          ...c,
          budget: c.budget + feeEur,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== player.id),
          },
        };
      }
      if (aiBuyer && c.id === aiBuyer.id) {
        return { ...c, budget: c.budget - feeEur };
      }
      return c;
    });

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...get().playerHistory };
    const updatedPlayers = players.map((p) => {
      if (p.id !== player.id) return p;
      const cloned = clonePlayerFast(p);
      recordMidSeasonClubStint(cloned, club.name, season, currentMatchday, nextPlayerHistory);
      return {
        ...cloned,
        clubId: aiBuyer ? aiBuyer.id : EXTERNAL_CLUB_ID,
        loanInfo: undefined,
        contractYears: aiBuyer ? 2 : 3,
      };
    });

    const newsItem: TransferNewsItem = {
      id: `tr-sell-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      playerName: player.name,
      position: player.position,
      fromClubName: club.name,
      toClubName: aiBuyer ? aiBuyer.name : 'Klub Luar Negeri',
      feeEur,
      type: 'TRANSFER',
    };

    const sellLedger: FinanceLedgerEntry = {
      id: `fin-sell-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER_IN',
      label: `Jual cepat: ${player.name}`,
      amountEur: feeEur,
    };

    set({
      clubs: updatedClubs,
      players: updatedPlayers,
      playerHistory: nextPlayerHistory,
      recentlySignedPlayers: {
        ...recentlySignedPlayers,
        [player.id]: { season, matchday: currentMatchday },
      },
      registeredForeignIds: get().registeredForeignIds.filter((id) => id !== player.id),
      transferListedIds: transferListedIds.filter((id) => id !== player.id),
      transferNews: [newsItem, ...transferNews].slice(0, 60),
      financeLedger: [sellLedger, ...get().financeLedger].slice(0, 120),
    });
    // Ensure user still has 11 starters if a starter was sold
    get().autoPickUserLineup();
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      feeEur,
      message: `${player.name} terjual cepat (55% MV) ke ${aiBuyer ? aiBuyer.name : 'Klub Luar Negeri'}!`,
    };
  },

  loanInPlayer: (playerId, wageSharePct = 60, optionToBuyEur, offeredFeeEur) => {
    const s = get();
    if (!s.userClubId) return { ok: false, message: 'Tidak ada klub aktif.' };
    const buyerForWin = s.clubs.find((c) => c.id === s.userClubId);
    const loanTotalMds = buyerForWin
      ? s.fixtures
          .filter(
            (f) => f.leagueId === buyerForWin.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
          )
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38
      : 38;
    if (!isTransferWindowOpen(s.currentMatchday, s.season, loanTotalMds, buyerForWin?.leagueId)) {
      return { ok: false, message: 'Bursa transfer sedang ditutup. Pinjaman hanya bisa dilakukan saat bursa dibuka.' };
    }
    const buyer = s.clubs.find((c) => c.id === s.userClubId);
    const player = s.players.find((p) => p.id === playerId);
    if (!buyer || !player) return { ok: false, message: 'Pemain tidak ditemukan.' };
    if (player.clubId === buyer.id) return { ok: false, message: 'Pemain sudah di klub Anda.' };
    if (hasReachedSeasonClubLimit(player.id, player.clubId, s.season, s.playerHistory)) {
      return {
        ok: false,
        message: `${player.name} sudah membela 2 klub di musim ${s.season} (batas maksimal FIFA: 2 klub per musim).`,
      };
    }

    const seller = player.clubId ? s.clubs.find((c) => c.id === player.clubId) : undefined;
    const sellerSquad = seller ? s.players.filter((p) => p.clubId === seller.id) : [];

    // Check foreign quota
    const rules = getForeignQuotaRules(buyer.leagueId);
    if (
      isForeignPlayer(player.nationality, buyer.leagueId) &&
      countForeignPlayers(s.players, buyer.id, buyer.leagueId) >= rules.maxRegistered
    ) {
      return {
        ok: false,
        message: `Kuota pemain asing penuh (${rules.maxRegistered}/${rules.maxRegistered}).`,
      };
    }

    const evalRes = evaluateLoanInOffer(
      player,
      buyer,
      seller,
      sellerSquad,
      wageSharePct,
      offeredFeeEur
    );
    if (!evalRes.accepted || !seller) {
      return {
        ok: false,
        message: evalRes.reason,
        counterFeeEur: evalRes.counterFeeEur,
      };
    }

    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const bClub = clubs.find((c) => c.id === buyer.id)!;
    const sClub = clubs.find((c) => c.id === seller.id)!;
    const pl = players.find((p) => p.id === player.id)!;

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    recordMidSeasonClubStint(pl, sClub.name, s.season, s.currentMatchday, nextPlayerHistory);

    bClub.budget -= evalRes.feeEur;
    sClub.budget += evalRes.feeEur;
    pl.clubId = bClub.id;
    pl.loanInfo = {
      fromClubId: sClub.id,
      fromClubName: sClub.name,
      toClubId: bClub.id,
      toClubName: bClub.name,
      endSeason: s.season,
      wageSharePct,
      optionToBuyEur,
    };

    const nextReg = isForeignPlayer(pl.nationality, bClub.leagueId)
      ? [...new Set([...s.registeredForeignIds, pl.id])]
      : s.registeredForeignIds;

    set({
      clubs,
      players,
      playerHistory: nextPlayerHistory,
      registeredForeignIds: nextReg,
      recentlySignedPlayers: {
        ...s.recentlySignedPlayers,
        [pl.id]: { season: s.season, matchday: s.currentMatchday },
      },
      financeLedger: [
        {
          id: `led-loan-in-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER_OUT',
          label: `Biaya pinjam ${pl.name} dari ${sClub.name}`,
          amountEur: -evalRes.feeEur,
        },
        ...s.financeLedger,
      ],
      transferNews: [
        {
          id: `tr-loan-in-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          playerName: pl.name,
          position: pl.position,
          fromClubName: sClub.name,
          toClubName: bClub.name,
          feeEur: evalRes.feeEur,
          type: 'LOAN',
        },
        ...s.transferNews,
      ],
      newsItems: [
        {
          id: `news-loan-in-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER',
          title: `PINJAMAN: ${pl.name} Bergabung hingga Akhir Musim`,
          body: `${pl.name} resmi dipinjam dari ${sClub.name} (beban gaji ${wageSharePct}%). Pemain akan otomatis kembali di akhir musim ${s.season}.`,
          isBreaking: true,
          read: false,
          relatedPlayerId: pl.id,
          relatedClubId: sClub.id,
        },
        ...s.newsItems,
      ],
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return { ok: true, feeEur: evalRes.feeEur, message: evalRes.reason };
  },

  loanOutPlayer: (playerId, targetClubId) => {
    const s = get();
    if (!s.userClubId) return { ok: false, message: 'Tidak ada klub aktif.' };
    const userClubForWin = s.clubs.find((c) => c.id === s.userClubId);
    const listTotalMds = userClubForWin
      ? s.fixtures
          .filter(
            (f) => f.leagueId === userClubForWin.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
          )
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38
      : 38;
    if (!isTransferWindowOpen(s.currentMatchday, s.season, listTotalMds, userClubForWin?.leagueId)) {
      return { ok: false, message: 'Bursa transfer sedang ditutup.' };
    }
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    const userSquad = s.players.filter((p) => p.clubId === s.userClubId);
    const player = userSquad.find((p) => p.id === playerId);
    if (!userClub || !player) return { ok: false, message: 'Pemain tidak ditemukan.' };
    if (player.loanInfo) {
      return { ok: false, message: 'Pemain sedang dipinjam / berasal dari pinjaman klub lain.' };
    }
    if (userSquad.length <= MIN_SQUAD_SIZE) {
      return {
        ok: false,
        message: `Skuad minimal ${MIN_SQUAD_SIZE} pemain. Tidak bisa meminjamkan pemain lagi.`,
      };
    }

    const destClub = targetClubId
      ? s.clubs.find((c) => c.id === targetClubId && c.id !== userClub.id)
      : pickLoanDestinationClub(player, userClub, s.clubs);
    if (!destClub) {
      return { ok: false, message: 'Belum ada klub peminat yang cocok untuk peminjaman saat ini.' };
    }

    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const uClub = clubs.find((c) => c.id === userClub.id)!;
    const dClub = clubs.find((c) => c.id === destClub.id)!;
    const pl = players.find((p) => p.id === player.id)!;

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    recordMidSeasonClubStint(pl, uClub.name, s.season, s.currentMatchday, nextPlayerHistory);

    const feeEur = Math.round(getLoanFeeEur(pl) * 0.7 / 5_000) * 5_000;
    uClub.budget += feeEur;
    dClub.budget -= Math.min(feeEur, Math.max(0, dClub.budget));
    pl.clubId = dClub.id;
    pl.loanInfo = {
      fromClubId: uClub.id,
      fromClubName: uClub.name,
      toClubId: dClub.id,
      toClubName: dClub.name,
      endSeason: s.season,
      wageSharePct: 70,
    };

    // Clean from user lineup/bench
    uClub.tactics.lineup = Object.fromEntries(
      Object.entries(uClub.tactics.lineup).filter(([, pid]) => pid !== pl.id)
    );
    uClub.tactics.bench = uClub.tactics.bench.filter((pid) => pid !== pl.id);

    set({
      clubs,
      players,
      playerHistory: nextPlayerHistory,
      registeredForeignIds: s.registeredForeignIds.filter((id) => id !== pl.id),
      financeLedger: [
        {
          id: `led-loan-out-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER_IN',
          label: `Biaya peminjaman ${pl.name} ke ${dClub.name}`,
          amountEur: feeEur,
        },
        ...s.financeLedger,
      ],
      transferNews: [
        {
          id: `tr-loan-out-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          playerName: pl.name,
          position: pl.position,
          fromClubName: uClub.name,
          toClubName: dClub.name,
          feeEur,
          type: 'LOAN',
        },
        ...s.transferNews,
      ],
    });
    get().autoPickUserLineup();
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `${pl.name} resmi dipinjamkan ke ${dClub.name} hingga akhir musim ${s.season}!`,
    };
  },

  recallLoanedPlayer: (playerId) => {
    const s = get();
    const plRef = s.players.find((p) => p.id === playerId);
    if (!plRef || !plRef.loanInfo) {
      return { ok: false, message: 'Pemain tidak sedang dalam masa pinjaman.' };
    }
    if (plRef.loanInfo.fromClubId !== s.userClubId) {
      return { ok: false, message: 'Hanya klub pemilik yang dapat menarik kembali pemain pinjaman.' };
    }
    const players = s.players.map(clonePlayerFast);
    const pl = players.find((p) => p.id === playerId)!;
    const fromClubName = pl.loanInfo!.toClubName;
    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    recordMidSeasonClubStint(pl, fromClubName, s.season, s.currentMatchday, nextPlayerHistory);
    pl.clubId = s.userClubId;
    pl.loanInfo = undefined;
    set({ players, playerHistory: nextPlayerHistory });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return { ok: true, message: `${pl.name} ditarik kembali dari masa pinjaman di ${fromClubName}.` };
  },

  exerciseLoanBuyOption: (playerId) => {
    const s = get();
    if (!s.userClubId) return { ok: false, message: 'Tidak ada klub aktif.' };
    const plRef = s.players.find((p) => p.id === playerId && p.clubId === s.userClubId);
    const buyFee = plRef?.loanInfo?.optionToBuyEur;
    if (!plRef || !plRef.loanInfo || !buyFee) {
      return { ok: false, message: 'Pemain ini tidak memiliki klausul opsi beli permanen.' };
    }
    const buyer = s.clubs.find((c) => c.id === s.userClubId);
    if (!buyer || buyer.budget < buyFee) {
      return { ok: false, message: 'Anggaran kas klub tidak mencukupi untuk menebus klausul opsi beli.' };
    }
    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const bClub = clubs.find((c) => c.id === s.userClubId)!;
    const sClub = clubs.find((c) => c.id === plRef.loanInfo!.fromClubId);
    const pl = players.find((p) => p.id === playerId)!;
    const parentName = pl.loanInfo!.fromClubName;

    bClub.budget -= buyFee;
    if (sClub) sClub.budget += buyFee;
    pl.loanInfo = undefined;
    pl.contractYears = 3;

    set({
      clubs,
      players,
      financeLedger: [
        {
          id: `led-loan-buyout-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER_OUT',
          label: `Tebus opsi beli permanen ${pl.name} dari ${parentName}`,
          amountEur: -buyFee,
        },
        ...s.financeLedger,
      ],
      transferNews: [
        {
          id: `tr-loan-buyout-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          playerName: pl.name,
          position: pl.position,
          fromClubName: parentName,
          toClubName: bClub.name,
          feeEur: buyFee,
          type: 'TRANSFER',
        },
        ...s.transferNews,
      ],
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `Klausul opsi beli ditebus! ${pl.name} resmi dipermanenkan dari ${parentName} (kontrak 3 tahun).`,
    };
  },

  toggleTransferList: (playerId) => {
    const { userClubId, players, transferListedIds, recentlySignedPlayers, season, currentMatchday } =
      get();
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!player) return { ok: false, message: 'Pemain tidak ditemukan.' };

    const isListed = transferListedIds.includes(playerId);
    if (isListed) {
      set({ transferListedIds: transferListedIds.filter((id) => id !== playerId) });
      schedulePersist(() => get().persistCurrentCareer());
      return { ok: true, message: `${player.name} dicabut dari Daftar Jual.` };
    }

    const signedInfo = recentlySignedPlayers[player.id];
    if (signedInfo && signedInfo.season === season && currentMatchday - signedInfo.matchday < 12) {
      return {
        ok: false,
        message: `${player.name} baru direkrut (Pekan ${signedInfo.matchday}). Baru bisa masuk Daftar Jual pada bursa berikutnya.`,
      };
    }

    set({ transferListedIds: [...transferListedIds, playerId] });
    schedulePersist(() => get().persistCurrentCareer());
    return {
      ok: true,
      message: `${player.name} dimasukkan ke Daftar Jual! Tawaran dari klub lain akan masuk ke Berita & Info saat bursa dibuka.`,
    };
  },

  renewPlayerContract: (playerId, years, offeredWageEur, squadRole = 'FIRST_TEAM', releaseClauseEur) => {
    const { userClubId, clubs, players, season, currentMatchday, newsItems } = get();
    const club = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!player || !club) return { accepted: false, reason: 'Pemain tidak ditemukan.' };

    const res = evaluatePlayerContractOffer(player, club, offeredWageEur, years, squadRole, true, releaseClauseEur);
    if (!res.accepted) return res;

    const clubNews: ClubNewsItem = {
      id: `news-renew-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      category: 'CLUB',
      title: `Kontrak Baru: ${player.name} Bertahan ${years} Tahun`,
      body: `${player.name} (${player.position}, OVR ${player.overall}) resmi menandatangani perpanjangan kontrak bersama ${club.name} selama ${years} tahun.`,
      read: true,
      relatedPlayerId: player.id,
      relatedClubId: club.id,
    };

    set({
      players: players.map((p) =>
        p.id === player.id
          ? {
              ...p,
              contractYears: years,
              wage: offeredWageEur,
              releaseClauseEur: releaseClauseEur && releaseClauseEur > 0 ? releaseClauseEur : p.releaseClauseEur,
              morale: Math.min(100, p.morale + 6),
            }
          : p
      ),
      newsItems: [clubNews, ...newsItems].slice(0, 80),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return res;
  },

  acceptIncomingOffer: (offerId) => {
    const {
      userClubId,
      clubs,
      players,
      incomingOffers,
      season,
      currentMatchday,
      transferNews,
      newsItems,
      financeLedger,
      registeredForeignIds,
    } = get();
    const offer = incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
    if (!offer || !userClubId) {
      return { ok: false, message: 'Tawaran sudah tidak berlaku.' };
    }
    const userClub = clubs.find((c) => c.id === userClubId);
    const buyerClub = clubs.find((c) => c.id === offer.fromClubId);
    const player = players.find((p) => p.id === offer.playerId && p.clubId === userClubId);
    if (!userClub || !player) {
      return { ok: false, message: 'Pemain sudah tidak berada di skuad Anda.' };
    }
    const clubSquad = players.filter((p) => p.clubId === userClubId);
    if (clubSquad.length <= 20) {
      return { ok: false, message: `Skuad terlalu tipis (minimal 20 pemain untuk melepas; butuh ${MIN_SQUAD_SIZE} pemain untuk bertanding).` };
    }

    const isLoanOffer = offer.offerType === 'LOAN';
    if (isLoanOffer && clubSquad.length <= MIN_SQUAD_SIZE) {
      return {
        ok: false,
        message: `Skuad harus lebih dari ${MIN_SQUAD_SIZE} pemain untuk meminjamkan pemain ke klub lain.`,
      };
    }

    const feeEur = offer.offerFeeEur;
    const updatedClubs = clubs.map((c) => {
      if (c.id === userClubId) {
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === player.id) delete nextLineup[k];
        }
        return {
          ...c,
          budget: c.budget + feeEur,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== player.id),
          },
        };
      }
      if (buyerClub && c.id === buyerClub.id) {
        return { ...c, budget: Math.max(0, c.budget - feeEur) };
      }
      return c;
    });

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...get().playerHistory };
    const updatedPlayers = players.map((p) => {
      if (p.id !== player.id) return p;
      const cloned = clonePlayerFast(p);
      recordMidSeasonClubStint(cloned, userClub.name, season, currentMatchday, nextPlayerHistory);
      return isLoanOffer && buyerClub
        ? {
            ...cloned,
            clubId: buyerClub.id,
            loanInfo: {
              fromClubId: userClub.id,
              fromClubName: userClub.name,
              toClubId: buyerClub.id,
              toClubName: buyerClub.name,
              endSeason: season,
              wageSharePct: offer.wageSharePct ?? 70,
            },
          }
        : {
            ...cloned,
            clubId: buyerClub ? buyerClub.id : EXTERNAL_CLUB_ID,
            loanInfo: undefined,
            contractYears: 3,
            releaseClauseEur: undefined,
            sellOnClause:
              offer.sellOnPct && offer.sellOnPct > 0
                ? {
                    beneficiaryClubId: userClub.id,
                    beneficiaryClubName: userClub.name,
                    percentage: offer.sellOnPct,
                  }
                : undefined,
          };
    });

    const updatedOffers = incomingOffers.map((o) =>
      o.id === offerId
        ? { ...o, status: 'ACCEPTED' as const }
        : o.playerId === player.id && o.status === 'PENDING'
        ? { ...o, status: 'EXPIRED' as const }
        : o
    );

    const trNews: TransferNewsItem = {
      id: `tr-in-acc-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      playerName: player.name,
      position: player.position,
      fromClubName: userClub.name,
      toClubName: offer.fromClubName,
      feeEur,
      type: isLoanOffer ? 'LOAN' : 'TRANSFER',
    };

    const clubNews: ClubNewsItem = {
      id: `news-in-acc-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER',
      title: isLoanOffer
        ? `PINJAMAN: ${player.name} Dipinjamkan ke ${offer.fromClubName}`
        : `RESMI: ${player.name} Dilepas ke ${offer.fromClubName}`,
      body: isLoanOffer
        ? `${userClub.name} menyetujui peminjaman ${player.name} ke ${offer.fromClubName} hingga akhir musim ${season} (tanggungan gaji ${offer.wageSharePct ?? 70}%).`
        : `${userClub.name} menerima tawaran dari ${offer.fromClubName} untuk ${player.name} (${player.position}, OVR ${player.overall}). Dana transfer telah masuk ke kas klub.`,
      isBreaking: !isLoanOffer && feeEur >= 300_000,
      read: true,
      relatedPlayerId: player.id,
      relatedClubId: offer.fromClubId,
    };

    const ledger: FinanceLedgerEntry = {
      id: `fin-sell-offer-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER_IN',
      label: `Penjualan ${player.name} ke ${offer.fromClubName}`,
      amountEur: feeEur,
    };

    set({
      clubs: updatedClubs,
      players: updatedPlayers,
      playerHistory: nextPlayerHistory,
      recentlySignedPlayers: {
        ...get().recentlySignedPlayers,
        [player.id]: { season, matchday: currentMatchday },
      },
      incomingOffers: updatedOffers,
      registeredForeignIds: registeredForeignIds.filter((id) => id !== player.id),
      transferListedIds: get().transferListedIds.filter((id) => id !== player.id),
      transferNews: [trNews, ...transferNews].slice(0, 60),
      newsItems: [clubNews, ...newsItems].slice(0, 80),
      financeLedger: [ledger, ...financeLedger].slice(0, 120),
    });
    get().autoPickUserLineup();
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return { ok: true, message: `${player.name} resmi dijual ke ${offer.fromClubName}!` };
  },

  rejectIncomingOffer: (offerId) => {
    const state = get();
    const offer = state.incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
    const nextOffers = state.incomingOffers.map((o) =>
      o.id === offerId ? { ...o, status: 'REJECTED' as const } : o
    );

    if (!offer || !state.userClubId) {
      set({ incomingOffers: nextOffers });
      schedulePersist(() => get().persistCurrentCareer(), 1200);
      return;
    }

    const userClub = state.clubs.find((c) => c.id === state.userClubId);
    const bidderClub = state.clubs.find((c) => c.id === offer.fromClubId);
    const player = state.players.find((p) => p.id === offer.playerId);

    if (userClub && bidderClub && player) {
      const drama = handleRejectedBigClubOffer(
        player,
        userClub,
        bidderClub,
        offer.offerFeeEur,
        state.season
      );
      if (drama.triggered) {
        const nextPlayers = state.players.map((p) =>
          p.id === player.id
            ? {
                ...p,
                ambition: drama.ambition,
                morale: Math.max(10, Math.min(100, p.morale + drama.moraleDelta)),
                form: Math.max(25, Math.min(100, p.form + drama.formDelta)),
              }
            : p
        );
        const dramaNews =
          drama.headline && drama.body
            ? [
                {
                  id: `news-ambition-${player.id}-${Date.now()}`,
                  season: state.season,
                  matchday: state.currentMatchday,
                  category: 'TRANSFER' as const,
                  title: drama.headline,
                  body: drama.body,
                  isBreaking: drama.escalatedToStrike,
                  read: false,
                  relatedPlayerId: player.id,
                },
                ...state.newsItems,
              ].slice(0, 60)
            : state.newsItems;
        set({
          incomingOffers: nextOffers,
          players: nextPlayers,
          newsItems: dramaNews,
        });
        schedulePersist(() => get().persistCurrentCareer(), 1200);
        return;
      }
    }

    set({ incomingOffers: nextOffers });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
  },

  setPlayerReleasePromise: (playerId, options) => {
    const state = get();
    const nextPlayers = state.players.map((p) => {
      if (p.id !== playerId) return p;
      const cloned = { ...p, ambition: p.ambition ? { ...p.ambition } : undefined };
      applyPlayerReleasePromise(cloned, options);
      return cloned;
    });
    set({ players: nextPlayers });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
  },

  counterIncomingOffer: (offerId, counterFeeEur, sellOnPct = 0) => {
    const offer = get().incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
    if (!offer) {
      return { outcome: 'REJECTED', message: 'Tawaran sudah tidak berlaku.' };
    }
    const evalRes = evaluateIncomingOfferCounter(offer, counterFeeEur, sellOnPct);
    if (evalRes.outcome === 'ACCEPTED' && evalRes.revisedFeeEur !== undefined) {
      set({
        incomingOffers: get().incomingOffers.map((o) =>
          o.id === offerId
            ? { ...o, offerFeeEur: evalRes.revisedFeeEur!, sellOnPct: evalRes.sellOnPct ?? 0 }
            : o
        ),
      });
      const acc = get().acceptIncomingOffer(offerId);
      return {
        outcome: 'ACCEPTED',
        message: acc.ok ? evalRes.message : acc.message,
        revisedFeeEur: evalRes.revisedFeeEur,
      };
    }
    if (evalRes.outcome === 'COUNTERED' && evalRes.revisedFeeEur !== undefined) {
      set({
        incomingOffers: get().incomingOffers.map((o) =>
          o.id === offerId
            ? {
                ...o,
                offerFeeEur: evalRes.revisedFeeEur!,
                sellOnPct: evalRes.sellOnPct ?? 0,
                message: `${o.fromClubName} menaikkan tawaran terakhir mereka untuk ${o.playerName}${evalRes.sellOnPct ? ` (+${evalRes.sellOnPct}% Sell-on)` : ''}.`,
              }
            : o
        ),
      });
      schedulePersist(() => get().persistCurrentCareer(), 1200);
      return evalRes;
    }
    set({
      incomingOffers: get().incomingOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'REJECTED' as const } : o
      ),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return evalRes;
  },

  sparkOfferBiddingWar: (offerId) => {
    const s = get();
    const isEn = s.language === 'en';
    const offer = s.incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
    if (!offer || offer.biddingWarSparked) {
      return {
        outcome: 'COLLAPSED',
        message: isEn ? 'Offer cannot enter a bidding war.' : 'Tawaran ini tidak bisa dipicu perang harga lagi.',
      };
    }
    const res = evaluateSparkBiddingWar(offer);
    if (res.outcome === 'RAISED' && res.newFeeEur) {
      set({
        incomingOffers: s.incomingOffers.map((o) =>
          o.id === offerId
            ? {
                ...o,
                offerFeeEur: res.newFeeEur!,
                maxWillingFeeEur: Math.max(o.maxWillingFeeEur, res.newFeeEur!),
                biddingWarSparked: true,
                message: isEn ? res.messageEn : res.messageId,
              }
            : o
        ),
      });
      schedulePersist(() => get().persistCurrentCareer(), 1000);
      return {
        outcome: 'RAISED',
        newFeeEur: res.newFeeEur,
        message: isEn ? res.messageEn : res.messageId,
      };
    }
    set({
      incomingOffers: s.incomingOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'REJECTED' as const, biddingWarSparked: true } : o
      ),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1000);
    return {
      outcome: 'COLLAPSED',
      message: isEn ? res.messageEn : res.messageId,
    };
  },

  resolveActiveBiddingWar: (newFeeEur, newWageEur, newSquadRole) => {
    const s = get();
    const isEn = s.language === 'en';
    const war = s.activeBiddingWar;
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (!war || !userClub) {
      set({ activeBiddingWar: null });
      return { outcome: 'LOST', message: isEn ? 'Bidding war expired.' : 'Perang tawaran berakhir.' };
    }
    if (newFeeEur > userClub.budget) {
      return {
        outcome: 'RIVAL_RAISED',
        message: isEn ? 'Insufficient club budget for this bid.' : 'Kas klub tidak cukup untuk menaikkan tawaran ini.',
      };
    }
    const evalRes = evaluateBiddingWarResolution(
      war,
      userClub.reputation,
      newFeeEur,
      newWageEur,
      newSquadRole
    );
    if (evalRes.outcome === 'WON') {
      set({ activeBiddingWar: null });
      const transferRes = get().attemptTransfer(
        war.playerId,
        newFeeEur,
        newWageEur,
        war.userYears,
        newSquadRole,
        war.userReleaseClauseEur,
        true,
        true
      );
      return {
        outcome: 'WON',
        message: transferRes.accepted
          ? isEn
            ? evalRes.messageEn
            : evalRes.messageId
          : transferRes.reason,
      };
    }
    if (evalRes.outcome === 'RIVAL_RAISED' && evalRes.nextWar) {
      set({ activeBiddingWar: evalRes.nextWar });
      return {
        outcome: 'RIVAL_RAISED',
        message: isEn ? evalRes.messageEn : evalRes.messageId,
      };
    }
    set({ activeBiddingWar: null });
    return {
      outcome: 'LOST',
      message: isEn ? evalRes.messageEn : evalRes.messageId,
    };
  },

  cancelActiveBiddingWar: () => {
    set({ activeBiddingWar: null });
  },

  injectDeadlineDayOffers: (offers) => {
    if (offers.length === 0) return;
    const existingIds = new Set(get().incomingOffers.map((o) => o.id));
    const fresh = offers.filter((o) => !existingIds.has(o.id));
    if (fresh.length === 0) return;
    set({
      incomingOffers: [...fresh, ...get().incomingOffers].slice(0, 30),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
  },

  advanceDeadlineDayHour: (windowKey) => {
    const s = get();
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (!userClub) return;

    const existing = s.activeDeadlineDay?.windowKey === windowKey ? s.activeDeadlineDay : null;
    if (existing && existing.hourIndex >= 3) return;
    const nextIdx = existing ? existing.hourIndex + 1 : 0;

    const batch = generateDeadlineDayHourBatch({
      hourIndex: nextIdx,
      season: s.season,
      matchday: s.currentMatchday,
      userClub,
      clubs: s.clubs,
      players: s.players,
      existingOfferPlayerIds: s.incomingOffers
        .filter((o) => o.status === 'PENDING')
        .map((o) => o.playerId),
      existingBargainPlayerIds: existing ? existing.bargains.map((b) => b.playerId) : [],
    });

    const existingIds = new Set(s.incomingOffers.map((o) => o.id));
    const freshOffers = batch.panicOffers.filter((o) => !existingIds.has(o.id));

    set({
      activeDeadlineDay: {
        windowKey,
        hourIndex: nextIdx,
        ticker: [...batch.ticker, ...(existing?.ticker ?? [])].slice(0, 20),
        bargains: [...batch.bargains, ...(existing?.bargains ?? [])].slice(0, 12),
        claimedCount: existing?.claimedCount ?? 0,
      },
      incomingOffers:
        freshOffers.length > 0
          ? [...freshOffers, ...s.incomingOffers].slice(0, 30)
          : s.incomingOffers,
    });
    schedulePersist(() => get().persistCurrentCareer(), 800);
  },

  claimDeadlineDayBargain: (bargainId) => {
    const cur = get().activeDeadlineDay;
    if (!cur) return;
    set({
      activeDeadlineDay: {
        ...cur,
        claimedCount: cur.claimedCount + 1,
        bargains: cur.bargains.map((b) => (b.id === bargainId ? { ...b, claimed: true } : b)),
      },
    });
    schedulePersist(() => get().persistCurrentCareer(), 800);
  },

  markDeadlineDayCompleted: (windowKey) => {
    const prev = get().deadlineDayCompletedKeys ?? [];
    set({
      deadlineDayCompletedKeys: prev.includes(windowKey) ? prev : [...prev, windowKey],
      activeDeadlineDay: null,
    });
    schedulePersist(() => get().persistCurrentCareer(), 800);
  },

  hireScout: (scout) => {
    const { userClubId, clubs, hiredScouts, season, currentMatchday, financeLedger } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (hiredScouts.length >= 3) {
      return { ok: false, message: 'Maksimal 3 pencari bakat aktif secara bersamaan.' };
    }
    if (hiredScouts.some((s) => s.id === scout.id)) {
      return { ok: false, message: `${scout.name} sudah bekerja di klub Anda.` };
    }
    if (club.budget < scout.hiringFeeEur) {
      return { ok: false, message: 'Anggaran kas tidak mencukupi untuk merekrut pencari bakat ini.' };
    }

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-scout-hire-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'FACILITY',
      label: `Rekrut Pencari Bakat: ${scout.name} (${scout.stars}★)`,
      amountEur: -scout.hiringFeeEur,
    };

    set({
      clubs: clubs.map((c) =>
        c.id === userClubId ? { ...c, budget: c.budget - scout.hiringFeeEur } : c
      ),
      hiredScouts: [...hiredScouts, { ...scout, status: 'IDLE' }],
      financeLedger: [ledgerEntry, ...financeLedger].slice(0, 120),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return { ok: true, message: `${scout.name} (${scout.stars}★) resmi bergabung sebagai pencari bakat!` };
  },

  fireScout: (scoutId) => {
    set({
      hiredScouts: get().hiredScouts.filter((s) => s.id !== scoutId),
      scoutAssignments: get().scoutAssignments.filter((a) => a.scoutId !== scoutId),
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
  },

  assignScoutToPlayer: (scoutId, playerId) => {
    const { hiredScouts, scoutAssignments, players, currentMatchday } = get();
    const scout = hiredScouts.find((s) => s.id === scoutId);
    const player = players.find((p) => p.id === playerId);
    if (!scout || !player) return { ok: false, message: 'Pencari bakat atau pemain tidak ditemukan.' };
    if (scout.status !== 'IDLE') {
      return { ok: false, message: `${scout.name} sedang menjalankan misi lain.` };
    }

    const duration = scout.stars >= 4 ? 1 : 2;
    const assignment: ScoutAssignment = {
      id: `sa-p-${Date.now()}`,
      scoutId: scout.id,
      scoutName: scout.name,
      scoutStars: scout.stars,
      type: 'PLAYER',
      startedMatchday: currentMatchday,
      completesMatchday: currentMatchday + duration,
      targetPlayerId: player.id,
      targetPlayerName: player.name,
    };

    set({
      hiredScouts: hiredScouts.map((s) =>
        s.id === scoutId ? { ...s, status: 'ASSIGNED' as const } : s
      ),
      scoutAssignments: [assignment, ...scoutAssignments],
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `${scout.name} dikirim memantau ${player.name}. Laporan siap pada Pekan ${currentMatchday + duration}.`,
    };
  },

  assignScoutToSearch: (scoutId, criteria) => {
    const { hiredScouts, scoutAssignments, currentMatchday } = get();
    const scout = hiredScouts.find((s) => s.id === scoutId);
    if (!scout) return { ok: false, message: 'Pencari bakat tidak ditemukan.' };
    if (scout.status !== 'IDLE') {
      return { ok: false, message: `${scout.name} sedang menjalankan misi lain.` };
    }

    const assignment: ScoutAssignment = {
      id: `sa-s-${Date.now()}`,
      scoutId: scout.id,
      scoutName: scout.name,
      scoutStars: scout.stars,
      type: 'SEARCH',
      startedMatchday: currentMatchday,
      completesMatchday: currentMatchday + 2,
      searchZone: criteria.searchZone,
      minAge: criteria.minAge,
      maxAge: criteria.maxAge,
      minOvr: criteria.minOvr,
      maxOvr: criteria.maxOvr,
      nationality: criteria.nationality,
      maxMarketValueEur: criteria.maxMarketValueEur,
    };

    set({
      hiredScouts: hiredScouts.map((s) =>
        s.id === scoutId ? { ...s, status: 'ASSIGNED' as const } : s
      ),
      scoutAssignments: [assignment, ...scoutAssignments],
    });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    return {
      ok: true,
      message: `${scout.name} berangkat mencari bakat. Laporan siap pada Pekan ${currentMatchday + 2}.`,
    };
  },

  setAutoTransferListConfig: (patch) => {
    const next = { ...get().autoTransferListConfig, ...patch };
    set({ autoTransferListConfig: next });
    if (next.enabled) {
      get().applyAutoTransferListNow();
    }
  },

  applyAutoTransferListNow: () => {
    const { userClubId, clubs, players, transferListedIds, autoTransferListConfig } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { added: 0, totalListed: transferListedIds.length, message: 'Klub tidak ditemukan.' };
    const squad = players.filter((p) => p.clubId === club.id);
    const matchedIds = evaluateAutoTransferListIds(squad, club, autoTransferListConfig);
    const existingSet = new Set(transferListedIds);
    let added = 0;
    for (const id of matchedIds) {
      if (!existingSet.has(id)) {
        existingSet.add(id);
        added += 1;
      }
    }
    const nextListed = Array.from(existingSet);
    set({ transferListedIds: nextListed });
    schedulePersist(() => get().persistCurrentCareer());
    return {
      added,
      totalListed: nextListed.length,
      message:
        added > 0
          ? `${added} pemain otomatis masuk ke Daftar Jual (total ${nextListed.length} pemain).`
          : `Tidak ada pemain baru yang memenuhi kriteria (total ${nextListed.length} di Daftar Jual).`,
    };
  },

  setAutoRenewConfig: (patch) => {
    set((s) => ({
      autoRenewConfig: { ...s.autoRenewConfig, ...patch },
    }));
    schedulePersist(() => get().persistCurrentCareer());
  },

  runAutoRenewExpiringContracts: () => {
    const s = get();
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (!userClub) {
      return { renewed: 0, skipped: 0, failedBudget: 0, message: 'Klub tidak ditemukan.' };
    }
    const cfg = s.autoRenewConfig;
    const listedSet = new Set(s.transferListedIds);
    const players = s.players.map(clonePlayerFast);
    const squad = players.filter((p) => p.clubId === userClub.id);
    let currentWeeklyWages = squad.reduce((sum, p) => sum + p.wage, 0);

    // Prioritize higher OVR players first when wage budget is limited
    const expiring = squad
      .filter((p) => p.contractYears <= 1)
      .sort((a, b) => b.overall - a.overall);

    let renewed = 0;
    let skipped = 0;
    let failedBudget = 0;

    for (const p of expiring) {
      if (cfg.skipTransferListed && listedSet.has(p.id)) {
        skipped += 1;
        continue;
      }
      if (p.age > cfg.maxAge || p.overall < cfg.minOverall) {
        skipped += 1;
        continue;
      }
      const { expectedWageEur } = getExpectedRenewalWage(p);
      const maxAllowedWage = Math.round((p.wage * (1 + cfg.maxWageIncreasePct / 100)) / 50) * 50;
      if (expectedWageEur > maxAllowedWage) {
        skipped += 1;
        continue;
      }
      const wageDelta = expectedWageEur - p.wage;
      if (cfg.respectWageBudget && currentWeeklyWages + wageDelta > userClub.wageBudget) {
        failedBudget += 1;
        continue;
      }
      p.wage = expectedWageEur;
      p.contractYears = Math.max(1, Math.min(5, cfg.contractYears));
      p.morale = Math.min(100, p.morale + 5);
      currentWeeklyWages += wageDelta;
      renewed += 1;
    }

    set({ players });
    schedulePersist(() => get().persistCurrentCareer(), 1200);
    const msg =
      renewed > 0
        ? `Auto-Renew selesai: ${renewed} pemain diperpanjang (${cfg.contractYears} thn)${skipped > 0 ? `, ${skipped} dilewati kriteria` : ''}${failedBudget > 0 ? `, ${failedBudget} terhalang anggaran gaji` : ''}.`
        : `Tidak ada pemain yang memenuhi kriteria Auto-Renew${failedBudget > 0 ? ` (${failedBudget} terhalang batas anggaran gaji)` : ''}.`;
    return { renewed, skipped, failedBudget, message: msg };
  },
});
