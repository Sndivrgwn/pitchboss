'use client';

import { useMemo, useState } from 'react';
import { Globe2, Trophy } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { computeUefaCoefficientRankings } from '@/lib/competition/uefaCoefficientEngine';
import {
  computeUefaLeaguePhaseStandings,
  type UefaCompetitionId,
  type UefaStage,
} from '@/lib/competition/uefaContinentalEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatShortDateId, getUefaMatchDate } from '@/lib/utils/calendar';
import { formatMoney } from '@/lib/utils/currency';

type UefaPanelTab = UefaCompetitionId | 'COEFFICIENTS';

const QUALIFYING_STAGE_ORDER: { stage: UefaStage; label: string; short: string }[] = [
  { stage: 'Q1', label: 'Ronde Kualifikasi 1 (Q1 • 2 Leg)', short: 'Q1' },
  { stage: 'Q2', label: 'Ronde Kualifikasi 2 (Q2 • 2 Leg)', short: 'Q2' },
  { stage: 'Q3', label: 'Ronde Kualifikasi 3 (Q3 • 2 Leg)', short: 'Q3' },
  { stage: 'PLAYOFF', label: 'Babak Play-off Kualifikasi (PO • 2 Leg)', short: 'Play-off' },
];

const KNOCKOUT_STAGE_ORDER: { stage: UefaStage; label: string }[] = [
  { stage: 'FINAL', label: 'Final' },
  { stage: 'SF', label: 'Semifinal (2 Leg)' },
  { stage: 'QF', label: 'Perempat Final (2 Leg)' },
  { stage: 'R16', label: 'Babak 16 Besar (2 Leg)' },
  { stage: 'KO_PLAYOFF', label: 'Knockout Play-off (#9–24 • 2 Leg)' },
];

