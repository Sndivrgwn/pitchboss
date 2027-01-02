import {
  getCountryByLeagueId,
} from '@/lib/constants/countries';
import { getClubCommercialLevel } from '@/lib/engine/europeanEconomyEngine';

import {
  type Club,
  type Player,
} from '@/lib/types/game';
import {
  EXTERNAL_CLUB_ID,
  type FacilityKey,
} from './scoutingEngine';
import {
  AI_MAX_SQUAD_SIZE,
  AI_MIN_SQUAD_SIZE,
  AI_MIN_TRANSFERS_IN_PER_SEASON,
  computeDynamicWageBudget,
  computeNextStadiumCapacity,
  getFacilityUpgradeCost,
  getForeignPlayerLimit,
  hasReachedSeasonClubLimit,
  isForeignPlayer,
  recordMidSeasonClubStint,
  type ClubSeasonSpend,
  type PlayerClubHistoryEntry,
} from './economyEngine';
import {
  getFreeAgentSigningBonusEur,
  getLoanFeeEur,
  isTransferWindowOpen,
  type TransferNewsItem,
} from './transferEngine';
import {
  analyzeSquadNeeds,
  applyWeeklyTraining,
  createRegenPlayer,
  pickNeededPositionForSquad,
  rollAcademyOrClubNationality,
} from './developmentEngine';

// 3-Tier Per-League AI Intelligence System (Dynamic per Season)
// - ELITE (25%, min 4 clubs per league): Title contenders aggressively chasing highest OVR & squad depth
// - STANDARD (45%): Competitive mid-table clubs that can still punch upward into title/continental races
// - UNDERPERFORMING (30%): Sub-optimal recruitment & planning, creating authentic relegation battles
// ---------------------------------------------------------------------------

export type AiCompetenceTier = 'ELITE' | 'STANDARD' | 'UNDERPERFORMING';

export function computeLeagueAiTiers(
  clubs: Club[],
  playersByClub: Map<string, Player[]>
): Map<string, AiCompetenceTier> {
  const byLeague = new Map<string, Club[]>();
  for (const c of clubs) {
    const arr = byLeague.get(c.leagueId) ?? [];
    arr.push(c);
    byLeague.set(c.leagueId, arr);
  }

  const tiers = new Map<string, AiCompetenceTier>();
  for (const [, leagueClubs] of byLeague.entries()) {
    const ranked = leagueClubs
      .map((c) => {
        const sq = playersByClub.get(c.id) ?? [];
        const top11 =
          sq.length > 0
            ? [...sq]
                .sort((a, b) => b.overall - a.overall)
                .slice(0, 11)
                .reduce((s, p) => s + p.overall, 0) / Math.min(11, sq.length)
            : c.reputation;
        const power = c.reputation * 0.55 + top11 * 0.45;
        return { id: c.id, power };
      })
      .sort((a, b) => b.power - a.power);

    const n = ranked.length;
    const eliteCount = Math.min(n, Math.max(4, Math.round(n * 0.25)));
    const stdCount = Math.min(Math.max(0, n - eliteCount), Math.round(n * 0.45));

    ranked.forEach((entry, idx) => {
      if (idx < eliteCount) tiers.set(entry.id, 'ELITE');
      else if (idx < eliteCount + stdCount) tiers.set(entry.id, 'STANDARD');
      else tiers.set(entry.id, 'UNDERPERFORMING');
    });
  }
  return tiers;
}

// ---------------------------------------------------------------------------
// Smart Financial & Squad-Aware AI Club Management
// ---------------------------------------------------------------------------

