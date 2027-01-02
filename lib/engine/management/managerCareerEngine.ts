import { getCountryByLeagueId } from '@/lib/constants/countries';
import type { Club, League } from '@/lib/types/game';
import type { JobOffer, ManagerProfile } from './economyEngine';

export type ManagerArchetype =
  | 'TACTICIAN'
  | 'YOUTH_DEVELOPER'
  | 'MOTIVATOR'
  | 'COMMERCIALIST';

export type ManagerPerkId =
  // Tactician
  | 'AWAY_MASTERMIND'
  | 'BIG_MATCH_BLUEPRINT'
  | 'ADAPTIVE_SHAPE'
  // Youth Developer
  | 'GOLDEN_GENERATION'
  | 'WONDERKID_MENTOR'
  | 'ACADEMY_LOYALTY'
  // Motivator
  | 'DERBY_FIRE'
  | 'NEVER_SAY_DIE'
  | 'FAN_FAVORITE'
  // Commercialist
  | 'SPONSOR_MAGNET'
  | 'HARD_BARGAINER'
  | 'BOARD_WHISPERER';

export interface TrophyRecord {
  id: string;
  season: string;
  clubId: string;
  clubName: string;
  competitionName: string;
  type: 'LEAGUE' | 'CUP' | 'CONTINENTAL' | 'SUPER_CUP' | 'PLAYOFF';
}

export interface ManagerCareerStint {
  clubId: string;
  clubName: string;
  leagueName: string;
  startSeason: string;
  endSeason?: string;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  bestRank?: number;
  trophies: number;
  exitReason: 'ACTIVE' | 'HIRED_AWAY' | 'RESIGNED' | 'SACKED';
}

export interface ManagerPerkMeta {
  id: ManagerPerkId;
  archetype: ManagerArchetype;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  maxTier: 3;
}

export interface ManagerArchetypeMeta {
  id: ManagerArchetype;
  nameId: string;
  nameEn: string;
  taglineId: string;
  taglineEn: string;
  passiveId: string;
  passiveEn: string;
  accentColor: string;
  perks: ManagerPerkMeta[];
}

