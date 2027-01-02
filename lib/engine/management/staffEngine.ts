import {
  STAFF_ROLES,
  type Club,
  type ClubStaffMember,
  type StaffAutomationConfig,
  type StaffRole,
} from '@/lib/types/game';

export const ALL_STAFF_ROLES: readonly StaffRole[] = STAFF_ROLES;

export const DEFAULT_STAFF_AUTOMATION: StaffAutomationConfig = {
  commercialAutoAcceptSponsors: false,
  commercialSponsorStrategy: 'BALANCED',
  dofAutoTransfer: false,
  dofMaxBudgetSharePct: 35,
  dofAutoSellListed: true,
};

export interface StaffRoleMeta {
  role: StaffRole;
  labelId: string;
  labelEn: string;
  shortId: string;
  shortEn: string;
  descId: string;
  descEn: string;
  effectTextId: (ovr: number) => string;
  effectTextEn: (ovr: number) => string;
}

export const STAFF_ROLE_META: Record<StaffRole, StaffRoleMeta> = {
  ASSISTANT_MANAGER: {
    role: 'ASSISTANT_MANAGER',
    labelId: 'Asisten Pelatih',
    labelEn: 'Assistant Manager',
    shortId: 'Asisten',
    shortEn: 'Asst Mgr',
    descId: 'Memperkuat kesiapan taktik & sharpness tim utama saat pertandingan.',
    descEn: 'Boosts tactical sharpness & matchday execution for the senior squad.',
    effectTextId: (ovr) => `Match Sharpness +${(((ovr - 50) / 49) * 0.85 + 0.1).toFixed(2)}`,
    effectTextEn: (ovr) => `Match Sharpness +${(((ovr - 50) / 49) * 0.85 + 0.1).toFixed(2)}`,
  },
  HEAD_OF_YOUTH: {
    role: 'HEAD_OF_YOUTH',
    labelId: 'Pelatih U-21 / Kepala Akademi',
    labelEn: 'Head of Youth (U-21 Coach)',
    shortId: 'Pelatih U-21',
    shortEn: 'U-21 Coach',
    descId: 'Memimpin skuad di Liga U-21, menaikkan kualitas intake & tumbuh prospek.',
    descEn: 'Manages the U-21 League squad, raises youth intake & academy growth.',
    effectTextId: (ovr) => `Taktik U-21 +${Math.round((ovr - 50) / 5)} • Intake & Tumbuh +${Math.round((ovr - 50) * 0.7)}%`,
    effectTextEn: (ovr) => `U-21 Tactics +${Math.round((ovr - 50) / 5)} • Intake & Growth +${Math.round((ovr - 50) * 0.7)}%`,
  },
  TECHNICAL_COACH: {
    role: 'TECHNICAL_COACH',
    labelId: 'Pelatih Teknik',
    labelEn: 'Technical Coach',
    shortId: 'Teknik',
    shortEn: 'Tech Coach',
    descId: 'Mempercepat pertumbuhan OVR outfield & memangkas durasi Latihan Posisi.',
    descEn: 'Accelerates weekly outfield OVR growth & shortens Position Retraining.',
    effectTextId: (ovr) => `Tumbuh OVR +${Math.round(8 + (ovr - 50) * 0.8)}% • Retrain -${ovr >= 82 ? 2 : 1} pekan`,
    effectTextEn: (ovr) => `OVR Growth +${Math.round(8 + (ovr - 50) * 0.8)}% • Retrain -${ovr >= 82 ? 2 : 1} wks`,
  },
  GK_COACH: {
    role: 'GK_COACH',
    labelId: 'Pelatih Kiper',
    labelEn: 'Goalkeeping Coach',
    shortId: 'Kiper',
    shortEn: 'GK Coach',
    descId: 'Mempercepat perkembangan kiper & meningkatkan rating penyelamatan GK saat laga.',
    descEn: 'Accelerates GK development & boosts goalkeeper shot-stopping on matchday.',
    effectTextId: (ovr) => `Tumbuh GK +${Math.round(15 + (ovr - 50) * 0.95)}% • Efektif GK +${(0.4 + ((ovr - 50) / 49) * 2.1).toFixed(1)}`,
    effectTextEn: (ovr) => `GK Growth +${Math.round(15 + (ovr - 50) * 0.95)}% • Match GK +${(0.4 + ((ovr - 50) / 49) * 2.1).toFixed(1)}`,
  },
  FITNESS_COACH: {
    role: 'FITNESS_COACH',
    labelId: 'Pelatih Fisik',
    labelEn: 'Fitness Coach',
    shortId: 'Fisik',
    shortEn: 'Fitness',
    descId: 'Mempercepat pemulihan stamina mingguan & menjaga ketahanan fisik di babak kedua.',
    descEn: 'Speeds up weekly stamina recovery & reduces late-game fatigue drain.',
    effectTextId: (ovr) => `Pulih Stamina +${Math.round(2 + ((ovr - 50) / 49) * 6)}/mgg • Drain -${Math.round(4 + ((ovr - 50) / 49) * 14)}%`,
    effectTextEn: (ovr) => `Stamina Rec +${Math.round(2 + ((ovr - 50) / 49) * 6)}/wk • Drain -${Math.round(4 + ((ovr - 50) / 49) * 14)}%`,
  },
  HEAD_PHYSIO: {
    role: 'HEAD_PHYSIO',
    labelId: 'Kepala Medis (Physio)',
    labelEn: 'Head Physio',
    shortId: 'Medis',
    shortEn: 'Physio',
    descId: 'Menurunkan risiko cedera saat bertanding & mempercepat penyembuhan cedera.',
    descEn: 'Reduces matchday injury risk & speeds up weekly injury rehabilitation.',
    effectTextId: (ovr) => `Risiko Cedera -${Math.round(5 + ((ovr - 50) / 49) * 22)}% • Sembuh Cepat +${Math.round(10 + ((ovr - 50) / 49) * 35)}%`,
    effectTextEn: (ovr) => `Injury Risk -${Math.round(5 + ((ovr - 50) / 49) * 22)}% • Fast Heal +${Math.round(10 + ((ovr - 50) / 49) * 35)}%`,
  },
  COMMERCIAL_DIRECTOR: {
    role: 'COMMERCIAL_DIRECTOR',
    labelId: 'Direktur Komersial',
    labelEn: 'Commercial Director',
    shortId: 'Komersial',
    shortEn: 'Commercial',
    descId: 'Menaikkan nilai kontrak sponsor & bisa otomatis menerima/mengisi slot sponsor kosong.',
    descEn: 'Boosts sponsor deal values & can automatically accept/fill unlocked sponsor slots.',
    effectTextId: (ovr) => `Nilai Sponsor +${Math.round(3 + ((ovr - 50) / 49) * 15)}% • Opsi Auto-Sponsor`,
    effectTextEn: (ovr) => `Sponsor Value +${Math.round(3 + ((ovr - 50) / 49) * 15)}% • Auto-Sponsor Option`,
  },
  DIRECTOR_OF_FOOTBALL: {
    role: 'DIRECTOR_OF_FOOTBALL',
    labelId: 'Direktur Sepak Bola (DoF)',
    labelEn: 'Director of Football (DoF)',
    shortId: 'Dir. Bola',
    shortEn: 'DoF',
    descId: 'Beli pemain lebih murah, jual lebih mahal, & opsi delegasi otomatis bursa transfer!',
    descEn: 'Negotiates lower buying fees, higher selling bids, & optional auto-transfer delegation!',
    effectTextId: (ovr) =>
      `Beli -${Math.round(3 + ((ovr - 50) / 49) * 11)}% • Jual +${Math.round(3 + ((ovr - 50) / 49) * 12)}% • Opsi Handle Transfer`,
    effectTextEn: (ovr) =>
      `Buy -${Math.round(3 + ((ovr - 50) / 49) * 11)}% • Sell +${Math.round(3 + ((ovr - 50) / 49) * 12)}% • Auto-Transfer Option`,
  },
};

