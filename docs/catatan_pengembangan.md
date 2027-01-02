# Catatan Pengembangan PitchBoss

Dokumen ini mencatat progres fitur besar yang sudah selesai dibangun serta daftar rencana peningkatan berikutnya (*backlog*) untuk menjaga **PitchBoss** tetap adiktif, seimbang, dan seru dimainkan berulang kali.

---

## ✅ Milestone Selesai (Ekonomi, Stadion, Kampus, Liga U-21 & Staf)

- **Rebalance Ekonomi & Telemetri**
  - Konfigurasi terpusat (`lib/constants/economyBalance.ts`) dan simulator telemetri (`npm run sim:balance`).
  - Penyeimbangan pemasukan sponsor, hak siar UEFA, retensi tiket bersih, bonus laga, merchandise, biaya rekrut scout, dan kesetaraan transfer AI vs User.
  - Perbaikan bug kenaikan gaji otomatis pemain user saat pergantian musim.
  - Kartu saldo kas klub yang lebih menonjol + lokalisasi dwibahasa (`ID`/`EN`) untuk sponsor, target, dan buku kas.
- **Stadion 2.5D (8 Sektor), Kualitas Lapangan, Fans & Bonus Laga**
  - Pembagian stadion menjadi 8 sektor (4 tribun utama + 4 sudut) dengan antrean konstruksi berbasis kalender & penutupan kapasitas selama renovasi.
  - Kualitas lapangan 5 tier (*upgradeable*) + visual stadion 2.5D SVG dengan warna kursi mengikuti aksen klub.
  - Sistem *Fanbase* & *Fan Mood*, kustomisasi bonus kemenangan laga, serta pembatasan upgrade AI hanya pada fasilitas akademi.
- **Evolusi Visual 4 Kampus & Retraining Posisi**
  - 12 sub-bangunan di 3 kampus (*Training Complex*, *Youth Academy*, *Commercial District*) dengan ilustrasi isometrik 3 tahap evolusi.
  - Slot sponsor aktif (4 → 12) terikat pada level *Sponsorship HQ*.
  - Fitur *Position Retraining* berbasis statistik pemain melalui *Tactical & Video Analysis Hub*.
- **Liga U-21 & Sistem 8 Peran Staf Klub (OVR 50–99)**
  - Liga U-21 domestik otomatis (1 putaran) dengan visual formasi *Starting XI U-21*, klasemen, jadwal lengkap, dan skuad akademi awal 12 pemain (+ fallback magang U-18).
  - 8 peran staf klub (termasuk *Goalkeeper Coach*, *Commercial Director* dengan *auto-sponsor*, dan *Director of Football* dengan modifier & delegasi transfer) lengkap dengan kebangsaan beragam, pertumbuhan OVR, penuaan, dan pensiun.

---

## 🚀 Rencana Peningkatan Berikutnya (Backlog)

### 1. Drama & Dinamika Ruang Ganti (*Player Dynamics & Morale Stories*)
- [ ] **Janji & Tuntutan Pemain (*Promises & Playing Time*):** Pemain bintang yang sering dicadangkan mulai protes minta main/dijual; pemain muda minta dipinjamkan; pemain *hot form* minta naik gaji.
- [ ] **Hierarki & Kapten:** Pemilihan **Kapten & Wakil Kapten** berdasarkan *leadership*/pengalaman yang memengaruhi ketenangan tim saat tertinggal atau adu penalti.
- [ ] **Team Talk Singkat (Pra-Laga & Paruh Waktu):** 1 klik pilihan nada (*Tenangkan / Bakar Semangat / Tekan Fokus*) dengan *risk vs reward* nyata di babak kedua tanpa memperlambat tempo 15–30 menit/musim.