export const MANAGER_ARCHETYPES: Record<ManagerArchetype, ManagerArchetypeMeta> = {
  TACTICIAN: {
    id: 'TACTICIAN',
    nameId: 'Ahli Taktik',
    nameEn: 'Tactician',
    taglineId: 'Menguasai papan catur taktik & disiplin posisi.',
    taglineEn: 'Master of tactical chess & positional discipline.',
    passiveId: 'Penalti out-of-position pemain berkurang 20%.',
    passiveEn: 'Reduces out-of-position penalty by 20%.',
    accentColor: '#2563eb',
    perks: [
      {
        id: 'AWAY_MASTERMIND',
        archetype: 'TACTICIAN',
        nameId: 'Master Tandang',
        nameEn: 'Away Mastermind',
        descId: '+0.6 / +1.2 / +1.8 kekuatan tim saat bermain tandang.',
        descEn: '+0.6 / +1.2 / +1.8 team strength in away matches.',
        maxTier: 3,
      },
      {
        id: 'BIG_MATCH_BLUEPRINT',
        archetype: 'TACTICIAN',
        nameId: 'Cetak Biru Laga Besar',
        nameEn: 'Big Match Blueprint',
        descId: '+0.8 / +1.6 / +2.4 efektivitas melawan klub bereputasi lebih tinggi.',
        descEn: '+0.8 / +1.6 / +2.4 effectiveness against higher-reputation clubs.',
        maxTier: 3,
      },
      {
        id: 'ADAPTIVE_SHAPE',
        archetype: 'TACTICIAN',
        nameId: 'Bentuk Adaptif',
        nameEn: 'Adaptive Shape',
        descId: 'Kurangi penalti posisi tambahan +8% / +16% / +24%.',
        descEn: 'Further reduces positional penalty by +8% / +16% / +24%.',
        maxTier: 3,
      },
    ],
  },
  YOUTH_DEVELOPER: {
    id: 'YOUTH_DEVELOPER',
    nameId: 'Pembina Wonderkid',
    nameEn: 'Youth Developer',
    taglineId: 'Membangun dinasti dari akademi & bintang muda.',
    taglineEn: 'Builds dynasties through academy talent & wonderkids.',
    passiveId: 'Kecepatan perkembangan pemain U-21 meningkat +12%.',
    passiveEn: 'U-21 player development speed increased by +12%.',
    accentColor: '#059669',
    perks: [
      {
        id: 'GOLDEN_GENERATION',
        archetype: 'YOUTH_DEVELOPER',
        nameId: 'Generasi Emas',
        nameEn: 'Golden Generation',
        descId: '+2 / +4 / +6 potensi rata-rata prospek akademi baru.',
        descEn: '+2 / +4 / +6 average potential for new academy prospects.',
        maxTier: 3,
      },
      {
        id: 'WONDERKID_MENTOR',
        archetype: 'YOUTH_DEVELOPER',
        nameId: 'Mentor Wonderkid',
        nameEn: 'Wonderkid Mentor',
        descId: '+8% / +16% / +24% tambahan progres latihan pemain usia ≤ 21.',
        descEn: '+8% / +16% / +24% extra training growth for players aged ≤ 21.',
        maxTier: 3,
      },
      {
        id: 'ACADEMY_LOYALTY',
        archetype: 'YOUTH_DEVELOPER',
        nameId: 'Loyalitas Akademi',
        nameEn: 'Academy Loyalty',
        descId: 'Potongan -6% / -12% / -18% tuntutan gaji alumni akademi saat perpanjangan.',
        descEn: '-6% / -12% / -18% wage demands from academy graduates on renewal.',
        maxTier: 3,
      },
    ],
  },
  MOTIVATOR: {
    id: 'MOTIVATOR',
    nameId: 'Motivator Ulung',
    nameEn: 'Motivator',
    taglineId: 'Menyalakan mental juara, ruang ganti & atmosfer stadion.',
    taglineEn: 'Ignites winning mentality, dressing room spirit & stadium roar.',
    passiveId: 'Pemulihan morale & stamina pasca-laga meningkat +10%.',
    passiveEn: 'Post-match morale & stamina recovery boosted by +10%.',
    accentColor: '#ea580c',
    perks: [
      {
        id: 'DERBY_FIRE',
        archetype: 'MOTIVATOR',
        nameId: 'Api Derbi',
        nameEn: 'Derby Fire',
        descId: '+1.0 / +2.0 / +3.0 dorongan kekuatan & mental di laga Derby/Final.',
        descEn: '+1.0 / +2.0 / +3.0 strength & grit boost in Derbies & Finals.',
        maxTier: 3,
      },
      {
        id: 'NEVER_SAY_DIE',
        archetype: 'MOTIVATOR',
        nameId: 'Pantang Menyerah',
        nameEn: 'Never Say Die',
        descId: '+0.6 / +1.2 / +1.8 peluang gol balasan saat tertinggal di babak kedua.',
        descEn: '+0.6 / +1.2 / +1.8 comeback boost when trailing in the 2nd half.',
        maxTier: 3,
      },
      {
        id: 'FAN_FAVORITE',
        archetype: 'MOTIVATOR',
        nameId: 'Idola Suporter',
        nameEn: 'Fan Favorite',
        descId: '+1 / +2 / +3 bonus Fan Mood saat menang & redam amarah saat kalah.',
        descEn: '+1 / +2 / +3 Fan Mood gain on wins & softer drops on losses.',
        maxTier: 3,
      },
    ],
  },
  COMMERCIALIST: {
    id: 'COMMERCIALIST',
    nameId: 'Arsitek Bisnis',
    nameEn: 'Commercialist',
    taglineId: 'Mengoptimalkan sponsor, negosiasi & stabilitas direksi.',
    taglineEn: 'Maximizes sponsorships, transfer deals & boardroom trust.',
    passiveId: 'Pemasukan sponsor baru & merchandise meningkat +8%.',
    passiveEn: 'New sponsorship deals & merchandise revenue boosted by +8%.',
    accentColor: '#7c3aed',
    perks: [
      {
        id: 'SPONSOR_MAGNET',
        archetype: 'COMMERCIALIST',
        nameId: 'Magnet Sponsor',
        nameEn: 'Sponsor Magnet',
        descId: '+5% / +10% / +15% nilai kontrak sponsor tambahan.',
        descEn: '+5% / +10% / +15% extra sponsorship contract value.',
        maxTier: 3,
      },
      {
        id: 'HARD_BARGAINER',
        archetype: 'COMMERCIALIST',
        nameId: 'Negosiator Ulung',
        nameEn: 'Hard Bargainer',
        descId: '-4% / -8% / -12% tuntutan biaya transfer & gaji saat rekrut pemain.',
        descEn: '-4% / -8% / -12% transfer fee & wage demands when signing players.',
        maxTier: 3,
      },
      {
        id: 'BOARD_WHISPERER',
        archetype: 'COMMERCIALIST',
        nameId: 'Kepercayaan Direksi',
        nameEn: 'Board Whisperer',
        descId: '+5 / +10 / +15 ketahanan pilar finansial & redam tekanan direksi.',
        descEn: '+5 / +10 / +15 finance pillar resilience & softer board pressure.',
        maxTier: 3,
      },
    ],
  },
};

