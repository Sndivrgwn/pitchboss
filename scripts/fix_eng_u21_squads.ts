import fs from 'node:fs';
import path from 'node:path';
import { isEuNationality } from '../lib/constants/countries';
import {
  computeGlobalMarketValue,
  computeRealisticWeeklyWage,
} from '../lib/engine/managementEngine';
import { buildPureBestLineupForClub } from '../lib/engine/matchEngine';
import type { Club, GrowthRate, Player, Position } from '../lib/types/game';

interface RosterEntry {
  name: string;
  age: number;
  nat: string;
  pos: Position;
  sec?: Position[];
  ovr: number;
  pot?: number;
  contract?: number;
}

const LIVERPOOL_ROSTER: RosterEntry[] = [
  { name: 'Mohamed Salah', age: 33, nat: 'EGY', pos: 'RW', sec: ['ST', 'RM'], ovr: 93, pot: 93, contract: 2 },
  { name: 'Virgil van Dijk', age: 34, nat: 'NED', pos: 'CB', ovr: 92, pot: 92, contract: 2 },
  { name: 'Florian Wirtz', age: 22, nat: 'GER', pos: 'CAM', sec: ['LW', 'CM'], ovr: 92, pot: 96, contract: 5 },
  { name: 'Alexander Isak', age: 26, nat: 'SWE', pos: 'ST', sec: ['LW'], ovr: 91, pot: 93, contract: 5 },
  { name: 'Alisson Becker', age: 33, nat: 'BRA', pos: 'GK', ovr: 91, pot: 91, contract: 2 },
  { name: 'Alexis Mac Allister', age: 26, nat: 'ARG', pos: 'CM', sec: ['CDM', 'CAM'], ovr: 90, pot: 91, contract: 4 },
  { name: 'Ryan Gravenberch', age: 23, nat: 'NED', pos: 'CDM', sec: ['CM'], ovr: 89, pot: 93, contract: 4 },
  { name: 'Ibrahima Konaté', age: 26, nat: 'FRA', pos: 'CB', ovr: 89, pot: 91, contract: 2 },
  { name: 'Dominik Szoboszlai', age: 25, nat: 'HUN', pos: 'CAM', sec: ['CM', 'RW'], ovr: 88, pot: 91, contract: 4 },
  { name: 'Cody Gakpo', age: 26, nat: 'NED', pos: 'LW', sec: ['ST', 'CF'], ovr: 88, pot: 90, contract: 4 },
  { name: 'Jeremie Frimpong', age: 24, nat: 'NED', pos: 'RB', sec: ['RM', 'RW'], ovr: 87, pot: 90, contract: 5 },
  { name: 'Hugo Ekitike', age: 23, nat: 'FRA', pos: 'ST', sec: ['CF', 'LW'], ovr: 86, pot: 91, contract: 5 },
  { name: 'Milos Kerkez', age: 21, nat: 'HUN', pos: 'LB', sec: ['LM'], ovr: 86, pot: 91, contract: 5 },
  { name: 'Giorgi Mamardashvili', age: 25, nat: 'GEO', pos: 'GK', ovr: 86, pot: 90, contract: 5 },
  { name: 'Andrew Robertson', age: 31, nat: 'SCO', pos: 'LB', ovr: 85, pot: 85, contract: 2 },
  { name: 'Curtis Jones', age: 24, nat: 'ENG', pos: 'CM', sec: ['CAM', 'CDM'], ovr: 85, pot: 88, contract: 3 },
  { name: 'Conor Bradley', age: 22, nat: 'NIR', pos: 'RB', sec: ['RM'], ovr: 84, pot: 89, contract: 4 },
  { name: 'Federico Chiesa', age: 28, nat: 'ITA', pos: 'RW', sec: ['LW', 'ST'], ovr: 84, pot: 85, contract: 3 },
  { name: 'Joe Gomez', age: 28, nat: 'ENG', pos: 'CB', sec: ['RB', 'LB'], ovr: 83, pot: 83, contract: 3 },
  { name: 'Wataru Endo', age: 32, nat: 'JPN', pos: 'CDM', sec: ['CM', 'CB'], ovr: 82, pot: 82, contract: 2 },
  { name: 'Giovanni Leoni', age: 18, nat: 'ITA', pos: 'CB', ovr: 79, pot: 90, contract: 5 },
  { name: 'Stefan Bajčetić', age: 21, nat: 'ESP', pos: 'CDM', sec: ['CM'], ovr: 79, pot: 87, contract: 3 },
  { name: 'Rio Ngumoha', age: 17, nat: 'ENG', pos: 'LW', sec: ['RW', 'CAM'], ovr: 77, pot: 92, contract: 4 },
  { name: 'Trey Nyoni', age: 18, nat: 'ENG', pos: 'CM', sec: ['CAM'], ovr: 75, pot: 88, contract: 4 },
  { name: 'Freddie Woodman', age: 28, nat: 'ENG', pos: 'GK', ovr: 76, pot: 76, contract: 2 },
];

