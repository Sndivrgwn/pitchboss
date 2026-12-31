export interface ChangelogEntry {
  version: string;
  date: string;
  tag: string;
  title: {
    id: string;
    en: string;
  };
  highlights: {
    id: string[];
    en: string[];
  };
}

export const APP_VERSION = '2.0.0';

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.0.0',
    date: '31 Des 2026',
    tag: 'WORLD EDITION',
    title: {
      id: 'Ekspansi Penuh 55 Negara UEFA & Ekonomi Global',
      en: 'Full 55-Nation UEFA Expansion & Global Economy',
    },
    highlights: {
      id: [
        '102 negara lengkap (55 UEFA + 47 AFC) dengan pemilih negara split-pane & piramida liga hingga 6 tier (Inggris, Spanyol, Italia, Jerman, Prancis, Belanda, dll.).',
        'Kompetisi kontinental UEFA (UCL, UEL, UECL), sistem koefisien 5 tahun, piala domestik, dan Super Cup Eropa.',
        'Ekonomi global berbasis indeks negara, aturan registrasi skuad (EU / Homegrown / AFC), serta 1.190+ logo klub & kompetisi WebP.',
        'Perbaikan cache PWA (v5 Network-First manifest) agar pembaruan database langsung termuat otomatis.',
      ],
      en: [
        'Full 102 nations (55 UEFA + 47 AFC) with split-pane country picker & realistic league pyramids up to 6 tiers (England, Spain, Italy, Germany, France, Netherlands, etc.).',
        'UEFA continental competitions (UCL, UEL, UECL), 5-year coefficient system, domestic cups, and European Super Cups.',
        'Global country-scaled economy, squad registration rules (EU / Homegrown / AFC), and 1,190+ WebP club & competition logos.',
        'Upgraded PWA Service Worker (v5 Network-First manifest) so database updates load automatically.',
      ],
    },
  },
  {
    version: '1.5.0',
    date: '30 Des 2026',
    tag: 'PERFORMANCE & EDITOR',
    title: {
      id: 'Optimasi Simulasi, DB Editor Karier & Sponsor Global',
      en: 'Simulation Speedup, In-Career DB Editor & Global Sponsors',
    },
    highlights: {
      id: [
        'Simulasi pekan liga luar berbasis skor & selective cloning untuk transisi matchday jauh lebih cepat.',
        'Pemisahan Global DB Editor & In-Career DB Editor (aman anti-cheat) serta Universal Competition Engine.',
        'Sponsor unik per negara & Mega-Sponsor Internasional untuk klub papan atas.',
        'Optimasi bundle, manajemen RAM saat karier aktif, dan konversi seluruh logo ke WebP.',
      ],
      en: [
        'Score-only foreign league simulation & selective cloning for significantly faster matchday transitions.',
        'Separate Global DB Editor & anti-cheat In-Career DB Editor plus Universal Competition Engine.',
        'Country-unique sponsor pools & International Mega-Sponsors for elite clubs.',
        'Bundle size optimization, active-career RAM cleanup, and full WebP logo pipeline.',
      ],
    },
  },
  {
    version: '1.4.0',
    date: '29 Des 2026',
    tag: 'GAMEPLAY',
    title: {
      id: 'Bursa Pinjaman, Hall of Fame & Animasi Broadcast',
      en: 'Loan Market, Hall of Fame & Broadcast Animations',
    },
    highlights: {
      id: [
        'Sistem peminjaman pemain (loan in/out, opsi beli, recall) dan negosiasi 2 arah dengan klub AI.',
        'Tampilan formasi pitch kompak, perpanjangan waktu & adu penalti fase gugur, serta shortcut spasi untuk pause.',
        'Hall of Fame, profil klub lengkap (grafik OVR & riwayat transfer), dan animasi ala siaran olahraga.',
      ],
      en: [
        'Player loan market (loan in/out, buy option, recall) and two-way negotiations with AI clubs.',
        'Compact formation pitch view, knockout extra time & penalties, plus Spacebar pause shortcut.',
        'Hall of Fame, expanded Club Profile (OVR chart & transfer history), and sports-broadcast animations.',
      ],
    },
  },
  {
    version: '1.3.0',
    date: '28 Des 2026',
    tag: 'AFC EXPANSION',
    title: {
      id: '47 Negara AFC, Scouting 2 Tahap & Fasilitas Lv. 20',
      en: '47 AFC Nations, 2-Stage Scouting & Lv. 20 Facilities',
    },
    highlights: {
      id: [
        'Ekspansi penuh 47 asosiasi AFC (AFF, EAFF, WAFF, CAFA, SAFF) dengan hadiah resmi kompetisi kontinental.',
        'Club Power Rankings, sistem scouting 2 tahap, akademi remaja persisten, dan upgrade fasilitas hingga Lv. 20.',
      ],
      en: [
        'Full 47 AFC member associations (AFF, EAFF, WAFF, CAFA, SAFF) with official continental prize money.',
        'Club Power Rankings, 2-stage scouting system, persistent youth academy, and facility upgrades up to Lv. 20.',
      ],
    },
  },
];