export interface ManagerModifiers {
  oopPenaltyReductionPct: number; // 0..0.44
  awayStrengthBonus: number;
  bigMatchStrengthBonus: number;
  derbyStrengthBonus: number;
  comebackSecondHalfBonus: number;
  youthGrowthMult: number; // 1.0..1.36
  academyPotentialBonus: number; // 0..6
  academyRenewalDiscountPct: number; // 0..0.18
  postMatchRecoveryBonusPct: number; // 0..0.10
  fanMoodWinBonus: number; // 0..3
  fanMoodLossBuffer: number; // 0..2
  sponsorValueMult: number; // 1.0..1.23
  merchandiseValueMult: number; // 1.0..1.08
  transferDemandDiscountPct: number; // 0..0.12
  boardFinanceBonus: number; // 0..15
  boardPressureDampener: number; // 1.0 down to 0.82
}

export function computeManagerModifiers(profile?: ManagerProfile | null): ManagerModifiers {
  const arch = profile?.archetype;
  const perks = profile?.perks ?? {};
  const tier = (id: ManagerPerkId) => Math.max(0, Math.min(3, perks[id] ?? 0));

  const oopPenaltyReductionPct =
    (arch === 'TACTICIAN' ? 0.2 : 0) + tier('ADAPTIVE_SHAPE') * 0.08;
  const awayStrengthBonus = tier('AWAY_MASTERMIND') * 0.6;
  const bigMatchStrengthBonus = tier('BIG_MATCH_BLUEPRINT') * 0.8;
  const derbyStrengthBonus = tier('DERBY_FIRE') * 1.0;
  const comebackSecondHalfBonus = tier('NEVER_SAY_DIE') * 0.6;

  const youthGrowthMult =
    1 + (arch === 'YOUTH_DEVELOPER' ? 0.12 : 0) + tier('WONDERKID_MENTOR') * 0.08;
  const academyPotentialBonus = tier('GOLDEN_GENERATION') * 2;
  const academyRenewalDiscountPct = tier('ACADEMY_LOYALTY') * 0.06;

  const postMatchRecoveryBonusPct = arch === 'MOTIVATOR' ? 0.1 : 0;
  const fanMoodWinBonus = tier('FAN_FAVORITE');
  const fanMoodLossBuffer = Math.min(2, Math.ceil(tier('FAN_FAVORITE') * 0.7));

  const sponsorValueMult =
    1 + (arch === 'COMMERCIALIST' ? 0.08 : 0) + tier('SPONSOR_MAGNET') * 0.05;
  const merchandiseValueMult = arch === 'COMMERCIALIST' ? 1.08 : 1;
  const transferDemandDiscountPct = tier('HARD_BARGAINER') * 0.04;
  const boardFinanceBonus = tier('BOARD_WHISPERER') * 5;
  const boardPressureDampener = Number((1 - tier('BOARD_WHISPERER') * 0.06).toFixed(2));

  return {
    oopPenaltyReductionPct,
    awayStrengthBonus,
    bigMatchStrengthBonus,
    derbyStrengthBonus,
    comebackSecondHalfBonus,
    youthGrowthMult,
    academyPotentialBonus,
    academyRenewalDiscountPct,
    postMatchRecoveryBonusPct,
    fanMoodWinBonus,
    fanMoodLossBuffer,
    sponsorValueMult,
    merchandiseValueMult,
    transferDemandDiscountPct,
    boardFinanceBonus,
    boardPressureDampener,
  };
}