const EVERTON_ROSTER: RosterEntry[] = [
  { name: 'Jordan Pickford', age: 31, nat: 'ENG', pos: 'GK', ovr: 87, pot: 87, contract: 3 },
  { name: 'Jarrad Branthwaite', age: 23, nat: 'ENG', pos: 'CB', ovr: 86, pot: 91, contract: 4 },
  { name: 'Iliman Ndiaye', age: 25, nat: 'SEN', pos: 'LW', sec: ['CAM', 'ST'], ovr: 85, pot: 88, contract: 4 },
  { name: 'Jack Grealish', age: 30, nat: 'ENG', pos: 'LW', sec: ['CAM', 'LM'], ovr: 85, pot: 85, contract: 2 },
  { name: 'Kiernan Dewsbury-Hall', age: 27, nat: 'ENG', pos: 'CM', sec: ['CAM', 'CDM'], ovr: 84, pot: 85, contract: 4 },
  { name: 'James Tarkowski', age: 32, nat: 'ENG', pos: 'CB', ovr: 83, pot: 83, contract: 2 },
  { name: 'Vitalii Mykolenko', age: 26, nat: 'UKR', pos: 'LB', ovr: 83, pot: 85, contract: 3 },
  { name: 'Dwight McNeil', age: 25, nat: 'ENG', pos: 'LM', sec: ['LW', 'CAM'], ovr: 83, pot: 85, contract: 3 },
  { name: 'Idrissa Gueye', age: 36, nat: 'SEN', pos: 'CDM', sec: ['CM'], ovr: 82, pot: 82, contract: 1 },
  { name: 'James Garner', age: 24, nat: 'ENG', pos: 'CM', sec: ['CDM', 'RB'], ovr: 82, pot: 86, contract: 3 },
  { name: 'Thierno Barry', age: 23, nat: 'FRA', pos: 'ST', ovr: 82, pot: 88, contract: 5 },
  { name: 'Jake O’Brien', age: 24, nat: 'IRL', pos: 'CB', sec: ['RB'], ovr: 82, pot: 86, contract: 4 },
  { name: 'Tyler Dibling', age: 19, nat: 'ENG', pos: 'RW', sec: ['CAM', 'RM'], ovr: 81, pot: 90, contract: 5 },
  { name: 'Carlos Alcaraz', age: 22, nat: 'ARG', pos: 'CAM', sec: ['CM', 'RW'], ovr: 81, pot: 86, contract: 4 },
  { name: 'Beto', age: 27, nat: 'GNB', pos: 'ST', ovr: 81, pot: 82, contract: 3 },
  { name: 'Tim Iroegbunam', age: 22, nat: 'ENG', pos: 'CDM', sec: ['CM'], ovr: 79, pot: 85, contract: 4 },
  { name: 'Merlin Röhl', age: 23, nat: 'GER', pos: 'CM', sec: ['CAM'], ovr: 80, pot: 86, contract: 4 },
  { name: 'Nathan Patterson', age: 24, nat: 'SCO', pos: 'RB', ovr: 79, pot: 83, contract: 3 },
  { name: 'Michael Keane', age: 32, nat: 'ENG', pos: 'CB', ovr: 79, pot: 79, contract: 2 },
  { name: 'Adam Aznou', age: 19, nat: 'MAR', pos: 'LB', sec: ['LM'], ovr: 77, pot: 87, contract: 5 },
  { name: 'Séamus Coleman', age: 37, nat: 'IRL', pos: 'RB', ovr: 76, pot: 76, contract: 1 },
  { name: 'Mark Travers', age: 26, nat: 'IRL', pos: 'GK', ovr: 78, pot: 80, contract: 3 },
  { name: 'Tom King', age: 30, nat: 'WAL', pos: 'GK', ovr: 73, pot: 73, contract: 2 },
  { name: 'Harrison Armstrong', age: 18, nat: 'ENG', pos: 'CM', ovr: 74, pot: 85, contract: 4 },
];

