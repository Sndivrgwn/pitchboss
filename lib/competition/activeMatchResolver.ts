import type { AfcTournament } from '@/lib/competition/afcContinentalEngine';
import type { UefaCompetitionId, UefaTournament } from '@/lib/competition/uefaContinentalEngine';
import type { CupMatch, FriendlyMatch } from '@/lib/engine/managementEngine';
import { computeFirstLegAggregate } from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import type { AfcCompetitionId, Fixture, LanguageCode } from '@/lib/types/game';
import {
  getAfcMatchDate,
  getCupMatchDate,
  getFriendlyMatchDate,
  getMatchdayDate,
  getUefaMatchDate,
} from '@/lib/utils/calendar';

export type ActiveUserMatch =
  | {
      kind: 'FRIENDLY';
      id: string;
      homeClubId: string;
      awayClubId: string;
      stageLabel: string;
      badge: string;
      buttonLabel: string;
      matchDate: Date;
      neutralVenue: boolean;
      allowPenalties: boolean;
      firstLegAggregate?: { home: number; away: number };
    }
  | {
      kind: 'AFC';
      id: string;
      tournamentId: AfcCompetitionId;
      homeClubId: string;
      awayClubId: string;
      stageLabel: string;
      badge: string;
      buttonLabel: string;
      matchDate: Date;
      neutralVenue: boolean;
      allowPenalties: boolean;
      firstLegAggregate?: { home: number; away: number };
    }
  | {
      kind: 'UEFA';
      id: string;
      tournamentId: UefaCompetitionId;
      homeClubId: string;
      awayClubId: string;
      stageLabel: string;
      badge: string;
      buttonLabel: string;
      matchDate: Date;
      neutralVenue: boolean;
      allowPenalties: boolean;
      firstLegAggregate?: { home: number; away: number };
    }
  | {
      kind: 'CUP';
      id: string;
      homeClubId: string;
      awayClubId: string;
      stageLabel: string;
      badge: string;
      buttonLabel: string;
      matchDate: Date;
      neutralVenue: boolean;
      allowPenalties: boolean;
      firstLegAggregate?: { home: number; away: number };
    }
  | {
      kind: 'LEAGUE';
      id: string;
      homeClubId: string;
      awayClubId: string;
      stageLabel: string;
      badge: string;
      buttonLabel: string;
      matchDate: Date;
      neutralVenue: boolean;
      allowPenalties: boolean;
      firstLegAggregate?: { home: number; away: number };
    };

export interface ResolveActiveUserMatchParams {
  userClubId: string | null;
  season: string;
  currentMatchday: number;
  userLeagueTotalMatchdays?: number;
  language?: LanguageCode;
  friendlyMatches: FriendlyMatch[];
  afcTournaments: AfcTournament[];
  uefaTournaments: UefaTournament[];
  cupMatches: CupMatch[];
  fixtures: Fixture[];
}

/**
 * Pure, unified active match resolver shared by DashboardView and MatchdayView:
 * Priority 0 = Pre-Season Friendly (MD 1)
 * Priority 1 = AFC Continental
 * Priority 2 = UEFA Continental
 * Priority 3 = Domestic Cup
 * Priority 4 = Domestic League
 */
