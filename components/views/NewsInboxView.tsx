'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Flame,
  Inbox,
  Newspaper,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import {
  isTransferWindowOpen,
  type IncomingTransferOffer,
  type NewsCategory,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import { localizeInboxText } from '@/lib/i18n/localizeInboxText';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';

const NegotiationModal = dynamic(
  () => import('@/components/NegotiationModal').then((m) => m.NegotiationModal),
  { ssr: false }
);

const NEWS_PAGE_SIZE = 15;

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

const CATEGORY_BADGE_CLS: Record<NewsCategory, string> = {
  OFFER: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300',
  TRANSFER: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300',
  CLUB: 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300',
  MATCH: 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-300',
};

export function NewsInboxView() {
  const {
    language,
    currency,
    season,
    currentMatchday,
    userClubId,
    clubs,
    fixtures,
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
      language: s.language,
      currency: s.currency,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      fixtures: s.fixtures,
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

  const t = getT(language);
  const inb = t.inbox;
  const tr = t.transfers;

  const categoryLabels: Record<NewsCategory, string> = {
    OFFER: inb.catOffer,
    TRANSFER: inb.catTransfer,
    CLUB: inb.catClub,
    MATCH: inb.catMatch,
  };

  const pendingOffers = useMemo(
    () => incomingOffers.filter((o) => o.status === 'PENDING'),
    [incomingOffers]
  );
  const historyOffers = useMemo(
    () => incomingOffers.filter((o) => o.status !== 'PENDING'),
    [incomingOffers]
  );

  const [subTab, setSubTab] = useState<'news' | 'offers' | 'jobs'>(
    pendingOffers.length > 0 ? 'offers' : jobOffers.length > 0 ? 'jobs' : 'news'
  );
  const [jobMsg, setJobMsg] = useState<string | null>(null);
  const [confirmJobId, setConfirmJobId] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState<'ALL' | NewsCategory>('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [newsPage, setNewsPage] = useState(1);
  const [activeOffer, setActiveOffer] = useState<IncomingTransferOffer | null>(null);

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const userClub = clubs.find((c) => c.id === userClubId);

  const userLeagueTotalMds = useMemo(() => {
    if (!userClub) return 38;
    const maxMd = fixtures
      .filter(
        (f) => f.leagueId === userClub.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
      )
      .reduce((m, f) => Math.max(m, f.matchday), 0);
    return maxMd > 0 ? maxMd : 38;
  }, [fixtures, userClub]);

  const windowOpen = isTransferWindowOpen(
    currentMatchday,
    season,
    userLeagueTotalMds,
    userClub?.leagueId
  );

  const unreadCount = useMemo(
    () => newsItems.reduce((acc, n) => acc + (n.read ? 0 : 1), 0),
    [newsItems]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<'ALL' | NewsCategory, number> = {
      ALL: newsItems.length,
      OFFER: 0,
      TRANSFER: 0,
      CLUB: 0,
      MATCH: 0,
    };
    for (const n of newsItems) {
      counts[n.category] = (counts[n.category] ?? 0) + 1;
    }
    return counts;
  }, [newsItems]);

  const filteredNews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return newsItems.filter((n) => {
      if (catFilter !== 'ALL' && n.category !== catFilter) return false;
      if (unreadOnly && n.read) return false;
      if (q) {
        const locTitle = localizeInboxText(n.title, language).toLowerCase();
        const locBody = localizeInboxText(n.body, language).toLowerCase();
        return (
          locTitle.includes(q) ||
          locBody.includes(q) ||
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          n.season.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [newsItems, catFilter, unreadOnly, search, language]);

  const totalNewsPages = Math.max(1, Math.ceil(filteredNews.length / NEWS_PAGE_SIZE));
  const safeNewsPage = Math.min(newsPage, totalNewsPages);
  const pagedNews = filteredNews.slice(
    (safeNewsPage - 1) * NEWS_PAGE_SIZE,
    safeNewsPage * NEWS_PAGE_SIZE
  );

  const hasActiveNewsFilters = catFilter !== 'ALL' || unreadOnly || search.trim().length > 0;

  const renderOfferCard = (offer: IncomingTransferOffer) => {
    const buyerClub = clubMap.get(offer.fromClubId);
    const isPending = offer.status === 'PENDING';
    const vsMarketPct = Math.round(
      ((offer.offerFeeEur - offer.marketValueEur) / Math.max(1, offer.marketValueEur)) * 100
    );

    return (
      <div
        key={offer.id}
        className={`bg-white dark:bg-[#13161B] border p-4 space-y-3 ${
          isPending
            ? 'border-amber-500/80 dark:border-amber-600/80'
            : 'border-[#E2E8F0] dark:border-zinc-800'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {buyerClub ? (
              <ClubBadge club={buyerClub} size="md" />
            ) : (
              <div className="w-10 h-10 bg-slate-100 dark:bg-zinc-800 border border-[#E2E8F0] dark:border-zinc-700 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-[#475569] dark:text-zinc-400" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => buyerClub && openClubProfile(buyerClub.id)}
                  className={`text-sm font-black text-[#0F172A] dark:text-white truncate hover:underline text-left cursor-pointer ${FOCUS_RING}`}
                >
                  {offer.fromClubName}
                </button>
                {offer.offerType === 'LOAN' && (
                  <span className="px-2 py-0.5 text-[10px] font-mono font-black bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300">
                    {inb.loanBadgePrefix} {offer.wageSharePct ?? 70}%
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono font-black ${
                    offer.status === 'PENDING'
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                      : offer.status === 'ACCEPTED'
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {offer.status === 'PENDING'
                    ? inb.offerActiveUntil.replace('{md}', String(offer.expiresMatchday))
                    : offer.status === 'ACCEPTED'
                    ? inb.offerAccepted
                    : offer.status === 'REJECTED'
                    ? inb.offerRejected
                    : inb.offerExpired}
                </span>
              </div>
              <div className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                {offer.fromLeagueName}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
              {offer.offerType === 'LOAN' ? inb.loanFeeOffer : inb.transferFeeOffer}
            </div>
            <div className="text-base sm:text-lg font-mono font-black text-[#059669] dark:text-emerald-400 tabular-nums">
              {formatMoney(offer.offerFeeEur, currency)}
            </div>
            <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
              MV: {formatMoney(offer.marketValueEur, currency)} (
              <span
                className={
                  vsMarketPct >= 0
                    ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                    : 'text-red-600 dark:text-red-400 font-bold'
                }
              >
                {vsMarketPct >= 0 ? `+${vsMarketPct}%` : `${vsMarketPct}%`}
              </span>
              )
            </div>
          </div>
        </div>

        {/* Target Player Strip */}
        <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] font-mono font-black text-[11px] tabular-nums">
              OVR {offer.playerOvr}
            </span>
            <button
              type="button"
              onClick={() => openPlayerProfile(offer.playerId)}
              className={`font-bold text-[#0F172A] dark:text-white hover:underline cursor-pointer ${FOCUS_RING}`}
            >
              {offer.playerName}
            </button>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
              {offer.playerPosition} • {offer.playerAge} {inb.ageSuffix}
            </span>
          </div>
          <span className="text-[11px] text-[#475569] dark:text-zinc-400">
            {localizeInboxText(offer.message, language)}
          </span>
        </div>

        {isPending && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveOffer(offer)}
              className={`min-h-[40px] py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{inb.negotiateAccept}</span>
            </button>
            <button
              type="button"
              onClick={() => rejectIncomingOffer(offer.id)}
              className={`min-h-[40px] py-2 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              {inb.rejectOffer}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {activeOffer !== null && (
        <NegotiationModal
          open={true}
          mode="incoming_offer"
          playerId={activeOffer.playerId}
          incomingOffer={activeOffer}
          onClose={() => setActiveOffer(null)}
        />
      )}

      {/* Header + 4-Cell Editorial Summary Strip */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#0F172A] dark:bg-[#059669] text-white flex items-center justify-center shrink-0">
              <Newspaper className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black tracking-tight text-[#0F172A] dark:text-white">
                {inb.title}
              </h1>
              <p className="text-xs font-mono text-[#475569] dark:text-zinc-400">
                {season} • {t.common.matchday} {currentMatchday}
              </p>
            </div>
          </div>

          {unreadCount > 0 && subTab === 'news' && (
            <button
              type="button"
              onClick={markAllNewsRead}
              className={`min-h-[36px] px-3 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#0F1319] hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-bold text-[#0F172A] dark:text-zinc-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#059669]" />
              <span>
                {inb.markAllRead} ({unreadCount})
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E2E8F0] dark:divide-zinc-800">
          <div className="p-3.5">
            <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
              {inb.kpiUnread}
            </div>
            <div className="text-lg font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
              {unreadCount}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
              {inb.kpiPendingOffers}
            </div>
            <div
              className={`text-lg font-mono font-black mt-0.5 tabular-nums ${
                pendingOffers.length > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-[#0F172A] dark:text-white'
              }`}
            >
              {pendingOffers.length}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
              {inb.kpiJobOffers}
            </div>
            <div
              className={`text-lg font-mono font-black mt-0.5 tabular-nums ${
                jobOffers.length > 0
                  ? 'text-sky-700 dark:text-sky-400'
                  : 'text-[#0F172A] dark:text-white'
              }`}
            >
              {jobOffers.length}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
              {inb.kpiWindow}
            </div>
            <div
              className={`text-xs font-mono font-black uppercase mt-1.5 ${
                windowOpen
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[#475569] dark:text-zinc-400'
              }`}
            >
              {windowOpen ? inb.windowOpen : inb.windowClosed}
            </div>
          </div>
        </div>
      </section>

      {/* Primary Tab Navigation */}
      <div className="grid grid-cols-3 sm:flex gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('news')}
          className={`min-h-[38px] py-2 px-3 sm:px-4 text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${FOCUS_RING} ${
            subTab === 'news'
              ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
              : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#475569] dark:text-zinc-300 hover:border-[#CBD5E1] dark:hover:border-zinc-600'
          }`}
        >
          <Bell className="w-3.5 h-3.5 shrink-0" />
          <span>{inb.tabNews}</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 bg-[#059669] text-white text-[10px] font-mono font-bold tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('offers')}
          className={`min-h-[38px] py-2 px-3 sm:px-4 text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${FOCUS_RING} ${
            subTab === 'offers'
              ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
              : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#475569] dark:text-zinc-300 hover:border-[#CBD5E1] dark:hover:border-zinc-600'
          }`}
        >
          <Inbox className="w-3.5 h-3.5 shrink-0" />
          <span>{inb.tabOffers}</span>
          {pendingOffers.length > 0 && (
            <span className="px-1.5 py-0.5 bg-amber-500 text-slate-950 text-[10px] font-mono font-black tabular-nums">
              {pendingOffers.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('jobs')}
          className={`min-h-[38px] py-2 px-3 sm:px-4 text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${FOCUS_RING} ${
            subTab === 'jobs'
              ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
              : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#475569] dark:text-zinc-300 hover:border-[#CBD5E1] dark:hover:border-zinc-600'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5 shrink-0" />
          <span>{inb.tabJobs}</span>
          {jobOffers.length > 0 && (
            <span className="px-1.5 py-0.5 bg-sky-600 text-white text-[10px] font-mono font-black tabular-nums">
              {jobOffers.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: NEWS FEED */}
      {subTab === 'news' && (
        <div className="space-y-4">
          {/* Search + Category Filter Bar */}
          <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setNewsPage(1);
                  }}
                  placeholder={inb.searchNewsPlaceholder}
                  className={`w-full pl-8 pr-8 py-2 bg-[#F8FAFC] dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 text-xs text-[#0F172A] dark:text-white placeholder:text-[#64748B] ${FOCUS_RING}`}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setNewsPage(1);
                    }}
                    aria-label={language === 'en' ? 'Clear search' : 'Hapus pencarian'}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setUnreadOnly((v) => !v);
                  setNewsPage(1);
                }}
                className={`px-3 py-2 text-xs font-bold border transition-colors shrink-0 cursor-pointer ${FOCUS_RING} ${
                  unreadOnly
                    ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                    : 'bg-white dark:bg-[#0F1319] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                {inb.unreadOnly} ({unreadCount})
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL', label: inb.catAll },
                    { id: 'OFFER', label: inb.catOffer },
                    { id: 'TRANSFER', label: inb.catTransfer },
                    { id: 'CLUB', label: inb.catClub },
                    { id: 'MATCH', label: inb.catMatch },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCatFilter(c.id);
                      setNewsPage(1);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                      catFilter === c.id
                        ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#059669] dark:border-[#059669]'
                        : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:border-[#CBD5E1] dark:hover:border-zinc-500'
                    }`}
                  >
                    {c.label}{' '}
                    <span className="font-mono text-[10px] opacity-80 tabular-nums">
                      ({categoryCounts[c.id]})
                    </span>
                  </button>
                ))}
              </div>

              <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                {inb.showingCount
                  .replace('{shown}', String(pagedNews.length))
                  .replace('{total}', String(filteredNews.length))}
              </span>
            </div>
          </div>

          {pagedNews.length === 0 ? (
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-10 text-center space-y-2.5">
              <Sparkles className="w-6 h-6 mx-auto text-[#64748B] dark:text-zinc-500" />
              <div className="text-xs font-semibold text-[#475569] dark:text-zinc-300">
                {hasActiveNewsFilters ? inb.emptySearchNews : inb.emptyNews}
              </div>
              {hasActiveNewsFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setCatFilter('ALL');
                    setUnreadOnly(false);
                    setSearch('');
                    setNewsPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#0F1319] text-[#0F172A] dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer ${FOCUS_RING}`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{inb.resetFilters}</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {pagedNews.map((item, idx) => {
                  const badgeCls = CATEGORY_BADGE_CLS[item.category];
                  const catLabel = categoryLabels[item.category];
                  const linkedOffer = item.relatedOfferId
                    ? incomingOffers.find((o) => o.id === item.relatedOfferId)
                    : undefined;

                  return (
                    <article
                      key={`${item.id}-${idx}`}
                      onClick={() => !item.read && markNewsRead(item.id)}
                      className={`bg-white dark:bg-[#13161B] border p-4 space-y-2 transition-colors ${
                        !item.read
                          ? 'border-l-4 border-l-[#059669] border-[#CBD5E1] dark:border-zinc-700 cursor-pointer'
                          : 'border-[#E2E8F0] dark:border-zinc-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!item.read && (
                            <span className="w-2 h-2 bg-[#059669] shrink-0" />
                          )}
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono font-bold uppercase ${badgeCls}`}
                          >
                            {catLabel}
                          </span>
                          {item.isBreaking && (
                            <span className="px-2 py-0.5 bg-red-600 text-white text-[10px] font-mono font-black inline-flex items-center gap-0.5">
                              <Flame className="w-2.5 h-2.5" /> BREAKING
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                          {item.season} • {t.common.matchday} {item.matchday}
                        </span>
                      </div>

                      <h2 className="text-sm font-black leading-snug text-[#0F172A] dark:text-white">
                        {localizeInboxText(item.title, language)}
                      </h2>
                      <p className="text-xs text-[#475569] dark:text-zinc-300 leading-relaxed">
                        {localizeInboxText(item.body, language)}
                      </p>

                      {(linkedOffer?.status === 'PENDING' ||
                        item.relatedPlayerId ||
                        item.relatedClubId) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1.5">
                          {linkedOffer && linkedOffer.status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markNewsRead(item.id);
                                setActiveOffer(linkedOffer);
                              }}
                              className={`px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition-colors cursor-pointer ${FOCUS_RING}`}
                            >
                              {inb.openNegotiation} ({formatMoney(linkedOffer.offerFeeEur, currency)})
                            </button>
                          )}
                          {item.relatedPlayerId && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markNewsRead(item.id);
                                openPlayerProfile(item.relatedPlayerId!);
                              }}
                              className={`px-2.5 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-[11px] font-semibold text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${FOCUS_RING}`}
                            >
                              {inb.viewPlayer}
                            </button>
                          )}
                          {item.relatedClubId && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markNewsRead(item.id);
                                openClubProfile(item.relatedClubId!);
                              }}
                              className={`px-2.5 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-[11px] font-semibold text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${FOCUS_RING}`}
                            >
                              {inb.viewClub}
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalNewsPages > 1 && (
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={safeNewsPage <= 1}
                    onClick={() => setNewsPage((p) => Math.max(1, p - 1))}
                    className={`px-3 py-1.5 text-xs font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer ${FOCUS_RING}`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>{tr.prev}</span>
                  </button>
                  <span className="text-xs font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                    {safeNewsPage} / {totalNewsPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeNewsPage >= totalNewsPages}
                    onClick={() => setNewsPage((p) => Math.min(totalNewsPages, p + 1))}
                    className={`px-3 py-1.5 text-xs font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer ${FOCUS_RING}`}
                  >
                    <span>{tr.next}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: INCOMING TRANSFER OFFERS (Split Pending vs History) */}
      {subTab === 'offers' && (
        <div className="space-y-5">
          {incomingOffers.length === 0 ? (
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-10 text-center space-y-2">
              <ArrowLeftRight className="w-6 h-6 mx-auto text-[#64748B] dark:text-zinc-500" />
              <div className="text-xs font-semibold text-[#475569] dark:text-zinc-300">
                {inb.emptyOffers}
              </div>
            </div>
          ) : (
            <>
              {/* Pending Offers */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-1.5">
                  <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                    {inb.pendingOffersTitle} ({pendingOffers.length})
                  </h2>
                </div>
                {pendingOffers.length === 0 ? (
                  <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-5 text-center text-xs text-[#475569] dark:text-zinc-400">
                    {inb.noPendingOffers}
                  </div>
                ) : (
                  <div className="space-y-3">{pendingOffers.map(renderOfferCard)}</div>
                )}
              </section>

              {/* Offer History */}
              {historyOffers.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-1.5">
                    <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                      {inb.offerHistoryTitle} ({historyOffers.length})
                    </h2>
                  </div>
                  <div className="space-y-2.5 opacity-90">{historyOffers.map(renderOfferCard)}</div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: MANAGER JOB OFFERS (2-Step Safe Confirm) */}
      {subTab === 'jobs' && (
        <div className="space-y-3">
          {jobMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-500 text-xs font-bold text-emerald-900 dark:text-emerald-200">
              {jobMsg}
            </div>
          )}
          {jobOffers.length === 0 ? (
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-10 text-center space-y-2">
              <Briefcase className="w-6 h-6 mx-auto text-[#64748B] dark:text-zinc-500" />
              <div className="text-xs font-semibold text-[#475569] dark:text-zinc-300">
                {inb.emptyJobs}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {jobOffers.map((job) => {
                const targetClub = clubMap.get(job.clubId);
                const country = getCountryByLeagueId(job.leagueId);
                const isConfirming = confirmJobId === job.id;

                return (
                  <div
                    key={job.id}
                    className="bg-white dark:bg-[#13161B] border border-sky-400/80 dark:border-sky-700 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {targetClub ? (
                            <ClubBadge club={targetClub} size="md" />
                          ) : (
                            <div className="w-10 h-10 bg-slate-100 dark:bg-zinc-800 border border-[#E2E8F0] dark:border-zinc-700 flex items-center justify-center shrink-0">
                              <Shield className="w-5 h-5 text-[#475569] dark:text-zinc-400" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openClubProfile(job.clubId)}
                              className={`text-sm font-black text-[#0F172A] dark:text-white hover:underline text-left truncate block cursor-pointer ${FOCUS_RING}`}
                            >
                              {job.clubName}
                            </button>
                            <div className="flex items-center gap-1.5 text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
                              <CountryFlag code={country.fifaCode} size="xs" />
                              <span className="truncate">
                                {job.leagueName} • {getCountryName(country.fifaCode, language)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300 font-mono font-bold text-[10px] shrink-0 tabular-nums">
                          REP {job.reputation}
                        </span>
                      </div>

                      <p className="text-xs text-[#475569] dark:text-zinc-300 leading-relaxed">
                        {localizeInboxText(job.reason, language)}
                      </p>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-2.5 font-mono">
                        <div>
                          <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                            {inb.clubCash}
                          </div>
                          <div className="font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                            {formatMoney(job.budgetEur, currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                            {inb.moveTiming}
                          </div>
                          <div className="font-bold text-[#0F172A] dark:text-white">
                            {lastSeasonResolution
                              ? inb.newSeason
                              : inb.immediateMove.replace('{md}', String(currentMatchday))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {isConfirming ? (
                      <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
                        <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          {inb.jobWarningHint}
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmJobId(null)}
                            className={`px-3 py-2 border border-[#CBD5E1] dark:border-zinc-700 text-xs font-bold text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setConfirmJobId(null);
                              if (lastSeasonResolution) {
                                await startNextSeason(job.clubId);
                              } else {
                                const res = await acceptMidSeasonJobOffer(job.id);
                                setJobMsg(res.message);
                              }
                            }}
                            className={`flex-1 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-black transition-colors cursor-pointer ${FOCUS_RING}`}
                          >
                            {inb.confirmJobMove}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openClubProfile(job.clubId)}
                          className={`px-3 py-2 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-bold text-[#0F172A] dark:text-zinc-200 transition-colors cursor-pointer ${FOCUS_RING}`}
                        >
                          {inb.viewClub}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmJobId(job.id)}
                          className={`flex-1 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-black transition-colors cursor-pointer ${FOCUS_RING}`}
                        >
                          {lastSeasonResolution ? inb.acceptNewSeason : inb.acceptImmediate}
                        </button>
                      </div>
                    )}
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
