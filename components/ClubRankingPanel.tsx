'use client';

import { useMemo, useState } from 'react';
import { Award, ChevronLeft, ChevronRight, Crosshair, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { computeClubPowerRankings, type ClubRankingTier } from '@/lib/competition/clubRankingEngine';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

const PAGE_SIZE = 20;

const TIER_STYLES: Record<ClubRankingTier, string> = {
  S: 'bg-amber-400 text-zinc-950',
  A: 'bg-emerald-600 text-white',
  B: 'bg-sky-600 text-white',
  C: 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950',
  D: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
  E: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400',
};

export function ClubRankingPanel({ onInspectClub }: { onInspectClub: (clubId: string) => void }) {
  const {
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
          r.countryName.toLowerCase().includes(q)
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
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ClubBadge club={userClub} size="md" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm sm:text-base font-black truncate">{userRow.clubName}</span>
                  <span
                    className={`px-2 py-0.5 rounded sm:rounded-none text-[10px] font-mono font-black ${
                      TIER_STYLES[userRow.tier]
                    }`}
                  >
                    TIER {userRow.tier} • {userRow.tierLabel}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                  Peringkat Keseluruhan:{' '}
                  <strong className="text-zinc-950 dark:text-white">
                    #{userRow.overallRank} / {userRow.totalClubs}
                  </strong>{' '}
                  • Di {userRow.leagueName}:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    #{userRow.leagueRank}
                  </strong>
                  {userRow.rankDelta !== 0 && (
                    <span
                      className={`ml-1.5 inline-flex items-center gap-0.5 font-bold ${
                        userRow.rankDelta > 0 ? 'text-emerald-600' : 'text-red-500'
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
                <div className="text-[10px] font-mono uppercase text-zinc-500">Pengali Sponsor</div>
                <div className="text-base font-mono font-black text-emerald-600 dark:text-emerald-400">
                  {userRow.sponsorMultiplier.toFixed(2)}×
                </div>
              </div>
              <button
                onClick={jumpToMyClub}
                className="px-3 py-2 rounded-xl sm:rounded-none bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Posisi Saya
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-center text-[11px] font-mono">
            <div className="p-2 bg-zinc-50 dark:bg-[#0F1216] rounded-lg sm:rounded-none">
              <div className="text-[9px] text-zinc-500 uppercase">Asia (AFC)</div>
              <div className="font-black mt-0.5">{userRow.breakdown.afcScore}</div>
            </div>
            <div className="p-2 bg-zinc-50 dark:bg-[#0F1216] rounded-lg sm:rounded-none">
              <div className="text-[9px] text-zinc-500 uppercase">Skuad XI</div>
              <div className="font-black mt-0.5">{userRow.breakdown.squadScore}</div>
            </div>
            <div className="p-2 bg-zinc-50 dark:bg-[#0F1216] rounded-lg sm:rounded-none">
              <div className="text-[9px] text-zinc-500 uppercase">Domestik</div>
              <div className="font-black mt-0.5">{userRow.breakdown.domesticScore}</div>
            </div>
            <div className="p-2 bg-zinc-50 dark:bg-[#0F1216] rounded-lg sm:rounded-none">
              <div className="text-[9px] text-zinc-500 uppercase">Prestise</div>
              <div className="font-black mt-0.5">{userRow.breakdown.prestigeScore}</div>
            </div>
          </div>
          <p className="text-[10px] text-zinc-400">
            Peringkat klub diperbarui resmi setiap akhir musim berdasarkan performa AFC, kekuatan skuad, liga domestik, &amp; trofi/fasilitas.
          </p>
        </section>
      )}

      {/* Filter & Search Bar */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          <button
            onClick={() => {
              setScope('ALL');
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg sm:rounded-none text-xs font-bold border cursor-pointer ${
              scope === 'ALL'
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                : 'border-zinc-200 dark:border-zinc-700'
            }`}
          >
            Keseluruhan ({rankings.length})
          </button>
          <button
            onClick={() => {
              setScope('MY_LEAGUE');
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg sm:rounded-none text-xs font-bold border cursor-pointer ${
              scope === 'MY_LEAGUE'
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                : 'border-zinc-200 dark:border-zinc-700'
            }`}
          >
            Liga Saya
          </button>
        </div>

        <select
          value={scope !== 'ALL' && scope !== 'MY_LEAGUE' ? scope : ''}
          onChange={(e) => {
            setScope(e.target.value || 'ALL');
            setPage(1);
          }}
          className="px-2.5 py-1.5 rounded-lg sm:rounded-none text-xs bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
        >
          <option value="">Filter Liga Spesifik...</option>
          {leagues.map((lg) => (
            <option key={lg.id} value={lg.id}>
              {lg.country} — {lg.name}
            </option>
          ))}
        </select>

        <div className="relative flex-1 min-w-[160px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama klub atau negara..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg sm:rounded-none text-xs bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
          />
        </div>
      </section>

      {/* Leaderboard Table / Cards */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                <th className="py-2.5 pl-3 pr-1.5 text-left">#</th>
                <th className="py-2.5 px-1.5 text-left">Klub</th>
                <th className="py-2.5 px-1.5 text-left hidden sm:table-cell">Liga</th>
                <th className="py-2.5 px-1.5 text-right">OVR</th>
                <th className="py-2.5 px-1.5 text-right hidden md:table-cell">Kas</th>
                <th className="py-2.5 px-1.5 text-right">Poin</th>
                <th className="py-2.5 pl-1.5 pr-3 text-right">Tier Sponsor</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((r) => {
                const c = clubMap.get(r.clubId);
                const isUser = r.clubId === userClubId;
                return (
                  <tr
                    key={r.clubId}
                    onClick={() => onInspectClub(r.clubId)}
                    className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer ${
                      isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/25' : ''
                    }`}
                  >
                    <td className="py-2.5 pl-3 pr-1.5 font-mono font-black tabular-nums whitespace-nowrap">
                      <span>#{r.overallRank}</span>
                      {r.rankDelta !== 0 && (
                        <span
                          className={`ml-1 text-[10px] ${
                            r.rankDelta > 0 ? 'text-emerald-600' : 'text-red-500'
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
                          <div className="font-bold truncate max-w-[150px] sm:max-w-[220px]">
                            {r.clubName}
                          </div>
                          <div className="text-[10px] text-zinc-400 sm:hidden truncate">
                            {r.countryName} • #{r.leagueRank} Liga
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 hidden sm:table-cell">
                      <div className="flex items-center gap-1.5 text-zinc-500">
                        <CountryFlag code={r.countryCode.toUpperCase()} size="xs" />
                        <span className="truncate max-w-[160px]">{r.leagueName}</span>
                        <span className="font-mono text-[10px] text-zinc-400">(#{r.leagueRank})</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono font-bold">{r.xiOvr}</td>
                    <td
                      className={`py-2.5 px-1.5 text-right font-mono tabular-nums whitespace-nowrap hidden md:table-cell ${
                        (c?.budget ?? 0) < 0
                          ? 'text-red-600 font-bold'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {c ? formatMoney(c.budget, currency) : '—'}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums">
                      {r.points}
                    </td>
                    <td className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded sm:rounded-none text-[10px] font-mono font-black ${
                          TIER_STYLES[r.tier]
                        }`}
                      >
                        <Award className="w-2.5 h-2.5" />
                        {r.tier} • {r.sponsorMultiplier.toFixed(2)}×
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-mono">
          <span className="text-zinc-500">
            Hal {safePage} / {totalPages} ({filtered.length} klub)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
