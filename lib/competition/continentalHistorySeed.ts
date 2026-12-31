import type { AfcChampionRecord } from '@/lib/competition/afcContinentalEngine';
import type { UefaChampionRecord } from '@/lib/competition/uefaContinentalEngine';
import type { Club } from '@/lib/types/game';

interface SeedChampionEntry<TComp extends string> {
  season: string;
  competitionId: TComp;
  clubName: string;
  aliases?: string[];
}

const UEFA_CHAMPIONS_SEED: SeedChampionEntry<UefaChampionRecord['competitionId']>[] = [
  // UEFA Champions League (UCL)
  { season: '2024/2025', competitionId: 'UCL', clubName: 'Paris Saint-Germain', aliases: ['PSG'] },
  { season: '2023/2024', competitionId: 'UCL', clubName: 'Real Madrid' },
  { season: '2022/2023', competitionId: 'UCL', clubName: 'Manchester City', aliases: ['Man City'] },
  { season: '2021/2022', competitionId: 'UCL', clubName: 'Real Madrid' },
  { season: '2020/2021', competitionId: 'UCL', clubName: 'Chelsea' },
  { season: '2019/2020', competitionId: 'UCL', clubName: 'Bayern Munich', aliases: ['FC Bayern', 'Bayern München'] },
  { season: '2018/2019', competitionId: 'UCL', clubName: 'Liverpool' },
  { season: '2017/2018', competitionId: 'UCL', clubName: 'Real Madrid' },

  // UEFA Europa League (UEL)
  { season: '2024/2025', competitionId: 'UEL', clubName: 'Tottenham Hotspur', aliases: ['Tottenham', 'Spurs'] },
  { season: '2023/2024', competitionId: 'UEL', clubName: 'Atalanta' },
  { season: '2022/2023', competitionId: 'UEL', clubName: 'Sevilla' },
  { season: '2021/2022', competitionId: 'UEL', clubName: 'Eintracht Frankfurt', aliases: ['Frankfurt'] },
  { season: '2020/2021', competitionId: 'UEL', clubName: 'Villarreal' },
  { season: '2019/2020', competitionId: 'UEL', clubName: 'Sevilla' },

  // UEFA Conference League (UECL)
  { season: '2024/2025', competitionId: 'UECL', clubName: 'Chelsea' },
  { season: '2023/2024', competitionId: 'UECL', clubName: 'Olympiacos', aliases: ['Olympiakos'] },
  { season: '2022/2023', competitionId: 'UECL', clubName: 'West Ham United', aliases: ['West Ham'] },
  { season: '2021/2022', competitionId: 'UECL', clubName: 'AS Roma', aliases: ['Roma'] },

  // UEFA Super Cup
  { season: '2024/2025', competitionId: 'UEFA_SUPER_CUP', clubName: 'Real Madrid' },
  { season: '2023/2024', competitionId: 'UEFA_SUPER_CUP', clubName: 'Manchester City', aliases: ['Man City'] },
  { season: '2022/2023', competitionId: 'UEFA_SUPER_CUP', clubName: 'Real Madrid' },
  { season: '2021/2022', competitionId: 'UEFA_SUPER_CUP', clubName: 'Chelsea' },
];

const AFC_CHAMPIONS_SEED: SeedChampionEntry<AfcChampionRecord['competitionId']>[] = [
  // AFC Champions League Elite (ACLE / ex-ACL)
  { season: '2024/2025', competitionId: 'ACLE', clubName: 'Al-Ahli Saudi', aliases: ['Al Ahli', 'Al-Ahli'] },
  { season: '2023/2024', competitionId: 'ACLE', clubName: 'Al Ain', aliases: ['Al-Ain'] },
  { season: '2022/2023', competitionId: 'ACLE', clubName: 'Urawa Red Diamonds', aliases: ['Urawa Reds'] },
  { season: '2021', competitionId: 'ACLE', clubName: 'Al-Hilal', aliases: ['Al Hilal'] },
  { season: '2020', competitionId: 'ACLE', clubName: 'Ulsan HD', aliases: ['Ulsan Hyundai'] },

  // AFC Champions League Two (ACL2 / ex-AFC Cup)
  { season: '2024/2025', competitionId: 'ACL2', clubName: 'Sharjah', aliases: ['Sharjah FC'] },
  { season: '2023/2024', competitionId: 'ACL2', clubName: 'Central Coast Mariners' },
  { season: '2022', competitionId: 'ACL2', clubName: 'Al-Seeb', aliases: ['Al Seeb'] },
  { season: '2021', competitionId: 'ACL2', clubName: 'Al-Muharraq', aliases: ['Muharraq'] },

  // AFC Challenge League (ACGL)
  { season: '2024/2025', competitionId: 'ACGL', clubName: 'FK Arkadag', aliases: ['Arkadag'] },
];

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function findClubMatch(clubs: Club[], clubName: string, aliases: string[] = []): Club | undefined {
  const targets = [clubName, ...aliases].map(normalizeName);
  for (const t of targets) {
    const exact = clubs.find((c) => normalizeName(c.name) === t);
    if (exact) return exact;
  }
  for (const t of targets) {
    const partial = clubs.find((c) => {
      const cn = normalizeName(c.name);
      return cn.includes(t) || t.includes(cn);
    });
    if (partial) return partial;
  }
  return undefined;
}

export function buildInitialUefaChampionsHistory(clubs: Club[] = []): UefaChampionRecord[] {
  return UEFA_CHAMPIONS_SEED.map((entry) => {
    const matched = clubs.length > 0 ? findClubMatch(clubs, entry.clubName, entry.aliases) : undefined;
    return {
      season: entry.season,
      competitionId: entry.competitionId,
      clubId: matched?.id ?? `seed-uefa-${normalizeName(entry.clubName)}`,
      clubName: matched?.name ?? entry.clubName,
    };
  });
}

export function buildInitialAfcChampionsHistory(clubs: Club[] = []): AfcChampionRecord[] {
  return AFC_CHAMPIONS_SEED.map((entry) => {
    const matched = clubs.length > 0 ? findClubMatch(clubs, entry.clubName, entry.aliases) : undefined;
    return {
      season: entry.season,
      competitionId: entry.competitionId,
      clubId: matched?.id ?? `seed-afc-${normalizeName(entry.clubName)}`,
      clubName: matched?.name ?? entry.clubName,
    };
  });
}

/**
 * Save-safe merger: preserves all played career champions at the top and appends
 * any historical seed entries that are not yet present in the save file.
 */
export function mergeChampionsHistory<
  T extends { season: string; competitionId: string; clubId: string; clubName: string },
>(existing: T[] | undefined, seed: T[]): T[] {
  const current = existing ?? [];
  const seen = new Set(current.map((r) => `${r.competitionId}:${r.season}`));
  const merged = [...current];
  for (const s of seed) {
    const key = `${s.competitionId}:${s.season}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(s);
    }
  }
  return merged;
}
