'use client';

import { useMemo, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { VisualLeaguePicker } from '@/components/DbEditorPickers';
import {
  computeClubPowerRankings,
  type ClubRankingTier,
} from '@/lib/competition/clubRankingEngine';
import { getCountryByLeagueId, getCountryConfederation } from '@/lib/constants/countries';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import type { LanguageCode } from '@/lib/types/game';
import { getCountryName, getCountrySearchText } from '@/lib/utils/flags';
import { formatMoney } from '@/lib/utils/currency';

function getLocalizedTierLabel(
  tier: ClubRankingTier,
  leagueId: string,
  language: LanguageCode
): string {
  const confed = getCountryConfederation(getCountryByLeagueId(leagueId));
  if (language === 'en') {
    switch (tier) {
      case 'S':
        return confed === 'UEFA' ? 'European Giant' : confed === 'AFC' ? 'Asian Giant' : 'World Elite';
      case 'A':
        return 'Continental Contender';
      case 'B':
        return 'Top-Flight Challenger';
      case 'C':
        return 'Established Club';
      case 'D':
        return 'Regional Club';
      default:
        return 'Emerging Club';
    }
  }
  switch (tier) {
    case 'S':
      return confed === 'UEFA' ? 'Raja Eropa' : confed === 'AFC' ? 'Raja Asia' : 'Elit Dunia';
    case 'A':
      return 'Pesaing Kontinental';
    case 'B':
      return 'Penantang Papan Atas';
    case 'C':
      return 'Klub Mapan';
    case 'D':
      return 'Klub Regional';
    default:
      return 'Klub Berkembang';
  }
}

const PAGE_SIZE = 20;

const TIER_STYLES: Record<ClubRankingTier, string> = {
  S: 'bg-amber-400 text-[#0F172A]',
  A: 'bg-[#059669] text-white',
  B: 'bg-sky-600 text-white',
  C: 'bg-[#0F172A] text-white dark:bg-zinc-100 dark:text-[#0F172A]',
  D: 'bg-slate-200 text-[#0F172A] dark:bg-zinc-800 dark:text-zinc-200',
  E: 'bg-slate-100 text-[#475569] dark:bg-zinc-900 dark:text-zinc-400',
};

export function ClubRankingPanel({ onInspectClub }: { onInspectClub: (clubId: string) => void }) {
  const {
    language,
    currency,
    userClubId,
    clubs,
    players,
    leagues,
    fixtures,
    afcTournaments,
    afcChampionsHistory,
    leagueChampionsHistory,
    afcCoefficients,
    clubRankings,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      players: s.players,
      leagues: s.leagues,
      fixtures: s.fixtures,
      afcTournaments: s.afcTournaments,
      afcChampionsHistory: s.afcChampionsHistory,
      leagueChampionsHistory: s.leagueChampionsHistory,
      afcCoefficients: s.afcCoefficients,
      clubRankings: s.clubRankings,
    }))
  );

  const t = getT(language);
  const comp = t.competitions;
  const tr = t.transfers;

  const rankings = useMemo(() => {
    if (clubRankings && clubRankings.length > 0) return clubRankings;
    return computeClubPowerRankings({
      clubs,
      players,
      leagues,
      fixtures,
      afcTournaments,
      afcChampionsHistory,
      leagueChampionsHistory,
      afcCoefficients,
    });
  }, [
    clubRankings,
    clubs,
    players,
    leagues,
    fixtures,
    afcTournaments,
    afcChampionsHistory,
    leagueChampionsHistory,
    afcCoefficients,
  ]);

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const userClub = clubs.find((c) => c.id === userClubId);
  const userRow = rankings.find((r) => r.clubId === userClubId);

  const [scope, setScope] = useState<'ALL' | 'MY_LEAGUE' | string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rankings.filter((r) => {
      if (scope === 'MY_LEAGUE' && userClub && r.leagueId !== userClub.leagueId) return false;
      if (scope !== 'ALL' && scope !== 'MY_LEAGUE' && r.leagueId !== scope) return false;
      if (q) {
        return (
          r.clubName.toLowerCase().includes(q) ||
          r.leagueName.toLowerCase().includes(q) ||
          getCountrySearchText(r.countryCode, r.countryName).includes(q)
        );
      }
      return true;
    });
  }, [rankings, scope, userClub, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const jumpToMyClub = () => {
    if (!userClubId) return;
    const idx = filtered.findIndex((r) => r.clubId === userClubId);
    if (idx >= 0) {
      setPage(Math.floor(idx / PAGE_SIZE) + 1);
    } else {
      setScope('ALL');
      setSearch('');
      const allIdx = rankings.findIndex((r) => r.clubId === userClubId);
      if (allIdx >= 0) setPage(Math.floor(allIdx / PAGE_SIZE) + 1);
    }
  };

  return (
    <div className="space-y-4">
      {/* User Club Highlight Banner */}
      {userRow && userClub && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ClubBadge club={userClub} size="md" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm sm:text-base font-black text-[#0F172A] dark:text-white truncate">
                    {userRow.clubName}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-black ${TIER_STYLES[userRow.tier]}`}
                  >
                    TIER {userRow.tier} • {getLocalizedTierLabel(userRow.tier, userRow.leagueId, language)}
                  </span>
                </div>
                <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-0.5">
                  {comp.rankOverall}:{' '}
                  <strong className="text-[#0F172A] dark:text-white tabular-nums">
                    #{userRow.overallRank} / {userRow.totalClubs}
                  </strong>{' '}
                  • {comp.rankInLeague.replace('{league}', userRow.leagueName)}:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                    #{userRow.leagueRank}
                  </strong>
                  {userRow.rankDelta !== 0 && (
                    <span
                      className={`ml-1.5 inline-flex items-center gap-0.5 font-bold ${
                        userRow.rankDelta > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {userRow.rankDelta > 0 ? (
                        <>
                          <TrendingUp className="w-3 h-3" /> +{userRow.rankDelta}
                        </>
                      ) : (
                        <>
                          <TrendingDown className="w-3 h-3" /> {userRow.rankDelta}
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
                  {comp.rankSponsorMult}
                </div>
                <div className="text-base font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {userRow.sponsorMultiplier.toFixed(2)}×
                </div>
              </div>
              <button
                type="button"
                onClick={jumpToMyClub}
                className="min-h-[36px] px-3 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{comp.rankMyPosition}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800 text-center text-xs font-mono">
            <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                {comp.rankContinental}
              </div>
              <div className="font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                {userRow.breakdown.afcScore}
              </div>
            </div>
            <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                {comp.rankSquadXi}
              </div>
              <div className="font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                {userRow.breakdown.squadScore}
              </div>
            </div>
            <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                {comp.rankDomestic}
              </div>
              <div className="font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                {userRow.breakdown.domesticScore}
              </div>
            </div>
            <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
                {comp.rankPrestige}
              </div>
              <div className="font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                {userRow.breakdown.prestigeScore}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Filter & Search Bar */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => {
              setScope('ALL');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
              scope === 'ALL'
                ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            {comp.rankAll} ({rankings.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setScope('MY_LEAGUE');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
              scope === 'MY_LEAGUE'
                ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            {comp.rankMyLeague}
          </button>
        </div>

        <div className="w-full sm:w-56">
          <VisualLeaguePicker
            leagues={leagues}
            value={scope !== 'ALL' && scope !== 'MY_LEAGUE' ? scope : 'ALL'}
            onChange={(val) => {
              setScope(val);
              setPage(1);
            }}
            allowAll
            allLabel={comp.rankAllLeaguesPicker}
            title={tr.leaguePickerTitle}
          />
        </div>

        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569] dark:text-zinc-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={comp.rankSearchPlaceholder}
            aria-label={comp.rankSearchPlaceholder}
            className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 placeholder:text-[#64748B]"
          />
        </div>
      </section>

      {/* Leaderboard Table */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                <th className="py-2.5 pl-3 pr-1.5 text-left">#</th>
                <th className="py-2.5 px-1.5 text-left">{comp.club}</th>
                <th className="py-2.5 px-1.5 text-left hidden sm:table-cell">{t.club.colComp}</th>
                <th className="py-2.5 px-1.5 text-right">{comp.colOvrXi}</th>
                <th className="py-2.5 px-1.5 text-right hidden md:table-cell">
                  {t.common.budget}
                </th>
                <th className="py-2.5 px-1.5 text-right">{comp.rankPowerScore}</th>
                <th className="py-2.5 pl-1.5 pr-3 text-right">{comp.rankSponsorMult}</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-xs text-[#475569] dark:text-zinc-400"
                  >
                    {comp.rankNoResults}
                  </td>
                </tr>
              ) : (
                paged.map((r) => {
                  const c = clubMap.get(r.clubId);
                  const isUser = r.clubId === userClubId;
                  return (
                    <tr
                      key={r.clubId}
                      onClick={() => onInspectClub(r.clubId)}
                      className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer ${
                        isUser ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold' : ''
                      }`}
                    >
                      <td className="py-2.5 pl-3 pr-1.5 font-mono font-black tabular-nums whitespace-nowrap text-[#0F172A] dark:text-white">
                        <span>#{r.overallRank}</span>
                        {r.rankDelta !== 0 && (
                          <span
                            className={`ml-1 text-[10px] ${
                              r.rankDelta > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {r.rankDelta > 0 ? `▲${r.rankDelta}` : `▼${Math.abs(r.rankDelta)}`}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {c && <ClubBadge club={c} size="xs" />}
                          <div className="min-w-0">
                            <div className="font-bold text-[#0F172A] dark:text-white truncate max-w-[150px] sm:max-w-[220px] hover:underline">
                              {r.clubName}
                            </div>
                            <div className="text-[11px] text-[#475569] dark:text-zinc-400 sm:hidden truncate">
                              {getCountryName(r.countryCode, language)} • #{r.leagueRank}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 hidden sm:table-cell">
                        <div className="flex items-center gap-1.5 text-[#475569] dark:text-zinc-300">
                          <CountryFlag code={r.countryCode.toUpperCase()} size="xs" />
                          <span className="truncate max-w-[160px]">{r.leagueName}</span>
                          <span className="font-mono text-[11px] text-[#475569] dark:text-zinc-400">
                            (#{r.leagueRank})
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-bold tabular-nums text-[#0F172A] dark:text-zinc-100">
                        {r.xiOvr}
                      </td>
                      <td
                        className={`py-2.5 px-1.5 text-right font-mono tabular-nums whitespace-nowrap hidden md:table-cell ${
                          (c?.budget ?? 0) < 0
                            ? 'text-red-700 dark:text-red-400 font-bold'
                            : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        }`}
                      >
                        {c ? formatMoney(c.budget, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                        {r.points}
                      </td>
                      <td className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-black ${TIER_STYLES[r.tier]}`}
                        >
                          <Award className="w-2.5 h-2.5" />
                          {r.tier} • {r.sponsorMultiplier.toFixed(2)}×
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between text-xs font-mono">
          <span className="text-[#475569] dark:text-zinc-400 tabular-nums">
            {safePage} / {totalPages} ({filtered.length} {comp.clubsUnit})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{tr.prev}</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{tr.next}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