export function getStaffStarsFromOvr(ovr: number): 1 | 2 | 3 | 4 | 5 {
  if (ovr >= 88) return 5;
  if (ovr >= 80) return 4;
  if (ovr >= 72) return 3;
  if (ovr >= 64) return 2;
  return 1;
}

/**
 * OVR-scaled weekly staff wage (EUR), calibrated to PitchBoss's rebalanced economy:
 * - OVR 55 -> ~€750/wk
 * - OVR 65 -> ~€2,100/wk
 * - OVR 75 -> ~€6,500/wk
 * - OVR 85 -> ~€19,000/wk
 * - OVR 92 -> ~€38,000/wk
 */
export function computeStaffWeeklyWageEur(ovr: number): number {
  const clamped = Math.max(50, Math.min(99, Math.round(ovr)));
  const raw = 480 * Math.pow(1.124, clamped - 50);
  const step = raw >= 10_000 ? 500 : raw >= 2_000 ? 250 : 50;
  return Math.max(500, Math.min(60_000, Math.round(raw / step) * step));
}

export function computeStaffHiringFeeEur(ovr: number): number {
  const weekly = computeStaffWeeklyWageEur(ovr);
  // Roughly 35–140 weeks of salary depending on OVR prestige
  const mult = ovr >= 88 ? 160 : ovr >= 80 ? 115 : ovr >= 72 ? 75 : ovr >= 64 ? 48 : 32;
  const raw = weekly * mult;
  const step = raw >= 1_000_000 ? 50_000 : raw >= 100_000 ? 10_000 : 2_500;
  return Math.max(15_000, Math.round(raw / step) * step);
}

