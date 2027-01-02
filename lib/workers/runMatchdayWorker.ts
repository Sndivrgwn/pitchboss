import { simulateMatchWeightedFast } from '@/lib/engine/matchEngine';
import type { Club, Fixture, Player } from '@/lib/types/game';
import type {
  WorkerFixtureOutcome,
  WorkerSimRequest,
  WorkerSimResponse,
} from '@/lib/workers/matchdayWorker';

// Persistent singleton worker reused across matchdays to avoid spawn/terminate overhead
let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const pendingRequests = new Map<
  number,
  { resolve: (v: WorkerFixtureOutcome[]) => void; reject: (err: unknown) => void }
>();

function getOrCreateWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./matchdayWorker.ts', import.meta.url), {
      type: 'module',
    });
    sharedWorker.onmessage = (ev: MessageEvent<WorkerSimResponse>) => {
      const reqId = ev.data.requestId;
      if (reqId !== undefined) {
        const entry = pendingRequests.get(reqId);
        if (entry) {
          pendingRequests.delete(reqId);
          entry.resolve(ev.data.outcomes);
        }
      }
    };
    sharedWorker.onerror = (err) => {
      for (const entry of pendingRequests.values()) {
        entry.reject(err);
      }
      pendingRequests.clear();
      sharedWorker?.terminate();
      sharedWorker = null;
    };
  }
  return sharedWorker;
}

/**
 * Offloads simulating background AI league matches across all 47 AFC countries
 * to a persistent dedicated Web Worker so the UI stays 60fps with zero freeze.
 * Automatically falls back to synchronous simulation if Worker is unavailable.
 */
export async function simulateFixturesOffThread(
  fixtures: Fixture[],
  clubsById: Map<string, Club>,
  squadsByClubId: Map<string, Player[]>,
  detailedLeagueIds?: Set<string>,
  firstLegAggregateByFixtureId?: Record<string, { home: number; away: number }>
): Promise<WorkerFixtureOutcome[]> {
  if (fixtures.length === 0) return [];

  const detailedArr = detailedLeagueIds ? Array.from(detailedLeagueIds) : undefined;

  if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    try {
      const clubsObj: Record<string, Club> = {};
      const squadsObj: Record<string, Player[]> = {};
      const neededClubs = new Set<string>();
      const detailedClubs = new Set<string>();
      for (const f of fixtures) {
        neededClubs.add(f.homeClubId);
        neededClubs.add(f.awayClubId);
        if (!detailedLeagueIds || detailedLeagueIds.has(f.leagueId)) {
          detailedClubs.add(f.homeClubId);
          detailedClubs.add(f.awayClubId);
        }
      }
      for (const cid of neededClubs) {
        const c = clubsById.get(cid);
        if (c) clubsObj[cid] = c;
        const sq = squadsByClubId.get(cid);
        if (sq) {
          if (detailedClubs.has(cid)) {
            squadsObj[cid] = sq;
          } else if (c) {
            // For score-only foreign leagues, only transfer the 11 starting XI players (~65% smaller payload!)
            const xiIds = new Set(Object.values(c.tactics.lineup));
            const xi = sq.filter((p) => xiIds.has(p.id));
            squadsObj[cid] = xi.length >= 11 ? xi : sq.slice(0, 11);
          } else {
            squadsObj[cid] = sq.slice(0, 11);
          }
        }
      }

      const worker = getOrCreateWorker();
      const requestId = nextRequestId++;
      return await new Promise<WorkerFixtureOutcome[]>((resolve, reject) => {
        pendingRequests.set(requestId, { resolve, reject });
        const payload: WorkerSimRequest = {
          requestId,
          fixtures,
          clubsById: clubsObj,
          squadsByClubId: squadsObj,
          detailedLeagueIds: detailedArr,
          firstLegAggregateByFixtureId,
        };
        worker.postMessage(payload);
      });
    } catch {
      // Fall through to synchronous fallback
    }
  }

  // Synchronous fallback
  return fixtures
    .map((f) => {
      const homeClub = clubsById.get(f.homeClubId);
      const awayClub = clubsById.get(f.awayClubId);
      if (!homeClub || !awayClub) return null;
      const isPlayoff =
        f.stage === 'FINAL' ||
        f.stage === 'PROMOTION_PLAYOFF' ||
        f.stage === 'RELEGATION_PLAYOFF';
      const isTwoLeg = f.leg === 1 || f.leg === 2;
      const isNeutralVenue = f.neutralVenue ?? (isPlayoff && !isTwoLeg && f.stage === 'FINAL');
      const allowPens = isPlayoff && f.leg !== 1;
      const skipPlayerDeltas = Boolean(detailedLeagueIds && !detailedLeagueIds.has(f.leagueId));
      const res = simulateMatchWeightedFast(
        homeClub,
        awayClub,
        squadsByClubId.get(homeClub.id) ?? [],
        squadsByClubId.get(awayClub.id) ?? [],
        {
          neutralVenue: isNeutralVenue,
          allowPenalties: allowPens,
          firstLegAggregate: firstLegAggregateByFixtureId?.[f.id],
          skipPlayerDeltas,
        }
      );
      return {
        fixtureId: f.id,
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        penalties: res.penalties,
        playerDeltas: res.playerDeltas,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}
