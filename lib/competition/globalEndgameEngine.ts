import type { AfcChampionRecord } from '@/lib/competition/afcContinentalEngine';
import type { UefaChampionRecord } from '@/lib/competition/uefaContinentalEngine';
import {
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryEconomyIndex,
  getLeagueTierNumber,
} from '@/lib/constants/countries';
import type { JobOffer, ManagerProfile } from '@/lib/engine/managementEngine';
import type { Club, Confederation, League, Player } from '@/lib/types/game';

export interface FifaIntercontinentalMatch {
  id: string;
  season: string;
  name: string;
  uclChampionId: string;
  acleChampionId: string;
  neutralVenue: boolean;
  played: boolean;
  uclGoals?: number;
  acleGoals?: number;
  penalties?: { ucl: number; acle: number };
  winnerId?: string;
  runnerUpId?: string;
  prizeChampionEur: number;
  prizeRunnerUpEur: number;
}

export interface IntercontinentalChampionRecord {
  season: string;
  winnerClubId: string;
  winnerClubName: string;
  winnerConfederation: Confederation;
  runnerUpClubId: string;
  runnerUpClubName: string;
  scoreLabel: string;
}

/**
 * Generates the annual season-end FIFA Intercontinental Cup clash:
 * UEFA Champions League Winner vs AFC Champions League Elite Winner (neutral venue).
 */
export function generateFifaIntercontinentalCup(
  season: string,
  uclChampionId: string,
  acleChampionId: string
): FifaIntercontinentalMatch {
  return {
    id: `fifa-intercontinental-${season.replace('/', '-')}`,
    season,
    name: 'FIFA Intercontinental Cup',
    uclChampionId,
    acleChampionId,
    neutralVenue: true,
    played: false,
    prizeChampionEur: 5_000_000,
    prizeRunnerUpEur: 3_000_000,
  };
}

/**
 * Resolves the FIFA Intercontinental Cup final with strength-weighted simulation + penalty shootout if level.
 */
export function resolveFifaIntercontinentalCup(
  match: FifaIntercontinentalMatch,
  clubMap: Map<string, Club>,
  rand: () => number = Math.random
): {
  match: FifaIntercontinentalMatch;
  record: IntercontinentalChampionRecord;
} {
  const uclClub = clubMap.get(match.uclChampionId);
  const acleClub = clubMap.get(match.acleChampionId);
  const uclRep = uclClub?.reputation ?? 88;
  const acleRep = acleClub?.reputation ?? 76;

  const diff = (uclRep - acleRep) / 14;
  const uclExp = Math.max(0.6, Math.min(3.2, 1.5 + diff * 0.65));
  const acleExp = Math.max(0.45, Math.min(2.6, 1.15 - diff * 0.55));
  const uclGoals = Math.min(5, Math.floor(rand() * uclExp * 1.8));
  const acleGoals = Math.min(5, Math.floor(rand() * acleExp * 1.8));

  let winnerId = match.uclChampionId;
  let runnerUpId = match.acleChampionId;
  let penalties: { ucl: number; acle: number } | undefined;

  if (uclGoals > acleGoals) {
    winnerId = match.uclChampionId;
    runnerUpId = match.acleChampionId;
  } else if (acleGoals > uclGoals) {
    winnerId = match.acleChampionId;
    runnerUpId = match.uclChampionId;
  } else {
    const p1 = 4 + Math.floor(rand() * 2);
    const p2 = p1 === 5 ? 4 : 3;
    if (rand() < 0.55) {
      penalties = { ucl: p1, acle: p2 };
      winnerId = match.uclChampionId;
      runnerUpId = match.acleChampionId;
    } else {
      penalties = { ucl: p2, acle: p1 };
      winnerId = match.acleChampionId;
      runnerUpId = match.uclChampionId;
    }
  }

  const resolved: FifaIntercontinentalMatch = {
    ...match,
    played: true,
    uclGoals,
    acleGoals,
    penalties,
    winnerId,
    runnerUpId,
  };

  const winnerClub = clubMap.get(winnerId);
  const runnerUpClub = clubMap.get(runnerUpId);
  const winnerConf = winnerClub
    ? getCountryConfederation(getCountryByLeagueId(winnerClub.leagueId))
    : 'UEFA';
  const scoreLabel = penalties
    ? `${uclGoals}-${acleGoals} (Pen ${penalties.ucl}-${penalties.acle})`
    : `${uclGoals}-${acleGoals}`;

  return {
    match: resolved,
    record: {
      season: match.season,
      winnerClubId: winnerId,
      winnerClubName: winnerClub?.name ?? winnerId,
      winnerConfederation: winnerConf,
      runnerUpClubId: runnerUpId,
      runnerUpClubName: runnerUpClub?.name ?? runnerUpId,
      scoreLabel,
    },
  };
}