/**
 * Minimum club reputation required to convince an elite staff member to join.
 */
export function getMinClubRepForStaffOvr(ovr: number): number {
  if (ovr >= 90) return 82;
  if (ovr >= 84) return 75;
  if (ovr >= 78) return 68;
  if (ovr >= 72) return 60;
  return 0;
}

export function canClubHireStaff(club: Club, candidate: ClubStaffMember): { ok: boolean; reason?: string } {
  const minRep = getMinClubRepForStaffOvr(candidate.ovr);
  if (club.reputation < minRep) {
    return {
      ok: false,
      reason: `${candidate.name} (OVR ${candidate.ovr}) membutuhkan reputasi klub minimal ${minRep} (saat ini ${club.reputation}).`,
    };
  }
  if (club.budget < candidate.hiringFeeEur) {
    return {
      ok: false,
      reason: 'Anggaran kas klub tidak mencukupi untuk biaya perekrutan staf ini.',
    };
  }
  return { ok: true };
}

export interface ClubStaffEffects {
  assistantMatchWeight: number;
  headOfYouthOvr: number;
  youthGrowthBonus: number;
  technicalGrowthMult: number;
  retrainWeeksReduction: number;
  gkGrowthMult: number;
  gkMatchBonus: number;
  fitnessStaminaRecovery: number;
  fitnessDrainMult: number;
  physioInjuryRiskMult: number;
  physioFastHealChance: number;
  commercialSponsorMult: number;
  dofBuyDiscountMult: number;
  dofSellBonusMult: number;
  totalWeeklyStaffWagesEur: number;
}

export function getClubStaffEffects(
  staffMap?: Partial<Record<StaffRole, ClubStaffMember>>
): ClubStaffEffects {
  const s = staffMap ?? {};
  const ovrOf = (role: StaffRole): number => s[role]?.ovr ?? 0;
  const norm = (ovr: number) => (ovr > 0 ? Math.max(0, Math.min(1, (ovr - 50) / 49)) : 0);

  const asst = ovrOf('ASSISTANT_MANAGER');
  const hoy = ovrOf('HEAD_OF_YOUTH');
  const tech = ovrOf('TECHNICAL_COACH');
  const gk = ovrOf('GK_COACH');
  const fit = ovrOf('FITNESS_COACH');
  const phys = ovrOf('HEAD_PHYSIO');
  const comm = ovrOf('COMMERCIAL_DIRECTOR');
  const dof = ovrOf('DIRECTOR_OF_FOOTBALL');

  const totalWeeklyStaffWagesEur = Object.values(s).reduce(
    (acc, m) => acc + (m ? m.weeklyWageEur : 0),
    0
  );

  return {
    assistantMatchWeight: asst > 0 ? Number((0.1 + norm(asst) * 0.85).toFixed(2)) : 0,
    headOfYouthOvr: hoy > 0 ? hoy : 54,
    youthGrowthBonus: hoy > 0 ? Number((norm(hoy) * 0.7).toFixed(2)) : 0,
    technicalGrowthMult: tech > 0 ? Number((1.08 + norm(tech) * 0.4).toFixed(2)) : 1.0,
    retrainWeeksReduction: tech >= 82 ? 2 : tech >= 60 ? 1 : 0,
    gkGrowthMult: gk > 0 ? Number((1.15 + norm(gk) * 0.48).toFixed(2)) : 1.0,
    gkMatchBonus: gk > 0 ? Number((0.4 + norm(gk) * 2.1).toFixed(2)) : 0,
    fitnessStaminaRecovery: fit > 0 ? Math.round(2 + norm(fit) * 6) : 0,
    fitnessDrainMult: fit > 0 ? Number((0.96 - norm(fit) * 0.14).toFixed(2)) : 1.0,
    physioInjuryRiskMult: phys > 0 ? Number((0.95 - norm(phys) * 0.22).toFixed(2)) : 1.0,
    physioFastHealChance: phys > 0 ? Number((0.1 + norm(phys) * 0.35).toFixed(2)) : 0,
    commercialSponsorMult: comm > 0 ? Number((1.03 + norm(comm) * 0.15).toFixed(2)) : 1.0,
    dofBuyDiscountMult: dof > 0 ? Number((0.97 - norm(dof) * 0.11).toFixed(2)) : 1.0,
    dofSellBonusMult: dof > 0 ? Number((1.03 + norm(dof) * 0.12).toFixed(2)) : 1.0,
    totalWeeklyStaffWagesEur,
  };
}

