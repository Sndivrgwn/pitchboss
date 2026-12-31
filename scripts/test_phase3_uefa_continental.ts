import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeUefaCoefficientRankings,
  createInitialUefaCoefficients,
  rollUefaCoefficientHistory,
} from '../lib/competition/uefaCoefficientEngine';
import {
  generateUefaTournaments,
  progressUefaBundleStages,
  progressUefaKnockoutStage,
  type UefaTournament,
} from '../lib/competition/uefaContinentalEngine';
import { getCountryByLeagueId } from '../lib/constants/countries';
import type { Club } from '../lib/types/game';

console.log('=== PitchBoss Phase 3 Full 55-Nation UEFA & Continental Verification ===');

// 1. Verify all 102 world packs (47 AFC + 55 UEFA) exist and load cleanly
const idxPath = path.resolve(process.cwd(), 'public', 'data', 'packs', 'index.json');
const manifest = JSON.parse(fs.readFileSync(idxPath, 'utf-8')) as {
  packs: { code: string; confederation?: string; file: string; clubs: number; players: number }[];
};
const afcPacks = manifest.packs.filter((p) => p.confederation !== 'UEFA');
const uefaPacks = manifest.packs.filter((p) => p.confederation === 'UEFA');
assert.equal(afcPacks.length, 47, 'Must have 47 AFC packs');
assert.equal(uefaPacks.length, 55, 'Must have 55 UEFA packs');
assert.equal(manifest.packs.length, 102, 'Total world packs must be 102');

const uefaClubs: Club[] = [];
let uefaPlayersCount = 0;
for (const pk of uefaPacks) {
  const data = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public' + pk.file), 'utf-8'));
  uefaClubs.push(...data.clubs);
  uefaPlayersCount += data.players.length;
}
console.log(`[OK] 1. Loaded all 55 UEFA associations: ${uefaClubs.length} clubs | ${uefaPlayersCount} players (102 world packs total)`);

// 2. Verify UEFA 5-Year Coefficient + 2 European Performance Spots (EPS)
const coeff = createInitialUefaCoefficients();
const rankings = computeUefaCoefficientRankings(coeff);
assert.equal(rankings.length, 55, 'Coefficient table must rank all 55 UEFA associations');
const epsWinners = rankings.filter((r) => r.epsBonus);
assert.equal(epsWinners.length, 2, 'Exactly 2 nations must receive European Performance Spots (EPS)');
assert.equal(epsWinners[0].slots.uclDirect, 5, 'Top-4 nation with EPS must receive 5 direct UCL spots');
const lieRow = rankings.find((r) => r.countryCode === 'lie')!;
assert.equal(lieRow.slots.ueclQualifying, 1, 'Liechtenstein must get 1 UECL qualifying slot via Liechtenstein Cup');
const rusRow = rankings.find((r) => r.countryCode === 'rus')!;
assert.ok(rusRow.slots.uclQualifying >= 1, 'Russia must be active in UEFA competitions');
console.log(`[OK] 2. UEFA 5-Year Coefficient & 2 EPS verified (Top 2 EPS: ${epsWinners.map((x) => x.fifaCode).join(', ')})`);

// 3. Verify Live Playable July–August Qualifying (Q1 -> Q2 -> Q3 -> PLAYOFF -> September Draw)
//    AND verify previous-season league standings (e.g. Dutch club qualifying for UECL!) are respected!
const nedClubs = uefaClubs.filter((c) => c.leagueId === 'ned-liga-1');
const underdogDutchClub = [...nedClubs].sort((a, b) => a.reputation - b.reputation)[0];
const nedRow = rankings.find((r) => r.countryCode === 'ned')!;
const nedUeclSlotIdx =
  nedRow.slots.uclDirect +
  nedRow.slots.uclQualifying +
  nedRow.slots.uelDirect +
  nedRow.slots.uelQualifying; // 0-indexed position for UECL qualifying slot
const nedOtherIds = nedClubs.filter((c) => c.id !== underdogDutchClub.id).map((c) => c.id);
const nedCustomRankings = [
  ...nedOtherIds.slice(0, nedUeclSlotIdx),
  underdogDutchClub.id,
  ...nedOtherIds.slice(nedUeclSlotIdx),
];
const liveBundle = generateUefaTournaments(
  '2025/2026',
  uefaClubs,
  coeff,
  undefined,
  Math.random,
  { 'ned-liga-1': nedCustomRankings },
  false
);
assert.equal(liveBundle.ucl.qualifyingPhase, 'Q1', 'Live UEFA must start in playable Q1');
assert.equal(liveBundle.ucl.leaguePhaseClubIds.length, 0, 'League Phase must wait until September draw');
assert.ok(
  (liveBundle.uecl.qualifyingPoolClubIds ?? []).includes(underdogDutchClub.id),
  'Dutch #5 club from previous season standings must enter UECL Qualifying!'
);