/**
 * Save-safe normalizer for ManagerProfile.
 * Retroactively grants skillPoints for existing saves & migrates legacy string trophies.
 */
export function ensureManagerProfileDefaults(
  profile: ManagerProfile,
  currentClub?: Club,
  currentLeague?: League,
  currentSeason = '2026/27'
): ManagerProfile {
  const perks = { ...(profile.perks ?? {}) };
  const spentPoints = Object.values(perks).reduce((sum, v) => sum + (v ?? 0), 0);
  const expectedTotalPoints = Math.max(0, (profile.level ?? 1) - 1);
  const skillPoints =
    typeof profile.skillPoints === 'number' && Number.isFinite(profile.skillPoints)
      ? Math.max(0, profile.skillPoints)
      : Math.max(0, expectedTotalPoints - spentPoints);

  // Migrate legacy string trophies if trophyCabinet is missing
  let trophyCabinet: TrophyRecord[] = Array.isArray(profile.trophyCabinet)
    ? [...profile.trophyCabinet]
    : [];
  if (trophyCabinet.length === 0 && Array.isArray(profile.trophies) && profile.trophies.length > 0) {
    trophyCabinet = profile.trophies.map((label, idx) => {
      const lower = label.toLowerCase();
      const type: TrophyRecord['type'] =
        lower.includes('afc') || lower.includes('champions') || lower.includes('europa') || lower.includes('conference')
          ? 'CONTINENTAL'
          : lower.includes('super')
          ? 'SUPER_CUP'
          : lower.includes('playoff')
          ? 'PLAYOFF'
          : lower.includes('piala') || lower.includes('cup') || lower.includes('coppa') || lower.includes('copa') || lower.includes('pokal')
          ? 'CUP'
          : 'LEAGUE';
      const seasonMatch = label.match(/\(([^)]+)\)/);
      return {
        id: `legacy-trophy-${idx}`,
        season: seasonMatch?.[1] ?? currentSeason,
        clubId: currentClub?.id ?? 'legacy',
        clubName: currentClub?.name ?? profile.clubsManaged?.[0] ?? 'Club',
        competitionName: label.replace(/\s*\([^)]+\)\s*$/, '').trim() || label,
        type,
      };
    });
  }

  let careerHistory: ManagerCareerStint[] = Array.isArray(profile.careerHistory)
    ? [...profile.careerHistory]
    : [];
  if (careerHistory.length === 0 && currentClub) {
    careerHistory = [
      {
        clubId: currentClub.id,
        clubName: currentClub.name,
        leagueName: currentLeague?.name ?? '',
        startSeason: currentSeason,
        matches: profile.matchesManaged ?? 0,
        wins: profile.wins ?? 0,
        draws: profile.draws ?? 0,
        losses: profile.losses ?? 0,
        trophies: trophyCabinet.length,
        exitReason: 'ACTIVE',
      },
    ];
  }

  return {
    ...profile,
    skillPoints,
    perks,
    trophyCabinet,
    careerHistory,
  };
}

export const MANAGER_XP_PER_LEVEL = 600;

/**
 * Awards cumulative XP (600 XP per level, matching PitchBoss legacy progression),
 * handles manager level-up, and grants 1 skill point per level gained.
 */