// ---------------------------------------------------------------------------
// Season-Rotating Staff Market Generator (24 candidates = 3 per role)
// ---------------------------------------------------------------------------

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAFF_NAME_POOLS: { nat: string; first: string[]; last: string[] }[] = [
  { nat: 'IDN', first: ['Rahmad', 'Indra', 'Aji', 'Bima', 'Seto', 'Widodo', 'Hendri', 'Eko'], last: ['Darmawan', 'Sjafri', 'Santoso', 'Sakti', 'Nurdiyantoro', 'Putro', 'Prasetyo', 'Susanto'] },
  { nat: 'ESP', first: ['Carlos', 'Miguel', 'Javier', 'Unai', 'Mikel', 'Rubén', 'Diego'], last: ['Ortega', 'Mendoza', 'Vidal', 'Serrano', 'Navarro', 'Domínguez', 'Ramos'] },
  { nat: 'GER', first: ['Jürgen', 'Lukas', 'Stefan', 'Ralf', 'Markus', 'Tobias', 'Florian'], last: ['Weber', 'Keller', 'Hoffmann', 'Richter', 'Schulz', 'Bauer', 'Kramer'] },
  { nat: 'ITA', first: ['Marco', 'Roberto', 'Simone', 'Claudio', 'Fabio', 'Stefano', 'Massimo'], last: ['Conti', 'Moretti', 'Rossi', 'De Luca', 'Bianchi', 'Galli', 'Esposito'] },
  { nat: 'ENG', first: ['Graham', 'Steve', 'Eddie', 'Gareth', 'Sean', 'Paul', 'Michael'], last: ['Clarke', 'Cooper', 'Edwards', 'Harrison', 'Bennett', 'Walker', 'Taylor'] },
  { nat: 'NED', first: ['Erik', 'Arne', 'Peter', 'Frank', 'Ruud', 'Willem', 'Sander'], last: ['De Vries', 'Van Dijk', 'Bakker', 'Visser', 'Jansen', 'De Boer', 'Smit'] },
  { nat: 'POR', first: ['Nuno', 'Rúben', 'Sérgio', 'Tiago', 'Diogo', 'Paulo', 'Bruno'], last: ['Mendes', 'Ferreira', 'Silva', 'Costa', 'Almeida', 'Sousa', 'Oliveira'] },
  { nat: 'JPN', first: ['Hajime', 'Kenji', 'Takashi', 'Hiroshi', 'Makoto', 'Shinji'], last: ['Moriyasu', 'Nakamura', 'Kobayashi', 'Yamamoto', 'Tanaka', 'Sato'] },
  { nat: 'BRA', first: ['Dorival', 'Abel', 'Marcelo', 'Eduardo', 'Rafael', 'Filipe'], last: ['Ferreira', 'Pereira', 'Carvalho', 'Ribeiro', 'Martins', 'Barbosa'] },
  { nat: 'FRA', first: ['Didier', 'Christophe', 'Julien', 'Antoine', 'Laurent', 'Thierry'], last: ['Deschamps', 'Galtier', 'Moreau', 'Blanc', 'Garnier', 'Mercier'] },
  { nat: 'TUR', first: ['Fatih', 'Okan', 'Sergen', 'Emre', 'Abdullah', 'İsmail'], last: ['Terim', 'Buruk', 'Yalçın', 'Avcı', 'Kartal', 'Yılmaz'] },
  { nat: 'ARG', first: ['Diego', 'Marcelo', 'Lionel', 'Mauricio', 'Eduardo', 'Hernán'], last: ['Simeone', 'Gallardo', 'Scaloni', 'Pochettino', 'Coudet', 'Crespo'] },
  { nat: 'CRO', first: ['Zlatko', 'Niko', 'Igor', 'Ivan', 'Slaven', 'Nenad'], last: ['Dalić', 'Kovač', 'Tudor', 'Jurić', 'Bilić', 'Bjelica'] },
  { nat: 'KOR', first: ['Min-su', 'Sung-ho', 'Ji-hoon', 'Hyun-woo', 'Tae-yang', 'Dong-hyun'], last: ['Park', 'Kim', 'Lee', 'Choi', 'Hong', 'Shin'] },
];