const BURNLEY_ROSTER: RosterEntry[] = [
  { name: 'Maxime Estève', age: 23, nat: 'FRA', pos: 'CB', ovr: 82, pot: 87, contract: 4 },
  { name: 'Florentino Luís', age: 26, nat: 'POR', pos: 'CDM', sec: ['CM'], ovr: 82, pot: 85, contract: 4 },
  { name: 'Lesley Ugochukwu', age: 21, nat: 'FRA', pos: 'CDM', sec: ['CM'], ovr: 81, pot: 87, contract: 5 },
  { name: 'Quilindschy Hartman', age: 23, nat: 'NED', pos: 'LB', sec: ['LM'], ovr: 81, pot: 86, contract: 4 },
  { name: 'Kyle Walker', age: 35, nat: 'ENG', pos: 'RB', sec: ['CB'], ovr: 81, pot: 81, contract: 1 },
  { name: 'Martin Dúbravka', age: 36, nat: 'SVK', pos: 'GK', ovr: 80, pot: 80, contract: 2 },
  { name: 'Josh Cullen', age: 29, nat: 'IRL', pos: 'CM', sec: ['CDM'], ovr: 80, pot: 80, contract: 3 },
  { name: 'Marcus Edwards', age: 26, nat: 'ENG', pos: 'RW', sec: ['CAM', 'RM'], ovr: 80, pot: 82, contract: 4 },
  { name: 'Jaidon Anthony', age: 25, nat: 'ENG', pos: 'LW', sec: ['RW', 'LM'], ovr: 79, pot: 82, contract: 4 },
  { name: 'Lyle Foster', age: 25, nat: 'RSA', pos: 'ST', sec: ['LW'], ovr: 79, pot: 83, contract: 4 },
  { name: 'Armando Broja', age: 24, nat: 'ALB', pos: 'ST', ovr: 79, pot: 84, contract: 4 },
  { name: 'Zian Flemming', age: 27, nat: 'NED', pos: 'CAM', sec: ['ST', 'CF'], ovr: 79, pot: 80, contract: 4 },
  { name: 'Hannibal Mejbri', age: 22, nat: 'TUN', pos: 'CM', sec: ['CAM'], ovr: 78, pot: 84, contract: 4 },
  { name: 'Jacob Bruun Larsen', age: 27, nat: 'DEN', pos: 'LW', sec: ['RW'], ovr: 78, pot: 79, contract: 3 },
  { name: 'Loum Tchaouna', age: 22, nat: 'FRA', pos: 'RW', sec: ['ST'], ovr: 78, pot: 84, contract: 5 },
  { name: 'Hjalmar Ekdal', age: 27, nat: 'SWE', pos: 'CB', ovr: 78, pot: 79, contract: 3 },
  { name: 'Jordan Beyer', age: 25, nat: 'GER', pos: 'CB', ovr: 78, pot: 81, contract: 3 },
  { name: 'Axel Tuanzebe', age: 27, nat: 'COD', pos: 'CB', sec: ['RB'], ovr: 78, pot: 79, contract: 3 },
  { name: 'Lucas Pires', age: 24, nat: 'BRA', pos: 'LB', ovr: 77, pot: 81, contract: 4 },
  { name: 'Connor Roberts', age: 30, nat: 'WAL', pos: 'RB', ovr: 77, pot: 77, contract: 2 },
  { name: 'Josh Laurent', age: 30, nat: 'ENG', pos: 'CM', sec: ['CDM'], ovr: 77, pot: 77, contract: 2 },
  { name: 'Mike Trésor', age: 26, nat: 'BEL', pos: 'LW', sec: ['CAM'], ovr: 77, pot: 80, contract: 3 },
  { name: 'Max Weiß', age: 21, nat: 'GER', pos: 'GK', ovr: 76, pot: 84, contract: 5 },
  { name: 'Václav Hladký', age: 34, nat: 'CZE', pos: 'GK', ovr: 75, pot: 75, contract: 2 },
];

