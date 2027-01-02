'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Newspaper, Search, X } from 'lucide-react';
import { VisualLeaguePicker } from '@/components/DbEditorPickers';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import type { TransferNewsItem } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type { Club, CurrencyCode, LanguageCode, League, Player } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

const NEWS_PAGE_SIZE = 20;

export type TransferNewsFilter = 'ALL' | 'LOCAL' | 'OWN' | 'PAID' | 'LOAN' | 'FREE_AGENT';

interface TransferNewsTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  userClub: Club;
  leagues: League[];
  clubs: Club[];
  players: Player[];
  transferNews: TransferNewsItem[];
  newsFilter: TransferNewsFilter;
  newsLeagueFilter: string;
  onNewsFilterChange: (f: TransferNewsFilter) => void;
  onNewsLeagueFilterChange: (leagueId: string) => void;
  onInspectPlayer: (playerId: string) => void;
  onInspectClub: (clubId: string) => void;
}

export function TransferNewsTab({
  language,
  currency,
  userClub,
  leagues,
  clubs,
  players,
  transferNews,
  newsFilter,
  newsLeagueFilter,
  onNewsFilterChange,
  onNewsLeagueFilterChange,
  onInspectPlayer,
  onInspectClub,
}: TransferNewsTabProps) {
  const t = getT(language);
  const tr = t.transfers;
  const [newsSearch, setNewsSearch] = useState('');
  const [newsPage, setNewsPage] = useState(1);

  const clubByName = useMemo(() => new Map(clubs.map((c) => [c.name, c])), [clubs]);
  const userCountryCode = getCountryByLeagueId(userClub.leagueId).code;

  const filteredTransferNews = useMemo(() => {
    const q = newsSearch.trim().toLowerCase();
    return transferNews.filter((item) => {
      if (q) {
        const hit =
          item.playerName.toLowerCase().includes(q) ||
          item.fromClubName.toLowerCase().includes(q) ||
          item.toClubName.toLowerCase().includes(q);
        if (!hit) return false;
      }

      const fromC = clubByName.get(item.fromClubName);
      const toC = clubByName.get(item.toClubName);

      if (newsFilter === 'OWN') {
        if (item.toClubName !== userClub.name && item.fromClubName !== userClub.name) return false;
      } else if (newsFilter === 'LOCAL') {
        const fromLocal = fromC && getCountryByLeagueId(fromC.leagueId).code === userCountryCode;
        const toLocal = toC && getCountryByLeagueId(toC.leagueId).code === userCountryCode;
        if (!fromLocal && !toLocal) return false;
      } else if (newsFilter === 'PAID') {
        if (item.feeEur <= 0 || item.type === 'LOAN') return false;
      } else if (newsFilter === 'LOAN') {
        if (item.type !== 'LOAN') return false;
      } else if (newsFilter === 'FREE_AGENT') {
        if (item.feeEur > 0 && item.type !== 'FREE_AGENT') return false;
      }

      if (newsLeagueFilter !== 'ALL') {
        if (fromC?.leagueId !== newsLeagueFilter && toC?.leagueId !== newsLeagueFilter) {
          return false;
        }
      }
      return true;
    });
  }, [transferNews, newsSearch, newsFilter, newsLeagueFilter, clubByName, userClub.name, userCountryCode]);

  const activeNewsLeagues = useMemo(
    () =>
      leagues.filter((lg) =>
        transferNews.some((item) => {
          const fc = clubByName.get(item.fromClubName);
          const tc = clubByName.get(item.toClubName);
          return fc?.leagueId === lg.id || tc?.leagueId === lg.id;
        })
      ),
    [leagues, transferNews, clubByName]
  );

  const totalPages = Math.max(1, Math.ceil(filteredTransferNews.length / NEWS_PAGE_SIZE));
  const safePage = Math.min(newsPage, totalPages);
  const pagedNews = filteredTransferNews.slice(
    (safePage - 1) * NEWS_PAGE_SIZE,
    safePage * NEWS_PAGE_SIZE
  );

  const loanCount = useMemo(
    () => transferNews.filter((x) => x.type === 'LOAN').length,
    [transferNews]
  );

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
      {/* Filter & Search Bar */}
      <div className="p-3.5 border-b border-[#E2E8F0] dark:border-zinc-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', `${tr.newsFilterAll} (${transferNews.length})`],
                ['LOCAL', tr.newsFilterLocal],
                ['OWN', tr.newsFilterOwn],
                ['PAID', tr.newsFilterPaid],
                ['LOAN', `${tr.newsFilterLoan} (${loanCount})`],
                ['FREE_AGENT', tr.newsFilterFree],
              ] as const
            ).map(([fk, label]) => (
              <button
                key={fk}
                type="button"
                onClick={() => {
                  onNewsFilterChange(fk);
                  setNewsPage(1);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                  newsFilter === fk
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                    : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569] dark:text-zinc-400 pointer-events-none" />
              <input
                type="text"
                value={newsSearch}
                onChange={(e) => {
                  setNewsSearch(e.target.value);
                  setNewsPage(1);
                }}
                placeholder={tr.newsSearchPlaceholder}
                aria-label={tr.newsSearchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 placeholder:text-[#64748B]"
              />
              {newsSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setNewsSearch('');
                    setNewsPage(1);
                  }}
                  aria-label={tr.btnCancel}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {activeNewsLeagues.length > 0 && (
              <div className="w-full sm:w-52">
                <VisualLeaguePicker
                  leagues={activeNewsLeagues}
                  value={newsLeagueFilter}
                  onChange={(val) => {
                    onNewsLeagueFilterChange(val);
                    setNewsPage(1);
                  }}
                  allowAll
                  allLabel={tr.newsAllLeagues}
                  title={tr.newsLeaguePickerTitle}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* News List (Paginated 20/page) */}
      {pagedNews.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-1.5">
          <Newspaper className="w-7 h-7 mx-auto text-slate-300 dark:text-zinc-700" />
          <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-100">
            {tr.newsEmptyTitle}
          </div>
          <p className="text-xs text-[#475569] dark:text-zinc-400">{tr.newsEmptySub}</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
          {pagedNews.map((item) => {
            const fromC = clubByName.get(item.fromClubName);
            const toC = clubByName.get(item.toClubName);
            const matchedPlayer =
              players.find(
                (p) =>
                  p.name === item.playerName &&
                  p.position === item.position &&
                  (toC ? p.clubId === toC.id : true)
              ) ??
              players.find((p) => p.name === item.playerName && p.position === item.position) ??
              players.find((p) => p.name === item.playerName);

            return (
              <div
                key={item.id}
                className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/30 transition-colors"
              >
                <div className="min-w-0 leading-relaxed">
                  <span className="font-mono text-[11px] text-[#475569] dark:text-zinc-400 mr-2 tabular-nums">
                    {item.matchday === 0
                      ? tr.preSeasonLabel
                      : `${t.common.matchday} ${item.matchday}`}
                  </span>
                  {item.type === 'LOAN' && (
                    <span className="px-1.5 py-0.5 mr-1.5 text-[10px] font-mono font-black uppercase bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                      {tr.loanBadge}
                    </span>
                  )}
                  {matchedPlayer ? (
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(matchedPlayer.id)}
                      className="font-bold text-[#0F172A] dark:text-white hover:underline cursor-pointer text-left"
                    >
                      {item.playerName}
                    </button>
                  ) : (
                    <strong className="text-[#0F172A] dark:text-white">{item.playerName}</strong>
                  )}{' '}
                  <span className="font-mono text-[11px] text-[#475569] dark:text-zinc-400">
                    ({item.position})
                  </span>{' '}
                  <span className="text-[#475569] dark:text-zinc-300">
                    {item.type === 'LOAN' ? tr.loanedFrom : tr.movedFrom}
                  </span>{' '}
                  {fromC ? (
                    <button
                      type="button"
                      onClick={() => onInspectClub(fromC.id)}
                      className="text-[#475569] dark:text-zinc-300 font-semibold hover:underline cursor-pointer"
                    >
                      {item.fromClubName}
                    </button>
                  ) : (
                    <span className="text-[#475569] dark:text-zinc-300 font-semibold">
                      {item.fromClubName}
                    </span>
                  )}{' '}
                  <span className="text-[#475569] dark:text-zinc-300">{tr.toWord}</span>{' '}
                  {toC ? (
                    <button
                      type="button"
                      onClick={() => onInspectClub(toC.id)}
                      className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {item.toClubName}
                    </button>
                  ) : (
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {item.toClubName}
                    </strong>
                  )}
                </div>

                <div className="font-mono font-black tabular-nums shrink-0 text-right">
                  {item.feeEur > 0 ? (
                    <span className="text-[#0F172A] dark:text-white">
                      {formatMoney(item.feeEur, currency)}
                    </span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400">{tr.freeFee}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Footer */}
      {filteredTransferNews.length > 0 && (
        <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <span className="text-[#475569] dark:text-zinc-400 tabular-nums">
            {tr.showingRange
              .replace('{start}', String((safePage - 1) * NEWS_PAGE_SIZE + 1))
              .replace(
                '{end}',
                String(Math.min(safePage * NEWS_PAGE_SIZE, filteredTransferNews.length))
              )
              .replace('{total}', String(filteredTransferNews.length))
              .replace('{unit}', tr.unitTransfers)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNewsPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{tr.prev}</span>
            </button>
            <span className="px-2 font-bold text-[#0F172A] dark:text-white tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setNewsPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{tr.next}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