export function awardManagerXp(
  profile: ManagerProfile,
  xpGain: number,
  repDelta = 0
): ManagerProfile {
  const next = { ...profile };
  const prevLevel = next.level ?? 1;
  const xp = (next.xp ?? 0) + Math.max(0, Math.round(xpGain));
  const nextLevel = Math.max(prevLevel, 1 + Math.floor(xp / MANAGER_XP_PER_LEVEL));
  const gainedLevels = Math.max(0, nextLevel - prevLevel);

  next.xp = xp;
  next.level = nextLevel;
  next.skillPoints = (next.skillPoints ?? 0) + gainedLevels;
  if (repDelta !== 0) {
    next.reputation = Math.max(20, Math.min(99, (next.reputation ?? 45) + repDelta));
  }
  return next;
}

export function addTrophyToManagerProfile(
  profile: ManagerProfile,
  trophy: Omit<TrophyRecord, 'id'>
): ManagerProfile {
  const legacyLabel = `${trophy.competitionName} (${trophy.season})`;
  const existingCabinet = Array.isArray(profile.trophyCabinet) ? profile.trophyCabinet : [];
  const alreadyExists = existingCabinet.some(
    (t) =>
      t.season === trophy.season &&
      t.competitionName === trophy.competitionName &&
      t.clubId === trophy.clubId
  );
  if (alreadyExists) return profile;

  const nextCabinet: TrophyRecord[] = [
    {
      ...trophy,
      id: `trophy-${trophy.season}-${trophy.clubId}-${existingCabinet.length + 1}`,
    },
    ...existingCabinet,
  ];
  const nextLegacy = profile.trophies.includes(legacyLabel)
    ? profile.trophies
    : [...profile.trophies, legacyLabel];

  const nextHistory = (profile.careerHistory ?? []).map((stint) =>
    stint.exitReason === 'ACTIVE' && stint.clubId === trophy.clubId
      ? { ...stint, trophies: stint.trophies + 1 }
      : stint
  );

  return {
    ...profile,
    trophies: nextLegacy,
    trophyCabinet: nextCabinet,
    careerHistory: nextHistory,
  };
}

export function recordManagerStintChange(
  profile: ManagerProfile,
  newClub: Club,
  newLeagueName: string,
  season: string,
  exitReason: 'HIRED_AWAY' | 'RESIGNED' | 'SACKED'
): ManagerProfile {
  const history = (profile.careerHistory ?? []).map((stint) =>
    stint.exitReason === 'ACTIVE'
      ? { ...stint, endSeason: season, exitReason }
      : stint
  );
  history.unshift({
    clubId: newClub.id,
    clubName: newClub.name,
    leagueName: newLeagueName,
    startSeason: season,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    trophies: 0,
    exitReason: 'ACTIVE',
  });

  const clubsManaged = profile.clubsManaged.includes(newClub.name)
    ? profile.clubsManaged
    : [...profile.clubsManaged, newClub.name];

  return {
    ...profile,
    clubsManaged,
    careerHistory: history,
  };
}

export function inferClubPreferredArchetype(club: Club): ManagerArchetype {
  const acad = club.facilities?.academy ?? 1;
  const comm = club.facilities?.commercial ?? 1;
  if (club.reputation >= 80) return 'TACTICIAN';
  if (acad >= 4 && club.reputation < 80) return 'YOUTH_DEVELOPER';
  if (comm >= 4 || club.budget < 1_000_000) return 'COMMERCIALIST';
  return 'MOTIVATOR';
}

export function computeStyleMatchScore(
  managerArch: ManagerArchetype | undefined,
  clubPreferred: ManagerArchetype
): number {
  if (!managerArch) return 72;
  if (managerArch === clubPreferred) return 95;
  if (
    (managerArch === 'TACTICIAN' && clubPreferred === 'MOTIVATOR') ||
    (managerArch === 'YOUTH_DEVELOPER' && clubPreferred === 'COMMERCIALIST')
  ) {
    return 78;
  }
  return 65;
}

