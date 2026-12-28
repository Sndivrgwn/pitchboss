import { simulateMatchInstant } from '@/lib/engine/matchEngine';
import type { Club, Fixture, Player } from '@/lib/types/game';
import type {
  WorkerFixtureOutcome,
  WorkerSimRequest,
  WorkerSimResponse,
} from '@/lib/workers/matchdayWorker';

/**
 * Offloads simulating background AI league matches across all 9+ AFC countries
 * to a dedicated Web Worker so the UI stays 60fps with zero freeze.
 * Automatically falls back to synchronous simulation if Worker is unavailable.
 */
export async function simulateFixturesOffThread(
  fixtures: Fixture[],
  clubsById: Map<string, Club>,
  squadsByClubId: Map<string, Player[]>
): Promise<WorkerFixtureOutcome[]> {
  if (fixtures.length === 0) return [];

  if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    try {
      const clubsObj: Record<string, Club> = {};
      const squadsObj: Record<string, Player[]> = {};
      const neededClubs = new Set<string>();
      for (const f of fixtures) {
        neededClubs.add(f.homeClubId);
        neededClubs.add(f.awayClubId);
      }
      for (const cid of neededClubs) {
        const c = clubsById.get(cid);
        if (c) clubsObj[cid] = c;
        const sq = squadsByClubId.get(cid);
        if (sq) squadsObj[cid] = sq;
      }

      return await new Promise<WorkerFixtureOutcome[]>((resolve, reject) => {
        const worker = new Worker(new URL('./matchdayWorker.ts', import.meta.url), {
          type: 'module',
        });
        worker.onmessage = (ev: MessageEvent<WorkerSimResponse>) => {
          worker.terminate();
          resolve(ev.data.outcomes);
        };
        worker.onerror = (err) => {
          worker.terminate();
          reject(err);
        };
        const payload: WorkerSimRequest = {
          fixtures,
          clubsById: clubsObj,
          squadsByClubId: squadsObj,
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
      const res = simulateMatchInstant(
        homeClub,
        awayClub,
        squadsByClubId.get(homeClub.id) ?? [],
        squadsByClubId.get(awayClub.id) ?? [],
        { neutralVenue: isPlayoff, allowPenalties: isPlayoff }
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
