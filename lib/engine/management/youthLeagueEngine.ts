import { FORMATIONS } from '@/lib/constants/formations';
import {
  FORMATION_IDS,
  type Club,
  type ClubStaffMember,
  type FormationId,
  type League,
  type Player,
  type Position,
  type YouthLeagueState,
  type YouthMatchFixture,
} from '@/lib/types/game';
import { getPositionFit } from '@/lib/utils/positions';
import type { YouthProspect } from './transferEngine';

export interface U21LineupSlotEntry {
  slotKey: string;
  slotPosition: Position;
  x: number;
  y: number;
  player: {
    id: string;
    name: string;
    position: Position;
    overall: number;
    potential: number;
    isSeniorU21: boolean;
    isTrialist: boolean;
    goals: number;
    avgRating: number;
  };
}

export interface U21AutoLineupResult {
  formation: FormationId;
  slots: U21LineupSlotEntry[];
  avgXiOvr: number;
}

/**
 * Pure engine helper: Head of Youth (Pelatih U-21) automatically selects formation
 * and best-fit Starting XI from Academy Prospects + U-21 Senior Players (with U-18 Trialists if < 11).
 */
export function buildU21AutoLineup(
  prospects: YouthProspect[],
  u21SeniorPlayers: Player[],
  headOfYouth?: ClubStaffMember
): U21AutoLineupResult {
  // Coach's preferred youth formation (deterministic from coach ID, defaults to 4-3-3)
  let formation: FormationId = '4-3-3';
  if (headOfYouth) {
    let h = 0;
    for (let i = 0; i < headOfYouth.id.length; i++) {
      h = (h * 31 + headOfYouth.id.charCodeAt(i)) | 0;
    }
    const youthFormations: FormationId[] = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2'];
    formation = youthFormations[Math.abs(h) % youthFormations.length] ?? FORMATION_IDS[0];
  }

  type PoolItem = {
    id: string;
    name: string;
    position: Position;
    secondaryPositions: Position[];
    adaptability: number;
    overall: number;
    potential: number;
    isSeniorU21: boolean;
    goals: number;
    avgRating: number;
  };

  const pool: PoolItem[] = [
    ...u21SeniorPlayers.map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      secondaryPositions: p.secondaryPositions,
      adaptability: p.adaptability,
      overall: p.overall,
      potential: p.potential,
      isSeniorU21: true,
      goals: p.seasonStats.goals,
      avgRating: p.seasonStats.avgRating,
    })),
    ...prospects.map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      secondaryPositions: p.secondaryPositions,
      adaptability: p.adaptability,
      overall: p.overall,
      potential: p.potential,
      isSeniorU21: false,
      goals: p.youthStats?.goals ?? 0,
      avgRating: p.youthStats?.avgRating ?? 0,
    })),
  ];

  const used = new Set<string>();
  const formDef = FORMATIONS[formation];
  const slots: U21LineupSlotEntry[] = [];
  let trialistIdx = 1;

  for (const s of formDef.slots) {
    let best: PoolItem | undefined;
    let bestScore = -Infinity;
    for (const cand of pool) {
      if (used.has(cand.id)) continue;
      const fit = getPositionFit(
        {
          position: cand.position,
          secondaryPositions: cand.secondaryPositions,
          adaptability: cand.adaptability,
        } as Player,
        s.position
      );
      const natBonus = fit.fit === 'NATURAL' ? 2.5 : fit.fit === 'SECONDARY' ? 1.0 : 0;
      const score = cand.overall * fit.multiplier + natBonus;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    if (best) {
      used.add(best.id);
      slots.push({
        slotKey: s.slotKey,
        slotPosition: s.position,
        x: s.x,
        y: s.y,
        player: {
          id: best.id,
          name: best.name,
          position: best.position,
          overall: best.overall,
          potential: best.potential,
          isSeniorU21: best.isSeniorU21,
          isTrialist: false,
          goals: best.goals,
          avgRating: best.avgRating,
        },
      });
    } else {
      slots.push({
        slotKey: s.slotKey,
        slotPosition: s.position,
        x: s.x,
        y: s.y,
        player: {
          id: `trialist-${trialistIdx}`,
          name: `U-18 Trialist #${trialistIdx++}`,
          position: s.position,
          overall: 48,
          potential: 55,
          isSeniorU21: false,
          isTrialist: true,
          goals: 0,
          avgRating: 0,
        },
      });
    }
  }

  const avgXiOvr =
    slots.length > 0
      ? Number((slots.reduce((acc, s) => acc + s.player.overall, 0) / slots.length).toFixed(1))
      : 48;

  return { formation, slots, avgXiOvr };
}