export interface JobMarketVacancy {
  id: string;
  clubId: string;
  clubName: string;
  leagueId: string;
  leagueName: string;
  reputation: number;
  budgetEur: number;
  currentRank: number;
  totalTeams: number;
  preferredArchetype: ManagerArchetype;
  styleMatchScore: number;
  acceptanceChancePct: number;
  reasonId: string;
  reasonEn: string;
}

/**
 * Generates Job Market vacancies from AI clubs currently underperforming their reputation
 * so the user can proactively apply for jobs (Journeyman mode).
 */
export function generateJobMarketVacancies(
  clubs: Club[],
  leagues: League[],
  standingsByLeague: Record<string, { clubId: string; rank: number }[]>,
  currentClubId: string,
  managerProfile: ManagerProfile
): JobMarketVacancy[] {
  const leagueMap = new Map(leagues.map((l) => [l.id, l]));
  const mgrRep = managerProfile.reputation ?? 45;
  const trophiesCount = managerProfile.trophyCabinet?.length ?? managerProfile.trophies?.length ?? 0;

  const candidates: JobMarketVacancy[] = [];

  for (const league of leagues) {
    const table = standingsByLeague[league.id];
    if (!table || table.length < 4) continue;
    const leagueClubs = clubs.filter((c) => c.leagueId === league.id && !c.isReserveTeam);
    const repOrder = [...leagueClubs].sort((a, b) => b.reputation - a.reputation);

    for (const row of table) {
      if (row.clubId === currentClubId) continue;
      const club = leagueClubs.find((c) => c.id === row.clubId);
      if (!club) continue;
      const expectedRank = repOrder.findIndex((c) => c.id === club.id) + 1;
      const underperformDelta = row.rank - expectedRank;
      // Clubs significantly below expectation or in bottom third are looking for a new boss
      if (underperformDelta < 3 && row.rank < Math.ceil(table.length * 0.72)) continue;
      // Filter to reachable range (not absurdly far above or below)
      if (club.reputation > mgrRep + 22 || club.reputation < Math.max(40, mgrRep - 25)) continue;

      const preferredArchetype = inferClubPreferredArchetype(club);
      const styleMatchScore = computeStyleMatchScore(managerProfile.archetype, preferredArchetype);

      const repGap = mgrRep - club.reputation;
      const rawChance =
        55 +
        repGap * 2.4 +
        (styleMatchScore - 70) * 0.6 +
        Math.min(18, trophiesCount * 4);
      const acceptanceChancePct = Math.max(12, Math.min(96, Math.round(rawChance)));

      candidates.push({
        id: `vacancy-${club.id}`,
        clubId: club.id,
        clubName: club.name,
        leagueId: league.id,
        leagueName: leagueMap.get(league.id)?.name ?? league.name,
        reputation: club.reputation,
        budgetEur: club.budget,
        currentRank: row.rank,
        totalTeams: table.length,
        preferredArchetype,
        styleMatchScore,
        acceptanceChancePct,
        reasonId:
          underperformDelta >= 4
            ? `Terpuruk di peringkat #${row.rank} (target #${expectedRank}); kursi pelatih terancam.`
            : `Sedang mencari arah baru di posisi #${row.rank}/${table.length}.`,
        reasonEn:
          underperformDelta >= 4
            ? `Struggling in #${row.rank} (expected #${expectedRank}); manager under heavy fire.`
            : `Looking for fresh leadership currently sitting #${row.rank}/${table.length}.`,
      });
    }
  }

  // Sort by closeness to manager reputation & underperformance, return up to 6 diverse vacancies
  return candidates
    .sort((a, b) => Math.abs(a.reputation - mgrRep) - Math.abs(b.reputation - mgrRep))
    .slice(0, 6);
}

/**
 * Evaluates a user's job application against a JobMarketVacancy.
 */
