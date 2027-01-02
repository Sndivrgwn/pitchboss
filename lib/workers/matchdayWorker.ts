/// <reference lib="webworker" />

import { simulateMatchWeightedFast, type PlayerMatchDelta } from '@/lib/engine/matchEngine';
import type { Club, Fixture, Player } from '@/lib/types/game';

export interface WorkerSimRequest {
  requestId?: number;
  fixtures: Fixture[];
  clubsById: Record<string, Club>;
  squadsByClubId: Record<string, Player[]>;
  /** League IDs that require full playerDeltas (user's domestic leagues); all others run score-only */
  detailedLeagueIds?: string[];
  /** Optional Leg 1 aggregate goals mapped to Leg 2 home/away for 2-leg playoff fixtures */
  firstLegAggregateByFixtureId?: Record<string, { home: number; away: number }>;
}

export interface WorkerFixtureOutcome {
  fixtureId: string;
  homeGoals: number;
  awayGoals: number;
  penalties?: { home: number; away: number };
  playerDeltas: Record<string, PlayerMatchDelta>;
}

export interface WorkerSimResponse {
  requestId?: number;
  outcomes: WorkerFixtureOutcome[];
}

self.onmessage = (e: MessageEvent<WorkerSimRequest>) => {
  const {
    requestId,
    fixtures,
    clubsById,
    squadsByClubId,
    detailedLeagueIds,
    firstLegAggregateByFixtureId,
  } = e.data;
  const detailedSet = detailedLeagueIds ? new Set(detailedLeagueIds) : null;
  const outcomes: WorkerFixtureOutcome[] = [];

  for (const f of fixtures) {
    const homeClub = clubsById[f.homeClubId];
    const awayClub = clubsById[f.awayClubId];
    if (!homeClub || !awayClub) continue;
    const isPlayoff =
      f.stage === 'FINAL' ||
      f.stage === 'PROMOTION_PLAYOFF' ||
      f.stage === 'RELEGATION_PLAYOFF';
    const isTwoLeg = f.leg === 1 || f.leg === 2;
    const isNeutralVenue = f.neutralVenue ?? (isPlayoff && !isTwoLeg && f.stage === 'FINAL');
    const allowPens = isPlayoff && f.leg !== 1;
    const skipPlayerDeltas = detailedSet !== null && !detailedSet.has(f.leagueId);

    const res = simulateMatchWeightedFast(
      homeClub,
      awayClub,
      squadsByClubId[homeClub.id] ?? [],
      squadsByClubId[awayClub.id] ?? [],
      {
        neutralVenue: isNeutralVenue,
        allowPenalties: allowPens,
        firstLegAggregate: firstLegAggregateByFixtureId?.[f.id],
        skipPlayerDeltas,
      }
    );

    outcomes.push({
      fixtureId: f.id,
      homeGoals: res.homeGoals,
      awayGoals: res.awayGoals,
      penalties: res.penalties,
      playerDeltas: res.playerDeltas,
    });
  }

  const resp: WorkerSimResponse = { requestId, outcomes };
  self.postMessage(resp);
};