export interface YouthStandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

/**
 * Generates a lightweight single round-robin U-21 Development League for the user's current domestic league.
 * Spreads rounds evenly across the senior season so it never slows down weekly simulation!
 */
export function generateYouthLeagueForUserLeague(
  league: League,
  leagueClubs: Club[],
  season: string,
  totalSeniorMatchdays = 34
): YouthLeagueState {
  const clubIds = leagueClubs.map((c) => c.id);
  const participantIds = [...clubIds];
  const ids = clubIds.length % 2 === 0 ? [...clubIds] : [...clubIds, 'BYE'];
  const n = ids.length;
  const totalRounds = Math.max(1, n - 1);
  const fixtures: YouthMatchFixture[] = [];

  const arr = [...ids];
  for (let r = 0; r < totalRounds; r++) {
    // Spread U-21 rounds smoothly between senior MD 2 and totalSeniorMatchdays - 1
    const triggerMd = Math.max(
      2,
      Math.min(
        Math.max(2, totalSeniorMatchdays - 1),
        Math.round(2 + (r / Math.max(1, totalRounds - 1)) * Math.max(1, totalSeniorMatchdays - 4))
      )
    );
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === 'BYE' || b === 'BYE') continue;
      const homeClubId = r % 2 === 0 ? a : b;
      const awayClubId = r % 2 === 0 ? b : a;
      fixtures.push({
        id: `u21-${season}-${league.id}-r${r + 1}-${homeClubId}-${awayClubId}`,
        round: r + 1,
        seniorMatchdayTrigger: triggerMd,
        homeClubId,
        awayClubId,
        played: false,
      });
    }
    // Rotate circle keeping arr[0] fixed
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }

  return {
    season,
    leagueId: league.id,
    leagueName: `${league.name} U-21`,
    participantIds,
    fixtures,
  };
}

export function computeYouthLeagueStandings(youthLeague: YouthLeagueState): YouthStandingRow[] {
  const map = new Map<string, YouthStandingRow>();
  for (const cid of youthLeague.participantIds) {
    map.set(cid, {
      clubId: cid,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
    });
  }

  for (const f of youthLeague.fixtures) {
    if (!f.played || f.homeGoals === undefined || f.awayGoals === undefined) continue;
    const h = map.get(f.homeClubId);
    const a = map.get(f.awayClubId);
    if (!h || !a) continue;
    h.played += 1;
    a.played += 1;
    h.goalsFor += f.homeGoals;
    h.goalsAgainst += f.awayGoals;
    a.goalsFor += f.awayGoals;
    a.goalsAgainst += f.homeGoals;
    if (f.homeGoals > f.awayGoals) {
      h.won += 1;
      h.points += 3;
      a.lost += 1;
    } else if (f.homeGoals < f.awayGoals) {
      a.won += 1;
      a.points += 3;
      h.lost += 1;
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += 1;
      a.points += 1;
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    goalDiff: r.goalsFor - r.goalsAgainst,
  }));

  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.goalDiff - a.goalDiff ||
      b.goalsFor - a.goalsFor ||
      a.clubId.localeCompare(b.clubId)
  );
  return rows;
}

function samplePoissonSmall(lambda: number): number {
  const L = Math.exp(-Math.max(0.15, Math.min(4.5, lambda)));
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= Math.random();
  } while (p > L && k < 8);
  return k - 1;
}

/**
 * Simulates all U-21 Development League fixtures triggered on `seniorMatchday`.
 * Ultra-lightweight (<1ms): managed automatically by the club's Head of Youth (Pelatih U-21).
 */
