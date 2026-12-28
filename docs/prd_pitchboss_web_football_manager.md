# PRD: Web Football Manager (Working Title: PitchBoss)

## 1. Gambaran Umum Produk
* **Visi:** Game manajemen sepak bola berbasis web untuk konsumsi pribadi yang cepat dimainkan (1 musim dapat diselesaikan dalam 15–30 menit), menggunakan data klub/pemain dan regulasi kompetisi dunia nyata, namun tetap mendukung penambahan klub fiktif secara fleksibel.
* **Target Platform:** Web Browser (Desktop & Mobile responsive) dengan dukungan **PWA (Progressive Web App)** agar bisa di-install dan dimainkan *offline*.
* **Prinsip Desain Visual:** *Flat minimalist* / *editorial sports scoreboard* (tegas, kontras tinggi, fokus pada tipografi dan keterbacaan tabel/angka). Menghindari gradasi neon/ungu generik (*anti-AI slop*). Menyediakan **toggle Light Mode & Dark Mode**.
* **Bahasa & Mata Uang:**
  * Arsitektur **i18n** siap multi-bahasa di menu Pengaturan, dengan default awal **Full Bahasa Indonesia**.
  * Pilihan **Mata Uang** bebas dipilih pemain di Pengaturan: `EUR (€)`, `GBP (£)`, `USD ($)`, dan `IDR (Rp)` (disimpan internal dalam *base currency* EUR lalu dikonversi dan diformat sesuai preferensi pemain).

---

## 2. Core Gameplay Loop
Siklus utama permainan dirancang ringkas agar pemain tidak tenggelam dalam *spreadsheet*:
1. **Persiapan Pra-Pertandingan:** Atur formasi, pilih 11 pemain inti + cadangan berdasarkan posisi detail, tentukan mentalitas tim, dan cek stamina/cedera/suspensi.
2. **Matchday (Mixed Match Engine):** Simulasi menit 1–90 dengan kombinasi **komentar teks real-time**, **papan skor ala broadcast TV**, **grafik momentum**, dan **visual 2D mini-pitch khusus momen penting (*key highlights*)**. Pemain bisa **pause kapan saja** untuk mengganti taktik, mentalitas, dan melakukan substitusi.
3. **Evaluasi & Pengembangan Mingguan:** Dapatkan hasil, update klasemen, lakukan sesi **latihan tim**, pantau **akademi pemain muda**, dan tangani **kontrak/morale/cedera**.
4. **Manajemen Klub & Transfer:** Kelola arus kas (tiket, sponsor, gaji, hadiah liga), **upgrade fasilitas** (Stadion, Latihan, Akademi), serta beli/jual/pinjam pemain saat **Bursa Transfer (*Transfer Window*)** terbuka (Awal Musim & Paruh Musim).
5. **Akhir Musim:** Pembagian hadiah, promosi/degradasi (termasuk playoff Liga 2), kualifikasi turnamen kontinental (Milestone lanjutan), pensiun pemain tua, dan munculnya *regen* akademi.

---

## 3. Fitur Utama & Spesifikasi Fungsional

### A. Database & Data Pipeline (Scraping Multi-Sumber + Fallback)
* **Liga Awal (Milestone 1–2):** **Liga 1 Indonesia** & **Liga 2 Indonesia** (untuk menguji penuh sistem promosi, degradasi, dan babak playoff).
* **Data Nyata + Fiktif:** Pipeline Python mengambil data klub, skuad, dan logo terbaru dari sumber terbuka (Wikipedia API / Wikidata SPARQL / Wikimedia Commons), lalu mengekspor ke `/public/data/database.json`. Jika sebuah klub kekurangan data pemain di sumber publik, pipeline otomatis menambal skuad dengan *generated filler players* yang seimbang (minimal 20–24 pemain/klub). Tetap mendukung penambahan klub/pemain fiktif secara manual.
* **Auto-Generated Stats:** Menghasilkan nilai awal `ATK`, `MID`, `DEF`, `GK`, `potential`, `adaptability`, `stamina`, `marketValue`, dan `wage` berdasarkan tier liga, posisi, dan usia pemain.
* **Logo Klub:** Di-scrape/diunduh ke `/public/logos/` atau URL publik terverifikasi, dengan *fallback* otomatis ke komponen **SVG Badge Generator** jika tidak tersedia atau untuk klub fiktif.