export function runAIClubManagement(
  clubs: Club[],
  players: Player[],
  userClubId: string,
  season: string,
  matchday: number,
  recentlySignedPlayers?: Record<string, { season: string; matchday: number }>,
  activeLeagueIds?: Set<string>,
  clubSpendBySeason?: Record<string, Record<string, ClubSeasonSpend>>,
  playerHistory?: Record<string, PlayerClubHistoryEntry[]>,
  lockedPlayerIds?: Set<string>
): TransferNewsItem[] {
  const news: TransferNewsItem[] = [];
  const windowOpen = isTransferWindowOpen(matchday, season);

  const ensureSpendEntry = (clubId: string): ClubSeasonSpend | undefined => {
    if (!clubSpendBySeason) return undefined;
    if (!clubSpendBySeason[clubId]) clubSpendBySeason[clubId] = {};
    if (!clubSpendBySeason[clubId][season]) {
      clubSpendBySeason[clubId][season] = {
        transferSpentEur: 0,
        transferReceivedEur: 0,
        facilitySpentEur: 0,
        wageSpentEur: 0,
        transfersInCount: 0,
      };
    }
    return clubSpendBySeason[clubId][season];
  };

  const recordSpend = (
    clubId: string,
    field: 'transferSpentEur' | 'transferReceivedEur' | 'facilitySpentEur' | 'wageSpentEur',
    amountEur: number
  ) => {
    if (amountEur <= 0) return;
    const entry = ensureSpendEntry(clubId);
    if (entry) entry[field] += amountEur;
  };

  const recordTransferIn = (clubId: string) => {
    const entry = ensureSpendEntry(clubId);
    if (entry) entry.transfersInCount = (entry.transfersInCount ?? 0) + 1;
  };

  const getTransfersInCount = (clubId: string): number =>
    clubSpendBySeason?.[clubId]?.[season]?.transfersInCount ?? 0;

  const playersByClub = new Map<string, Player[]>();
  const freeAgents: Player[] = [];
  const clubById = new Map<string, Club>(clubs.map((c) => [c.id, c]));

  for (const p of players) {
    if (p.clubId === EXTERNAL_CLUB_ID) continue;
    if (!p.clubId) {
      freeAgents.push(p);
    } else {
      const list = playersByClub.get(p.clubId) ?? [];
      list.push(p);
      playersByClub.set(p.clubId, list);
    }
  }

  // Lock players who already moved this season so nobody bounces through 3+ clubs in 1 season (FIFA 2-club limit)
  const movedPlayerIds = new Set<string>();
  const isOnCooldown = (playerId: string, isFreeAgentSigning = false): boolean => {
    if (lockedPlayerIds?.has(playerId)) return true;
    if (movedPlayerIds.has(playerId)) return true;
    if (isFreeAgentSigning) {
      return hasReachedSeasonClubLimit(playerId, null, season, playerHistory);
    }
    const signed = recentlySignedPlayers?.[playerId];
    if (signed && signed.season === season) {
      return true;
    }
    return false;
  };
  const markMoved = (playerId: string) => {
    movedPlayerIds.add(playerId);
    if (recentlySignedPlayers) {
      recentlySignedPlayers[playerId] = { season, matchday };
    }
  };
  const removeFromClubSquad = (clubId: string, playerId: string) => {
    const list = playersByClub.get(clubId);
    if (!list) return;
    const idx = list.findIndex((x) => x.id === playerId);
    if (idx >= 0) list.splice(idx, 1);
  };
  const removeFromFreeAgents = (playerId: string) => {
    const idx = freeAgents.findIndex((x) => x.id === playerId);
    if (idx >= 0) freeAgents.splice(idx, 1);
  };

  // Focus weekly AI club management on active/simulated leagues for lightweight performance
  const leagueAiTiers = computeLeagueAiTiers(clubs, playersByClub);
  const targetClubs = activeLeagueIds
    ? clubs.filter((c) => activeLeagueIds.has(c.leagueId))
    : clubs;
  const shuffledClubs = [...targetClubs];
  for (let i = shuffledClubs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledClubs[i], shuffledClubs[j]] = [shuffledClubs[j], shuffledClubs[i]];
  }

  let clubToClubTransfersCount = 0;
  let freeAgentSigningsCount = 0;
  let aiLoansCount = 0;
  const MAX_CLUB_TO_CLUB_PER_MD = 65;
  const MAX_FA_SIGNINGS_PER_MD = 45;
  const MAX_AI_LOANS_PER_MD = 20;

  // Pre-index transfer & loan pools ONCE per matchday (when window is open)
  // Cuts AI scouting from O(Clubs * 15,000) down to O(Clubs * ~30) via sorted OVR early-exit!
  const clubCountryById = new Map<string, string>();
  for (const c of clubs) {
    clubCountryById.set(c.id, getCountryByLeagueId(c.leagueId).code);
  }
  const transferPool: Player[] = [];
  const loanPool: Player[] = [];
  if (windowOpen) {
    const top8ByClub = new Map<string, Set<string>>();
    for (const [cid, sq] of playersByClub.entries()) {
      if (sq.length >= AI_MIN_SQUAD_SIZE) {
        const top8 = [...sq]
          .sort((a, b) => b.overall - a.overall)
          .slice(0, 8)
          .map((x) => x.id);
        top8ByClub.set(cid, new Set(top8));
      }
    }
    for (const p of players) {
      if (
        p.clubId === null ||
        p.clubId === userClubId ||
        p.clubId === EXTERNAL_CLUB_ID ||
        p.loanInfo ||
        isOnCooldown(p.id) ||
        hasReachedSeasonClubLimit(p.id, p.clubId, season, playerHistory)
      ) {
        continue;
      }
      const sellerSquad = playersByClub.get(p.clubId);
      // Keep seller clubs healthy (>= 28 players)
      if (!sellerSquad || sellerSquad.length <= AI_MIN_SQUAD_SIZE - 1) continue;
      transferPool.push(p);
      if (p.age <= 26 && sellerSquad.length >= AI_MIN_SQUAD_SIZE + 1) {
        const top8 = top8ByClub.get(p.clubId);
        if (!(p.age >= 22 && top8?.has(p.id))) {
          loanPool.push(p);
        }
      }
    }
    transferPool.sort((a, b) => b.overall - a.overall);
    loanPool.sort((a, b) => b.overall - a.overall);
    freeAgents.sort((a, b) => b.overall - a.overall);
  }

  for (const club of shuffledClubs) {
    if (club.id === userClubId) continue;
    const squad = playersByClub.get(club.id) ?? [];
    if (!playersByClub.has(club.id)) playersByClub.set(club.id, squad);

    // Dynamically align AI club's wageBudget with its current cash & squad baseline
    const currentWages = squad.reduce((s, p) => s + p.wage, 0);
    const dynamicWageCap = computeDynamicWageBudget(club.budget, 44, Math.max(14_000, currentWages * 0.9));
    club.wageBudget = Math.max(Math.round((currentWages * 1.18) / 500) * 500, dynamicWageCap);
    recordSpend(club.id, 'wageSpentEur', currentWages);

    // 0) Enforce AI_MIN_SQUAD_SIZE (29) for AI clubs using need-based positions!
    while (squad.length < AI_MIN_SQUAD_SIZE) {
      const neededPos = pickNeededPositionForSquad(squad);
      const clubCountryFifa = getCountryByLeagueId(club.leagueId).fifaCode;
      const faIdx = freeAgents.findIndex(
        (fa) =>
          fa.clubId === null &&
          !isOnCooldown(fa.id, true) &&
          fa.position === neededPos &&
          (fa.nationality === clubCountryFifa ||
            squad.filter((x) => isForeignPlayer(x.nationality, club.leagueId)).length <
              getForeignPlayerLimit(club.leagueId)) &&
          fa.wage <= Math.max(3_500, club.wageBudget * 0.09)
      );
      if (faIdx >= 0) {
        const fa = freeAgents.splice(faIdx, 1)[0];
        fa.clubId = club.id;
        fa.contractYears = 2;
        squad.push(fa);
        markMoved(fa.id);
        recordTransferIn(club.id);
      } else {
        const clubUsedNames = new Set(squad.map((p) => p.name));
        const allowDiaspora = getForeignPlayerLimit(club.leagueId) >= 15;
        const regenNat = rollAcademyOrClubNationality(clubCountryFifa, allowDiaspora);
        const regen = createRegenPlayer(
          club.id,
          club.leagueId,
          club.reputation,
          club.facilities.academy,
          season,
          neededPos,
          undefined,
          undefined,
          regenNat,
          clubUsedNames
        );
        players.push(regen);
        squad.push(regen);
        markMoved(regen.id);
      }
    }

    const totalWages = squad.reduce((s, p) => s + p.wage, 0);

    // 1) Financial protection: if budget is low or wages exceed 120% of wageBudget, offload a surplus player (NEVER below AI_MIN_SQUAD_SIZE)
    if (windowOpen && (club.budget < 80_000 || totalWages > club.wageBudget * 1.2) && squad.length > AI_MIN_SQUAD_SIZE) {
      const needsForSell = analyzeSquadNeeds(squad);
      // Protect core Top-11 starters when trimming wage bill so giants never dump their 90+ stars!
      const coreStarterIds = new Set(
        [...squad]
          .sort((a, b) => b.overall - a.overall)
          .slice(0, 11)
          .map((p) => p.id)
      );
      const candidate = [...squad]
        .filter(
          (p) =>
            p.position !== 'GK' &&
            !p.loanInfo &&
            !isOnCooldown(p.id) &&
            !coreStarterIds.has(p.id)
        )
        .sort((a, b) => {
          const aOver = needsForSell.overstockedPositions.has(a.position) ? 1 : 0;
          const bOver = needsForSell.overstockedPositions.has(b.position) ? 1 : 0;
          return bOver - aOver || b.wage - a.wage;
        })[0];
      if (candidate) {
        if (playerHistory) {
          recordMidSeasonClubStint(candidate, club.name, season, matchday, playerHistory);
        }
        const fee = Math.round((candidate.marketValue * 0.85) / 5000) * 5000;
        club.budget += fee;
        recordSpend(club.id, 'transferReceivedEur', fee);
        removeFromClubSquad(club.id, candidate.id);
        candidate.clubId = null;
        candidate.contractYears = 0;
        freeAgents.push(candidate);
        markMoved(candidate.id);
        news.push({
          id: `tr-${matchday}-${candidate.id}-${club.id}-sell`,
          season,
          matchday,
          playerName: candidate.name,
          position: candidate.position,
          fromClubName: club.name,
          toClubName: 'Klub Luar / Free Agent',
          feeEur: fee,
          type: 'TRANSFER',
        });
      }
    }

    // 2) Active Need-Based Transfer Window Management scaled by 3-Tier Per-League AI Competence:
    //    - ELITE (25%, min 4/league): aggressively chases highest achievable OVR & fills every weak slot
    //    - STANDARD (45%): smart, balanced mid-table recruitment that can still challenge top spots
    //    - UNDERPERFORMING (30%): less aggressive & less precise recruitment -> authentic relegation battle
    const aiTier: AiCompetenceTier = leagueAiTiers.get(club.id) ?? 'STANDARD';
    const isSuperGiant = club.reputation >= 85 && club.budget >= 40_000_000;
    const isRichClub = club.budget >= 2_000_000;
    const isUltraRich = club.budget >= 6_000_000;
    const foreignLimit = getForeignPlayerLimit(club.leagueId);
    const transfersInSoFar = getTransfersInCount(club.id);
    const tierMinQuota =
      aiTier === 'ELITE'
        ? AI_MIN_TRANSFERS_IN_PER_SEASON + 1
        : aiTier === 'STANDARD'
        ? AI_MIN_TRANSFERS_IN_PER_SEASON
        : Math.max(2, AI_MIN_TRANSFERS_IN_PER_SEASON - 2);
    const behindSeasonQuota =
      transfersInSoFar < tierMinQuota &&
      (matchday <= 4
        ? transfersInSoFar < Math.min(3, matchday)
        : transfersInSoFar < tierMinQuota);
    const signingsToAttempt =
      (behindSeasonQuota && (matchday === 4 || matchday >= 19 || isUltraRich)) ||
      (aiTier === 'ELITE' && isRichClub && matchday <= 3)
        ? 2
        : 1;

    for (let attempt = 0; attempt < signingsToAttempt; attempt++) {
      const currentForeignCount = squad.filter((p) =>
        isForeignPlayer(p.nationality, club.leagueId)
      ).length;
      const needsForeign = currentForeignCount < foreignLimit;
      const baseActivityChance = behindSeasonQuota
        ? 0.98
        : isUltraRich
        ? 0.95
        : isRichClub
        ? 0.88
        : needsForeign
        ? 0.82
        : 0.62;
      const activityChance =
        aiTier === 'ELITE'
          ? Math.min(0.99, baseActivityChance + 0.08)
          : aiTier === 'UNDERPERFORMING'
          ? Math.max(0.42, baseActivityChance - 0.18)
          : baseActivityChance;

      if (!windowOpen || Math.random() > activityChance) break;

      const squadNeeds = analyzeSquadNeeds(squad);
      const avgTop11 =
        squad.length > 0
          ? [...squad]
              .sort((a, b) => b.overall - a.overall)
              .slice(0, 11)
              .reduce((s, p) => s + p.overall, 0) / Math.min(11, squad.length)
          : 60;

      const seekForeignNow = needsForeign && Math.random() < 0.65;
      let signedThisAttempt = false;

      // Helper to make room if squad is at AI_MAX_SQUAD_SIZE (32) by releasing weakest overstocked/surplus player
      const makeRoomIfFull = (): boolean => {
        if (squad.length < AI_MAX_SQUAD_SIZE) return true;
        const gkCount = squad.filter((p) => p.position === 'GK').length;
        const releasable = [...squad]
          .filter(
            (p) =>
              (p.position !== 'GK' || gkCount > 3) &&
              !p.loanInfo &&
              !isOnCooldown(p.id)
          )
          .sort((a, b) => {
            const aOver = squadNeeds.overstockedPositions.has(a.position) ? 1 : 0;
            const bOver = squadNeeds.overstockedPositions.has(b.position) ? 1 : 0;
            return bOver - aOver || a.overall - b.overall || b.age - a.age;
          })[0];
        if (!releasable) return false;
        if (playerHistory) {
          recordMidSeasonClubStint(releasable, club.name, season, matchday, playerHistory);
        }
        removeFromClubSquad(club.id, releasable.id);
        releasable.clubId = null;
        releasable.contractYears = 0;
        freeAgents.push(releasable);
        markMoved(releasable.id);
        return true;
      };

      // 2a) Active Need-Based Club-to-Club Transfers
      if (
        clubToClubTransfersCount < MAX_CLUB_TO_CLUB_PER_MD &&
        club.budget > 100_000 &&
        Math.random() <
          (aiTier === 'ELITE'
            ? 0.95
            : aiTier === 'UNDERPERFORMING'
            ? 0.56
            : isRichClub
            ? 0.92
            : behindSeasonQuota
            ? 0.82
            : 0.75)
      ) {
        const buyerCountry = clubCountryById.get(club.id) ?? getCountryByLeagueId(club.leagueId).code;
        const tierRepBonus = aiTier === 'ELITE' ? 6 : aiTier === 'UNDERPERFORMING' ? -4 : 1;
        const maxRepReach =
          (isUltraRich
            ? club.reputation + 24
            : isRichClub
            ? club.reputation + 16
            : club.reputation + 11) + tierRepBonus;
        const maxBudgetShare =
          isSuperGiant
            ? 0.8
            : aiTier === 'ELITE'
            ? isUltraRich
              ? 0.72
              : 0.62
            : aiTier === 'UNDERPERFORMING'
            ? 0.34
            : isUltraRich
            ? 0.65
            : isRichClub
            ? 0.55
            : 0.45;
        const maxWageShare =
          aiTier === 'ELITE'
            ? isUltraRich
              ? 0.3
              : 0.24
            : aiTier === 'UNDERPERFORMING'
            ? 0.13
            : isUltraRich
            ? 0.28
            : isRichClub
            ? 0.2
            : 0.16;
        const minTargetOvr = Math.max(
          50,
          Math.round(avgTop11) +
            (aiTier === 'ELITE'
              ? -1
              : aiTier === 'UNDERPERFORMING'
              ? -6
              : behindSeasonQuota || squadNeeds.urgentPositions.size > 0
              ? -3
              : -1)
        );

        const scoredCandidates: { player: Player; score: number }[] = [];
        const maxBudget = club.budget * maxBudgetShare;
        const maxWage = club.wageBudget * maxWageShare;
        const crossLeagueChance = seekForeignNow
          ? 0.92
          : isUltraRich
          ? 0.75
          : isRichClub
          ? 0.5
          : 0.3;

        for (let idx = 0; idx < transferPool.length; idx++) {
          const p = transferPool[idx];
          if (p.overall > maxRepReach) continue;
          if (p.overall < minTargetOvr) break; // Sorted descending by OVR -> early exit!
          if (
            p.clubId === null ||
            p.clubId === club.id ||
            p.loanInfo ||
            isOnCooldown(p.id) ||
            p.marketValue > maxBudget ||
            p.wage > maxWage
          ) {
            continue;
          }
          const playerIsForeign = isForeignPlayer(p.nationality, club.leagueId);
          if (playerIsForeign && !needsForeign) continue;
          if (seekForeignNow && !playerIsForeign) continue;

          const sellerSquad = playersByClub.get(p.clubId);
          if (!sellerSquad || sellerSquad.length <= AI_MIN_SQUAD_SIZE - 1) continue;

          const sellerCountry = clubCountryById.get(p.clubId);
          if (sellerCountry !== buyerCountry && Math.random() > crossLeagueChance) continue;

          // Score by genuine positional need + OVR + youth upside
          const isUrgent =
            squadNeeds.urgentPositions.has(p.position) ||
            p.secondaryPositions.some((sp) => squadNeeds.urgentPositions.has(sp));
          const isNeeded =
            squadNeeds.neededPositions.has(p.position) ||
            p.secondaryPositions.some((sp) => squadNeeds.neededPositions.has(sp));
          const isOverstocked = squadNeeds.overstockedPositions.has(p.position);

          const needScore =
            aiTier === 'ELITE'
              ? isUrgent
                ? 26
                : isNeeded
                ? 15
                : isOverstocked
                ? -16
                : 0
              : aiTier === 'UNDERPERFORMING'
              ? isUrgent
                ? 10
                : isNeeded
                ? 6
                : isOverstocked
                ? -4
                : 0
              : isUrgent
              ? 22
              : isNeeded
              ? 12
              : isOverstocked
              ? -12
              : 0;
          const youthBonus =
            p.age <= 24
              ? (aiTier === 'ELITE' ? 6 : 4) +
                (isSuperGiant && p.potential >= 88 ? (p.potential - 85) * 1.8 : 0)
              : p.age >= 33
              ? -4
              : 0;
          const noise =
            isSuperGiant
              ? Math.random() * 1.8
              : aiTier === 'ELITE'
              ? Math.random() * 2.5
              : aiTier === 'UNDERPERFORMING'
              ? Math.random() * 12
              : Math.random() * 5;
          const ovrWeight = isSuperGiant ? p.overall * 1.35 : aiTier === 'ELITE' ? p.overall * 1.2 : p.overall;
          const totalScore = ovrWeight + needScore + youthBonus + noise;
          scoredCandidates.push({ player: p, score: totalScore });
          if (scoredCandidates.length >= 24) break;
        }

        if (scoredCandidates.length > 0 && makeRoomIfFull()) {
          scoredCandidates.sort((a, b) => b.score - a.score);
          const pickWidth = aiTier === 'ELITE' ? 2 : aiTier === 'UNDERPERFORMING' ? 10 : 5;
          const topPool = scoredCandidates.slice(0, Math.min(pickWidth, scoredCandidates.length));
          const target = topPool[Math.floor(Math.random() * topPool.length)].player;
          const sellerClubId = target.clubId;
          const sellerClub = sellerClubId ? clubById.get(sellerClubId) : undefined;
          if (sellerClub && sellerClubId && squad.length < AI_MAX_SQUAD_SIZE) {
            if (playerHistory) {
              recordMidSeasonClubStint(target, sellerClub.name, season, matchday, playerHistory);
            }
            const fee = Math.round((target.marketValue * 1.05) / 5_000) * 5_000;
            club.budget -= fee;
            sellerClub.budget += fee;
            recordSpend(club.id, 'transferSpentEur', fee);
            recordSpend(sellerClubId, 'transferReceivedEur', fee);
            removeFromClubSquad(sellerClubId, target.id);
            target.clubId = club.id;
            target.contractYears = 3;
            squad.push(target);
            playersByClub.set(club.id, squad);
            markMoved(target.id);
            recordTransferIn(club.id);
            clubToClubTransfersCount += 1;
            signedThisAttempt = true;
            news.push({
              id: `tr-${matchday}-${target.id}-${club.id}-ai-buy`,
              season,
              matchday,
              playerName: target.name,
              position: target.position,
              fromClubName: sellerClub.name,
              toClubName: club.name,
              feeEur: fee,
              type: 'TRANSFER',
            });
          }
        }
      }

      // 2b) Need-Based Free Agent Signing (also acts as fallback when club-to-club didn't find a match!)
      if (!signedThisAttempt && freeAgentSigningsCount < MAX_FA_SIGNINGS_PER_MD) {
        const scoredFAs: { player: Player; score: number }[] = [];
        for (let idx = 0; idx < freeAgents.length; idx++) {
          const fa = freeAgents[idx];
          if (fa.clubId !== null || isOnCooldown(fa.id, true)) continue;
          const faIsForeign = isForeignPlayer(fa.nationality, club.leagueId);
          if (faIsForeign && !needsForeign) continue;
          if (
            fa.wage <= Math.max(4_000, club.wageBudget * 0.16) &&
            fa.overall >= Math.max(50, Math.round(avgTop11) - (behindSeasonQuota ? 7 : 3)) &&
            fa.overall <= club.reputation + (isRichClub ? 16 : 12)
          ) {
            const isUrgent = squadNeeds.urgentPositions.has(fa.position);
            const isNeeded = squadNeeds.neededPositions.has(fa.position);
            const isOverstocked = squadNeeds.overstockedPositions.has(fa.position);
            const needScore = isUrgent ? 22 : isNeeded ? 12 : isOverstocked ? -10 : 0;
            scoredFAs.push({ player: fa, score: fa.overall + needScore + Math.random() * 4 });
            if (scoredFAs.length >= 16) break;
          }
        }

        if (scoredFAs.length > 0 && makeRoomIfFull()) {
          scoredFAs.sort((a, b) => b.score - a.score);
          const topPool = scoredFAs.slice(0, Math.min(5, scoredFAs.length));
          const affordableFA = topPool[Math.floor(Math.random() * topPool.length)].player;
          const signFee = getFreeAgentSigningBonusEur(affordableFA);
          if (club.budget > signFee * 1.2 || behindSeasonQuota) {
            removeFromFreeAgents(affordableFA.id);
            affordableFA.clubId = club.id;
            affordableFA.contractYears = 2;
            const actualSignFee = Math.min(signFee, Math.max(0, club.budget * 0.4));
            club.budget -= actualSignFee;
            recordSpend(club.id, 'transferSpentEur', actualSignFee);
            squad.push(affordableFA);
            playersByClub.set(club.id, squad);
            markMoved(affordableFA.id);
            recordTransferIn(club.id);
            freeAgentSigningsCount += 1;
            news.push({
              id: `tr-${matchday}-${affordableFA.id}-${club.id}-fa`,
              season,
              matchday,
              playerName: affordableFA.name,
              position: affordableFA.position,
              fromClubName: 'Free Agent',
              toClubName: club.name,
              feeEur: 0,
              type: 'FREE_AGENT',
            });
          }
        }
      }
    }

    // 2c) AI-to-AI Loan Market Activity (need-based)
    if (
      windowOpen &&
      aiLoansCount < MAX_AI_LOANS_PER_MD &&
      squad.length < AI_MAX_SQUAD_SIZE &&
      club.budget >= 35_000 &&
      Math.random() < (isRichClub ? 0.16 : 0.28)
    ) {
      const currentForeignCount = squad.filter((p) =>
        isForeignPlayer(p.nationality, club.leagueId)
      ).length;
      const needsForeign = currentForeignCount < foreignLimit;
      const loanNeeds = analyzeSquadNeeds(squad);
      const borrowerCountry = clubCountryById.get(club.id) ?? getCountryByLeagueId(club.leagueId).code;
      const minLoanOvr = Math.max(52, club.reputation - 8);
      const maxLoanOvr = club.reputation + 9;
      const loanCandidates: { player: Player; score: number }[] = [];
      for (let idx = 0; idx < loanPool.length; idx++) {
        const p = loanPool[idx];
        if (p.overall > maxLoanOvr) continue;
        if (p.overall < minLoanOvr) break;
        if (p.clubId === null || p.clubId === club.id || p.loanInfo || isOnCooldown(p.id)) {
          continue;
        }
        const pIsForeign = isForeignPlayer(p.nationality, club.leagueId);
        if (pIsForeign && !needsForeign) continue;

        const parentSquad = playersByClub.get(p.clubId);
        if (!parentSquad || parentSquad.length < AI_MIN_SQUAD_SIZE + 1) continue;

        const parentCountry = clubCountryById.get(p.clubId);
        if (parentCountry !== borrowerCountry && Math.random() > 0.35) continue;
        const needScore = loanNeeds.urgentPositions.has(p.position)
          ? 20
          : loanNeeds.neededPositions.has(p.position)
          ? 10
          : 0;
        loanCandidates.push({ player: p, score: p.overall + needScore });
        if (loanCandidates.length >= 12) break;
      }

      if (loanCandidates.length > 0) {
        loanCandidates.sort((a, b) => b.score - a.score);
        const pick = loanCandidates[Math.floor(Math.random() * Math.min(6, loanCandidates.length))].player;
        const parentId = pick.clubId!;
        const parentClub = clubById.get(parentId);
        const loanFee = getLoanFeeEur(pick);
        if (parentClub && club.budget >= loanFee * 1.2) {
          if (playerHistory) {
            recordMidSeasonClubStint(pick, parentClub.name, season, matchday, playerHistory);
          }
          club.budget -= loanFee;
          parentClub.budget += loanFee;
          recordSpend(club.id, 'transferSpentEur', loanFee);
          recordSpend(parentId, 'transferReceivedEur', loanFee);
          removeFromClubSquad(parentId, pick.id);
          pick.clubId = club.id;
          pick.loanInfo = {
            fromClubId: parentClub.id,
            fromClubName: parentClub.name,
            toClubId: club.id,
            toClubName: club.name,
            endSeason: season,
            wageSharePct: 70,
          };
          squad.push(pick);
          playersByClub.set(club.id, squad);
          markMoved(pick.id);
          recordTransferIn(club.id);
          aiLoansCount += 1;
          news.push({
            id: `tr-${matchday}-${pick.id}-${club.id}-ai-loan`,
            season,
            matchday,
            playerName: pick.name,
            position: pick.position,
            fromClubName: parentClub.name,
            toClubName: club.name,
            feeEur: loanFee,
            type: 'LOAN',
          });
        }
      }
    }

    // 3) Proactive Facility Reinvestment (up to Lv 20!) with 1x/season cooldown per facility
    // Rich AI clubs actively invest surplus cash in Stadium, Training & Academy instead of hoarding!
    if ((matchday % 4 === 0 || isUltraRich) && club.budget > 750_000 && Math.random() < (isUltraRich ? 0.78 : isRichClub ? 0.55 : 0.35)) {
      const keys: FacilityKey[] = ['training', 'stadium', 'academy', 'commercial'];
      for (const fk of keys) {
        if (club.facilityUpgradedSeason?.[fk] === season) continue;
        const curLv = fk === 'commercial' ? getClubCommercialLevel(club) : club.facilities[fk];
        const cost = getFacilityUpgradeCost(fk, curLv);
        if (cost && club.budget - cost > 350_000) {
          club.budget -= cost;
          recordSpend(club.id, 'facilitySpentEur', cost);
          if (fk === 'stadium') {
            club.stadiumCapacity = computeNextStadiumCapacity(
              club.stadiumCapacity ?? 15000,
              club.facilities.stadium
            );
          }
          club.facilities[fk] = curLv + 1;
          club.facilityUpgradedSeason = {
            ...(club.facilityUpgradedSeason ?? {}),
            [fk]: season,
          };
          break;
        }
      }
    }

    // 4) AI Weekly training progression
    applyWeeklyTraining(squad, 'BALANCED', club.facilities.training);
  }

  return news;
}

// ---------------------------------------------------------------------------
// Player Loan System (Pinjaman Pemain In/Out)
// ---------------------------------------------------------------------------

