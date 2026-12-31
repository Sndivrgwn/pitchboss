import fs from 'fs';
import {
  buildDynamicSlotsByLeague,
  computeAfcCoefficientRankings,
  createInitialAfcCoefficients,
} from '../lib/competition/afcCoefficientEngine';
import {
  generateAfcTournaments,
  progressAfcTournamentKnockout,
} from '../lib/competition/afcContinentalEngine';
import { simulateMatchInstant } from '../lib/engine/matchEngine';
import type { Club, Player } from '../lib/types/game';

const idx = JSON.parse(fs.readFileSync('public/data/packs/index.json', 'utf-8'));
const afcPacks = idx.packs.filter((p: { confederation?: string }) => p.confederation !== 'UEFA');
if (afcPacks.length !== 47) {
  throw new Error('Expected 47 AFC countries in index.json, got ' + afcPacks.length);
}

const clubs: Club[] = [];
const players: Player[] = [];
for (const pk of afcPacks) {
  const data = JSON.parse(fs.readFileSync('public' + pk.file, 'utf-8'));
  clubs.push(...data.clubs);
  players.push(...data.players);
}

const clubMap = new Map(clubs.map((c) => [c.id, c]));
const squadMap = new Map<string, Player[]>();
for (const p of players) {
  if (!p.clubId) continue;
  const arr = squadMap.get(p.clubId) ?? [];
  arr.push(p);
  squadMap.set(p.clubId, arr);
}

const initCoeff = createInitialAfcCoefficients();
const initRankings = computeAfcCoefficientRankings(initCoeff, [], clubs);
const dynamicSlots = buildDynamicSlotsByLeague(initRankings);

const tourns = generateAfcTournaments('2025/2026', clubs, undefined, dynamicSlots);
if (tourns.length !== 3) throw new Error('Expected 3 tournaments');

const counts = tourns.map((t) => [t.id, t.groups.reduce((s, g) => s + g.clubIds.length, 0)]);
console.log(`Loaded ${idx.packs.length} AFC countries | ${clubs.length} clubs | ${players.length} players`);
console.log('Participant counts:', counts);
if (counts[0][1] !== 24 || counts[1][1] !== 32 || counts[2][1] !== 18) {
  throw new Error('Bad participant counts: ' + JSON.stringify(counts));
}

for (let md = 1; md <= 34; md++) {
  for (const t of tourns) {
    const due = t.matches.filter((m) => !m.played && m.matchdayTrigger === md);
    for (const m of due) {
      const h = clubMap.get(m.homeClubId)!;
      const a = clubMap.get(m.awayClubId)!;
      const isGroupOrLeague = m.stage === 'GROUP' || m.stage === 'LEAGUE';
      const isSingleKO = !isGroupOrLeague && !m.leg;
      const res = simulateMatchInstant(h, a, squadMap.get(h.id) ?? [], squadMap.get(a.id) ?? [], {
        neutralVenue: Boolean(m.neutralVenue),
        allowPenalties: isSingleKO,
      });
      m.played = true;
      m.homeGoals = res.homeGoals;
      m.awayGoals = res.awayGoals;
      m.penalties = res.penalties;
      if (isSingleKO) {
        m.winnerId =
          res.homeGoals > res.awayGoals
            ? m.homeClubId
            : res.awayGoals > res.homeGoals
            ? m.awayClubId
            : (res.penalties?.home ?? 1) >= (res.penalties?.away ?? 0)
            ? m.homeClubId
            : m.awayClubId;
      } else if (m.leg === 2 && m.tieId) {
        const l1 = t.matches.find((x) => x.tieId === m.tieId && x.leg === 1);
        const hAgg = (m.homeGoals ?? 0) + (l1?.awayGoals ?? 0);
        const aAgg = (m.awayGoals ?? 0) + (l1?.homeGoals ?? 0);
        m.winnerId = hAgg > aAgg ? m.homeClubId : aAgg > hAgg ? m.awayClubId : m.homeClubId;
      }
      if (m.stage === 'FINAL' && m.winnerId) t.championId = m.winnerId;
    }
    progressAfcTournamentKnockout(t);
  }
}

for (const t of tourns) {
  if (!t.championId) throw new Error('No champion for ' + t.id);
  const champ = clubMap.get(t.championId)!;
  const stages = Array.from(new Set(t.matches.map((m) => m.stage))).join(' -> ');
  console.log(
    `[PASS] ${t.shortName} (${t.matches.length} matches | ${stages}) -> Champion: ${champ.name}`
  );
}

const endRankings = computeAfcCoefficientRankings(initCoeff, tourns, clubs);
console.log('[PASS] AFC Coefficient Top 5 (Thousand-Scale, 8-Season Rolling):');
for (const r of endRankings.slice(0, 5)) {
  console.log(
    `  #${r.overallRank} ${r.countryName} (${r.region} #${r.regionRank}) | Season: +${r.currentSeasonPoints} (${r.activeClubsCount} clubs) | 8-Yr Total: ${r.weightedTotal}`
  );
}
const idnRow = endRankings.find((r) => r.countryCode === 'idn')!;
console.log(
  `  [IDN] #${idnRow.overallRank} AFC (${idnRow.region} #${idnRow.regionRank}) | Season: +${idnRow.currentSeasonPoints} (${idnRow.activeClubsCount} clubs) | 8-Yr Total: ${idnRow.weightedTotal}`
);
console.log('ALL 47-COUNTRY AFC & COEFFICIENT CHECKS PASSED!');