export function resolveActiveUserMatch(
  params: ResolveActiveUserMatchParams
): ActiveUserMatch | null {
  const {
    userClubId,
    season,
    currentMatchday,
    userLeagueTotalMatchdays = 38,
    language = 'id',
    friendlyMatches,
    afcTournaments,
    uefaTournaments,
    cupMatches,
    fixtures,
  } = params;

  if (!userClubId) return null;
  const t = getT(language);
  const isEn = language === 'en';

  if (currentMatchday === 1) {
    const fm = friendlyMatches.find((m) => !m.played);
    if (fm) {
      const matchNum = (fm.matchIndex ?? 0) + 1;
      const friendlyRoundLabel = isEn ? `Pre-Season #${matchNum}` : `Pra-Musim #${matchNum}`;
      const label = `${t.matchday.friendlyPrefix} • ${friendlyRoundLabel}`;
      return {
        kind: 'FRIENDLY',
        id: fm.id,
        homeClubId: fm.homeClubId,
        awayClubId: fm.awayClubId,
        stageLabel: label,
        badge: label,
        buttonLabel: isEn ? `Play ${friendlyRoundLabel}` : `Mainkan ${friendlyRoundLabel}`,
        matchDate: getFriendlyMatchDate(season, fm.matchIndex),
        neutralVenue: false,
        allowPenalties: false,
      };
    }
  }

  for (const tourn of afcTournaments) {
    const am = tourn.matches.find(
      (m) =>
        !m.played &&
        m.matchdayTrigger === currentMatchday &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
    if (am) {
      const isGroupOrLeague =
        am.stage === 'GROUP' || am.stage === 'LEAGUE' || Boolean(am.groupId);
      const leg1 =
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
      const firstLegAggregate =
        am.leg === 2 ? computeFirstLegAggregate(leg1, am.homeClubId, am.awayClubId) : undefined;
      const label = `${tourn.shortName} • ${am.roundName}`;
      return {
        kind: 'AFC',
        id: am.id,
        tournamentId: tourn.id,
        homeClubId: am.homeClubId,
        awayClubId: am.awayClubId,
        stageLabel: label,
        badge: label,
        buttonLabel: isEn ? `Play ${tourn.shortName} Match` : `Mainkan Laga ${tourn.shortName}`,
        matchDate: getAfcMatchDate(season, currentMatchday, userLeagueTotalMatchdays),
        neutralVenue: Boolean(am.neutralVenue),
        allowPenalties: !isGroupOrLeague && am.leg !== 1,
        firstLegAggregate,
      };
    }
  }

  for (const tourn of uefaTournaments) {
    const um = tourn.matches.find(
      (m) =>
        !m.played &&
        m.matchdayTrigger === currentMatchday &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
    if (um) {
      const isLeaguePhase = um.stage === 'LEAGUE_PHASE';
      const leg1 =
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
      const firstLegAggregate =
        um.leg === 2 ? computeFirstLegAggregate(leg1, um.homeClubId, um.awayClubId) : undefined;
      const label = `${tourn.shortName} • ${um.roundName}`;
      return {
        kind: 'UEFA',
        id: um.id,
        tournamentId: tourn.id,
        homeClubId: um.homeClubId,
        awayClubId: um.awayClubId,
        stageLabel: label,
        badge: label,
        buttonLabel: isEn ? `Play ${tourn.shortName} Match` : `Mainkan Laga ${tourn.shortName}`,
        matchDate: getUefaMatchDate(
          season,
          currentMatchday,
          tourn.id === 'UEFA_SUPER_CUP' ? 'UCL' : tourn.id,
          userLeagueTotalMatchdays,
          um.stage,
          um.leg
        ),
        neutralVenue: Boolean(um.neutralVenue),
        allowPenalties: !isLeaguePhase && um.leg !== 1,
        firstLegAggregate,
      };
    }
  }

  const cm = cupMatches.find(
    (m) =>
      !m.played &&
      m.matchdayTrigger === currentMatchday &&
      (m.homeClubId === userClubId || m.awayClubId === userClubId)
  );
  if (cm) {
    const isGroupCup = Boolean(cm.groupName || cm.groupId) || /grup|group/i.test(cm.roundName);
    const leg1 =
      cm.leg === 2
        ? cupMatches.find(
            (x) =>
              x.played &&
              x.leg === 1 &&
              (cm.tieId
                ? x.tieId === cm.tieId
                : x.cupId === cm.cupId &&
                  x.roundIndex === cm.roundIndex &&
                  ((x.homeClubId === cm.awayClubId && x.awayClubId === cm.homeClubId) ||
                    (x.homeClubId === cm.homeClubId && x.awayClubId === cm.awayClubId)))
          )
        : undefined;
    const firstLegAggregate =
      cm.leg === 2 ? computeFirstLegAggregate(leg1, cm.homeClubId, cm.awayClubId) : undefined;
    const label = `${cm.cupName ?? t.matchday.domesticCupFallback} • ${cm.roundName}`;
    return {
      kind: 'CUP',
      id: cm.id,
      homeClubId: cm.homeClubId,
      awayClubId: cm.awayClubId,
      stageLabel: label,
      badge: label,
      buttonLabel: isEn ? 'Play Cup Match' : 'Mainkan Laga Piala',
      matchDate: getCupMatchDate(season, currentMatchday, userLeagueTotalMatchdays),
      neutralVenue: cm.roundIndex === 5 || Boolean(cm.neutralVenue),
      allowPenalties: !isGroupCup && cm.leg !== 1,
      firstLegAggregate,
    };
  }

  const lf = fixtures.find(
    (f) =>
      !f.played &&
      f.matchday === currentMatchday &&
      (f.homeClubId === userClubId || f.awayClubId === userClubId)
  );
  if (lf) {
    const isPlayoffStage =
      lf.stage === 'FINAL' ||
      lf.stage === 'PROMOTION_PLAYOFF' ||
      lf.stage === 'RELEGATION_PLAYOFF';
    const isTwoLeg = lf.leg === 1 || lf.leg === 2;
    const neutralVenue = lf.neutralVenue ?? (isPlayoffStage && !isTwoLeg && lf.stage === 'FINAL');
    const leg1 =
      lf.leg === 2
        ? fixtures.find(
            (x) =>
              x.played &&
              x.leg === 1 &&
              x.leagueId === lf.leagueId &&
              (lf.tieId
                ? x.tieId === lf.tieId
                : x.stage === lf.stage &&
                  ((x.homeClubId === lf.awayClubId && x.awayClubId === lf.homeClubId) ||
                    (x.homeClubId === lf.homeClubId && x.awayClubId === lf.awayClubId)))
          )
        : undefined;
    const firstLegAggregate =
      lf.leg === 2 ? computeFirstLegAggregate(leg1, lf.homeClubId, lf.awayClubId) : undefined;
    const label = lf.roundLabel ?? lf.stage;
    return {
      kind: 'LEAGUE',
      id: lf.id,
      homeClubId: lf.homeClubId,
      awayClubId: lf.awayClubId,
      stageLabel: label,
      badge: label,
      buttonLabel: t.common.playMatch,
      matchDate: getMatchdayDate(season, currentMatchday, userLeagueTotalMatchdays),
      neutralVenue,
      allowPenalties: isPlayoffStage && lf.leg !== 1,
      firstLegAggregate,
    };
  }

  return null;
}
