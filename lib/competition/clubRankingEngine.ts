import {
  computeAfcCoefficientRankings,
  type AfcCoefficientHistory,
} from '@/lib/competition/afcCoefficientEngine';
import type {
  AfcChampionRecord,
  AfcTournament,
} from '@/lib/competition/afcContinentalEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import type { LeagueChampionRecord } from '@/lib/engine/managementEngine';
import type { Club, Fixture, League, Player } from '@/lib/types/game';

export type ClubRankingTier = 'S' | 'A' | 'B' | 'C' | 'D' | 'E';

export interface ClubRankingRow {
  clubId: string;
  clubName: string;
  leagueId: string;
  leagueName: string;
  countryCode: string;
  countryName: string;
  overallRank: number;
  prevRank?: number;
  rankDelta: number; // positive = moved up
  leagueRank: number;
  totalClubs: number;
  xiOvr: number;
  points: number;
  tier: ClubRankingTier;
  tierLabel: string;
  sponsorMultiplier: number;
  breakdown: {
    afcScore: number;
    squadScore: number;
    domesticScore: number;
    prestigeScore: number;
  };
}

export function getClubTierMeta(rank: number, totalClubs: number): {
  tier: ClubRankingTier;
  tierLabel: string;
  sponsorMultiplier: number;
} {
  const safeTotal = Math.max(1, totalClubs);
  const pct = rank / safeTotal;
  const topS = Math.max(5, Math.ceil(safeTotal * 0.01));
  const topA = Math.max(15, Math.ceil(safeTotal * 0.05));
  const topB = Math.max(35, Math.ceil(safeTotal * 0.15));
  const topC = Math.max(70, Math.ceil(safeTotal * 0.35));
  const topD = Math.max(120, Math.ceil(safeTotal * 0.65));

  if (rank <= topS) {
    const posInTier = 1 - (rank - 1) / Math.max(1, topS);
    return {
      tier: 'S',
      tierLabel: 'Raja Asia',
      sponsorMultiplier: Number((2.5 + posInTier * 1.0).toFixed(2)), // 2.5x .. 3.5x
    };
  }
  if (rank <= topA) {
    const posInTier = 1 - (rank - topS) / Math.max(1, topA - topS);
    return {
      tier: 'A',
      tierLabel: 'Elit Asia',
      sponsorMultiplier: Number((1.8 + posInTier * 0.6).toFixed(2)), // 1.8x .. 2.4x
    };
  }
  if (rank <= topB) {
    const posInTier = 1 - (rank - topA) / Math.max(1, topB - topA);
    return {
      tier: 'B',
      tierLabel: 'Kontender Regional',
      sponsorMultiplier: Number((1.35 + posInTier * 0.4).toFixed(2)), // 1.35x .. 1.75x
    };
  }
  if (rank <= topC) {
    const posInTier = 1 - (rank - topB) / Math.max(1, topC - topB);
    return {
      tier: 'C',
      tierLabel: 'Nasional Utama',
      sponsorMultiplier: Number((1.0 + posInTier * 0.3).toFixed(2)), // 1.0x .. 1.3x
    };
  }
  if (rank <= topD) {
    const posInTier = 1 - (rank - topC) / Math.max(1, topD - topC);
    return {
      tier: 'D',
      tierLabel: 'Menengah',
      sponsorMultiplier: Number((0.85 + posInTier * 0.15).toFixed(2)), // 0.85x .. 1.0x
    };
  }
  const posInTier = Math.max(0, 1 - pct);
  return {
    tier: 'E',
    tierLabel: 'Berkembang',
    sponsorMultiplier: Number((0.72 + posInTier * 0.13).toFixed(2)), // 0.72x .. 0.85x
  };
}

/**
 * Computes the official end-of-season (or initial seed) Club Power Ranking across ALL clubs.
 * 4 Weighted Pillars:
 * 1) AFC Continental Performance (~30%)
 * 2) Squad Strength / Top 11 OVR (~30%)
 * 3) Domestic League Performance & League Tier (~25%)
 * 4) Prestige, Trophies & Facilities (~15%)
 */