### B. Sistem Kompetisi (Real-World Rules)
* **Milestone 1–2 (Fokus Kompetisi Domestik):**
  * **Liga 1 Indonesia:** Format *double round-robin* (18 klub, 34 pekan), aturan *tie-breaker* (`Poin` → `Head-to-Head` → `Selisih Gol` → `Gol Dicetak`), 3 terbawah degradasi langsung ke Liga 2.
  * **Liga 2 Indonesia (Realistis Penuh):** Format **Fase Grup Wilayah** (*double round-robin* per grup) → **Babak Playoff Promosi / 8 Besar** (memperebutkan 3 tiket promosi ke Liga 1) dan **Babak Playoff Degradasi**.
* **Milestone Lanjutan:** Piala Domestik & Turnamen Kontinental (fase grup/Swiss system & fase gugur dua leg, *extra time*, dan adu penalti).

### C. Manajemen Skuad, Posisi Detail, Taktik & Fasilitas
* **13 Posisi Detail + Posisi Sekunder + Adaptability:**
  * Posisi tersedia: `GK`, `LB`, `RB`, `CB`, `CDM`, `CM`, `CAM`, `LM`, `RM`, `LW`, `RW`, `CF`, `ST`.
  * Setiap pemain memiliki **1 posisi utama (`position`)**, **daftar posisi sekunder fleksibel (`secondaryPositions`, bisa 0 hingga 3+ posisi—misal `CB` dengan sekunder `CDM`, `LB`, `RB`)**, serta atribut **`adaptability` (1–100)**.
  * **Penalti Out-of-Position:** Posisi utama = 100%; posisi sekunder = 88%–96% (dipengaruhi `adaptability`); satu zona/lini = 78%–86%; beda lini = 52%–64%; non-GK di `GK` (atau sebaliknya) = 35%.
* **Taktik & Matchday:** Formasi (`4-3-3`, `4-4-2`, `3-5-2`, `4-2-3-1`, `5-3-2`, `4-1-4-1`), mentalitas (`DEF`, `BAL`, `ATT`), **pause kapan saja** saat laga untuk ubah taktik dan substitusi (hingga 5 pergantian).
* **Cedera, Kartu & Suspensi:** Pemain dapat mengalami cedera (`injuryWeeks`), akumulasi kartu kuning (`yellowCards`), dan larangan bermain (`suspendedMatches`).
* **Transfer & Kontrak:** Mengikuti **Transfer Window** dunia nyata (Pra-Musim & Paruh Musim), pencarian pemain dengan filter posisi/rating/harga/usia, negosiasi biaya transfer + gaji, *free agent*, dan pembaruan kontrak.
* **AI Klub Lain yang Cerdas:**
  * Rotasi skuad otomatis berdasarkan stamina, cedera, suspensi, dan kualitas lawan.
  * Evaluasi kebutuhan posisi skuad + **kesadaran kondisi keuangan klub** (belanja sesuai budget, menjual pemain surplus atau saat kas tipis/beban gaji berlebih, memperbarui kontrak pemain kunci).
  * Upgrade fasilitas secara bertahap saat kondisi kas surplus.
* **Latihan & Akademi:** Fokus latihan mingguan (Fisik, Serangan, Pertahanan, Taktik) yang menaikkan atribut sesuai `potential`. Akademi memproduksi *regen* tiap musim berdasarkan level fasilitas.
* **Keuangan & Fasilitas:** 3 fasilitas utama (Level 1–5): **Stadion** (pendapatan tiket kandang), **Training Ground** (perkembangan atribut & pemulihan stamina), **Youth Academy** (kualitas & potensi *regen*).