const SPECIALTIES_BY_ROLE: Record<StaffRole, { id: string; en: string }[]> = {
  ASSISTANT_MANAGER: [
    { id: 'Ahli Motivasi Ruang Ganti', en: 'Dressing Room Motivator' },
    { id: 'Spesialis Baca Laga', en: 'Matchday Tactician' },
  ],
  HEAD_OF_YOUTH: [
    { id: 'Pengorbit Wonderkid', en: 'Wonderkid Whisperer' },
    { id: 'Arsitek Akademi U-21', en: 'U-21 Academy Architect' },
  ],
  TECHNICAL_COACH: [
    { id: 'Mentor Multi-Posisi', en: 'Positional Versatility Mentor' },
    { id: 'Spesialis Finishing & Passing', en: 'Technical Mastery Coach' },
  ],
  GK_COACH: [
    { id: 'Spesialis Refleks & Penalti', en: 'Shot-Stopping & Penalty Guru' },
    { id: 'Pelatih Kiper Modern', en: 'Sweeper-Keeper Specialist' },
  ],
  FITNESS_COACH: [
    { id: 'Pakar Ketahanan 90 Menit', en: '90-Minute Conditioning Guru' },
    { id: 'Spesialis Pemulihan Cepat', en: 'Rapid Recovery Specialist' },
  ],
  HEAD_PHYSIO: [
    { id: 'Pencegah Cedera Otot', en: 'Injury Prevention Specialist' },
    { id: 'Dokter Rehab Elit', en: 'Elite Sports Rehab Doctor' },
  ],
  COMMERCIAL_DIRECTOR: [
    { id: 'Negosiator Brand Global', en: 'Global Brand Negotiator' },
    { id: 'Ahli Portofolio Sponsor', en: 'Commercial Portfolio Strategist' },
  ],
  DIRECTOR_OF_FOOTBALL: [
    { id: 'Pemburu Bargain Pasar', en: 'Transfer Market Bargain Hunter' },
    { id: 'Master Negosiasi Jual-Beli', en: 'Master Deal-Maker' },
  ],
};

/**
 * Generates a season-rotating market of 24 staff candidates (3 per role: 1 entry/mid, 1 strong, 1 elite).
 * Respects the club's home country (~25% local across ALL OVR bands) and diverse global nationalities
 * so no single band is biased to one country.
 */