export function computeClubPowerRankings(params: {
  clubs: Club[];
  players: Player[];
  leagues: League[];
  fixtures: Fixture[];
  afcTournaments: AfcTournament[];
  afcChampionsHistory: AfcChampionRecord[];
  leagueChampionsHistory: LeagueChampionRecord[];
  afcCoefficients: AfcCoefficientHistory;
  prevRankings?: ClubRankingRow[];
}): ClubRankingRow[] {
  const {
    clubs,
    players,
    leagues,
    fixtures,
    afcTournaments,
    afcChampionsHistory,
    leagueChampionsHistory,
    afcCoefficients,
    prevRankings = [],
  } = params;

  const leagueMap = new Map(leagues.map((l) => [l.id, l]));
  const prevRankMap = new Map(prevRankings.map((r) => [r.clubId, r.overallRank]));

  // Group players by clubId for fast Top-11 OVR calculation
  const playersByClub = new Map<string, number[]>();
  for (const p of players) {
    if (!p.clubId) continue;
    const arr = playersByClub.get(p.clubId) ?? [];
    arr.push(p.overall);
    playersByClub.set(p.clubId, arr);
  }

  // Compute AFC Coefficient rank per country (to weight domestic league strength)
  const afcRankRows = computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs);
  const countryAfcRank = new Map(afcRankRows.map((r) => [r.countryCode, r.overallRank]));

  // Tally AFC performance points per club from active tournaments
  const afcPtsByClub = new Map<string, number>();
  for (const tourn of afcTournaments) {
    const tierMult = tourn.tier === 1 ? 1.0 : tourn.tier === 2 ? 0.62 : 0.35;
    for (const grp of tourn.groups) {
      for (const cid of grp.clubIds) {
        afcPtsByClub.set(cid, (afcPtsByClub.get(cid) ?? 0) + 45 * tierMult);
      }
    }
    for (const m of tourn.matches) {
      if (!m.played) continue;
      const hg = m.homeGoals ?? 0;
      const ag = m.awayGoals ?? 0;
      if (hg > ag) {
        afcPtsByClub.set(m.homeClubId, (afcPtsByClub.get(m.homeClubId) ?? 0) + 28 * tierMult);
      } else if (ag > hg) {
        afcPtsByClub.set(m.awayClubId, (afcPtsByClub.get(m.awayClubId) ?? 0) + 28 * tierMult);
      } else {
        afcPtsByClub.set(m.homeClubId, (afcPtsByClub.get(m.homeClubId) ?? 0) + 12 * tierMult);
        afcPtsByClub.set(m.awayClubId, (afcPtsByClub.get(m.awayClubId) ?? 0) + 12 * tierMult);
      }
    }
    if (tourn.championId) {
      afcPtsByClub.set(
        tourn.championId,
        (afcPtsByClub.get(tourn.championId) ?? 0) + 140 * tierMult
      );
    }
    if (tourn.runnerUpId) {
      afcPtsByClub.set(
        tourn.runnerUpId,
        (afcPtsByClub.get(tourn.runnerUpId) ?? 0) + 80 * tierMult
      );
    }
  }

  // Historical AFC titles
  for (const rec of afcChampionsHistory) {
    const bonus = rec.competitionId === 'ACLE' ? 95 : rec.competitionId === 'ACL2' ? 55 : 30;
    afcPtsByClub.set(rec.clubId, (afcPtsByClub.get(rec.clubId) ?? 0) + bonus);
  }

  // Domestic fixture PPG per club
  const domStats = new Map<string, { played: number; pts: number; gd: number }>();
  for (const f of fixtures) {
    if (!f.played) continue;
    const hg = f.homeGoals ?? 0;
    const ag = f.awayGoals ?? 0;
    const hs = domStats.get(f.homeClubId) ?? { played: 0, pts: 0, gd: 0 };
    const as = domStats.get(f.awayClubId) ?? { played: 0, pts: 0, gd: 0 };
    hs.played += 1;
    as.played += 1;
    hs.gd += hg - ag;
    as.gd += ag - hg;
    if (hg > ag) hs.pts += 3;
    else if (ag > hg) as.pts += 3;
    else {
      hs.pts += 1;
      as.pts += 1;
    }
    domStats.set(f.homeClubId, hs);
    domStats.set(f.awayClubId, as);
  }

  // Domestic titles count
  const domTitlesByClub = new Map<string, number>();
  for (const rec of leagueChampionsHistory) {
    domTitlesByClub.set(rec.clubId, (domTitlesByClub.get(rec.clubId) ?? 0) + 1);
  }

  const rawRows = clubs.map((club) => {
    const ovrs = (playersByClub.get(club.id) ?? []).sort((a, b) => b - a).slice(0, 11);
    const xiOvr =
      ovrs.length > 0 ? Math.round(ovrs.reduce((s, v) => s + v, 0) / ovrs.length) : club.reputation;

    const country = getCountryByLeagueId(club.leagueId);
    const league = leagueMap.get(club.leagueId);
    const isTier1 = (league?.tier ?? 1) === 1;
    const cAfcRank = countryAfcRank.get(country.code) ?? 8;
    const leagueQualityMult = Math.max(0.55, 1.35 - (cAfcRank - 1) * 0.08) * (isTier1 ? 1.0 : 0.62);

    // 1) AFC Score (0..300)
    const afcScore = Math.min(300, Math.round(afcPtsByClub.get(club.id) ?? 0));

    // 2) Squad Score (0..300)
    const squadScore = Math.max(0, Math.round((xiOvr - 42) * 6.2));

    // 3) Domestic Score (0..250)
    const ds = domStats.get(club.id);
    const ppg = ds && ds.played > 0 ? ds.pts / ds.played : (club.reputation - 45) / 25;
    const domBase = Math.max(0, ppg * 68) * leagueQualityMult;
    const domTitleBonus = Math.min(60, (domTitlesByClub.get(club.id) ?? 0) * 18);
    const domesticScore = Math.round(domBase + domTitleBonus);

    // 4) Prestige & Facilities Score (0..150)
    const facTotal =
      club.facilities.stadium + club.facilities.training + club.facilities.academy; // 3..60
    const prestigeScore = Math.round(club.reputation * 1.15 + facTotal * 0.9);

    const points = afcScore + squadScore + domesticScore + prestigeScore;

    return {
      club,
      country,
      leagueName: league?.name ?? club.leagueId,
      xiOvr,
      points,
      breakdown: { afcScore, squadScore, domesticScore, prestigeScore },
    };
  });

  rawRows.sort((a, b) => b.points - a.points || b.xiOvr - a.xiOvr || b.club.reputation - a.club.reputation);

  const totalClubs = rawRows.length;
  const leagueRankCounter = new Map<string, number>();

  return rawRows.map((item, idx) => {
    const overallRank = idx + 1;
    const prevRank = prevRankMap.get(item.club.id);
    const rankDelta = prevRank ? prevRank - overallRank : 0;
    const leagueRank = (leagueRankCounter.get(item.club.leagueId) ?? 0) + 1;
    leagueRankCounter.set(item.club.leagueId, leagueRank);

    const tierMeta = getClubTierMeta(overallRank, totalClubs);

    return {
      clubId: item.club.id,
      clubName: item.club.name,
      leagueId: item.club.leagueId,
      leagueName: item.leagueName,
      countryCode: item.country.code,
      countryName: item.country.name,
      overallRank,
      prevRank,
      rankDelta,
      leagueRank,
      totalClubs,
      xiOvr: item.xiOvr,
      points: item.points,
      tier: tierMeta.tier,
      tierLabel: tierMeta.tierLabel,
      sponsorMultiplier: tierMeta.sponsorMultiplier,
      breakdown: item.breakdown,
    };
  });
}