### D. Mixed Match Engine
* **Kecepatan Simulasi:** `1x` (Normal), `2x`, `4x`, Pause kapan saja, dan tombol **Instant Result**.
* **Visual 2D Mini-Pitch:** Ditampilkan khusus pada **momen penting (*key highlights*)** seperti peluang berbahaya, gol, penyelamatan krusial, dan kartu merah.
* **Logika Probabilitas Berbobot:**
  * Penguasaan bola & inisiatif dihitung dari kekuatan efektif lini tengah (`CDM`, `CM`, `CAM`, `LM`, `RM`) + faktor taktik + kandang/tandang.
  * Peluang gol dihitung dari efektivitas lini serang vs pertahanan & kiper lawan (memperhitungkan penalti posisi, `adaptability`, `stamina`, `morale`, `form`, dan sedikit RNG agar *upset* tetap mungkin).
  * Penurunan stamina memengaruhi performa dan risiko cedera secara nyata di atas menit ke-70.

---

## 4. Tech Stack & Framework Pendukung

Arsitektur dibuat **100% Client-Side First** agar nol biaya server, sangat cepat, dan mudah di-backup.

### Core Framework
* **Next.js 16 (App Router, Turbopack) + React 19 + TypeScript:** Fondasi utama dengan *strict typing* untuk seluruh entitas game.
* **Tailwind CSS v4:** Styling cepat dan presisi untuk UI bergaya *editorial sports scoreboard* (mendukung Light & Dark mode).

### State Management & Penyimpanan Lokal
* **Zustand:** Mengelola state aktif game (klub saat ini, tanggal/pekan, kondisi laga *live*, pengaturan bahasa/mata uang/tema).
* **Dexie.js (IndexedDB Wrapper):** Penyimpanan lokal berkapasitas besar untuk database liga, riwayat klasemen bertahun-tahun, top skor, dan multi *save slot*.
* **Zod:** Validasi skema otomatis saat meng-import file JSON (`database.json` atau *save file*).

### Visual, Animasi & Peningkat "Game Feel"
* **Framer Motion:** Transisi halus (*goal banner* ala TV, papan skor, perpindahan tab).
* **Lucide React:** Ikon garis minimalis untuk navigasi taktik, status cedera, kartu kuning/merah, dan keuangan.
* **Recharts:** Grafik pertumbuhan saldo klub, posisi klasemen per pekan, dan *radar chart* atribut pemain.
* **HTML5 Canvas / SVG:** Merender *mini-pitch* 2D untuk *key highlights* dan generator logo *crest* fiktif.
* **Howler.js *(Opsional)*:** Efek suara ringan (peluit wasit, sorak gol, klik tombol).

### Utilitas Data & Performa
* **Web Workers:** Menjalankan simulasi pertandingan klub lain di *background thread* agar UI tidak pernah *freeze*.
* **Python 3 (Standard Library):** Script scraper/pipeline untuk mengambil data terbaru dari Wikipedia/Wikidata/Wikimedia dan mengekspornya ke `/public/data/database.json` serta logo ke `/public/logos/`.
* **PWA (Next.js App Router Native):** Menggunakan `app/manifest.ts` bawaan Next.js + Service Worker ringan buatan sendiri agar bebas konflik dengan Turbopack.

---

## 5. Arsitektur Data Inti (Skema TypeScript)

