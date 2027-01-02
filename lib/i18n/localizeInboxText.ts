import type { LanguageCode } from '@/lib/types/game';

/**
 * Non-destructively translates Indonesian-generated dynamic news headlines, bodies,
 * incoming offer messages, and job offer reasons into natural English when `language === 'en'`.
 * Keeps existing IndexedDB save files 100% compatible without mutating persisted state.
 */
export function localizeInboxText(text: string, language: LanguageCode): string {
  if (language !== 'en' || !text) return text;

  let out = text;

  // 1) Welcome & New Club News
  out = out.replace(/^Selamat Datang di (.+)!$/i, 'Welcome to $1!');
  out = out.replace(
    /^Klub Baru (.+) Resmi Berdiri!$/i,
    'New Club $1 Officially Founded!'
  );
  out = out.replace(
    /^Manajemen (.+) resmi menunjuk (.+) untuk memimpin klub di musim ([^.]+)\.\s*Bursa transfer Pekan (\d+[–-]\d+) telah dibuka!$/i,
    (_, club: string, mgr: string, season: string, mds: string) =>
      `${club} management has officially appointed ${mgr === 'Pelatih Kepala' ? 'Head Coach' : mgr} to lead the club for the ${season} season. The Matchday ${mds} transfer window is now open!`
  );
  out = out.replace(
    /^(.+) siap memimpin (.+) memulai perjalanan bersejarah di musim ([^.]+)\.\s*Bursa transfer Pekan (\d+[–-]\d+) telah dibuka!$/i,
    (_, mgr: string, club: string, season: string, mds: string) =>
      `${mgr === 'Pelatih Kepala' ? 'Head Coach' : mgr} is ready to lead ${club} on a historic journey in the ${season} season. The Matchday ${mds} transfer window is now open!`
  );

  // 2) Incoming Transfer & Loan Offers (Title, Body, Message)
  out = out.replace(
    /^Tawaran Pinjaman:\s*(.+?) Ingin Meminjam (.+)$/i,
    'Loan Offer: $1 Wants to Loan $2'
  );
  out = out.replace(
    /^Tawaran Masuk:\s*(.+?) Incar (.+)$/i,
    'Incoming Offer: $1 Targets $2'
  );
  out = out.replace(
    /^Tawaran Resmi:\s*(.+?) Mengincar (.+)$/i,
    'Official Bid: $1 Targets $2'
  );
  out = out.replace(
    /^(.+?) \((.+?)\) mengajukan pinjaman 1 musim untuk (.+?) \(menanggung (\d+)% gaji mingguan\)\.$/i,
    '$1 ($2) has submitted a 1-season loan offer for $3 (covering $4% of weekly wages).'
  );
  out = out.replace(
    /^(.+?) \((.+?)\) mengajukan peminjaman 1 musim untuk (.+?) dengan tanggungan gaji (\d+)%\.\s*Buka tab Tawaran untuk merespons\.$/i,
    '$1 ($2) has submitted a 1-season loan offer for $3 covering $4% of wages. Open the Offers tab to respond.'
  );
  out = out.replace(
    /^(.+?) \((.+?)\) tertarik merekrut (.+?) \(([^,]+), OVR (\d+)\) dan mengajukan penawaran resmi\.$/i,
    '$1 ($2) is interested in signing $3 ($4, OVR $5) and has submitted an official bid.'
  );
  out = out.replace(
    /^(.+?) \((.+?)\) resmi mengajukan penawaran transfer untuk (.+?)\.\s*Buka tab Tawaran Masuk untuk menerima, menego harga, atau menolak\.$/i,
    '$1 ($2) has officially submitted a transfer bid for $3. Open the Offers tab to accept, negotiate, or reject.'
  );
  out = out.replace(
    /^(.+?) mengajukan tawaran resmi untuk (.+?)\.?\s*Buka tab Tawaran untuk bernegosiasi atau menolak\.$/i,
    '$1 has submitted an official bid for $2. Open the Offers tab to negotiate or reject.'
  );

  // 3) Mid-Season & Manager Job Offers
  out = out.replace(
    /^Tawaran Melatih Paruh Musim \((\d+) Klub Berminat!\)$/i,
    (_, n: string) =>
      `Mid-Season Manager Offers (${n} ${Number(n) === 1 ? 'Club' : 'Clubs'} Interested!)`
  );
  out = out.replace(
    /^(.+?) tertarik merekrut Anda di bursa paruh musim\.\s*Buka menu Berita & Info → Job Offer untuk melihat detail dan menerima tawaran\.$/i,
    '$1 are interested in hiring you during the mid-season window. Open News & Inbox → Job Offers to review details and respond.'
  );
  out = out.replace(
    /^Klub luar negeri \((.+?)\) tertarik dengan reputasi internasional Anda dan siap merekrut segera\.$/i,
    'Overseas club ($1) is impressed by your international reputation and ready to appoint you immediately.'
  );
  out = out.replace(
    /^Manajemen terkesan dengan reputasi Anda dan menawarkan kursi pelatih di kasta tertinggi\.$/i,
    'The board is impressed by your reputation and is offering you the head coach role in the top flight.'
  );
  out = out.replace(
    /^Klub mencari manajer ambisius untuk membawa mereka promosi ke kasta utama\.$/i,
    'The club is looking for an ambitious manager to lead their push for promotion to the top division.'
  );

  // 4) AI / Club Transfers & Contracts
  out = out.replace(/^Bursa Transfer:\s*/i, 'Transfer Market: ');
  out = out.replace(/^Transfer Selesai:\s*/i, 'Transfer Completed: ');
  out = out.replace(/^Pra-Kontrak:\s*/i, 'Pre-Contract: ');
  out = out.replace(/^Perpanjangan Kontrak:\s*/i, 'Contract Renewal: ');
  out = out.replace(/^Kontrak Berakhir:\s*/i, 'Contract Expired: ');
  out = out.replace(/^Promosi Akademi:\s*/i, 'Academy Promotion: ');
  out = out.replace(/^Reputasi Klub:\s*/i, 'Club Reputation: ');
  out = out.replace(/ resmi bergabung ke /gi, ' officially joined ');
  out = out.replace(/ resmi dijual ke /gi, ' officially sold to ');
  out = out.replace(/ resmi dipinjamkan ke /gi, ' officially loaned to ');
  out = out.replace(/ dengan biaya /gi, ' for a fee of ');
  out = out.replace(/ secara gratis \(Free Agent\)/gi, ' on a free transfer');
  out = out.replace(/ secara gratis/gi, ' on a free transfer');
  out = out.replace(/ memperpanjang kontrak /gi, ' extended contract ');
  out = out.replace(/ kontrak berakhir/gi, ' contract expired');

  // 5) Match / Trophy / Season Phrases
  out = out.replace(/^Juara (.+?)!/i, '$1 Champions!');
  out = out.replace(/Buka tab Tawaran untuk merespons\.?/gi, 'Open the Offers tab to respond.');
  out = out.replace(
    /Buka menu Berita & Info/gi,
    'Open News & Inbox'
  );
  out = out.replace(/Pelatih Kepala/g, 'Head Coach');
  out = out.replace(/Bursa transfer/gi, 'Transfer window');
  out = out.replace(/Pekan (\d+)/g, 'Matchday $1');
  out = out.replace(/Liga Asia/g, 'Asian League');

  return out;
}