/**
 * Generates realistic Cross-Continent Manager Career Job Offers (AFC <-> UEFA):
 * - Successful managers in Asia (rep >= 65) unlock European stepping-stone offers (EFL L1/Championship,
 *   Eredivisie, Belgium, Scotland, Nordics) and eventually Top 5 Europe & UCL giants (rep 81+).
 * - Managers in Europe unlock both higher-tier European clubs AND lucrative AFC offers (Saudi/J1/K1).
 * - Never offers reserve / B-team / Jong head coach roles.
 */
export function generateCrossContinentJobOffers(
  manager: ManagerProfile,
  currentClub: Club | undefined,
  allClubs: Club[],
  leagueNameById: Map<string, string>,
  rand: () => number = Math.random
): JobOffer[] {
  const curConf: Confederation = currentClub
    ? getCountryConfederation(getCountryByLeagueId(currentClub.leagueId))
    : 'AFC';
  const otherConf: Confederation = curConf === 'AFC' ? 'UEFA' : 'AFC';
  const rep = Math.max(45, Math.min(99, manager.reputation));

  const eligible = allClubs.filter((c) => {
    if (c.id === currentClub?.id) return false;
    if (c.isReserveTeam) return false;
    // Club reputation must sit within realistic reach of manager reputation
    const minRep = rep - 8;
    const maxRep = rep + (manager.level >= 5 ? 7 : 4);
    return c.reputation >= minRep && c.reputation <= maxRep;
  });

  const sameConfPool = eligible.filter(
    (c) => getCountryConfederation(getCountryByLeagueId(c.leagueId)) === curConf
  );
  const crossConfPool = eligible.filter(
    (c) => getCountryConfederation(getCountryByLeagueId(c.leagueId)) === otherConf
  );

  const pickRandom = (arr: Club[], count: number): Club[] => {
    const copy = [...arr];
    const picked: Club[] = [];
    while (picked.length < count && copy.length > 0) {
      const idx = Math.floor(rand() * copy.length);
      picked.push(copy.splice(idx, 1)[0]);
    }
    return picked;
  };

  // Up to 2 same-confederation + up to 2 cross-continent offers (if manager rep >= 64)
  const selected: Club[] = [
    ...pickRandom(sameConfPool, 2),
    ...(rep >= 64 ? pickRandom(crossConfPool, 2) : []),
  ];

  return selected.map((c, idx) => {
    const ct = getCountryByLeagueId(c.leagueId);
    const conf = getCountryConfederation(ct);
    const tier = getLeagueTierNumber(c.leagueId);
    const isCross = conf !== curConf;
    const leagueName = leagueNameById.get(c.leagueId) ?? c.leagueId;
    const reason = isCross
      ? conf === 'UEFA'
        ? `Tawaran lintas benua ke Eropa! ${c.name} (${ct.name}, Tier ${tier}) terkesan dengan reputasi Anda dan ingin membawa gaya melatih Anda ke ${leagueName}.`
        : `Proyek ambisius dari Asia! ${c.name} (${ct.name}) menawarkan anggaran besar untuk menaklukkan ${leagueName} & AFC.`
      : `${c.name} mencari pelatih baru untuk mendongkrak posisi mereka di ${leagueName}.`;

    return {
      id: `job-global-${c.id}-${Date.now()}-${idx}`,
      clubId: c.id,
      clubName: c.name,
      leagueId: c.leagueId,
      leagueName,
      budgetEur: c.budget,
      reputation: c.reputation,
      reason,
    };
  });
}