// Play through Q1 -> Q2 -> Q3 -> PLAYOFF -> September Draw
const clubMap = new Map(uefaClubs.map((c) => [c.id, c]));
let liveTournaments: UefaTournament[] = [
  liveBundle.ucl,
  liveBundle.uel,
  liveBundle.uecl,
  liveBundle.superCup,
];
let drawHappened = false;
for (let round = 0; round < 4; round++) {
  for (const t of liveTournaments) {
    if (t.id === 'UEFA_SUPER_CUP') continue;
    const unplayed = t.matches
      .filter((m) => !m.played)
      .sort((a, b) => (a.leg ?? 0) - (b.leg ?? 0));
    for (const m of unplayed) {
      const hRep = clubMap.get(m.homeClubId)?.reputation ?? 70;
      const aRep = clubMap.get(m.awayClubId)?.reputation ?? 70;
      m.homeGoals = hRep >= aRep ? 2 : 1;
      m.awayGoals = aRep > hRep ? 2 : 0;
      m.played = true;
      if (m.leg === 2 && m.tieId) {
        const leg1 = t.matches.find((x) => x.tieId === m.tieId && x.leg === 1);
        const aggH = (m.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
        const aggA = (m.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
        m.winnerId = aggH >= aggA ? m.homeClubId : m.awayClubId;
      }
    }
  }
  const prog = progressUefaBundleStages(liveTournaments, uefaClubs);
  liveTournaments = prog.tournaments;
  if (prog.drawJustHappened) drawHappened = true;
}
assert.ok(drawHappened, 'September 36-team League Phase Draw must trigger after PLAYOFF completes');
const bundle = {
  ucl: liveTournaments.find((t) => t.id === 'UCL')!,
  uel: liveTournaments.find((t) => t.id === 'UEL')!,
  uecl: liveTournaments.find((t) => t.id === 'UECL')!,
  superCup: liveTournaments.find((t) => t.id === 'UEFA_SUPER_CUP')!,
  dropDownsUclToUel: liveTournaments.find((t) => t.id === 'UEL')!.droppedFromHigherIds?.length ?? 0,
  dropDownsUelToUecl: liveTournaments.find((t) => t.id === 'UECL')!.droppedFromHigherIds?.length ?? 0,
};
assert.ok(bundle.dropDownsUclToUel > 0, 'UCL Qualifying losers must drop down to UEL');
assert.ok(bundle.dropDownsUelToUecl > 0, 'UEL Qualifying losers must drop down to UECL');

function verifyAndFinishTournament(t: UefaTournament, expectedLpMatches: number): UefaTournament {
  assert.equal(t.leaguePhaseClubIds.length, 36, `${t.id} must have exact 36 League Phase clubs`);
  const lpMatches = t.matches.filter((m) => m.stage === 'LEAGUE_PHASE');
  assert.equal(lpMatches.length, expectedLpMatches, `${t.id} must have ${expectedLpMatches} League Phase matches`);

  // Verify strict Country Protection in League Phase
  let sameCountryClashes = 0;
  for (const m of lpMatches) {
    const hc = clubMap.get(m.homeClubId);
    const ac = clubMap.get(m.awayClubId);
    if (hc && ac && getCountryByLeagueId(hc.leagueId).code === getCountryByLeagueId(ac.leagueId).code) {
      sameCountryClashes++;
    }
  }
  assert.equal(sameCountryClashes, 0, `${t.id} League Phase must have 0 same-country clashes (got ${sameCountryClashes})`);

  // Simulate all League Phase & Knockout stages through Final
  let curr = t;
  for (let step = 0; step < 8; step++) {
    for (const m of curr.matches) {
      if (m.played) continue;
      const hRep = clubMap.get(m.homeClubId)?.reputation ?? 70;
      const aRep = clubMap.get(m.awayClubId)?.reputation ?? 70;
      m.homeGoals = hRep >= aRep ? 2 : 1;
      m.awayGoals = aRep > hRep ? 2 : 0;
      m.played = true;
      if (m.stage !== 'LEAGUE_PHASE') {
        if (m.leg === 2 && m.tieId) {
          const leg1 = curr.matches.find((x) => x.tieId === m.tieId && x.leg === 1);
          const aggH = (m.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
          const aggA = (m.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
          m.winnerId = aggH >= aggA ? m.homeClubId : m.awayClubId;
        } else if (!m.leg) {
          m.winnerId = (m.homeGoals ?? 0) >= (m.awayGoals ?? 0) ? m.homeClubId : m.awayClubId;
        }
      }
    }
    curr = progressUefaKnockoutStage(curr);
    if (curr.championId) break;
  }

  assert.ok(curr.championId, `${t.id} must crown a champion`);
  assert.ok(curr.runnerUpId, `${t.id} must record a runner-up`);
  return curr;
}

const uclDone = verifyAndFinishTournament(bundle.ucl, 144);
const uelDone = verifyAndFinishTournament(bundle.uel, 144);
const ueclDone = verifyAndFinishTournament(bundle.uecl, 108);

// Verify UEFA Super Cup
assert.equal(bundle.superCup.matches.length, 1, 'UEFA Super Cup must have 1 neutral-venue final');
const rolled = rollUefaCoefficientHistory(coeff, { eng: 22.5, esp: 21.8, ita: 19.4 });
assert.equal(rolled.lastSeasonPoints.eng, 22.5);

console.log(`[OK] 3. UCL Champion: ${clubMap.get(uclDone.championId!)?.name} (${uclDone.matches.length} total matches incl. Q1-PO)`);
console.log(`[OK] 4. UEL Champion: ${clubMap.get(uelDone.championId!)?.name} (Drop-downs from UCL: ${bundle.dropDownsUclToUel})`);
console.log(`[OK] 5. UECL Champion: ${clubMap.get(ueclDone.championId!)?.name} (Drop-downs from UEL: ${bundle.dropDownsUelToUecl})`);
console.log('ALL PHASE 3 FULL 55-NATION UEFA & CONTINENTAL TESTS PASSED!');
