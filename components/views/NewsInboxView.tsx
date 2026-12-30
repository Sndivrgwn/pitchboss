'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  CheckCheck,
  Flame,
  Inbox,
  Newspaper,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
const NegotiationModal = dynamic(
  () => import('@/components/NegotiationModal').then((m) => m.NegotiationModal),
  { ssr: false }
);
import { getCountryByLeagueId } from '@/lib/constants/countries';
import {
  isTransferWindowOpen,
  type IncomingTransferOffer,
  type NewsCategory,
} from '@/lib/engine/managementEngine';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

const CATEGORY_META: Record<NewsCategory, { label: string; badgeCls: string }> = {
  OFFER: {
    label: 'Tawaran',
    badgeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  TRANSFER: {
    label: 'Transfer',
    badgeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  },
  CLUB: {
    label: 'Klub',
    badgeCls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  },
  MATCH: {
    label: 'Laga',
    badgeCls: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
  },
};

export function NewsInboxView() {
  const {
    currency,
    currentMatchday,
    clubs,
    newsItems,
    incomingOffers,
    jobOffers,
    lastSeasonResolution,
    markNewsRead,
    markAllNewsRead,
    rejectIncomingOffer,
    acceptMidSeasonJobOffer,
    startNextSeason,
    openPlayerProfile,
    openClubProfile,
  } = useGameStore(
    useShallow((s) => ({
      currency: s.currency,
      currentMatchday: s.currentMatchday,
      clubs: s.clubs,
      newsItems: s.newsItems,
      incomingOffers: s.incomingOffers,
      jobOffers: s.jobOffers,
      lastSeasonResolution: s.lastSeasonResolution,
      markNewsRead: s.markNewsRead,
      markAllNewsRead: s.markAllNewsRead,
      rejectIncomingOffer: s.rejectIncomingOffer,
      acceptMidSeasonJobOffer: s.acceptMidSeasonJobOffer,
      startNextSeason: s.startNextSeason,
      openPlayerProfile: s.openPlayerProfile,
      openClubProfile: s.openClubProfile,
    }))
  );

  const pendingOffers = useMemo(
    () => incomingOffers.filter((o) => o.status === 'PENDING'),
    [incomingOffers]
  );

  const [subTab, setSubTab] = useState<'news' | 'offers' | 'jobs'>(
    pendingOffers.length > 0 ? 'offers' : jobOffers.length > 0 ? 'jobs' : 'news'
  );
  const [jobMsg, setJobMsg] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState<'ALL' | NewsCategory>('ALL');
  const [activeOffer, setActiveOffer] = useState<IncomingTransferOffer | null>(null);

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const windowOpen = isTransferWindowOpen(currentMatchday);
  const unreadCount = newsItems.filter((n) => !n.read).length;

  const filteredNews = useMemo(() => {
    if (catFilter === 'ALL') return newsItems;
    return newsItems.filter((n) => n.category === catFilter);
  }, [newsItems, catFilter]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {activeOffer !== null && (
        <NegotiationModal
          open={true}
          mode="incoming_offer"
          playerId={activeOffer.playerId}
          incomingOffer={activeOffer}
          onClose={() => setActiveOffer(null)}
        />
      )}

      {/* Header Banner */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-950 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black tracking-tight">Berita &amp; Info Klub</h1>
            <p className="text-[11px] text-zinc-500">
              {windowOpen
                ? 'Bursa Transfer BUKA — Pantau tawaran masuk & transfer mengejutkan!'
                : 'Laporan klub, hasil besar, dan aktivitas bursa transfer liga.'}
            </p>
          </div>
        </div>

        {unreadCount > 0 && subTab === 'news' && (
          <button
            onClick={markAllNewsRead}
            className="px-3 py-1.5 rounded-lg sm:rounded-none border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Tandai Semua Dibaca ({unreadCount})
          </button>
        )}
      </section>

      {/* Top Segmented Switcher */}
      <div className="grid grid-cols-3 gap-2 bg-zinc-200/70 dark:bg-zinc-900 p-1 rounded-xl sm:rounded-none sm:flex sm:bg-transparent sm:p-0 sm:border-b sm:border-zinc-200 sm:dark:border-zinc-800 sm:pb-3">
        <button
          onClick={() => setSubTab('news')}
          className={`py-2 sm:px-4 rounded-lg sm:rounded-none text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            subTab === 'news'
              ? 'bg-white dark:bg-[#1A2029] sm:bg-zinc-950 sm:dark:bg-white text-zinc-950 dark:text-white sm:text-white sm:dark:text-zinc-950 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 sm:border sm:border-zinc-200 sm:dark:border-zinc-800'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          Berita
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-mono">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setSubTab('offers')}
          className={`py-2 sm:px-4 rounded-lg sm:rounded-none text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            subTab === 'offers'
              ? 'bg-white dark:bg-[#1A2029] sm:bg-zinc-950 sm:dark:bg-white text-zinc-950 dark:text-white sm:text-white sm:dark:text-zinc-950 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 sm:border sm:border-zinc-200 sm:dark:border-zinc-800'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          Tawaran
          {pendingOffers.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-mono font-black">
              {pendingOffers.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setSubTab('jobs')}
          className={`py-2 sm:px-4 rounded-lg sm:rounded-none text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            subTab === 'jobs'
              ? 'bg-white dark:bg-[#1A2029] sm:bg-zinc-950 sm:dark:bg-white text-zinc-950 dark:text-white sm:text-white sm:dark:text-zinc-950 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 sm:border sm:border-zinc-200 sm:dark:border-zinc-800'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          Job Offer
          {jobOffers.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-sky-500 text-white text-[10px] font-mono font-black">
              {jobOffers.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: NEWS FEED */}
      {subTab === 'news' && (
        <div className="space-y-3">
          {/* Category Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'OFFER', label: 'Tawaran' },
                { id: 'TRANSFER', label: 'Transfer' },
                { id: 'CLUB', label: 'Klub' },
                { id: 'MATCH', label: 'Laga' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                onClick={() => setCatFilter(c.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 border transition-colors cursor-pointer ${
                  catFilter === c.id
                    ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-600'
                    : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {filteredNews.length === 0 ? (
            <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-8 text-center space-y-2">
              <Sparkles className="w-6 h-6 mx-auto text-zinc-400" />
              <div className="text-xs font-bold">Belum ada berita di kategori ini</div>
              <p className="text-[11px] text-zinc-500">
                Mainkan pertandingan dan jalani bursa transfer untuk melihat berita terbaru klub dan liga.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredNews.map((item, idx) => {
                const meta = CATEGORY_META[item.category];
                const linkedOffer = item.relatedOfferId
                  ? incomingOffers.find((o) => o.id === item.relatedOfferId)
                  : undefined;

                return (
                  <article
                    key={`${item.id}-${idx}`}
                    onClick={() => !item.read && markNewsRead(item.id)}
                    className={`bg-white dark:bg-[#13161B] border rounded-2xl sm:rounded-none p-4 space-y-2 transition-colors ${
                      !item.read
                        ? 'border-emerald-400/70 dark:border-emerald-600/70 shadow-xs'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {!item.read && (
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                        {item.isBreaking && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-black inline-flex items-center gap-0.5">
                            <Flame className="w-2.5 h-2.5" /> BREAKING
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-zinc-400">
                        {item.season} • Pekan {item.matchday}
                      </span>
                    </div>

                    <h2 className="text-sm font-black leading-snug">{item.title}</h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {item.body}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {linkedOffer && linkedOffer.status === 'PENDING' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            markNewsRead(item.id);
                            setActiveOffer(linkedOffer);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-black cursor-pointer"
                        >
                          Buka Negosiasi ({formatMoney(linkedOffer.offerFeeEur, currency)})
                        </button>
                      )}
                      {item.relatedPlayerId && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            markNewsRead(item.id);
                            openPlayerProfile(item.relatedPlayerId!);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          Lihat Profil Pemain
                        </button>
                      )}
                      {item.relatedClubId && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            markNewsRead(item.id);
                            openClubProfile(item.relatedClubId!);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          Lihat Klub
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INCOMING TRANSFER OFFERS */}
      {subTab === 'offers' && (
        <div className="space-y-3">
          {incomingOffers.length === 0 ? (
            <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-8 text-center space-y-2">
              <ArrowLeftRight className="w-6 h-6 mx-auto text-zinc-400" />
              <div className="text-xs font-bold">Belum ada tawaran masuk untuk pemainmu</div>
              <p className="text-[11px] text-zinc-500 max-w-md mx-auto">
                Saat Bursa Transfer dibuka (Pekan 1–4 &amp; Pekan 17–20), klub lain akan mengajukan penawaran untuk pemain bintang atau prospek mudamu!
              </p>
            </div>
          ) : (
            incomingOffers.map((offer) => {
              const buyerClub = clubMap.get(offer.fromClubId);
              const isPending = offer.status === 'PENDING';
              const vsMarketPct = Math.round(
                ((offer.offerFeeEur - offer.marketValueEur) / Math.max(1, offer.marketValueEur)) * 100
              );

              return (
                <div
                  key={offer.id}
                  className={`bg-white dark:bg-[#13161B] border rounded-2xl sm:rounded-none p-4 space-y-3 ${
                    isPending
                      ? 'border-amber-400/80 dark:border-amber-600/80'
                      : 'border-zinc-200 dark:border-zinc-800 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {buyerClub ? (
                        <ClubBadge club={buyerClub} size="md" />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center">
                          <Shield className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-black truncate">{offer.fromClubName}</span>
                          {offer.offerType === 'LOAN' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                              PINJAMAN 1 MUSIM • GAJI {offer.wageSharePct ?? 70}%
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black ${
                              offer.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : offer.status === 'ACCEPTED'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            {offer.status === 'PENDING'
                              ? `AKTIF (s/d Pekan ${offer.expiresMatchday})`
                              : offer.status === 'ACCEPTED'
                              ? 'DISETUJUI'
                              : offer.status === 'REJECTED'
                              ? 'DITOLAK'
                              : 'KEDALUWARSA'}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500">{offer.fromLeagueName}</div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] font-mono uppercase text-zinc-500">
                        {offer.offerType === 'LOAN' ? 'Tawaran Biaya Pinjam' : 'Tawaran Biaya'}
                      </div>
                      <div className="text-base sm:text-lg font-mono font-black text-emerald-600 dark:text-emerald-400">
                        {formatMoney(offer.offerFeeEur, currency)}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500">
                        MV: {formatMoney(offer.marketValueEur, currency)} (
                        <span className={vsMarketPct >= 0 ? 'text-emerald-600' : 'text-rose-500'}>
                          {vsMarketPct >= 0 ? `+${vsMarketPct}%` : `${vsMarketPct}%`}
                        </span>
                        )
                      </div>
                    </div>
                  </div>

                  {/* Target Player Strip */}
                  <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-mono font-black text-[11px]">
                        OVR {offer.playerOvr}
                      </span>
                      <button
                        onClick={() => openPlayerProfile(offer.playerId)}
                        className="font-bold hover:underline cursor-pointer"
                      >
                        {offer.playerName}
                      </button>
                      <span className="text-[11px] font-mono text-zinc-500">
                        {offer.playerPosition} • {offer.playerAge} th
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-500">{offer.message}</span>
                  </div>

                  {isPending && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        onClick={() => setActiveOffer(offer)}
                        className="py-2.5 rounded-xl sm:rounded-none bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        Negosiasi / Terima
                      </button>
                      <button
                        onClick={() => rejectIncomingOffer(offer.id)}
                        className="py-2.5 rounded-xl sm:rounded-none border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer"
                      >
                        Tolak Tawaran
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: MANAGER JOB OFFERS (MID-SEASON & END-OF-SEASON, DOMESTIC & AFC) */}
      {subTab === 'jobs' && (
        <div className="space-y-3">
          {jobMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-400 text-xs font-bold text-emerald-800 dark:text-emerald-200">
              {jobMsg}
            </div>
          )}
          {jobOffers.length === 0 ? (
            <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-8 text-center space-y-2">
              <Briefcase className="w-6 h-6 mx-auto text-zinc-400" />
              <div className="text-xs font-bold">Belum ada tawaran melatih klub lain</div>
              <p className="text-[11px] text-zinc-500 max-w-md mx-auto">
                Tawaran melatih dari klub domestik &amp; negara AFC lain datang setiap bursa paruh musim (Pekan 17) dan akhir musim sesuai reputasi manajermu.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {jobOffers.map((job) => {
                const targetClub = clubMap.get(job.clubId);
                const country = getCountryByLeagueId(job.leagueId);
                return (
                  <div
                    key={job.id}
                    className="bg-white dark:bg-[#13161B] border border-sky-400/70 dark:border-sky-700 rounded-2xl sm:rounded-none p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {targetClub ? (
                            <ClubBadge club={targetClub} size="md" />
                          ) : (
                            <div className="w-10 h-10 bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center">
                              <Shield className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <button
                              onClick={() => openClubProfile(job.clubId)}
                              className="text-sm font-black hover:underline text-left truncate block cursor-pointer"
                            >
                              {job.clubName}
                            </button>
                            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                              <CountryFlag code={country.fifaCode} size="xs" />
                              <span className="truncate">{job.leagueName}</span>
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 font-mono font-bold text-[10px] shrink-0">
                          REP {job.reputation}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {job.reason}
                      </p>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 p-2.5 font-mono">
                        <div>
                          <div className="text-[10px] text-zinc-400 uppercase">Kas Klub</div>
                          <div className="font-black text-emerald-600 dark:text-emerald-400">
                            {formatMoney(job.budgetEur, currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-400 uppercase">Waktu Pindah</div>
                          <div className="font-bold">
                            {lastSeasonResolution ? 'Musim Baru' : `Langsung (P${currentMatchday})`}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => openClubProfile(job.clubId)}
                        className="px-3 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold cursor-pointer"
                      >
                        Lihat Klub
                      </button>
                      <button
                        onClick={async () => {
                          if (lastSeasonResolution) {
                            await startNextSeason(job.clubId);
                          } else {
                            const res = await acceptMidSeasonJobOffer(job.id);
                            setJobMsg(res.message);
                          }
                        }}
                        className="flex-1 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-black cursor-pointer"
                      >
                        {lastSeasonResolution
                          ? 'Terima & Mulai Musim Baru'
                          : 'Terima Tawaran & Pindah Sekarang'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
