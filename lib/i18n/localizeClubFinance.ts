import type { SponsorContract, SponsorSlotType } from '@/lib/engine/managementEngine';
import type { LanguageCode } from '@/lib/types/game';

const SPONSOR_SLOT_EN: Record<SponsorSlotType, { label: string; desc: string }> = {
  MAIN_JERSEY: {
    label: 'Main Shirt Sponsor',
    desc: 'Primary front-of-shirt matchday sponsor placement',
  },
  APPAREL: {
    label: 'Apparel & Kit Supplier',
    desc: 'Official match kit & teamwear technical partner',
  },
  SLEEVE: {
    label: 'Sleeve Sponsor',
    desc: 'Exclusive left-sleeve logo placement on matchday shirts',
  },
  BACK_SHORTS: {
    label: 'Back & Shorts Sponsor',
    desc: 'Lower-back shirt and match shorts branding',
  },
  TRAINING_KIT: {
    label: 'Training Kit Sponsor',
    desc: 'Dedicated training wear & warm-up jacket partner',
  },
  STADIUM_NAMING: {
    label: 'Stadium Naming Rights',
    desc: 'Home arena naming rights & exterior venue branding',
  },
  OFFICIAL_PARTNER: {
    label: 'Official Partner (Airline/Bank)',
    desc: 'Tier-2 commercial partnership & pitchside LED boards',
  },
  REGIONAL_ASIA: {
    label: 'Regional Partner',
    desc: 'Exclusive regional marketing & fan activation rights',
  },
  REGIONAL_GLOBAL: {
    label: 'Global Partner',
    desc: 'Worldwide commercial & international brand partnership',
  },
  MEDIA_BACKDROP: {
    label: 'Press & Media Backdrop',
    desc: 'Interview boards, mixed zone & TV broadcast branding',
  },
  DIGITAL_CONTENT: {
    label: 'Digital & YouTube Partner',
    desc: 'Title sponsor for highlights, lineups & club app',
  },
  OFFICIAL_SUPPLIER: {
    label: 'Official Supplier',
    desc: 'Official hydration, nutrition, medical & team coach supplier',
  },
};

const SPONSOR_SLOT_ID: Record<SponsorSlotType, { label: string; desc: string }> = {
  MAIN_JERSEY: {
    label: 'Sponsor Utama Dada',
    desc: 'Slot utama di bagian depan jersey pertandingan',
  },
  APPAREL: {
    label: 'Apparel & Kit Supplier',
    desc: 'Pemasok resmi jersey tanding & perlengkapan tim',
  },
  SLEEVE: {
    label: 'Sponsor Lengan (Sleeve)',
    desc: 'Logo eksklusif di lengan kiri jersey pertandingan',
  },
  BACK_SHORTS: {
    label: 'Punggung & Celana',
    desc: 'Penempatan logo di punggung bawah & celana tanding',
  },
  TRAINING_KIT: {
    label: 'Jersey Latihan (Training Kit)',
    desc: 'Sponsor khusus jersey latihan & jaket pemanasan',
  },
  STADIUM_NAMING: {
    label: 'Hak Penamaan Stadion',
    desc: 'Naming rights stadion kandang & branding arena',
  },
  OFFICIAL_PARTNER: {
    label: 'Mitra Resmi (Maskapai/Bank)',
    desc: 'Kemitraan komersial Tier 2 & papan LED stadion',
  },
  REGIONAL_ASIA: {
    label: 'Mitra Regional',
    desc: 'Hak pemasaran eksklusif klub di kawasan regional',
  },
  REGIONAL_GLOBAL: {
    label: 'Mitra Global',
    desc: 'Kemitraan pemasaran internasional lintas benua',
  },
  MEDIA_BACKDROP: {
    label: 'Backdrop & Konferensi Pers',
    desc: 'Logo papan wawancara, mixed zone & siaran TV',
  },
  DIGITAL_CONTENT: {
    label: 'Sponsor Konten Digital & YouTube',
    desc: 'Title sponsor Highlights, Starting XI & aplikasi klub',
  },
  OFFICIAL_SUPPLIER: {
    label: 'Official Supplier',
    desc: 'Pemasok resmi air mineral, nutrisi, medis & bus tim',
  },
};

export function localizeSponsorSlotLabel(slot: SponsorSlotType, lang: LanguageCode): string {
  return lang === 'en' ? SPONSOR_SLOT_EN[slot]?.label ?? slot : SPONSOR_SLOT_ID[slot]?.label ?? slot;
}

export function localizeSponsorSlotDesc(slot: SponsorSlotType, lang: LanguageCode): string {
  return lang === 'en' ? SPONSOR_SLOT_EN[slot]?.desc ?? '' : SPONSOR_SLOT_ID[slot]?.desc ?? '';
}

/**
 * Translates stored sponsor target labels (including from existing saves) into the active UI language.
 */