export interface GlobalClubRankingRow {
  rank: number;
  clubId: string;
  clubName: string;
  confederation: Confederation;
  countryCode: string;
  countryName: string;
  leagueId: string;
  leagueName: string;
  xiOvr: number;
  points: number;
  tierLabel: string;
}

/**
 * Computes a unified Global World Club Power Ranking across ALL 102 nations (AFC + UEFA = 1,771 clubs):
 * Combines Top-11 XI OVR, Club Reputation, League Economy/Stature, and Continental/Intercontinental Trophies.
 */
export function computeGlobalWorldClubRankings(params: {
  clubs: Club[];
  players: Player[];
  leagues: League[];
  afcChampionsHistory?: AfcChampionRecord[];
  uefaChampionsHistory?: UefaChampionRecord[];
  intercontinentalHistory?: IntercontinentalChampionRecord[];
}): GlobalClubRankingRow[] {
  const {
    clubs,
    players,
    leagues,
    afcChampionsHistory = [],
    uefaChampionsHistory = [],
    intercontinentalHistory = [],
  } = params;

  const leagueNameById = new Map(leagues.map((l) => [l.id, l.name]));
  const ovrsByClub = new Map<string, number[]>();
  for (const p of players) {
    if (!p.clubId) continue;
    let arr = ovrsByClub.get(p.clubId);
    if (!arr) {
      arr = [];
      ovrsByClub.set(p.clubId, arr);
    }
    arr.push(p.overall);
  }

  const trophyBonus = new Map<string, number>();
  const addBonus = (cid: string, pts: number) =>
    trophyBonus.set(cid, (trophyBonus.get(cid) ?? 0) + pts);

  for (const r of uefaChampionsHistory) {
    addBonus(r.clubId, r.competitionId === 'UCL' ? 140 : r.competitionId === 'UEL' ? 70 : 45);
  }
  for (const r of afcChampionsHistory) {
    addBonus(r.clubId, r.competitionId === 'ACLE' ? 65 : r.competitionId === 'ACL2' ? 35 : 20);
  }
  for (const r of intercontinentalHistory) {
    addBonus(r.winnerClubId, 100);
  }

  const rows: GlobalClubRankingRow[] = clubs
    .filter((c) => !c.isReserveTeam)
    .map((c) => {
      const ct = getCountryByLeagueId(c.leagueId);
      const conf = getCountryConfederation(ct);
      const tier = getLeagueTierNumber(c.leagueId);
      const econ = getCountryEconomyIndex(ct.code);

      const ovrs = ovrsByClub.get(c.id) ?? [];
      const top11 = [...ovrs].sort((a, b) => b - a).slice(0, 11);
      const xiOvr =
        top11.length > 0
          ? Math.round((top11.reduce((s, v) => s + v, 0) / top11.length) * 10) / 10
          : c.reputation;

      const squadPts = xiOvr * 14;
      const repPts = c.reputation * 6;
      const leaguePts = Math.round((econ * 220) / Math.pow(tier, 0.85));
      const continentalPts = trophyBonus.get(c.id) ?? 0;
      const points = Math.round(squadPts + repPts + leaguePts + continentalPts);

      return {
        rank: 0,
        clubId: c.id,
        clubName: c.name,
        confederation: conf,
        countryCode: ct.code,
        countryName: ct.name,
        leagueId: c.leagueId,
        leagueName: leagueNameById.get(c.leagueId) ?? c.leagueId,
        xiOvr,
        points,
        tierLabel: '',
      };
    });

  rows.sort((a, b) => b.points - a.points || b.xiOvr - a.xiOvr);
  rows.forEach((r, idx) => {
    r.rank = idx + 1;
    r.tierLabel =
      r.rank <= 20
        ? 'World Elite'
        : r.rank <= 75
        ? 'Continental Power'
        : r.rank <= 250
        ? 'Top Division'
        : r.rank <= 650
        ? 'Established Pro'
        : 'Challenger';
  });

  return rows;
}