export function UefaContinentalPanel({
  onInspectClub,
}: {
  onInspectClub: (clubId: string) => void;
}) {
  const {
    season,
    currency,
    userClubId,
    clubs,
    uefaTournaments,
    uefaCoefficients,
    uefaChampionsHistory,
  } = useGameStore(
    useShallow((s) => ({
      season: s.season,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      uefaTournaments: s.uefaTournaments,
      uefaCoefficients: s.uefaCoefficients,
      uefaChampionsHistory: s.uefaChampionsHistory,
    }))
  );

  const [activeTab, setActiveTab] = useState<UefaPanelTab>('UCL');
  const [subView, setSubView] = useState<
    'table' | 'qualifying' | 'fixtures' | 'knockout' | 'history'
  >('table');
  const [selectedLpMd, setSelectedLpMd] = useState<number>(1);
  const [selectedQualStage, setSelectedQualStage] = useState<UefaStage | 'ALL'>('ALL');

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const coeffRankings = useMemo(
    () => computeUefaCoefficientRankings(uefaCoefficients, uefaTournaments, clubs),
    [uefaCoefficients, uefaTournaments, clubs]
  );

  const activeTournament = useMemo(
    () => uefaTournaments.find((t) => t.id === activeTab),
    [uefaTournaments, activeTab]
  );

  const leaguePhaseRows = useMemo(() => {
    if (!activeTournament || activeTournament.id === 'UEFA_SUPER_CUP') return [];
    return computeUefaLeaguePhaseStandings(activeTournament);
  }, [activeTournament]);

  const lpMatchdayTriggers = useMemo(() => {
    if (!activeTournament) return [];
    return Array.from(
      new Set(
        activeTournament.matches
          .filter((m) => m.stage === 'LEAGUE_PHASE')
          .map((m) => m.matchdayTrigger)
      )
    ).sort((a, b) => a - b);
  }, [activeTournament]);

  const safeLpIdx = Math.min(Math.max(1, selectedLpMd), Math.max(1, lpMatchdayTriggers.length));
  const activeTriggerMd = lpMatchdayTriggers[safeLpIdx - 1];
  const lpRoundMatches = useMemo(() => {
    if (!activeTournament || activeTriggerMd === undefined) return [];
    return activeTournament.matches.filter(
      (m) => m.stage === 'LEAGUE_PHASE' && m.matchdayTrigger === activeTriggerMd
    );
  }, [activeTournament, activeTriggerMd]);

  const userCountryCode = useMemo(() => {
    const uc = clubs.find((c) => c.id === userClubId);
    return uc ? getCountryByLeagueId(uc.leagueId).code : 'eng';
  }, [clubs, userClubId]);

  const renderChampionsHistoryCard = (compId: UefaCompetitionId, title: string) => {
    const records = uefaChampionsHistory.filter((ch) => ch.competitionId === compId);
    const titleCounts = new Map<string, { clubId: string; clubName: string; count: number }>();
    for (const r of records) {
      const key = r.clubName.toLowerCase();
      const prev = titleCounts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        titleCounts.set(key, { clubId: r.clubId, clubName: r.clubName, count: 1 });
      }
    }
    const topWinners = Array.from(titleCounts.values())
      .sort((a, b) => b.count - a.count || a.clubName.localeCompare(b.clubName))
      .slice(0, 6);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
              Riwayat Juara — {title}
            </h3>
            <span className="text-[10px] font-mono text-zinc-400">{records.length} Edisi</span>
          </div>
          {records.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-400">
              Belum ada riwayat juara tercatat.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
              {records.map((ch, idx) => {
                const c = clubMap.get(ch.clubId);
                const ct = c ? getCountryByLeagueId(c.leagueId) : null;
                return (
                  <div
                    key={`${ch.season}-${ch.clubId}-${idx}`}
                    onClick={() => c && onInspectClub(c.id)}
                    className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
                      c ? 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40' : ''
                    }`}
                  >
                    <span className="font-mono font-bold text-zinc-500">{ch.season}</span>
                    <div className="flex items-center gap-2 font-bold min-w-0">
                      <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      {c && <ClubBadge club={c} size="xs" />}
                      <span className="truncate">{ch.clubName}</span>
                      {ct && (
                        <span className="text-[10px] font-mono font-normal text-zinc-400">
                          {ct.fifaCode}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
              Koleksi Gelar Terbanyak ({title})
            </h3>
          </div>
          {topWinners.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-400">Belum ada data.</div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
              {topWinners.map((w, idx) => {
                const c = clubMap.get(w.clubId);
                return (
                  <div
                    key={w.clubName}
                    onClick={() => c && onInspectClub(c.id)}
                    className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
                      c ? 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-zinc-400 w-4">{idx + 1}.</span>
                      {c && <ClubBadge club={c} size="xs" />}
                      <span className="font-bold truncate">{w.clubName}</span>
                    </div>
                    <span className="px-2 py-0.5 font-mono font-black bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                      {w.count}x
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Tournament Switcher Bar */}
      <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['UCL', 'UEL', 'UECL', 'UEFA_SUPER_CUP'] as UefaCompetitionId[]).map((cid) => {
            const tourn = uefaTournaments.find((t) => t.id === cid);
            const hasUser = Boolean(
              userClubId && tourn?.leaguePhaseClubIds.includes(userClubId)
            );
            const label =
              cid === 'UCL'
                ? 'Champions League (UCL)'
                : cid === 'UEL'
                ? 'Europa League (UEL)'
                : cid === 'UECL'
                ? 'Conference League (UECL)'
                : 'UEFA Super Cup';
            return (
              <button
                key={cid}
                onClick={() => {
                  setActiveTab(cid);
                  setSelectedLpMd(1);
                }}
                className={`px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === cid
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-white dark:bg-[#181C22] border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Globe2 className="w-3.5 h-3.5" />
                <span>{label}</span>
                {hasUser && (
                  <span
                    className={`text-[9px] font-mono px-1 py-0.5 uppercase ${
                      activeTab === cid
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    Klubmu
                  </span>
                )}
              </button>
            );
          })}
          <button
            onClick={() => setActiveTab('COEFFICIENTS')}
            className={`px-3 py-1.5 text-xs font-bold border cursor-pointer ${
              activeTab === 'COEFFICIENTS'
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                : 'bg-white dark:bg-[#181C22] border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            Koefisien UEFA (55 Negara)
          </button>
        </div>

        {activeTab !== 'COEFFICIENTS' && activeTab !== 'UEFA_SUPER_CUP' && activeTournament && (
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setSubView('table')}
              className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                subView === 'table'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Klasemen (36 Tim)
            </button>
            <button
              onClick={() => {
                setSubView('qualifying');
                setSelectedQualStage('ALL');
              }}
              className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                subView === 'qualifying'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Kualifikasi (Q1–PO)
            </button>
            <button
              onClick={() => setSubView('fixtures')}
              className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                subView === 'fixtures'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Jadwal League Phase
            </button>
            <button
              onClick={() => setSubView('knockout')}
              className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                subView === 'knockout'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Fase Gugur
            </button>
            <button
              onClick={() => setSubView('history')}
              className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                subView === 'history'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              Riwayat Juara
            </button>
          </div>
        )}
      </div>

      {activeTab === 'COEFFICIENTS' ? (
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider">
                Peringkat Koefisien Asosiasi UEFA (5 Tahun)
              </h3>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Menentukan jatah slot UCL, UEL, dan UECL tiap negara. 2 negara terbaik musim lalu meraih +1 slot UCL (EPS).
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                  <th className="py-2 pl-3 pr-1 text-left w-16">#</th>
                  <th className="py-2 px-1.5 text-left">Negara</th>
                  <th className="py-2 px-1.5 text-right hidden sm:table-cell">Musim Lalu</th>
                  <th className="py-2 px-1.5 text-right">Musim Ini</th>
                  <th className="py-2 px-1.5 text-right">5-Thn</th>
                  <th className="py-2 px-1.5 text-right">Δ 5-Thn</th>
                  <th className="py-2 px-1.5 text-right">UCL</th>
                  <th className="py-2 px-1.5 text-right">UEL</th>
                  <th className="py-2 px-1.5 text-right">UECL</th>
                  <th className="py-2 pl-1.5 pr-3 text-right">Bonus</th>
                </tr>
              </thead>
              <tbody>
                {coeffRankings.map((r) => {
                  const isUserCountry = r.countryCode === userCountryCode;
                  const uclTotal = r.slots.uclDirect + r.slots.uclQualifying;
                  const uelTotal = r.slots.uelDirect + r.slots.uelQualifying;
                  return (
                    <tr
                      key={r.countryCode}
                      className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 ${
                        isUserCountry ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                      }`}
                    >
                      <td className="py-2 pl-3 pr-1 font-mono tabular-nums whitespace-nowrap">
                        <span className="text-zinc-500">{r.rank}</span>
                        {r.rankDelta > 0 ? (
                          <span className="ml-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            ▲{r.rankDelta}
                          </span>
                        ) : r.rankDelta < 0 ? (
                          <span className="ml-1.5 text-[10px] font-bold text-red-500">
                            ▼{Math.abs(r.rankDelta)}
                          </span>
                        ) : (
                          <span className="ml-1.5 text-[10px] text-zinc-400">–</span>
                        )}
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="flex items-center gap-2">
                          <CountryFlag code={r.fifaCode} size="xs" />
                          <span>{r.countryName}</span>
                        </div>
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-zinc-500 hidden sm:table-cell">
                        {r.lastSeasonPoints.toFixed(2)}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                        {r.currentSeasonLivePoints > 0
                          ? `+${r.currentSeasonLivePoints.toFixed(2)}`
                          : '0.00'}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono font-bold tabular-nums">
                        {r.fiveYearTotal.toFixed(2)}
                      </td>
                      <td
                        className={`py-2 px-1.5 text-right font-mono font-bold tabular-nums ${
                          r.pointsDelta > 0.005
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : r.pointsDelta < -0.005
                            ? 'text-red-500'
                            : 'text-zinc-400'
                        }`}
                      >
                        {r.pointsDelta > 0.005
                          ? `+${r.pointsDelta.toFixed(2)}`
                          : r.pointsDelta < -0.005
                          ? r.pointsDelta.toFixed(2)
                          : '0.00'}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {uclTotal}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                        {uelTotal}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-violet-600 dark:text-violet-400">
                        {r.slots.ueclQualifying}
                      </td>
                      <td className="py-2 pl-1.5 pr-3 text-right font-mono text-[10px]">
                        {r.epsBonus ? (
                          <span className="px-1.5 py-0.5 bg-emerald-600 text-white font-bold">
                            +1 UCL EPS
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : !activeTournament ? (
        <div className="space-y-4">
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            <strong>Mode Ringkas UEFA:</strong> Karena kamu sedang melatih di Asia (AFC), kompetisi UEFA (UCL / UEL / UECL) tidak disimulasikan tiap pekan agar performa game tetap cepat. Riwayat juara per kompetisi tetap diperbarui otomatis setiap akhir musim.
          </div>
          {renderChampionsHistoryCard(
            activeTab,
            activeTab === 'UCL'
              ? 'UEFA Champions League'
              : activeTab === 'UEL'
              ? 'UEFA Europa League'
              : activeTab === 'UECL'
              ? 'UEFA Conference League'
              : 'UEFA Super Cup'
          )}
        </div>
      ) : activeTournament.id === 'UEFA_SUPER_CUP' ? (
        <div className="space-y-4">
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm">{activeTournament.name} ({season})</h3>
              <p className="text-xs text-zinc-500">
                Juara UEFA Champions League vs Juara UEFA Europa League • Hadiah Juara:{' '}
                {formatMoney(activeTournament.prizeChampionEur, currency)}
              </p>
            </div>
          </div>
          {activeTournament.matches.map((m) => {
            const h = clubMap.get(m.homeClubId);
            const a = clubMap.get(m.awayClubId);
            if (!h || !a) return null;
            return (
              <div
                key={m.id}
                className="border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between gap-3 text-xs"
              >
                <button
                  onClick={() => onInspectClub(h.id)}
                  className="flex items-center gap-2 flex-1 justify-end font-bold cursor-pointer hover:underline"
                >
                  <span>{h.name}</span>
                  <ClubBadge club={h} size="sm" />
                </button>
                <div className="text-center font-mono font-black px-3">
                  {m.played ? (
                    <span>
                      {m.homeGoals} – {m.awayGoals}
                      {m.penalties ? ` (${m.penalties.home}-${m.penalties.away}p)` : ''}
                    </span>
                  ) : subView === 'history' ? (
            renderChampionsHistoryCard(activeTournament.id, activeTournament.name)
          ) : (
                    <span className="text-zinc-400">vs</span>
                  )}
                  <div className="text-[10px] font-normal text-zinc-500 mt-0.5">
                    {formatShortDateId(getUefaMatchDate(season, m.matchdayTrigger, 'UCL'))}
                  </div>
                </div>
                <button
                  onClick={() => onInspectClub(a.id)}
                  className="flex items-center gap-2 flex-1 font-bold cursor-pointer hover:underline"
                >
                  <ClubBadge club={a} size="sm" />
                  <span>{a.name}</span>
                </button>
              </div>
            );
          })}
        </section>
        {renderChampionsHistoryCard('UEFA_SUPER_CUP', 'UEFA Super Cup')}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tournament Header Banner */}
          <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-sm flex items-center gap-2">
                <Trophy className="w-4 h-4 text-sky-600" />
                <span>
                  {activeTournament.name} ({activeTournament.shortName}) • {season}
                </span>
              </div>
              <div className="text-zinc-500 mt-0.5">
                36 Tim Swiss League Phase ({activeTournament.id === 'UECL' ? '6' : '8'} laga/tim) →
                Top 8 ke R16 • #9–24 Play-off 2 Leg • Hadiah Juara:{' '}
                {formatMoney(activeTournament.prizeChampionEur, currency)}
              </div>
            </div>
            {activeTournament.championId && (
              <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 font-mono text-xs font-bold">
                Juara: {clubMap.get(activeTournament.championId)?.name ?? '—'}
              </div>
            )}
          </div>

          {subView === 'table' ? (
            <div className="space-y-3">
              <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
                <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider">
                    Klasemen League Phase — {activeTournament.shortName}
                  </h3>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-mono font-bold">
                    <span className="px-1.5 py-0.5 border bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                      R16 #1–8
                    </span>
                    <span className="px-1.5 py-0.5 border bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800">
                      Play-off #9–24
                    </span>
                    <span className="px-1.5 py-0.5 border bg-red-50 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800">
                      Gugur #25–36
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  {leaguePhaseRows.length === 0 ? (
                    <div className="p-6 text-center space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Fase Kualifikasi Juli–Agustus Sedang Berlangsung ({activeTournament.qualifyingPhase ?? 'Q1'})
                      </div>
                      <p className="text-xs text-zinc-500 max-w-md mx-auto">
                        Undian Fase Liga 36 tim akan digelar otomatis pada awal September setelah babak Play-off Kualifikasi selesai. Cek tab <span className="font-bold">Kualifikasi (Q1–PO)</span> untuk memantau jadwal dan hasil laga kualifikasi!
                      </p>
                      <button
                        onClick={() => setSubView('qualifying')}
                        className="mt-1 px-3 py-1.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                      >
                        Lihat Ronde Kualifikasi
                      </button>
                    </div>
                  ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                        <th className="py-2 pl-3 pr-1 text-left w-8">#</th>
                        <th className="py-2 px-1.5 text-left">Klub</th>
                        <th className="py-2 px-1.5 text-right">M</th>
                        <th className="py-2 px-1.5 text-right">Mn</th>
                        <th className="py-2 px-1.5 text-right">S</th>
                        <th className="py-2 px-1.5 text-right">K</th>
                        <th className="py-2 px-1.5 text-right hidden sm:table-cell">GM</th>
                        <th className="py-2 px-1.5 text-right hidden sm:table-cell">GK</th>
                        <th className="py-2 px-1.5 text-right">SG</th>
                        <th className="py-2 pl-1.5 pr-3 text-right">Poin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaguePhaseRows.map((row, idx) => {
                        const club = clubMap.get(row.clubId);
                        if (!club) return null;
                        const rank = idx + 1;
                        const isUser = club.id === userClubId;
                        const country = getCountryByLeagueId(club.leagueId);
                        const zoneCls =
                          rank <= 8
                            ? 'border-l-4 border-l-emerald-600'
                            : rank <= 24
                            ? 'border-l-4 border-l-sky-500'
                            : 'border-l-4 border-l-red-600';
                        return (
                          <tr
                            key={row.clubId}
                            onClick={() => onInspectClub(club.id)}
                            className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${zoneCls} ${
                              isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                            }`}
                          >
                            <td className="py-2 pl-2.5 pr-1 font-mono tabular-nums text-zinc-500">
                              {rank}
                            </td>
                            <td className="py-2 px-1.5">
                              <div className="flex items-center gap-2">
                                <ClubBadge club={club} size="xs" />
                                <span className="truncate hover:underline">{club.name}</span>
                                <span className="text-[10px] font-mono text-zinc-400">
                                  {country.fifaCode}
                                </span>
                                {activeTournament.qualifiedViaQualifyingIds?.includes(club.id) && (
                                  <span
                                    title="Lolos melalui Ronde Kualifikasi (Q1–Play-off)"
                                    className="px-1 py-0.5 text-[9px] font-mono font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                                  >
                                    Q
                                  </span>
                                )}
                                {activeTournament.droppedFromHigherIds?.includes(club.id) && (
                                  <span
                                    title={`Turun dari ${activeTournament.id === 'UEL' ? 'Kualifikasi UCL' : 'Kualifikasi UEL'}`}
                                    className="px-1 py-0.5 text-[9px] font-mono font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  >
                                    ↓{activeTournament.id === 'UEL' ? 'UCL' : 'UEL'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums">{row.played}</td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums">{row.won}</td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums">{row.drawn}</td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums">{row.lost}</td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums hidden sm:table-cell">
                              {row.goalsFor}
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums hidden sm:table-cell">
                              {row.goalsAgainst}
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                              {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                            </td>
                            <td className="py-2 pl-1.5 pr-3 text-right font-mono font-black tabular-nums">
                              {row.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  )}
                </div>
              </div>
              <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 px-4 py-2.5 flex flex-wrap gap-4 text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-emerald-600 inline-block" />
                  Lolos Langsung Babak 16 Besar (#1–8)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-sky-500 inline-block" />
                  Knockout Play-off 2 Leg (#9–24)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-red-600 inline-block" />
                  Tersingkir (#25–36)
                </span>
              </div>
            </div>
          ) : subView === 'qualifying' ? (
            (() => {
              const qualMatches = activeTournament.matches.filter(
                (m) =>
                  m.stage === 'Q1' ||
                  m.stage === 'Q2' ||
                  m.stage === 'Q3' ||
                  m.stage === 'PLAYOFF'
              );
              const qualClubIds = activeTournament.qualifiedViaQualifyingIds ?? [];
              const droppedClubIds = activeTournament.droppedFromHigherIds ?? [];
              const directCount =
                activeTournament.directClubIds?.length ??
                Math.max(0, activeTournament.leaguePhaseClubIds.length - qualClubIds.length - droppedClubIds.length);

              const getDropBadge = (
                compId: UefaCompetitionId,
                stage: UefaStage,
                dropTo?: string
              ) => {
                const resolved =
                  dropTo ??
                  (compId === 'UCL'
                    ? stage === 'PLAYOFF'
                      ? 'UEL_LP'
                      : 'UEL_QUAL'
                    : compId === 'UEL'
                    ? 'UECL_QUAL'
                    : 'ELIMINATED');
                if (resolved === 'UEL_LP') {
                  return {
                    label: '↓ UEL League Phase',
                    cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
                  };
                }
                if (resolved === 'UEL_QUAL') {
                  return {
                    label: '↓ Kualifikasi UEL',
                    cls: 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
                  };
                }
                if (resolved === 'UECL_QUAL') {
                  return {
                    label: '↓ Kualifikasi UECL',
                    cls: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
                  };
                }
                return {
                  label: 'Tersingkir',
                  cls: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
                };
              };

              const sections = QUALIFYING_STAGE_ORDER.map((st) => {
                const stageMatches = qualMatches.filter((m) => m.stage === st.stage);
                // Group 2-leg matches by tieId
                const tiesMap = new Map<
                  string,
                  { leg1?: (typeof stageMatches)[number]; leg2?: (typeof stageMatches)[number] }
                >();
                for (const m of stageMatches) {
                  const key = m.tieId ?? m.id;
                  const entry = tiesMap.get(key) ?? {};
                  if (m.leg === 2) entry.leg2 = m;
                  else entry.leg1 = m;
                  tiesMap.set(key, entry);
                }
                return {
                  ...st,
                  ties: Array.from(tiesMap.entries()).map(([tieId, pair]) => ({
                    tieId,
                    ...pair,
                  })),
                };
              }).filter((sec) => sec.ties.length > 0);

              const visibleSections =
                selectedQualStage === 'ALL'
                  ? sections
                  : sections.filter((s) => s.stage === selectedQualStage);

              return (
                <div className="space-y-4">
                  {/* Qualification Pathway Summary */}
                  <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                        Jalur Lolos ke League Phase {activeTournament.shortName} (36 Tim)
                      </h3>
                      <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold">
                          Otomatis: {directCount}
                        </span>
                        <span className="px-2 py-0.5 bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-bold">
                          Via Kualifikasi: {qualClubIds.length}
                        </span>
                        {droppedClubIds.length > 0 && (
                          <span className="px-2 py-0.5 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold">
                            Turun dari {activeTournament.id === 'UEL' ? 'UCL' : 'UEL'}:{' '}
                            {droppedClubIds.length}
                          </span>
                        )}
                      </div>
                    </div>

                    {qualClubIds.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono uppercase font-bold text-sky-600 dark:text-sky-400">
                          Klub Lolos Melalui Jalur Kualifikasi ({qualClubIds.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {qualClubIds.map((cid) => {
                            const c = clubMap.get(cid);
                            if (!c) return null;
                            const ct = getCountryByLeagueId(c.leagueId);
                            return (
                              <button
                                key={cid}
                                onClick={() => onInspectClub(c.id)}
                                className="px-2 py-1 border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
                              >
                                <ClubBadge club={c} size="xs" />
                                <span>{c.name}</span>
                                <span className="text-[10px] font-mono text-zinc-400">
                                  {ct.fifaCode}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {droppedClubIds.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <div className="text-[10px] font-mono uppercase font-bold text-amber-600 dark:text-amber-400">
                          Klub Turun dari Kualifikasi {activeTournament.id === 'UEL' ? 'UCL' : 'UEL'} ({droppedClubIds.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {droppedClubIds.map((cid) => {
                            const c = clubMap.get(cid);
                            if (!c) return null;
                            const ct = getCountryByLeagueId(c.leagueId);
                            return (
                              <button
                                key={cid}
                                onClick={() => onInspectClub(c.id)}
                                className="px-2 py-1 border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 hover:bg-amber-100/70 inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
                              >
                                <ClubBadge club={c} size="xs" />
                                <span>{c.name}</span>
                                <span className="text-[10px] font-mono text-zinc-400">
                                  {ct.fifaCode}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Stage Filter Pills */}
                    {sections.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <button
                          onClick={() => setSelectedQualStage('ALL')}
                          className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                            selectedQualStage === 'ALL'
                              ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                              : 'border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          Semua Ronde ({qualMatches.length / 2} Tie)
                        </button>
                        {sections.map((s) => (
                          <button
                            key={s.stage}
                            onClick={() => setSelectedQualStage(s.stage)}
                            className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                              selectedQualStage === s.stage
                                ? 'bg-sky-700 text-white border-sky-700'
                                : 'border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            {s.short} ({s.ties.length})
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  {visibleSections.length === 0 ? (
                    <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
                      Tidak ada pertandingan kualifikasi tercatat untuk kompetisi ini pada musim {season}.
                    </div>
                  ) : (
                    visibleSections.map((sec) => (
                      <section
                        key={sec.stage}
                        className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
                      >
                        <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-mono font-bold uppercase text-zinc-500">
                          <span>{sec.label}</span>
                          <span>{sec.ties.length} Pertemuan</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
                          {sec.ties.map(({ tieId, leg1, leg2 }) => {
                            const ref = leg1 ?? leg2;
                            if (!ref) return null;
                            const homeId = leg1 ? leg1.homeClubId : ref.homeClubId;
                            const awayId = leg1 ? leg1.awayClubId : ref.awayClubId;
                            const h = clubMap.get(homeId);
                            const a = clubMap.get(awayId);
                            if (!h || !a) return null;
                            const aggHome = (leg1?.homeGoals ?? 0) + (leg2?.awayGoals ?? 0);
                            const aggAway = (leg1?.awayGoals ?? 0) + (leg2?.homeGoals ?? 0);
                            const winnerId = leg2?.winnerId ?? leg1?.winnerId;
                            const loserId =
                              winnerId === homeId
                                ? awayId
                                : winnerId === awayId
                                ? homeId
                                : undefined;
                            const dropInfo = getDropBadge(
                              activeTournament.id,
                              sec.stage,
                              leg2?.loserDropTo ?? leg1?.loserDropTo
                            );
                            const isUser = h.id === userClubId || a.id === userClubId;

                            return (
                              <div
                                key={tieId}
                                className={`px-3 py-2.5 bg-white dark:bg-[#13161B] space-y-1.5 text-xs ${
                                  isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    onClick={() => onInspectClub(h.id)}
                                    className={`flex items-center gap-1.5 min-w-0 flex-1 justify-end cursor-pointer hover:underline ${
                                      winnerId === h.id
                                        ? 'font-black text-emerald-700 dark:text-emerald-400'
                                        : 'text-zinc-500'
                                    }`}
                                  >
                                    <span className="truncate">{h.name}</span>
                                    <ClubBadge club={h} size="xs" />
                                  </button>
                                  <div className="font-mono font-black px-2 text-center shrink-0 tabular-nums">
                                    {aggHome}–{aggAway}
                                    {leg2?.penalties && (
                                      <span className="text-[10px] font-normal text-zinc-500 ml-1">
                                        ({leg2.penalties.away}-{leg2.penalties.home}p)
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    onClick={() => onInspectClub(a.id)}
                                    className={`flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                                      winnerId === a.id
                                        ? 'font-black text-emerald-700 dark:text-emerald-400'
                                        : 'text-zinc-500'
                                    }`}
                                  >
                                    <ClubBadge club={a} size="xs" />
                                    <span className="truncate">{a.name}</span>
                                  </button>
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
                                  <span>
                                    L1: {leg1?.homeGoals ?? 0}–{leg1?.awayGoals ?? 0} • L2:{' '}
                                    {leg2?.homeGoals ?? 0}–{leg2?.awayGoals ?? 0}
                                  </span>
                                  {loserId && (
                                    <span className={`px-1.5 py-0.5 font-bold ${dropInfo.cls}`}>
                                      {clubMap.get(loserId)?.name}: {dropInfo.label}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))
                  )}
                </div>
              );
            })()
          ) : subView === 'fixtures' ? (
            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
              <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedLpMd((m) => Math.max(1, m - 1))}
                  disabled={safeLpIdx <= 1}
                  className="px-3 py-1 text-xs font-mono font-bold border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                >
                  ← Prev
                </button>
                <div className="text-xs font-mono font-bold uppercase text-center">
                  <div>
                    League Phase MD {safeLpIdx} / {lpMatchdayTriggers.length || 1}
                  </div>
                  {activeTriggerMd !== undefined && (
                    <div className="text-[10px] font-normal text-zinc-500">
                      Pekan {activeTriggerMd} •{' '}
                      {formatShortDateId(
                        getUefaMatchDate(
                          season,
                          activeTriggerMd,
                          activeTournament.id
                        )
                      )}
                    </div>
                  )}
                </div>
                <button
                  onClick={() =>
                    setSelectedLpMd((m) => Math.min(lpMatchdayTriggers.length || 1, m + 1))
                  }
                  disabled={safeLpIdx >= lpMatchdayTriggers.length}
                  className="px-3 py-1 text-xs font-mono font-bold border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                >
                  Next →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
                {lpRoundMatches.map((m) => {
                  const h = clubMap.get(m.homeClubId);
                  const a = clubMap.get(m.awayClubId);
                  if (!h || !a) return null;
                  const isUser = h.id === userClubId || a.id === userClubId;
                  return (
                    <div
                      key={m.id}
                      className={`px-3 py-2.5 bg-white dark:bg-[#13161B] flex items-center justify-between gap-2 text-xs ${
                        isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                      }`}
                    >
                      <button
                        onClick={() => onInspectClub(h.id)}
                        className="flex items-center gap-1.5 min-w-0 flex-1 justify-end cursor-pointer hover:underline"
                      >
                        <span className="truncate">{h.name}</span>
                        <ClubBadge club={h} size="xs" />
                      </button>
                      <div className="font-mono font-black px-2 text-center shrink-0 tabular-nums">
                        {m.played ? `${m.homeGoals}–${m.awayGoals}` : <span className="text-zinc-400">vs</span>}
                      </div>
                      <button
                        onClick={() => onInspectClub(a.id)}
                        className="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline"
                      >
                        <ClubBadge club={a} size="xs" />
                        <span className="truncate">{a.name}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : subView === 'history' ? (
            renderChampionsHistoryCard(activeTournament.id, activeTournament.name)
          ) : (
            <div className="space-y-4">
              {(() => {
                const koSections = KNOCKOUT_STAGE_ORDER.map((st) => ({
                  ...st,
                  matches: activeTournament.matches.filter((m) => m.stage === st.stage),
                })).filter((s) => s.matches.length > 0);

                if (koSections.length === 0) {
                  return (
                    <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
                      Fase gugur akan otomatis dimulai setelah seluruh laga League Phase selesai.
                    </div>
                  );
                }

                return koSections.map((sec) => (
                  <section
                    key={sec.stage}
                    className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
                  >
                    <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-mono font-bold uppercase text-zinc-500">
                      <span>{sec.label}</span>
                      <span>
                        Pekan {sec.matches[0].matchdayTrigger} •{' '}
                        {formatShortDateId(
                          getUefaMatchDate(
                            season,
                            sec.matches[0].matchdayTrigger,
                            activeTournament.id as 'UCL' | 'UEL' | 'UECL'
                          )
                        )}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
                      {sec.matches.map((m) => {
                        const h = clubMap.get(m.homeClubId);
                        const a = clubMap.get(m.awayClubId);
                        if (!h || !a) return null;
                        const isUser = h.id === userClubId || a.id === userClubId;
                        return (
                          <div
                            key={m.id}
                            className={`px-3 py-2.5 bg-white dark:bg-[#13161B] flex items-center justify-between gap-2 text-xs ${
                              isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                            }`}
                          >
                            <button
                              onClick={() => onInspectClub(h.id)}
                              className={`flex items-center gap-1.5 min-w-0 flex-1 justify-end cursor-pointer hover:underline ${
                                m.winnerId === h.id ? 'font-black text-emerald-700 dark:text-emerald-400' : ''
                              }`}
                            >
                              <span className="truncate">{h.name}</span>
                              <ClubBadge club={h} size="xs" />
                            </button>
                            <div className="font-mono font-black px-2 text-center shrink-0 tabular-nums">
                              {m.played ? (
                                <span>
                                  {m.homeGoals}–{m.awayGoals}
                                  {m.penalties ? ` (${m.penalties.home}-${m.penalties.away}p)` : ''}
                                </span>
                              ) : (
                                <span className="text-zinc-400">
                                  {m.leg ? `L${m.leg}` : 'vs'}
                                </span>
                              )}
                            </div>
                            <button
                              onClick={() => onInspectClub(a.id)}
                              className={`flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                                m.winnerId === a.id ? 'font-black text-emerald-700 dark:text-emerald-400' : ''
                              }`}
                            >
                              <ClubBadge club={a} size="xs" />
                              <span className="truncate">{a.name}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ));
              })()}

              {uefaChampionsHistory.filter((ch) => ch.competitionId === activeTournament.id).length > 0 && (
                <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                  <h4 className="text-xs font-mono font-bold uppercase text-zinc-500">
                    Riwayat Juara {activeTournament.shortName}
                  </h4>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    {uefaChampionsHistory
                      .filter((ch) => ch.competitionId === activeTournament.id)
                      .map((ch, idx) => (
                        <div key={`${ch.season}-${idx}`} className="py-1.5 flex justify-between">
                          <span className="font-mono text-zinc-500">{ch.season}</span>
                          <span className="font-bold">{ch.clubName}</span>
                        </div>
                      ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