export function localizeSponsorTargetLabel(
  contract: Pick<SponsorContract, 'targetType' | 'targetLabel'>,
  lang: LanguageCode
): string {
  const raw = contract.targetLabel || '';
  if (lang !== 'en') return raw;

  if (/^Hindari Degradasi/i.test(raw)) return 'Avoid Relegation';
  const topZoneMatch = raw.match(/^Finis\s+(\d+)\s+Besar\s+\((Zona Eropa|Zona Asia)\)$/i);
  if (topZoneMatch) {
    const zone = topZoneMatch[2].toLowerCase().includes('eropa') ? 'European Zone' : 'Asian Zone';
    return `Finish Top ${topZoneMatch[1]} (${zone})`;
  }
  const topLeagueMatch = raw.match(/^Finis\s+(\d+)\s+Besar\s+(.+)$/i);
  if (topLeagueMatch) {
    return `Finish Top ${topLeagueMatch[1]} (${topLeagueMatch[2]})`;
  }
  if (/^Finis Papan Atas\s*\(Top\s*(\d+)\)/i.test(raw)) {
    const m = raw.match(/Top\s*(\d+)/i);
    return `Finish Top ${m?.[1] ?? '8'}`;
  }
  const promoMatch = raw.match(/^Promosi ke\s+(.+)$/i);
  if (promoMatch) return `Promotion to ${promoMatch[1]}`;
  const champMatch = raw.match(/^Juara\s+(.+)$/i);
  if (champMatch) return `Win ${champMatch[1]}`;

  switch (contract.targetType) {
    case 'AVOID_RELEGATION':
      return 'Avoid Relegation';
    case 'TOP_12':
      return 'Finish Top 12';
    case 'TOP_10':
      return 'Finish Top 10';
    case 'TOP_8':
      return 'Finish Top 8';
    case 'TOP_6':
      return 'Finish Top 6';
    case 'TOP_4':
      return 'Finish Top 4';
    case 'TOP_3':
      return 'Finish Top 3';
    case 'PROMOTE':
      return 'Win Promotion';
    case 'CHAMPION':
      return 'League Champion';
    default:
      return raw;
  }
}

/**
 * Translates finance ledger labels (including legacy/saved Indonesian entries) into English when lang === 'en'.
 */
export function localizeFinanceLedgerLabel(label: string, lang: LanguageCode): string {
  if (lang !== 'en') return label;

  let out = label;

  // Weekly operations & upkeep
  out = out.replace(
    /^Pemeliharaan Fasilitas, Staf, Akademi & Scout P(\d+)$/i,
    'Facility Upkeep, Staff, Academy & Scouts (MD $1)'
  );
  out = out.replace(
    /^Pemeliharaan Fasilitas, Staf & Operasional Klub P(\d+)$/i,
    'Facility Upkeep, Staff & Club Operations (MD $1)'
  );
  // Weekly wages & match bonuses
  out = out.replace(/^Gaji Skuad & Bonus Laga Pekan (\d+)$/i, 'Squad Wages & Match Bonuses (MD $1)');
  out = out.replace(/^Gaji Skuad Pekan (\d+)$/i, 'Squad Wages (MD $1)');
  // Weekly merchandise
  out = out.replace(/^Merchandise & Penjualan Jersey Pekan (\d+)$/i, 'Merchandise & Shirt Sales (MD $1)');
  // Weekly sponsors & broadcast (both AFC and UEFA)
  out = out.replace(
    /^Sponsor \((\d+) slot\) & Hak Siar \(UEFA\) P(\d+)$/i,
    'Sponsors ($1 slots) & TV Rights (UEFA) (MD $2)'
  );
  out = out.replace(
    /^Sponsor \((\d+) slot\) & Hak Siar \(Rank #(\d+) AFC\) P(\d+)$/i,
    'Sponsors ($1 slots) & TV Rights (AFC Rank #$2) (MD $3)'
  );
  out = out.replace(
    /^Sponsor \((\d+) slot\) & Hak Siar P(\d+)$/i,
    'Sponsors ($1 slots) & TV Rights (MD $2)'
  );
  // Match tickets
  out = out.replace(
    /^Tiket Liga \(([^)]+) penonton\)$/i,
    'League Gate Receipts ($1 fans)'
  );
  out = out.replace(
    /^Tiket Uji Coba (.+) \(([^)]+) penonton\)$/i,
    'Friendly Gate Receipts — $1 ($2 fans)'
  );
  // Match bonuses & fines
  out = out.replace(/^Bonus Laga Tandang Pekan (\d+)$/i, 'Away Match Bonus (MD $1)');
  out = out.replace(/^Bonus Laga Pekan (\d+)$/i, 'Matchday Bonus (MD $1)');
  out = out.replace(/^Denda Kartu Merah Pekan (\d+)$/i, 'Red Card Fine (MD $1)');
  // Construction & Facilities
  out = out.replace(/^Proyek (.+) \((\d+) pekan\)$/i, 'Construction Project: $1 ($2 wks)');
  out = out.replace(/^Renovasi (.+) \((\d+) pekan\)$/i, 'Stadium Renovation: $1 ($2 wks)');
  out = out.replace(/^Upgrade (.+)$/i, 'Facility Upgrade: $1');
  // Bank loans
  out = out.replace(/^Cicilan Pinjaman Bank \(sisa (\d+) mgg\)$/i, 'Bank Loan Installment ($1 wks left)');
  out = out.replace(/^Pinjaman Bank \(([^)]+)\)$/i, 'Bank Loan ($1)');
  out = out.replace(/^Pelunasan Pinjaman Bank$/i, 'Early Bank Loan Repayment');
  // End-of-season bonuses, merit, tax, transfers
  out = out.replace(/^Bonus Target Sponsor \((.+)\)$/i, 'Sponsor Target Bonus ($1)');
  out = out.replace(/^Hadiah Peringkat Akhir (.+)$/i, 'End-of-Season Merit Prize ($1)');
  out = out.replace(/^Pajak Korporasi & Dividen Akhir Musim$/i, 'Corporate Tax & Season Dividend');
  out = out.replace(/^Beli Pemain: (.+)$/i, 'Transfer In: $1');
  out = out.replace(/^Jual Pemain: (.+)$/i, 'Transfer Out: $1');
  out = out.replace(/^Biaya Agen Free Agent: (.+)$/i, 'Free Agent Signing Fee: $1');
  out = out.replace(/^Biaya Pinjaman Masuk: (.+)$/i, 'Loan Fee In: $1');
  out = out.replace(/^Rekrut Scout: (.+)$/i, 'Scout Hiring Fee: $1');

  return out;
}
