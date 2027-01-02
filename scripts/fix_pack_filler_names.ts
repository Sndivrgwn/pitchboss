import fs from 'node:fs';
import path from 'node:path';
import { STATIC_COUNTRY_NAME_POOLS, SURNAME_PARTICLES } from '../lib/constants/namePools';

const PACKS_DIR = path.resolve(process.cwd(), 'public/data/packs');

const SYNTHETIC_ANGLO_FIRST = new Set([
  'Josh', 'Liam', 'Joe', 'Connor', 'Callum', 'Dan', 'Charlie', 'Jack', 'Jamie', 'Max',
  'George', 'Tom', 'Ben', 'Alfie', 'Ethan', 'Oliver', 'Sam', 'Harry', 'Ryan', 'Luke',
]);

const SYNTHETIC_ANGLO_LAST = new Set([
  'Turner', 'Thompson', 'Hughes', 'Carter', 'Taylor', 'Wilson', 'Walker', 'Green', 'Roberts', 'Bennett',
  'Evans', 'Hall', 'Smith', 'Ward', 'Clarke', 'Wright', 'White', 'Thomas', 'Edwards', 'Brown',
]);

const ANGLO_NATS = new Set([
  'ENG', 'SCO', 'WAL', 'NIR', 'IRL', 'USA', 'CAN', 'AUS', 'NZL',
  'JAM', 'TRI', 'BAR', 'GUY', 'BER', 'GIB', 'MLT', 'RSA',
]);

function isSyntheticAngloFiller(name: string, nat: string): boolean {
  if (!name || !nat || ANGLO_NATS.has(nat)) return false;
  const parts = name.trim().split(/\s+/);
  return parts.length === 2 && SYNTHETIC_ANGLO_FIRST.has(parts[0]) && SYNTHETIC_ANGLO_LAST.has(parts[1]);
}

function parseRealName(fullName: string): { first: string; last: string } | null {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return null;
  let firstEnd = 1;
  if (parts.length >= 3 && SURNAME_PARTICLES.has(parts[0].toLowerCase())) {
    firstEnd = 2;
  }
  const first = parts.slice(0, firstEnd).join(' ');
  let lastStart = parts.length - 1;
  while (lastStart > firstEnd && SURNAME_PARTICLES.has(parts[lastStart - 1].toLowerCase())) {
    lastStart -= 1;
  }
  const last = parts.slice(lastStart).join(' ');
  if (!first || !last || first.toLowerCase() === last.toLowerCase()) return null;
  return { first, last };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 1) Read all packs and build authentic first/last pools per nationality from REAL DB players
const packFiles = fs
  .readdirSync(PACKS_DIR)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .sort();

const packsData = new Map<
  string,
  { players?: { id?: string; name?: string; nationality?: string }[] }
>();
const realPoolByNat = new Map<string, { first: Set<string>; last: Set<string> }>();
const existingNamesByNat = new Map<string, Set<string>>();

for (const file of packFiles) {
  const fullPath = path.join(PACKS_DIR, file);
  const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  packsData.set(file, data);

  for (const p of data.players ?? []) {
    const nat = String(p.nationality || '').toUpperCase();
    const name = String(p.name || '').trim();
    if (!nat || !name) continue;
    if (isSyntheticAngloFiller(name, nat)) continue;

    if (!existingNamesByNat.has(nat)) existingNamesByNat.set(nat, new Set());
    existingNamesByNat.get(nat)!.add(name);

    const parsed = parseRealName(name);
    if (!parsed) continue;
    let pool = realPoolByNat.get(nat);
    if (!pool) {
      pool = { first: new Set(), last: new Set() };
      realPoolByNat.set(nat, pool);
    }
    pool.first.add(parsed.first);
    pool.last.add(parsed.last);
  }
}

// Merge curated static pools as enrichment (keeping real DB names primary!)
for (const [nat, sp] of Object.entries(STATIC_COUNTRY_NAME_POOLS)) {
  let pool = realPoolByNat.get(nat);
  if (!pool) {
    pool = { first: new Set(), last: new Set() };
    realPoolByNat.set(nat, pool);
  }
  for (const f of sp.first) pool.first.add(f);
  for (const l of sp.last) pool.last.add(l);
}

// 2) Replace synthetic Anglo fillers in every pack with authentic mixed names from their own nationality
let totalReplaced = 0;
let packsUpdated = 0;
const samples: string[] = [];

for (const file of packFiles) {
  const data = packsData.get(file);
  if (!data) continue;
  let changed = false;

  for (const p of data.players ?? []) {
    const nat = String(p.nationality || '').toUpperCase();
    const oldName = String(p.name || '').trim();
    if (!isSyntheticAngloFiller(oldName, nat)) continue;

    const poolEntry = realPoolByNat.get(nat);
    if (!poolEntry || poolEntry.first.size < 2 || poolEntry.last.size < 2) continue;

    const firstArr = Array.from(poolEntry.first);
    const lastArr = Array.from(poolEntry.last);
    const used = existingNamesByNat.get(nat) ?? new Set<string>();
    existingNamesByNat.set(nat, used);

    const seed = hashSeed(`${p.id}:${nat}`);
    let nextName = oldName;
    for (let attempt = 0; attempt < 40; attempt++) {
      const fi = (seed + attempt * 7) % firstArr.length;
      const li = (Math.imul(seed ^ 0x9e3779b9, attempt + 1) >>> 0) % lastArr.length;
      const fn = firstArr[fi];
      const ln = lastArr[li];
      if (fn.toLowerCase() === ln.toLowerCase()) continue;
      const candidate = `${fn} ${ln}`;
      if (!used.has(candidate)) {
        nextName = candidate;
        break;
      }
    }
    if (nextName === oldName) {
      const fn = firstArr[seed % firstArr.length];
      const ln = lastArr[(seed >>> 8) % lastArr.length];
      nextName = `${fn} ${ln}`;
    }

    used.add(nextName);
    p.name = nextName;
    changed = true;
    totalReplaced += 1;
    if (samples.length < 16 && (nat === 'GRE' || nat === 'SRB' || nat === 'ROU' || nat === 'BLR' || nat === 'RUS')) {
      samples.push(`[${nat}] ${oldName} -> ${nextName}`);
    }
  }

  if (changed) {
    fs.writeFileSync(path.join(PACKS_DIR, file), JSON.stringify(data));
    packsUpdated += 1;
  }
}

// 3) Bump generatedAt in public/data/packs/index.json for cache busting
const indexPath = path.join(PACKS_DIR, 'index.json');
if (fs.existsSync(indexPath)) {
  const idx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  idx.generatedAt = new Date().toISOString();
  fs.writeFileSync(indexPath, JSON.stringify(idx, null, 2));
}

console.log(`Done! Replaced ${totalReplaced} Anglo-filler names across ${packsUpdated} packs.`);
console.log('Samples:\n  ' + samples.join('\n  '));