### 2. Kedalaman Matchday & Taktik (*Readable Counter-Play*) — ✅ Selesai
- [x] **Laporan Scouting Lawan Pra-Laga (*Pre-Match Tactical Brief*):** 2–3 bocoran taktik konkret sebelum kick-off (prediksi gaya lawan, bintang *on-fire*, kelemahan lini/stamina) + tombol 1-klik terapkan saran counter, skalanya terhubung ke level *Video Analysis Hub* (`TR_ANALYTICS`) & *Assistant Manager*.
- [x] **Instruksi Spesifik & Set-Piece Takers:** Pilihan eksekutor Penalti, Free Kick, dan Corner (+ *Auto-Pick* & fallback otomatis); 5 instruksi cepat (*Balanced*, *High Press*, *Counter-Attack*, *Play Through Wings*, *Park the Bus*) dengan *counter-play* nyata, dapat diubah *live* saat Matchday, serta terasa di komentar & `MiniPitchHighlight`.
- [x] **Dampak Cuaca & Kondisi Lapangan:** Cuaca deterministik (`CLEAR`, `RAIN`, `HEAVY_RAIN`, `WINDY`, `HOT`) berinteraksi langsung dengan Tier Lapangan 1–5 (lapangan Tier 1–2 terganggu hujan, Hybrid Tier 4–5 kebal & untungkan tim teknikal, berangin melemahkan crossing, panas menguras stamina +15%).

### 3. Bursa Transfer yang Lebih Hidup (*Transfer Market Juice*) — ✅ Selesai
- [x] **Deadline Day Mini-Event:** Layar khusus turn-based 4 sesi jam (`12:00 → 16:00 → 20:00 → 23:00`) di pekan terakhir bursa Musim Panas & Musim Dingin dengan *AI Panic Bids*, *Last-Minute Bargains & Panic Loans*, *World Transfer Ticker*, serta tombol *Skip/Tutup Bursa*.
- [x] **Klausul Kontrak & Transfer:** *Release Clause* dua arah (tebus 1-klik pemain AI; opsi pasang RC saat kontrak/perpanjang demi potongan gaji 11%–15% dengan risiko ditebus klub kaya AI), *Sell-on Clause (%)* aktif 0–20% saat counter-offer/jual pemain, serta *Loan with Option to Buy*.
- [x] **Bidding War & Penolakan Pemain:** *Bidding War* dua arah (AI rival membajak target panas lewat duel 1–2 ronde cepat di `BiddingWarModal`; tombol *Picu Perang Harga* saat menjual pemain) plus persuasi pemain zona abu-abu lewat janji peran `Key Player` + gaji premium atau *Stepping-Stone Release Clause*.

### 4. Tekanan Direksi, Karier Manajer & *Job Offers* (*Long-Term Replayability*) — ✅ Selesai (Klub Journeyman & Derby)
- [x] **Job Security & Board Confidence:** Grafik kepercayaan direksi 4 pilar (Liga 50%, Finansial 20%, Fan Mood 15%, Piala 15%), negosiasi target awal musim (*Standar vs Ambisius*), masa tenggang, ultimatum 3 laga, serta pemecatan dengan 3 tawaran klub penyelamat (*Journeyman recovery*).
- [x] **Manager Career Path & Job Market:** 4 Gaya Kepelatihan (*Tactician / Youth Developer / Motivator / Commercialist*) + 12 Skill Perks (Tier 1–3), *Trophy Cabinet*, *Career Timeline*, tawaran masuk berbasis kecocokan DNA klub, serta fitur **Apply for Job** ke klub yang sedang krisis *(ekspansi Timnas dijadwalkan sebagai fase terpisah)*.
- [x] **Rivalry & Derby:** Deteksi Hybrid 3 lapis (kurasi derby ikonik AFC & UEFA, *Local City Derby* otomatis termasuk Custom Club, dan *Dynamic Competitive Rivalry*), lengkap dengan lonjakan tensi kartu & stamina, *grit equalizer*, efek *Fan Mood* 2x, efek Direksi 1.5–2x, bonus XP, serta banner & headline **DERBY DAY**.

### 5. *Emergent Storytelling* & Rekap Akhir Musim (*Awards & Legacy*)
- [ ] **Penghargaan Tahunan:** *Golden Boot*, *Playmaker*, *Young Player of the Season*, *Manager of the Season*, dan *Team of the Season (Best XI)* di tiap liga.
- [ ] **Club Legends & Hall of Fame:** Pencatatan top skor sepanjang masa klub, penampilan terbanyak, rekor kemenangan beruntun, dan alumni akademi tersukses.
- [ ] **Season Review Card:** Ringkasan ala siaran TV di akhir musim (momen terbaik, rekrutan terbaik, wonderkid paling melejit, target musim depan) sebelum masuk pramusim.
