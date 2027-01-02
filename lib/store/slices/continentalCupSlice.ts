import type { StateCreator } from 'zustand';

import {
  progressAfcTournamentKnockout,
} from '@/lib/competition/afcContinentalEngine';

import {
  progressUefaBundleStages,
} from '@/lib/competition/uefaContinentalEngine';

import {
  getCountryByLeagueId,
} from '@/lib/constants/countries';

import {
  estimateMatchAttendance,
  generateNextCupRound,
  type ClubNewsItem,
  type FinanceLedgerEntry,
} from '@/lib/engine/managementEngine';
import {
  computeFirstLegAggregate,
  simulateMatchWeightedFast,
} from '@/lib/engine/matchEngine';
import {
  type Player,
} from '@/lib/types/game';

import type { GameState } from '../types';
import {
  schedulePersist,
  clonePlayerFast,
  cloneClubFast,
} from '../storeHelpers';

export type SlicePick = Pick<GameState, 'completeUserAfcMatch' | 'completeUserUefaMatch' | 'completeUserCupMatch'>;

export const createContinentalCupSlice: StateCreator<GameState, [], [], SlicePick> = (set, get) => ({
  completeUserAfcMatch: async (tournamentId, matchId, userResult) => {
    const state = get();
    const md = state.currentMatchday;
    const touchedClubIds = new Set<string>();
    if (state.userClubId) touchedClubIds.add(state.userClubId);
    for (const t of state.afcTournaments) {
      for (const m of t.matches) {
        if (!m.played && m.matchdayTrigger === md) {
          touchedClubIds.add(m.homeClubId);
          touchedClubIds.add(m.awayClubId);
        }
      }
    }
    const deltaPlayerIds = new Set(Object.keys(userResult.playerDeltas));
    const clubs = state.clubs.map((c) => (touchedClubIds.has(c.id) ? cloneClubFast(c) : c));
    const players = state.players.map((p) => (deltaPlayerIds.has(p.id) ? clonePlayerFast(p) : p));
    const clubsById = new Map(clubs.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const squadsByClubId = new Map<string, Player[]>();
    for (const p of players) {
      if (!p.clubId) continue;
      let list = squadsByClubId.get(p.clubId);
      if (!list) {
        list = [];
        squadsByClubId.set(p.clubId, list);
      }
      list.push(p);
    }
    const getSquad = (cid: string) => squadsByClubId.get(cid) ?? [];

    // Apply player match deltas (stamina, goals, assists, rating) for the user's live AFC match
    for (const [pid, delta] of Object.entries(userResult.playerDeltas)) {
      const p = playersById.get(pid);
      if (!p) continue;
      const prevApps = p.seasonStats.appearances;
      p.seasonStats.appearances += 1;
      if (delta.started === false) {
        p.seasonStats.subAppearances = (p.seasonStats.subAppearances ?? 0) + 1;
      } else {
        p.seasonStats.starts = (p.seasonStats.starts ?? 0) + 1;
      }
      p.seasonStats.goals += delta.goals;
      p.seasonStats.assists += delta.assists;
      p.seasonStats.avgRating = Number(
        ((p.seasonStats.avgRating * prevApps + delta.rating) / (prevApps + 1)).toFixed(2)
      );
      if (delta.injuryWeeksAdded > 0) p.injuryWeeks = Math.max(p.injuryWeeks, delta.injuryWeeksAdded);
      // Midweek recovery before weekend league match
      p.stamina = Math.min(100, Math.max(45, delta.staminaAfter + 12));
    }

    const nextAfcTournaments = structuredClone(state.afcTournaments);
    const nextAfcChampionsHistory = [...state.afcChampionsHistory];
    const nextManager = structuredClone(state.managerProfile);
    const newLedgerEntries: FinanceLedgerEntry[] = [];
    const afcChampNews: ClubNewsItem[] = [];

    const userAfcTourn = nextAfcTournaments.find((t) => t.id === tournamentId);
    const userAfcMatch = userAfcTourn?.matches.find((m) => m.id === matchId);
    const targetLegOnly = userAfcMatch?.leg === 1 ? 1 : undefined;

    for (const tourn of nextAfcTournaments) {
      const dueAfc = tourn.matches.filter((m) => {
        if (m.played || m.matchdayTrigger !== md) return false;
        if (targetLegOnly === 1 && m.leg === 2) return false;
        return true;
      });
      if (dueAfc.length === 0) continue;

      for (const am of dueAfc) {
        const hClub = clubsById.get(am.homeClubId);
        const aClub = clubsById.get(am.awayClubId);
        if (!hClub || !aClub) continue;
        const isUserMatch = tourn.id === tournamentId && am.id === matchId;
        const isGroupOrLeague = am.stage === 'GROUP' || am.stage === 'LEAGUE' || Boolean(am.groupId);
        const isSingleLegKnockout = !isGroupOrLeague && !am.leg;
        const leg1Afc =
          am.leg === 2
            ? tourn.matches.find(
                (x) =>
                  x.played &&
                  x.leg === 1 &&
                  (am.tieId
                    ? x.tieId === am.tieId
                    : x.stage === am.stage &&
                      ((x.homeClubId === am.awayClubId && x.awayClubId === am.homeClubId) ||
                        (x.homeClubId === am.homeClubId && x.awayClubId === am.awayClubId)))
              )
            : undefined;
        const firstLegAgg =
          am.leg === 2 ? computeFirstLegAggregate(leg1Afc, am.homeClubId, am.awayClubId) : undefined;

        const res = isUserMatch
          ? userResult
          : simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
              neutralVenue: Boolean(am.neutralVenue),
              allowPenalties: !isGroupOrLeague && am.leg !== 1,
              firstLegAggregate: firstLegAgg,
              unlimitedForeign: true,
            });

        am.played = true;
        am.homeGoals = res.homeGoals;
        am.awayGoals = res.awayGoals;
        am.penalties = res.penalties;

        // Official AFC Away Travel Subsidy ($40K-$55K per away match)
        const travelSub = tourn.travelSubsidyEur ?? 0;
        if (travelSub > 0 && !am.neutralVenue) {
          aClub.budget += travelSub;
          if (aClub.id === state.userClubId) {
            newLedgerEntries.push({
              id: `fin-afc-trv-${tourn.id}-${am.id}`,
              season: state.season,
              matchday: md,
              category: 'PRIZE',
              label: `Subsidi Perjalanan Tandang ${tourn.shortName}`,
              amountEur: travelSub,
            });
          }
        }

        if (isSingleLegKnockout) {
          if (res.homeGoals > res.awayGoals) am.winnerId = am.homeClubId;
          else if (res.awayGoals > res.homeGoals) am.winnerId = am.awayClubId;
          else if (res.penalties) {
            am.winnerId = res.penalties.home > res.penalties.away ? am.homeClubId : am.awayClubId;
          } else {
            am.winnerId = am.homeClubId;
          }
        } else if (am.leg === 2 && am.tieId) {
          const leg1 = tourn.matches.find((x) => x.tieId === am.tieId && x.leg === 1);
          const homeAgg = (am.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
          const awayAgg = (am.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
          if (homeAgg > awayAgg) am.winnerId = am.homeClubId;
          else if (awayAgg > homeAgg) am.winnerId = am.awayClubId;
          else if (res.penalties) {
            am.winnerId = res.penalties.home > res.penalties.away ? am.homeClubId : am.awayClubId;
          } else {
            let pH = 3 + Math.floor(Math.random() * 3);
            let pA = 3 + Math.floor(Math.random() * 3);
            if (pH === pA) {
              if (Math.random() < 0.5) pH += 1;
              else pA += 1;
            }
            am.penalties = { home: pH, away: pA };
            am.winnerId = pH > pA ? am.homeClubId : am.awayClubId;
          }
        } else if (isGroupOrLeague) {
          const groupWinnerId =
            res.homeGoals > res.awayGoals
              ? am.homeClubId
              : res.awayGoals > res.homeGoals
              ? am.awayClubId
              : undefined;
          if (groupWinnerId) {
            const winClub = clubsById.get(groupWinnerId);
            if (winClub) {
              winClub.budget += tourn.prizeGroupWinEur;
              if (winClub.id === state.userClubId) {
                newLedgerEntries.push({
                  id: `fin-afc-gw-${tourn.id}-${am.id}`,
                  season: state.season,
                  matchday: md,
                  category: 'PRIZE',
                  label: `Bonus Menang ${tourn.shortName}`,
                  amountEur: tourn.prizeGroupWinEur,
                });
                nextManager.xp += 120;
              }
            }
          }
        }

        if (isUserMatch && state.userClubId) {
          const isH = am.homeClubId === state.userClubId;
          const gf = isH ? res.homeGoals : res.awayGoals;
          const ga = isH ? res.awayGoals : res.homeGoals;
          // Award international competition ticket revenue when user hosts an AFC match
          if (isH && !am.neutralVenue) {
            const uClub = clubsById.get(state.userClubId);
            if (uClub) {
              const tCount = state.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0);
              const att = estimateMatchAttendance(
                uClub,
                state.ticketPrices.international,
                [],
                tCount,
                'INTERNATIONAL'
              );
              uClub.budget += att.ticketRevenueEur;
              newLedgerEntries.push({
                id: `fin-afc-tkt-${tourn.id}-${am.id}`,
                season: state.season,
                matchday: md,
                category: 'TICKET',
                label: `Tiket ${tourn.shortName} (${att.expectedFans.toLocaleString('id-ID')} penonton)`,
                amountEur: att.ticketRevenueEur,
              });
            }
          }
          nextManager.matchesManaged += 1;
          if (gf > ga) nextManager.wins += 1;
          else if (gf === ga) nextManager.draws += 1;
          else nextManager.losses += 1;
        }

        if (am.stage === 'FINAL' && am.winnerId) {
          const runnerUpId = am.winnerId === am.homeClubId ? am.awayClubId : am.homeClubId;
          tourn.championId = am.winnerId;
          tourn.runnerUpId = runnerUpId;
          const champClub = clubsById.get(am.winnerId);
          const runnerClub = clubsById.get(runnerUpId);
          if (champClub) {
            champClub.budget += tourn.prizeChampionEur;
            nextAfcChampionsHistory.unshift({
              season: state.season,
              competitionId: tourn.id,
              clubId: champClub.id,
              clubName: champClub.name,
            });
            afcChampNews.push({
              id: `news-champ-afc-${tourn.id}-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'MATCH',
              title: `RAJA ASIA! ${champClub.name} Juara ${tourn.name} (${tourn.shortName})`,
              body: `${champClub.name} resmi keluar sebagai juara ${tourn.name} musim ${state.season}${runnerClub ? ` setelah mengalahkan ${runnerClub.name} di final` : ''}!`,
              isBreaking: true,
              read: false,
              relatedClubId: champClub.id,
            });
            if (champClub.id === state.userClubId) {
              newLedgerEntries.push({
                id: `fin-afc-champ-${tourn.id}-${state.season}`,
                season: state.season,
                matchday: md,
                category: 'PRIZE',
                label: `Hadiah Juara ${tourn.name}`,
                amountEur: tourn.prizeChampionEur,
              });
              nextManager.trophies.push(`${tourn.shortName} ${state.season}`);
              nextManager.xp += tourn.tier === 1 ? 1200 : tourn.tier === 2 ? 800 : 500;
              nextManager.reputation = Math.min(99, nextManager.reputation + 4);
            }
          }
          if (runnerClub) {
            runnerClub.budget += tourn.prizeRunnerUpEur;
            if (runnerClub.id === state.userClubId) {
              newLedgerEntries.push({
                id: `fin-afc-ru-${tourn.id}-${state.season}`,
                season: state.season,
                matchday: md,
                category: 'PRIZE',
                label: `Hadiah Runner-Up ${tourn.shortName}`,
                amountEur: tourn.prizeRunnerUpEur,
              });
              nextManager.xp += 350;
            }
          }
        }
      }

      const { qualifiedKnockoutClubIds } = progressAfcTournamentKnockout(tourn);
      for (const qId of qualifiedKnockoutClubIds) {
        const qClub = clubsById.get(qId);
        if (!qClub) continue;
        qClub.budget += tourn.prizeKnockoutEur;
        if (qClub.id === state.userClubId) {
          newLedgerEntries.push({
            id: `fin-afc-ko-${tourn.id}-${state.season}`,
            season: state.season,
            matchday: md,
            category: 'PRIZE',
            label: `Bonus Lolos Fase Gugur ${tourn.shortName}`,
            amountEur: tourn.prizeKnockoutEur,
          });
          nextManager.xp += 220;
        }
      }
    }

    nextManager.level = 1 + Math.floor(nextManager.xp / 600);

    set({
      clubs,
      players,
      afcTournaments: nextAfcTournaments,
      afcChampionsHistory: nextAfcChampionsHistory,
      managerProfile: nextManager,
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      newsItems:
        afcChampNews.length > 0
          ? [...afcChampNews, ...state.newsItems].slice(0, 80)
          : state.newsItems,
    });
    schedulePersist(() => get().persistCurrentCareer(), 1000);
  },

  completeUserUefaMatch: async (tournamentId, matchId, userResult) => {
    const state = get();
    const md = state.currentMatchday;
    const touchedClubIds = new Set<string>();
    if (state.userClubId) touchedClubIds.add(state.userClubId);
    for (const t of state.uefaTournaments) {
      for (const cid of t.leaguePhaseClubIds) touchedClubIds.add(cid);
      for (const m of t.matches) {
        if (!m.played && m.matchdayTrigger === md) {
          touchedClubIds.add(m.homeClubId);
          touchedClubIds.add(m.awayClubId);
        }
      }
    }
    const clubs = state.clubs.map((c) => (touchedClubIds.has(c.id) ? cloneClubFast(c) : c));
    const players = state.players;
    const clubsById = new Map(clubs.map((c) => [c.id, c]));
    const squadsByClubId = new Map<string, Player[]>();
    for (const p of players) {
      if (!p.clubId) continue;
      let list = squadsByClubId.get(p.clubId);
      if (!list) {
        list = [];
        squadsByClubId.set(p.clubId, list);
      }
      list.push(p);
    }
    const getSquad = (cid: string) => squadsByClubId.get(cid) ?? [];

    let nextUefaTournaments = structuredClone(state.uefaTournaments);
    const nextUefaChampionsHistory = [...state.uefaChampionsHistory];
    const nextManager = structuredClone(state.managerProfile);
    const newLedgerEntries: FinanceLedgerEntry[] = [];
    const newUefaNews: ClubNewsItem[] = [];
    const prevChampByUefaId = new Map(nextUefaTournaments.map((t) => [t.id, t.championId]));

    // Determine if the user's match is Leg 1 of a same-trigger 2-leg qualifying tie;
    // if so, only simulate Leg 1 matches now so the user gets to play Leg 2 next!
    const userTourn = nextUefaTournaments.find((t) => t.id === tournamentId);
    const userMatchObj = userTourn?.matches.find((m) => m.id === matchId);
    const targetLegOnly = userMatchObj?.leg === 1 ? 1 : undefined;

    for (let tIdx = 0; tIdx < nextUefaTournaments.length; tIdx++) {
      const tourn = nextUefaTournaments[tIdx];
      const dueUefa = tourn.matches
        .filter((m) => {
          if (m.played || m.matchdayTrigger !== md) return false;
          if (targetLegOnly === 1 && m.leg === 2) return false;
          return true;
        })
        .sort((a, b) => (a.leg ?? 0) - (b.leg ?? 0));
      if (dueUefa.length === 0) continue;

      for (const um of dueUefa) {
        const hClub = clubsById.get(um.homeClubId);
        const aClub = clubsById.get(um.awayClubId);
        if (!hClub || !aClub) continue;
        const isUserMatch = tourn.id === tournamentId && um.id === matchId;
        const isLeaguePhase = um.stage === 'LEAGUE_PHASE';
        const isSingleLegKo = !isLeaguePhase && !um.leg;
        const leg1Uefa =
          um.leg === 2
            ? tourn.matches.find(
                (x) =>
                  x.played &&
                  x.leg === 1 &&
                  (um.tieId
                    ? x.tieId === um.tieId
                    : x.stage === um.stage &&
                      ((x.homeClubId === um.awayClubId && x.awayClubId === um.homeClubId) ||
                        (x.homeClubId === um.homeClubId && x.awayClubId === um.awayClubId)))
              )
            : undefined;
        const firstLegAgg =
          um.leg === 2 ? computeFirstLegAggregate(leg1Uefa, um.homeClubId, um.awayClubId) : undefined;

        const res = isUserMatch
          ? userResult
          : simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
              neutralVenue: Boolean(um.neutralVenue),
              allowPenalties: !isLeaguePhase && um.leg !== 1,
              firstLegAggregate: firstLegAgg,
            });
        um.played = true;
        um.homeGoals = res.homeGoals;
        um.awayGoals = res.awayGoals;
        if (res.penalties) um.penalties = res.penalties;

        if (isLeaguePhase) {
          if (res.homeGoals > res.awayGoals) {
            hClub.budget += tourn.prizeWinEur;
          } else if (res.awayGoals > res.homeGoals) {
            aClub.budget += tourn.prizeWinEur;
          } else {
            hClub.budget += tourn.prizeDrawEur;
            aClub.budget += tourn.prizeDrawEur;
          }
        } else if (um.leg === 2 && um.tieId) {
          const leg1 = tourn.matches.find((m) => m.tieId === um.tieId && m.leg === 1);
          const aggHome = (um.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
          const aggAway = (um.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
          if (aggHome > aggAway) um.winnerId = um.homeClubId;
          else if (aggAway > aggHome) um.winnerId = um.awayClubId;
          else if (res.penalties) {
            um.winnerId = res.penalties.home >= res.penalties.away ? um.homeClubId : um.awayClubId;
          } else {
            const p1 = 4 + Math.floor(Math.random() * 2);
            const p2 = p1 === 5 ? 4 : 3;
            const homeWinsPen = Math.random() < 0.5;
            um.penalties = homeWinsPen ? { home: p1, away: p2 } : { home: p2, away: p1 };
            um.winnerId = homeWinsPen ? um.homeClubId : um.awayClubId;
          }
        } else if (isSingleLegKo) {
          if (res.homeGoals > res.awayGoals) um.winnerId = um.homeClubId;
          else if (res.awayGoals > res.homeGoals) um.winnerId = um.awayClubId;
          else if (res.penalties) {
            um.winnerId = res.penalties.home >= res.penalties.away ? um.homeClubId : um.awayClubId;
          } else {
            um.winnerId = um.homeClubId;
          }
        }
      }
    }

    const progressed = progressUefaBundleStages(nextUefaTournaments, clubs);
    nextUefaTournaments = progressed.tournaments;

    if (progressed.drawJustHappened) {
      for (const tourn of nextUefaTournaments) {
        if (tourn.id === 'UEFA_SUPER_CUP') continue;
        const partFee = tourn.prizeParticipationEur ?? 0;
        if (partFee <= 0) continue;
        for (const cid of tourn.leaguePhaseClubIds) {
          const c = clubsById.get(cid);
          if (!c) continue;
          c.budget += partFee;
          if (c.id === state.userClubId) {
            newLedgerEntries.push({
              id: `fin-uefa-part-${tourn.id}-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'PRIZE',
              label: `Uang Partisipasi Fase Liga ${tourn.name} (${tourn.shortName})`,
              amountEur: partFee,
            });
          }
        }
      }
      newUefaNews.push({
        id: `news-uefa-draw-${state.season}-${md}`,
        season: state.season,
        matchday: md,
        category: 'MATCH',
        title: `Undian Fase Liga UEFA ${state.season} Resmi Digelar!`,
        body: 'Seluruh ronde kualifikasi Juli–Agustus telah rampung. 36 peserta UCL, UEL, dan UECL telah diundi untuk Fase Liga yang dimulai pertengahan September!',
        isBreaking: true,
        read: false,
      });
    }

    for (const tourn of nextUefaTournaments) {
      const prevChamp = prevChampByUefaId.get(tourn.id);
      if (!prevChamp && tourn.championId) {
        const champClub = clubsById.get(tourn.championId);
        const runnerClub = tourn.runnerUpId ? clubsById.get(tourn.runnerUpId) : undefined;
        if (champClub) {
          champClub.budget += tourn.prizeChampionEur;
          nextUefaChampionsHistory.unshift({
            season: state.season,
            competitionId: tourn.id,
            clubId: champClub.id,
            clubName: champClub.name,
          });
          if (champClub.id === state.userClubId) {
            newLedgerEntries.push({
              id: `fin-uefa-champ-${tourn.id}-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'PRIZE',
              label: `Hadiah Juara ${tourn.name} (${tourn.shortName})`,
              amountEur: tourn.prizeChampionEur,
            });
            nextManager.xp += 1000;
          }
        }
        if (runnerClub) runnerClub.budget += tourn.prizeRunnerUpEur;
      }
    }

    set({
      clubs,
      players,
      uefaTournaments: nextUefaTournaments,
      uefaChampionsHistory: nextUefaChampionsHistory,
      managerProfile: nextManager,
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      newsItems:
        newUefaNews.length > 0
          ? [...newUefaNews, ...state.newsItems].slice(0, 80)
          : state.newsItems,
    });
    schedulePersist(() => get().persistCurrentCareer(), 1000);
  },

  completeUserCupMatch: async (cupMatchId, userResult) => {
    const state = get();
    const md = state.currentMatchday;
    const touchedClubIds = new Set<string>();
    if (state.userClubId) touchedClubIds.add(state.userClubId);
    for (const m of state.cupMatches) {
      if (!m.played && m.matchdayTrigger === md) {
        touchedClubIds.add(m.homeClubId);
        touchedClubIds.add(m.awayClubId);
      }
    }
    const deltaPlayerIds = new Set(Object.keys(userResult.playerDeltas));
    const clubs = state.clubs.map((c) => (touchedClubIds.has(c.id) ? cloneClubFast(c) : c));
    const players = state.players.map((p) => (deltaPlayerIds.has(p.id) ? clonePlayerFast(p) : p));
    const clubsById = new Map(clubs.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const squadsByClubId = new Map<string, Player[]>();
    for (const p of players) {
      if (!p.clubId) continue;
      let list = squadsByClubId.get(p.clubId);
      if (!list) {
        list = [];
        squadsByClubId.set(p.clubId, list);
      }
      list.push(p);
    }
    const getSquad = (cid: string) => squadsByClubId.get(cid) ?? [];

    for (const [pid, delta] of Object.entries(userResult.playerDeltas)) {
      const p = playersById.get(pid);
      if (!p) continue;
      const prevApps = p.seasonStats.appearances;
      p.seasonStats.appearances += 1;
      if (delta.started === false) {
        p.seasonStats.subAppearances = (p.seasonStats.subAppearances ?? 0) + 1;
      } else {
        p.seasonStats.starts = (p.seasonStats.starts ?? 0) + 1;
      }
      p.seasonStats.goals += delta.goals;
      p.seasonStats.assists += delta.assists;
      p.seasonStats.avgRating = Number(
        ((p.seasonStats.avgRating * prevApps + delta.rating) / (prevApps + 1)).toFixed(2)
      );
      if (delta.injuryWeeksAdded > 0) p.injuryWeeks = Math.max(p.injuryWeeks, delta.injuryWeeksAdded);
      p.stamina = Math.min(100, Math.max(45, delta.staminaAfter + 12));
    }

    const nextCupMatches = structuredClone(state.cupMatches);
    const targetUserCup = nextCupMatches.find((m) => m.id === cupMatchId);
    const targetCupId = targetUserCup?.cupId ?? 'default';
    const targetLegOnly = targetUserCup?.leg === 1 ? 1 : undefined;
    // Only simulate matches belonging to THIS cup (never silently auto-sim another cup the user also plays on this MD!)
    const dueCupMatches = nextCupMatches.filter((m) => {
      if (m.played || m.matchdayTrigger !== md) return false;
      if ((m.cupId ?? 'default') !== targetCupId) return false;
      if (targetLegOnly === 1 && m.leg === 2) return false;
      return true;
    });
    const nextManager = structuredClone(state.managerProfile);
    const newLedgerEntries: FinanceLedgerEntry[] = [];
    const cupChampNews: ClubNewsItem[] = [];

    for (const cm of dueCupMatches) {
      const hClub = clubsById.get(cm.homeClubId);
      const aClub = clubsById.get(cm.awayClubId);
      if (!hClub || !aClub) continue;
      const isUserMatch = cm.id === cupMatchId;
      const isGroupMatch = Boolean(cm.groupName || cm.groupId) || /grup|group/i.test(cm.roundName);
      const isLeg1 = cm.leg === 1;
      const isLeg2 = cm.leg === 2;
      const leg1Cup = isLeg2
        ? nextCupMatches.find(
            (m) =>
              m.played &&
              m.leg === 1 &&
              (cm.tieId
                ? m.tieId === cm.tieId
                : m.cupId === cm.cupId &&
                  m.roundIndex === cm.roundIndex &&
                  ((m.homeClubId === cm.awayClubId && m.awayClubId === cm.homeClubId) ||
                    (m.homeClubId === cm.homeClubId && m.awayClubId === cm.awayClubId)))
          )
        : undefined;
      const firstLegAgg = isLeg2
        ? computeFirstLegAggregate(leg1Cup, cm.homeClubId, cm.awayClubId)
        : undefined;
      const res = isUserMatch
        ? userResult
        : simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
            neutralVenue: cm.roundIndex === 5 || Boolean(cm.neutralVenue),
            allowPenalties: !isGroupMatch && !isLeg1,
            firstLegAggregate: firstLegAgg,
          });
      cm.played = true;
      cm.homeGoals = res.homeGoals;
      cm.awayGoals = res.awayGoals;
      cm.penalties = res.penalties;
      if (isLeg2) {
        const homeAgg = (cm.homeGoals ?? 0) + (firstLegAgg?.home ?? 0);
        const awayAgg = (cm.awayGoals ?? 0) + (firstLegAgg?.away ?? 0);
        if (homeAgg > awayAgg) cm.winnerId = cm.homeClubId;
        else if (awayAgg > homeAgg) cm.winnerId = cm.awayClubId;
        else if (res.penalties) {
          cm.winnerId = res.penalties.home >= res.penalties.away ? cm.homeClubId : cm.awayClubId;
        } else {
          const hPen = 3 + Math.floor(Math.random() * 4);
          let aPen = 3 + Math.floor(Math.random() * 4);
          if (aPen === hPen) aPen += Math.random() < 0.5 ? 1 : -1;
          cm.penalties = { home: Math.max(0, hPen), away: Math.max(0, aPen) };
          cm.winnerId = cm.penalties.home > cm.penalties.away ? cm.homeClubId : cm.awayClubId;
        }
      } else if (!isGroupMatch && !isLeg1) {
        if (res.homeGoals > res.awayGoals) cm.winnerId = cm.homeClubId;
        else if (res.awayGoals > res.homeGoals) cm.winnerId = cm.awayClubId;
        else if (res.penalties) {
          cm.winnerId = res.penalties.home > res.penalties.away ? cm.homeClubId : cm.awayClubId;
        } else {
          cm.winnerId = cm.homeClubId;
        }
      }

      if (isUserMatch && state.userClubId) {
        const isH = cm.homeClubId === state.userClubId;
        const gf = isH ? res.homeGoals : res.awayGoals;
        const ga = isH ? res.awayGoals : res.homeGoals;
        // Award domestic cup ticket revenue when user hosts a cup match
        if (isH && cm.roundIndex !== 5) {
          const uClub = clubsById.get(state.userClubId);
          if (uClub) {
            const tCount = state.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0);
            const att = estimateMatchAttendance(
              uClub,
              state.ticketPrices.cup,
              [],
              tCount,
              'CUP'
            );
            uClub.budget += att.ticketRevenueEur;
            newLedgerEntries.push({
              id: `fin-cup-tkt-${cm.id}`,
              season: state.season,
              matchday: md,
              category: 'TICKET',
              label: `Tiket Piala Domestik (${att.expectedFans.toLocaleString('id-ID')} penonton)`,
              amountEur: att.ticketRevenueEur,
            });
          }
        }
        nextManager.matchesManaged += 1;
        if (gf > ga) nextManager.wins += 1;
        else if (gf === ga) nextManager.draws += 1;
        else nextManager.losses += 1;
      }

      if (cm.roundIndex === 5 && cm.winnerId) {
        const champClub = clubsById.get(cm.winnerId);
        const runnerClub = clubsById.get(
          cm.winnerId === cm.homeClubId ? cm.awayClubId : cm.homeClubId
        );
        if (champClub) {
          const ct = getCountryByLeagueId(champClub.leagueId);
          champClub.budget += ct.cupPrizeEur;
          cupChampNews.push({
            id: `news-champ-cup-${state.season}-${champClub.id}`,
            season: state.season,
            matchday: md,
            category: 'MATCH',
            title: `JUARA ${ct.domesticCupName.toUpperCase()}! ${champClub.name} Angkat Trofi`,
            body: `${champClub.name} resmi menjuarai ${ct.domesticCupName} ${state.season}${runnerClub ? ` usai menaklukkan ${runnerClub.name} di partai puncak` : ''}!`,
            isBreaking: true,
            read: false,
            relatedClubId: champClub.id,
          });
          if (champClub.id === state.userClubId) {
            newLedgerEntries.push({
              id: `fin-cup-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'PRIZE',
              label: `Hadiah Juara ${ct.domesticCupName}`,
              amountEur: ct.cupPrizeEur,
            });
            nextManager.trophies.push(`${ct.domesticCupName} ${state.season}`);
            nextManager.xp += 500;
          }
        }
      }
    }

    const cupUserClub2 = state.userClubId ? clubs.find((c) => c.id === state.userClubId) : undefined;
    const cupName2 = cupUserClub2 ? getCountryByLeagueId(cupUserClub2.leagueId).domesticCupName : 'Piala Domestik';
    const nextRound = generateNextCupRound(dueCupMatches, cupName2);
    if (nextRound.length > 0) nextCupMatches.push(...nextRound);
    nextManager.level = 1 + Math.floor(nextManager.xp / 600);

    set({
      clubs,
      players,
      cupMatches: nextCupMatches,
      managerProfile: nextManager,
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      newsItems:
        cupChampNews.length > 0
          ? [...cupChampNews, ...state.newsItems].slice(0, 80)
          : state.newsItems,
    });
    schedulePersist(() => get().persistCurrentCareer(), 1000);
  },
});