export function generateAvailableStaffPool(
  season = '2025/2026',
  homeFifaCode?: string
): ClubStaffMember[] {
  const rand = makeRand(hashSeed(`pitchboss-staff-market-${season}-${homeFifaCode ?? 'GLOBAL'}`));
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
  const slug = season.replace(/[^0-9]/g, '');
  const usedNames = new Set<string>();
  const result: ClubStaffMember[] = [];
  const homePool = homeFifaCode
    ? STAFF_NAME_POOLS.find((p) => p.nat.toUpperCase() === homeFifaCode.toUpperCase())
    : undefined;

  // 3 OVR bands per role so small clubs, mid clubs, and giants all have compelling choices!
  const ovrBands: [number, number][] = [
    [56, 68], // Accessible / lower-tier & budget
    [70, 81], // Strong top-flight specialist
    [83, 94], // World-class elite
  ];

  for (const role of ALL_STAFF_ROLES) {
    ovrBands.forEach(([minOvr, maxOvr], bandIdx) => {
      const pool = homePool && rand() < 0.28 ? homePool : pick(STAFF_NAME_POOLS);
      let fullName = '';
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = `${pick(pool.first)} ${pick(pool.last)}`;
        if (!usedNames.has(candidate)) {
          fullName = candidate;
          usedNames.add(candidate);
          break;
        }
      }
      if (!fullName) fullName = `${pick(pool.first)} ${pick(pool.last)}`;

      const ovr = Math.round(minOvr + rand() * (maxOvr - minOvr));
      const spec = pick(SPECIALTIES_BY_ROLE[role]);
      result.push({
        id: `staff-${slug}-${role.toLowerCase()}-${bandIdx + 1}`,
        role,
        name: fullName,
        nationality: pool.nat,
        age: 34 + Math.floor(rand() * 26),
        ovr,
        stars: getStaffStarsFromOvr(ovr),
        weeklyWageEur: computeStaffWeeklyWageEur(ovr),
        hiringFeeEur: computeStaffHiringFeeEur(ovr),
        contractYears: 2 + Math.floor(rand() * 2),
        specialtyId: spec.id,
        specialtyEn: spec.en,
      });
    });
  }

  return result;
}

/**
 * End-of-season Staff Evolution:
 * - Ages every hired staff member by +1 year.
 * - Handles realistic age-based retirement (progressive from age 64, guaranteed at 70+).
 * - Grows OVR (+1 to +2) for younger/prime staff (age <= 56) based on club season success!
 */
export function advanceClubStaffOneSeason(
  clubStaff: Partial<Record<StaffRole, ClubStaffMember>>,
  context: {
    wonTrophy?: boolean;
    promoted?: boolean;
    topHalf?: boolean;
  } = {},
  rand: () => number = Math.random
): {
  nextStaff: Partial<Record<StaffRole, ClubStaffMember>>;
  events: { type: 'RETIRED' | 'IMPROVED'; title: string; body: string }[];
} {
  const nextStaff: Partial<Record<StaffRole, ClubStaffMember>> = {};
  const events: { type: 'RETIRED' | 'IMPROVED'; title: string; body: string }[] = [];

  for (const role of ALL_STAFF_ROLES) {
    const raw = clubStaff[role];
    if (!raw) continue;

    const m: ClubStaffMember = { ...raw, age: raw.age + 1 };
    const roleLabel = STAFF_ROLE_META[role].labelId;

    // 1) Age-based Retirement Check (64+ progressive, 70+ guaranteed)
    const retireChance =
      m.age >= 70
        ? 1.0
        : m.age >= 68
        ? 0.65
        : m.age >= 66
        ? 0.4
        : m.age >= 64
        ? 0.18
        : 0;
    if (retireChance > 0 && rand() < retireChance) {
      events.push({
        type: 'RETIRED',
        title: `STAF PENSIUN: ${m.name} (${roleLabel}) Resmi Pensiun`,
        body: `Di usia ${m.age} tahun, ${m.name} (OVR ${m.ovr}) memutuskan pensiun dari dunia sepak bola. Kursi ${roleLabel} kini kosong dan Anda dapat merekrut penggantinya di Bursa Staf.`,
      });
      continue;
    }

    // 2) Staff OVR Growth (younger/prime staff learn & level up with club success!)
    if (m.age <= 56 && m.ovr < 96) {
      let growChance = m.age <= 44 ? 0.58 : m.age <= 50 ? 0.42 : 0.25;
      if (context.wonTrophy) growChance += 0.24;
      if (context.promoted) growChance += 0.18;
      if (context.topHalf) growChance += 0.1;

      if (rand() < Math.min(0.92, growChance)) {
        const gain = m.age <= 43 && (context.wonTrophy || context.promoted) && m.ovr <= 84 ? 2 : 1;
        const oldOvr = m.ovr;
        m.ovr = Math.min(96, m.ovr + gain);
        m.stars = getStaffStarsFromOvr(m.ovr);
        events.push({
          type: 'IMPROVED',
          title: `STAF NAIK LEVEL: ${m.name} Kini OVR ${m.ovr}!`,
          body: `${roleLabel} ${m.name} semakin matang dan meningkat dari OVR ${oldOvr} menjadi OVR ${m.ovr} (${m.stars}★) berkat pengalaman musim lalu.`,
        });
      }
    }

    nextStaff[role] = m;
  }

  return { nextStaff, events };
}