export function evaluateJobApplication(
  vacancy: JobMarketVacancy,
  managerProfile: ManagerProfile
): { accepted: boolean; offer?: JobOffer; messageId: string; messageEn: string } {
  const roll = Math.random() * 100;
  if (roll <= vacancy.acceptanceChancePct) {
    const offer: JobOffer = {
      id: `applied-${vacancy.clubId}-${Date.now()}`,
      clubId: vacancy.clubId,
      clubName: vacancy.clubName,
      leagueId: vacancy.leagueId,
      leagueName: vacancy.leagueName,
      budgetEur: vacancy.budgetEur,
      reputation: vacancy.reputation,
      preferredArchetype: vacancy.preferredArchetype,
      styleMatchScore: vacancy.styleMatchScore,
      reason: `Direksi ${vacancy.clubName} menerima lamaran Anda! Mereka yakin pengalaman dan gaya kepelatihan Anda cocok mengangkat klub.`,
    };
    return {
      accepted: true,
      offer,
      messageId: `Lamaran diterima! ${vacancy.clubName} menawarkan kontrak resmi kepada Anda.`,
      messageEn: `Application accepted! ${vacancy.clubName} have offered you the manager role.`,
    };
  }

  const gap = vacancy.reputation - (managerProfile.reputation ?? 45);
  return {
    accepted: false,
    messageId:
      gap > 8
        ? `${vacancy.clubName} menolak lamaran Anda — direksi menilai reputasi Anda belum cukup tinggi untuk tekanan klub ini.`
        : `${vacancy.clubName} memilih kandidat lain yang dinilai lebih sesuai dengan proyek mereka saat ini.`,
    messageEn:
      gap > 8
        ? `${vacancy.clubName} rejected your application — the board feels your reputation isn't high enough yet.`
        : `${vacancy.clubName} opted for another candidate better aligned with their current project.`,
  };
}

/**
 * Generates emergency rescue job offers when a manager is sacked so the career continues (Journeyman).
 */
export function generateEmergencyRescueOffers(
  clubs: Club[],
  leagues: League[],
  sackedClubId: string,
  managerProfile: ManagerProfile,
  currentLeagueId?: string
): JobOffer[] {
  const leagueNameMap = new Map(leagues.map((l) => [l.id, l.name]));
  const currentCountry = currentLeagueId ? getCountryByLeagueId(currentLeagueId).code : '';
  const mgrRep = managerProfile.reputation ?? 45;

  const eligible = clubs.filter(
    (c) =>
      c.id !== sackedClubId &&
      !c.isReserveTeam &&
      c.reputation <= Math.max(58, mgrRep - 2) &&
      c.reputation >= Math.max(38, mgrRep - 22)
  );

  const fallbackPool =
    eligible.length >= 3
      ? eligible
      : clubs
          .filter((c) => c.id !== sackedClubId && !c.isReserveTeam)
          .sort((a, b) => a.reputation - b.reputation)
          .slice(0, 12);

  const domestic = fallbackPool
    .filter((c) => getCountryByLeagueId(c.leagueId).code === currentCountry)
    .sort(() => Math.random() - 0.5);
  const abroad = fallbackPool
    .filter((c) => getCountryByLeagueId(c.leagueId).code !== currentCountry)
    .sort(() => Math.random() - 0.5);

  const picked: Club[] = [];
  if (domestic[0]) picked.push(domestic[0]);
  if (abroad[0]) picked.push(abroad[0]);
  if (domestic[1]) picked.push(domestic[1]);
  for (const c of [...abroad, ...domestic]) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.id === c.id)) picked.push(c);
  }

  return picked.map((c) => {
    const preferredArchetype = inferClubPreferredArchetype(c);
    const styleMatchScore = computeStyleMatchScore(managerProfile.archetype, preferredArchetype);
    return {
      id: `rescue-${c.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      clubId: c.id,
      clubName: c.name,
      leagueId: c.leagueId,
      leagueName: leagueNameMap.get(c.leagueId) ?? 'League',
      budgetEur: c.budget,
      reputation: c.reputation,
      preferredArchetype,
      styleMatchScore,
      isRescueOffer: true,
      reason: `Menawarkan kesempatan kedua untuk membangun ulang reputasi karier Anda di ${leagueNameMap.get(c.leagueId) ?? 'liga ini'}.`,
    };
  });
}