function buildPlayer(clubId: string, idx: number, r: RosterEntry): Player {
  const id = `${clubId}-p${String(idx + 1).padStart(2, '0')}`;
  const pot = Math.max(r.ovr, r.pot ?? r.ovr);
  const clamp = (v: number) => Math.max(16, Math.min(99, Math.round(v)));
  const stats =
    r.pos === 'GK'
      ? { atk: 22, mid: 34, def: 40, gk: clamp(r.ovr + 2) }
      : ['CB', 'LB', 'RB'].includes(r.pos)
      ? { atk: clamp(r.ovr - 18), mid: clamp(r.ovr - 8), def: clamp(r.ovr + 2), gk: 16 }
      : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(r.pos)
      ? { atk: clamp(r.ovr - 6), mid: clamp(r.ovr + 2), def: clamp(r.ovr - 8), gk: 16 }
      : { atk: clamp(r.ovr + 3), mid: clamp(r.ovr - 9), def: clamp(r.ovr - 24), gk: 16 };

  const marketValue = computeGlobalMarketValue(r.ovr, r.age, r.pos, pot);
  const wage = computeRealisticWeeklyWage(marketValue, r.ovr, id);
  const growthRate: GrowthRate =
    pot - r.ovr >= 7 ? 'FAST' : r.age <= 22 && pot - r.ovr >= 4 ? 'FAST' : 'STANDARD';

  return {
    id,
    clubId,
    name: r.name,
    age: r.age,
    nationality: r.nat,
    isEu: isEuNationality(r.nat),
    isHomegrown: ['ENG', 'WAL', 'SCO', 'NIR'].includes(r.nat),
    position: r.pos,
    secondaryPositions: r.sec ?? [],
    adaptability: 76 + ((idx * 7) % 16),
    stats,
    overall: r.ovr,
    potential: pot,
    basePotential: pot,
    growthRate,
    stamina: 90,
    morale: 76,
    form: 75,
    marketValue,
    wage,
    contractYears: r.contract ?? 3,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
}

const engPath = path.resolve(process.cwd(), 'public/data/packs/eng.json');
const data = JSON.parse(fs.readFileSync(engPath, 'utf8')) as {
  leagues: unknown[];
  clubs: Club[];
  players: Player[];
};

const replacements: Record<
  string,
  {
    roster: RosterEntry[];
    reputation: number;
    budget: number;
    formation: '4-3-3' | '4-2-3-1';
    facilities?: { stadium: number; training: number; academy: number; commercial?: number };
  }
> = {
  liverpool: {
    roster: LIVERPOOL_ROSTER,
    reputation: 94,
    budget: 275_000_000,
    formation: '4-2-3-1',
    facilities: { stadium: 19, training: 19, academy: 18, commercial: 19 },
  },
  everton: {
    roster: EVERTON_ROSTER,
    reputation: 85,
    budget: 88_000_000,
    formation: '4-2-3-1',
    facilities: { stadium: 16, training: 15, academy: 15, commercial: 15 },
  },
  burnley: {
    roster: BURNLEY_ROSTER,
    reputation: 81,
    budget: 58_000_000,
    formation: '4-2-3-1',
    facilities: { stadium: 13, training: 13, academy: 13, commercial: 12 },
  },
};

const targetIds = new Set(Object.keys(replacements));
const remainingPlayers = data.players.filter((p) => !p.clubId || !targetIds.has(p.clubId));
const addedPlayers: Player[] = [];

for (const [clubId, spec] of Object.entries(replacements)) {
  const club = data.clubs.find((c) => c.id === clubId);
  if (!club) throw new Error(`Club not found: ${clubId}`);

  const squad = spec.roster.map((entry, idx) => buildPlayer(clubId, idx, entry));
  addedPlayers.push(...squad);

  const totalWages = squad.reduce((s, p) => s + p.wage, 0);
  const { lineup, bench } = buildPureBestLineupForClub(spec.formation, squad, club.leagueId);
  club.reputation = spec.reputation;
  club.budget = spec.budget;
  club.wageBudget = Math.round((totalWages * 1.25) / 10_000) * 10_000;
  if (spec.facilities) club.facilities = spec.facilities;
  club.tactics = {
    formation: spec.formation,
    mentality: clubId === 'liverpool' ? 'ATT' : 'BAL',
    lineup,
    bench,
  };

  const avgTop11 =
    [...squad]
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 11)
      .reduce((s, p) => s + p.overall, 0) / 11;
  console.log(
    `[FIXED] ${club.name}: ${squad.length} players | rep=${club.reputation} | budget=€${(
      club.budget / 1e6
    ).toFixed(1)}M | Top-11 avg OVR=${avgTop11.toFixed(1)}`
  );
}

data.players = [...remainingPlayers, ...addedPlayers];
fs.writeFileSync(engPath, JSON.stringify(data));

// Bump generatedAt in public/data/packs/index.json so browser immediately picks up updated eng.json
const indexPath = path.resolve(process.cwd(), 'public/data/packs/index.json');
if (fs.existsSync(indexPath)) {
  const idx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  idx.generatedAt = new Date().toISOString();
  fs.writeFileSync(indexPath, JSON.stringify(idx, null, 2));
}
console.log('Saved eng.json and bumped packs/index.json!');