```typescript
export type Position =
  | 'GK'
  | 'LB' | 'RB' | 'CB'
  | 'CDM' | 'CM' | 'CAM' | 'LM' | 'RM'
  | 'LW' | 'RW' | 'CF' | 'ST';

export type CurrencyCode = 'EUR' | 'GBP' | 'USD' | 'IDR';
export type LanguageCode = 'id' | 'en';
export type Mentality = 'DEF' | 'BAL' | 'ATT';
export type FormationId = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1' | '5-3-2' | '4-1-4-1';

export interface League {
  id: string;
  name: string;
  country: string;
  tier: number; // 1 = Liga 1, 2 = Liga 2
  format: 'ROUND_ROBIN' | 'REGIONAL_GROUPS_PLAYOFF';
  groups?: {
    id: string;
    name: string;
    clubIds: string[];
  }[];
  promotionSpots: number;
  relegationSpots: number;
}

export interface Club {
  id: string;
  name: string;
  shortCode: string; // mis. "PSB", "PRJ", "BFC"
  leagueId: string;
  groupId?: string; // Untuk liga berformat grup (Liga 2)
  city?: string;
  stadiumName?: string;
  stadiumCapacity?: number;
  logoUrl?: string; // Opsional, fallback ke SVG Badge
  primaryColor: string;
  secondaryColor: string;
  reputation: number; // 1-100, memengaruhi minat transfer & sponsor
  budget: number; // Disimpan dalam base currency (EUR)
  wageBudget: number; // Batas gaji mingguan (EUR)
  facilities: {
    stadium: number; // 1-5
    training: number; // 1-5
    academy: number; // 1-5
  };
  tactics: {
    formation: FormationId;
    mentality: Mentality;
    lineup: Record<string, string>; // slotKey -> playerId (11 pemain inti)
    bench: string[]; // playerIds cadangan
  };
}

export interface Player {
  id: string;
  clubId: string | null; // null = Free Agent
  name: string;
  age: number;
  nationality: string;
  position: Position;
  secondaryPositions: Position[]; // Fleksibel: 0, 1, 2, 3+ posisi
  adaptability: number; // 1-100: efektivitas di posisi sekunder/darurat
  stats: {
    atk: number;
    mid: number;
    def: number;
    gk: number;
  };
  overall: number;
  potential: number;
  stamina: number; // 0-100
  morale: number;  // 0-100
  form: number;    // 0-100 (performa terkini)
  marketValue: number; // Base currency (EUR)
  wage: number; // Mingguan, base currency (EUR)
  contractYears: number;
  // Kondisi disiplin & kebugaran
  injuryWeeks: number; // 0 = fit
  yellowCards: number; // Akumulasi kartu kuning musim ini
  redCards: number;
  suspendedMatches: number; // 0 = boleh main
  // Statistik musim berjalan
  seasonStats: {
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    avgRating: number;
  };
}
```

---

## 6. Roadmap Pengerjaan (Bertahap)
1. **Milestone 1 (Data & Engine):** Buat script Python scraper/pipeline Liga 1 & Liga 2 Indonesia → output `public/data/database.json` + definisi skema TypeScript/Zod + bangun *Match Engine* (13 posisi, *adaptability*, pause/substitusi, cedera, kartu, *key highlights*) & *Competition Engine* (Liga 1 *round-robin* + Liga 2 fase grup & playoff promosi/degradasi) + unit test.
2. **Milestone 2 (Core Loop):** Setup Zustand + Dexie.js + i18n (default ID) + Currency & Theme toggle (Light/Dark). Bikin halaman Dashboard, Skuad/Formasi (13 posisi + indikator penalti), Jadwal & Klasemen (Liga 1 & Liga 2), dan halaman Matchday (teks + scoreboard + pause/taktik live).
3. **Milestone 3 (Manajemen & AI):** Tambahkan sistem Bursa Transfer (*Transfer Window*), Kontrak, Latihan Mingguan, Akademi (*regen*), Keuangan, Upgrade Fasilitas, dan AI klub cerdas (rotasi + finansial).
4. **Milestone 4 (Polish & Visual):** Tambahkan visual 2D *mini-pitch* (*key highlights*), grafik Recharts, animasi Framer Motion, fitur Export/Import Save JSON, dan PWA (`app/manifest.ts` + custom Service Worker).