export function simulateYouthLeagueMatchday(
  youthLeague: YouthLeagueState,
  seniorMatchday: number,
  clubsById: Map<string, Club>,
  userClubId: string,
  userProspects: YouthProspect[],
  u21AssignedSeniorPlayers: Player[],
  headOfYouthOvr = 54
): {
  nextYouthLeague: YouthLeagueState;
  nextProspects: YouthProspect[];
  highlights: { title: string; body: string }[];
  justFinishedLeague: boolean;
  userWonTitle: boolean;
} {
  const dueFixtures = youthLeague.fixtures.filter(
    (f) => !f.played && f.seniorMatchdayTrigger <= seniorMatchday
  );
  if (dueFixtures.length === 0) {
    return {
      nextYouthLeague: youthLeague,
      nextProspects: userProspects,
      highlights: [],
      justFinishedLeague: false,
      userWonTitle: false,
    };
  }

  const nextProspects = userProspects.map((p) => ({
    ...p,
    youthStats: p.youthStats
      ? { ...p.youthStats }
      : { appearances: 0, goals: 0, assists: 0, avgRating: 0 },
  }));
  const highlights: { title: string; body: string }[] = [];

  // Compute user U-21 squad power from top 11 prospects + assigned U-21 senior players + Head of Youth tactics.
  // If fewer than 11 players are available, remaining slots are filled by virtual U-18 trialists (OVR 48).
  const userPoolOvrs = [
    ...nextProspects.map((p) => p.overall),
    ...u21AssignedSeniorPlayers.map((p) => p.overall),
  ].sort((a, b) => b - a);
  while (userPoolOvrs.length < 11) {
    userPoolOvrs.push(48);
  }
  const top11Avg = userPoolOvrs.slice(0, 11).reduce((s, v) => s + v, 0) / 11;
  const coachTacticalBonus = Math.max(0, (headOfYouthOvr - 54) * 0.18); // up to +7.5 for elite U-21 Coach!

  const getAiU21Power = (cid: string): number => {
    const c = clubsById.get(cid);
    if (!c) return 56;
    return 44 + (c.reputation - 50) * 0.36 + (c.facilities.academy ?? 1) * 0.72;
  };

  const dueIds = new Set(dueFixtures.map((f) => f.id));
  const nextFixtures = youthLeague.fixtures.map((f) => {
    if (!dueIds.has(f.id)) return f;

    const hPow = f.homeClubId === userClubId ? top11Avg + coachTacticalBonus : getAiU21Power(f.homeClubId);
    const aPow = f.awayClubId === userClubId ? top11Avg + coachTacticalBonus : getAiU21Power(f.awayClubId);
    const diff = hPow - aPow + 1.8; // home youth edge

    const homeLambda = Math.max(0.35, Math.min(3.4, 1.38 + diff * 0.055));
    const awayLambda = Math.max(0.3, Math.min(3.2, 1.18 - diff * 0.05));
    const homeGoals = samplePoissonSmall(homeLambda);
    const awayGoals = samplePoissonSmall(awayLambda);

    let userScorers: { name: string; goals: number }[] | undefined;

    if (f.homeClubId === userClubId || f.awayClubId === userClubId) {
      const isUserHome = f.homeClubId === userClubId;
      const userGoals = isUserHome ? homeGoals : awayGoals;
      const oppGoals = isUserHome ? awayGoals : homeGoals;
      const won = userGoals > oppGoals;
      const lost = userGoals < oppGoals;

      // Pick up to 11 active U-21 players (prioritizing highest OVR prospects + U-21 assigned seniors)
      const activeProspects = [...nextProspects]
        .sort((a, b) => b.overall - a.overall)
        .slice(0, Math.max(1, 11 - Math.min(4, u21AssignedSeniorPlayers.length)));

      // Distribute goals & assists among active prospects weighted by attacking position
      const goalMap = new Map<string, number>();
      const atkPool = activeProspects.filter((p) => p.position !== 'GK');
      const weightOf = (pos: string) =>
        ['ST', 'CF', 'LW', 'RW'].includes(pos)
          ? 5
          : ['CAM', 'LM', 'RM', 'CM'].includes(pos)
          ? 2.5
          : 0.7;

      const scorerCounts = new Map<string, number>();
      for (let g = 0; g < userGoals; g++) {
        if (atkPool.length === 0) break;
        const totalW = atkPool.reduce((s, p) => s + weightOf(p.position), 0);
        let r = Math.random() * totalW;
        let scorer = atkPool[0];
        for (const cand of atkPool) {
          r -= weightOf(cand.position);
          if (r <= 0) {
            scorer = cand;
            break;
          }
        }
        goalMap.set(scorer.id, (goalMap.get(scorer.id) ?? 0) + 1);
        scorerCounts.set(scorer.name, (scorerCounts.get(scorer.name) ?? 0) + 1);

        // Pick assister
        const assistCands = atkPool.filter((x) => x.id !== scorer.id);
        if (assistCands.length > 0 && Math.random() < 0.72) {
          const assister = assistCands[Math.floor(Math.random() * assistCands.length)];
          if (assister.youthStats) assister.youthStats.assists += 1;
        }
      }

      userScorers = Array.from(scorerCounts.entries()).map(([name, goals]) => ({ name, goals }));

      for (const p of activeProspects) {
        const st = p.youthStats!;
        const g = goalMap.get(p.id) ?? 0;
        const matchRating = Math.max(
          5.0,
          Math.min(
            9.8,
            Number(
              (
                6.4 +
                (won ? 0.35 : lost ? -0.25 : 0.05) +
                g * 0.95 +
                (Math.random() - 0.45) * 0.9 +
                (headOfYouthOvr - 60) * 0.01
              ).toFixed(1)
            )
          )
        );
        const prevApps = st.appearances;
        st.appearances += 1;
        st.goals += g;
        st.avgRating = Number(((st.avgRating * prevApps + matchRating) / st.appearances).toFixed(2));

        // Standout U-21 hat-trick highlight in Inbox!
        if (g >= 3) {
          const oppName = clubsById.get(isUserHome ? f.awayClubId : f.homeClubId)?.name ?? 'Lawan';
          highlights.push({
            title: `HAT-TRICK U-21: ${p.name} Bersinar di Liga Muda!`,
            body: `Prospek akademi ${p.name} (${p.position}, OVR ${p.overall}) mencetak ${g} gol melawan ${oppName} U-21. Pertimbangkan untuk segera mempromosikannya ke tim utama!`,
          });
        }
      }

      // Also boost sharpness/form of U-21 assigned senior youngsters so sending them down has real value!
      for (const sp of u21AssignedSeniorPlayers.slice(0, 4)) {
        sp.form = Math.min(95, sp.form + (won ? 3 : 1));
      }
    }

    return {
      ...f,
      played: true,
      homeGoals,
      awayGoals,
      userScorers,
    };
  });

  const allPlayed = nextFixtures.length > 0 && nextFixtures.every((f) => f.played);
  let championClubId = youthLeague.championClubId;
  let justFinishedLeague = false;
  let userWonTitle = false;

  if (allPlayed && !championClubId) {
    const finalTable = computeYouthLeagueStandings({ ...youthLeague, fixtures: nextFixtures });
    championClubId = finalTable[0]?.clubId;
    justFinishedLeague = true;
    userWonTitle = championClubId === userClubId;
    const champName = championClubId ? clubsById.get(championClubId)?.name ?? 'Juara' : 'Juara';
    highlights.push({
      title: userWonTitle
        ? `JUARA LIGA MUDA! Tim U-21 Anda Menjuarai ${youthLeague.leagueName}!`
        : `Akhir Musim ${youthLeague.leagueName}: ${champName} U-21 Juara`,
      body: userWonTitle
        ? `Generasi emas akademi! Skuad U-21 sukses menjuarai ${youthLeague.leagueName} dan mendongkrak antusiasme suporter.`
        : `${champName} U-21 keluar sebagai juara ${youthLeague.leagueName} musim ini.`,
    });
  }

  return {
    nextYouthLeague: {
      ...youthLeague,
      fixtures: nextFixtures,
      championClubId,
    },
    nextProspects,
    highlights,
    justFinishedLeague,
    userWonTitle,
  };
}
