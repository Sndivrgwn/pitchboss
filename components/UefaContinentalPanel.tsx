'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Globe2,
  Trophy,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import {
  KnockoutBracketView,
  KnockoutTieCard,
  type KnockoutTieData,
} from '@/components/competitions/KnockoutTieCard';
import { computeUefaCoefficientRankings } from '@/lib/competition/uefaCoefficientEngine';
import {
  computeUefaLeaguePhaseStandings,
  type UefaCompetitionId,
  type UefaMatch,
  type UefaStage,
} from '@/lib/competition/uefaContinentalEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Club } from '@/lib/types/game';
import { formatMatchDateLabel, getUefaMatchDate } from '@/lib/utils/calendar';
import { formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';

type UefaPanelTab = UefaCompetitionId | 'COEFFICIENTS';

function groupUefaMatchesToTies(
  matches: UefaMatch[],
  clubMap: Map<string, Club>,
  userClubId: string | null,
  options?: {
    compId: UefaCompetitionId;
    stage: UefaStage;
    getDropBadge?: (
      compId: UefaCompetitionId,
      stage: UefaStage,
      dropTo?: string
    ) => { label: string; cls: string };
  }
): KnockoutTieData[] {
  const isTwoLeg = matches.some((m) => Boolean(m.tieId) && (m.leg === 1 || m.leg === 2));
  const ties: KnockoutTieData[] = [];

  if (isTwoLeg) {
    const byTie = new Map<string, { leg1?: UefaMatch; leg2?: UefaMatch }>();
    for (const m of matches) {
      const key = m.tieId ?? m.id;
      const entry = byTie.get(key) ?? {};
      if (m.leg === 2) entry.leg2 = m;
      else entry.leg1 = m;
      byTie.set(key, entry);
    }

    for (const [tieId, { leg1, leg2 }] of byTie.entries()) {
      const ref = leg1 ?? leg2;
      if (!ref) continue;
      const clubAId = leg1 ? leg1.homeClubId : ref.homeClubId;
      const clubBId = leg1 ? leg1.awayClubId : ref.awayClubId;
      const clubA = clubMap.get(clubAId);
      const clubB = clubMap.get(clubBId);
      if (!clubA || !clubB) continue;

      const l1Played = Boolean(leg1?.played);
      const l2Played = Boolean(leg2?.played);
      const leg1A = l1Played ? leg1?.homeGoals ?? 0 : undefined;
      const leg1B = l1Played ? leg1?.awayGoals ?? 0 : undefined;
      const leg2A = l2Played ? leg2?.awayGoals ?? 0 : undefined;
      const leg2B = l2Played ? leg2?.homeGoals ?? 0 : undefined;
      const winnerId = leg2?.winnerId ?? leg1?.winnerId;
      const loserId =
        winnerId === clubAId ? clubBId : winnerId === clubBId ? clubAId : undefined;
      const drop =
        loserId && options?.getDropBadge
          ? {
              ...options.getDropBadge(
                options.compId,
                options.stage,
                leg2?.loserDropTo ?? leg1?.loserDropTo
              ),
              loserName: clubMap.get(loserId)?.name,
            }
          : undefined;

      ties.push({
        id: tieId,
        clubA,
        clubB,
        isTwoLeg: true,
        leg1A,
        leg1B,
        leg1Played: l1Played,
        leg2A,
        leg2B,
        leg2Played: l2Played,
        aggA: (leg1A ?? 0) + (leg2A ?? 0),
        aggB: (leg1B ?? 0) + (leg2B ?? 0),
        penA: leg2?.penalties?.away,
        penB: leg2?.penalties?.home,
        winnerId,
        dropBadge: drop,
        isUserTie: clubA.id === userClubId || clubB.id === userClubId,
        showCountryFlags: true,
      });
    }
  } else {
    for (const m of matches) {
      const h = clubMap.get(m.homeClubId);
      const a = clubMap.get(m.awayClubId);
      if (!h || !a) continue;
      ties.push({
        id: m.id,
        clubA: h,
        clubB: a,
        isTwoLeg: false,
        leg1A: m.homeGoals,
        leg1B: m.awayGoals,
        leg1Played: m.played,
        penA: m.penalties?.home,
        penB: m.penalties?.away,
        winnerId: m.winnerId,
        isUserTie: h.id === userClubId || a.id === userClubId,
        showCountryFlags: true,
      });
    }
  }

  return ties;
}

export function UefaContinentalPanel({
  onInspectClub,
}: {
  onInspectClub: (clubId: string) => void;
}) {
  const {
    language,
    season,
    currency,
    userClubId,
    clubs,
    uefaTournaments,
    uefaCoefficients,
    uefaChampionsHistory,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      season: s.season,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      uefaTournaments: s.uefaTournaments,
      uefaCoefficients: s.uefaCoefficients,
      uefaChampionsHistory: s.uefaChampionsHistory,
    }))
  );

  const t = getT(language);
  const comp = t.competitions;
  const tr = t.transfers;

  const [activeTab, setActiveTab] = useState<UefaPanelTab>('UCL');
  const [subView, setSubView] = useState<
    'table' | 'qualifying' | 'fixtures' | 'knockout' | 'history'
  >('table');
  const [selectedLpMd, setSelectedLpMd] = useState<number>(1);
  const [selectedQualStage, setSelectedQualStage] = useState<UefaStage | null>(null);
  const [showQualifiedList, setShowQualifiedList] = useState(false);
  const [koDisplayMode, setKoDisplayMode] = useState<'bracket' | 'list'>('bracket');

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const coeffRankings = useMemo(
    () => computeUefaCoefficientRankings(uefaCoefficients, uefaTournaments, clubs),
    [uefaCoefficients, uefaTournaments, clubs]
  );

  const activeTournament = useMemo(
    () => uefaTournaments.find((tourn) => tourn.id === activeTab),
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

  const qualStageOrder: { stage: UefaStage; label: string; short: string }[] = [
    { stage: 'Q1', label: comp.stageQ1, short: 'Q1' },
    { stage: 'Q2', label: comp.stageQ2, short: 'Q2' },
    { stage: 'Q3', label: comp.stageQ3, short: 'Q3' },
    { stage: 'PLAYOFF', label: comp.stagePO, short: 'Play-off' },
  ];

  const koStageOrder: { stage: UefaStage; label: string }[] = [
    { stage: 'FINAL', label: comp.stageFinal },
    { stage: 'SF', label: comp.stageSF },
    { stage: 'QF', label: comp.stageQF },
    { stage: 'R16', label: comp.stageR16 },
    { stage: 'KO_PLAYOFF', label: comp.stageKoPo },
  ];

  const getDropBadge = (
    compId: UefaCompetitionId,
    stage: UefaStage,
    dropTo?: string
  ): { label: string; cls: string } => {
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
        label: comp.tieDropUelLp,
        cls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300',
      };
    }
    if (resolved === 'UEL_QUAL') {
      return {
        label: comp.tieDropUelQual,
        cls: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
      };
    }
    if (resolved === 'UECL_QUAL') {
      return {
        label: comp.tieDropUeclQual,
        cls: 'bg-violet-100 text-violet-900 dark:bg-violet-950/60 dark:text-violet-300',
      };
    }
    return {
      label: comp.tieEliminated,
      cls: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
    };
  };

  const renderChampionsHistoryCard = (compId: UefaCompetitionId, title: string) => {
    const records = uefaChampionsHistory.filter((ch) => ch.competitionId === compId);
    const titleCounts = new Map<string, { clubId: string; clubName: string; count: number }>();
    for (const r of records) {
      const key = r.clubName.toLowerCase();
      const prev = titleCounts.get(key);
      if (prev) prev.count += 1;
      else titleCounts.set(key, { clubId: r.clubId, clubName: r.clubName, count: 1 });
    }
    const topWinners = Array.from(titleCounts.values())
      .sort((a, b) => b.count - a.count || a.clubName.localeCompare(b.clubName))
      .slice(0, 6);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {comp.infoChampionsHistory} — {title}
            </h3>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
              {comp.uefaEditions.replace('{count}', String(records.length))}
            </span>
          </div>
          {records.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#475569] dark:text-zinc-400">
              {comp.infoNoChampions}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
              {records.map((ch, idx) => {
                const c = clubMap.get(ch.clubId);
                const ct = c ? getCountryByLeagueId(c.leagueId) : null;
                return (
                  <div
                    key={`${ch.season}-${ch.clubId}-${idx}`}
                    onClick={() => c && onInspectClub(c.id)}
                    className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
                      c ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/40' : ''
                    }`}
                  >
                    <span className="font-mono font-bold text-[#475569] dark:text-zinc-400">
                      {ch.season}
                    </span>
                    <div className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-white min-w-0">
                      <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      {c && <ClubBadge club={c} size="xs" />}
                      <span className="truncate">{ch.clubName}</span>
                      {ct && (
                        <span className="text-[10px] font-mono font-normal text-[#475569] dark:text-zinc-400">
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

        <section className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319]">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {comp.uefaTopWinners} ({title})
            </h3>
          </div>
          {topWinners.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#475569] dark:text-zinc-400">
              {comp.infoNoChampions}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
              {topWinners.map((w, idx) => {
                const c = clubMap.get(w.clubId);
                return (
                  <div
                    key={w.clubName}
                    onClick={() => c && onInspectClub(c.id)}
                    className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
                      c ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[#475569] dark:text-zinc-400 w-4">
                        {idx + 1}.
                      </span>
                      {c && <ClubBadge club={c} size="xs" />}
                      <span className="font-bold text-[#0F172A] dark:text-white truncate">
                        {w.clubName}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 font-mono font-black bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 tabular-nums">
                      {w.count}×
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
      {/* Tournament Switcher & Sub-View Bar */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 divide-y divide-[#E2E8F0] dark:divide-zinc-800">
        <div className="p-3 flex flex-wrap gap-1.5">
          {(['UCL', 'UEL', 'UECL', 'UEFA_SUPER_CUP'] as UefaCompetitionId[]).map((cid) => {
            const tourn = uefaTournaments.find((trItem) => trItem.id === cid);
            const hasUser = Boolean(
              userClubId &&
                (tourn?.leaguePhaseClubIds.includes(userClubId) ||
                  tourn?.qualifyingPoolClubIds?.includes(userClubId))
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
                type="button"
                onClick={() => {
                  setActiveTab(cid);
                  setSelectedLpMd(1);
                  setSelectedQualStage(null);
                }}
                className={`px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === cid
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-white dark:bg-[#181C22] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Globe2 className="w-3.5 h-3.5" />
                <span>{label}</span>
                {hasUser && (
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 uppercase font-bold ${
                      activeTab === cid
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    {comp.yourClubTag}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setActiveTab('COEFFICIENTS')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
              activeTab === 'COEFFICIENTS'
                ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                : 'bg-white dark:bg-[#181C22] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            {comp.uefaCoeffTab}
          </button>
        </div>

        {activeTab !== 'COEFFICIENTS' && activeTab !== 'UEFA_SUPER_CUP' && activeTournament && (
          <div className="px-3 py-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap gap-1.5">
            {(
              [
                { id: 'table', label: comp.uefaTableTab },
                { id: 'qualifying', label: comp.uefaQualTab },
                { id: 'fixtures', label: comp.uefaFixturesTab },
                { id: 'knockout', label: comp.uefaKnockoutTab },
                { id: 'history', label: comp.uefaHistoryTab },
              ] as const
            ).map((sv) => (
              <button
                key={sv.id}
                type="button"
                onClick={() => {
                  setSubView(sv.id);
                  if (sv.id === 'qualifying') setSelectedQualStage(null);
                }}
                className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  subView === sv.id
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {sv.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* COEFFICIENTS TAB */}
      {activeTab === 'COEFFICIENTS' ? (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319]">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
              {comp.uefaCoeffTitle}
            </h3>
            <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">{comp.uefaCoeffDesc}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                  <th className="py-2.5 pl-3 pr-1 text-left w-16">#</th>
                  <th className="py-2.5 px-1.5 text-left">{tr.nationLabel}</th>
                  <th className="py-2.5 px-1.5 text-right hidden sm:table-cell">
                    {language === 'en' ? 'Last' : 'Lalu'}
                  </th>
                  <th className="py-2.5 px-1.5 text-right">
                    {language === 'en' ? 'Live' : 'Kini'}
                  </th>
                  <th className="py-2.5 px-1.5 text-right">5-Yr</th>
                  <th className="py-2.5 px-1.5 text-right">Δ 5-Yr</th>
                  <th className="py-2.5 px-1.5 text-right">UCL</th>
                  <th className="py-2.5 px-1.5 text-right">UEL</th>
                  <th className="py-2.5 px-1.5 text-right">UECL</th>
                  <th className="py-2.5 pl-1.5 pr-3 text-right">Bonus</th>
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
                      className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 ${
                        isUserCountry ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold' : ''
                      }`}
                    >
                      <td className="py-2 pl-3 pr-1 font-mono tabular-nums whitespace-nowrap">
                        <span className="text-[#475569] dark:text-zinc-400">{r.rank}</span>
                        {r.rankDelta > 0 ? (
                          <span className="ml-1.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            ▲{r.rankDelta}
                          </span>
                        ) : r.rankDelta < 0 ? (
                          <span className="ml-1.5 text-[10px] font-bold text-red-600 dark:text-red-400">
                            ▼{Math.abs(r.rankDelta)}
                          </span>
                        ) : (
                          <span className="ml-1.5 text-[10px] text-[#64748B]">–</span>
                        )}
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="flex items-center gap-2 text-[#0F172A] dark:text-zinc-100">
                          <CountryFlag code={r.fifaCode} size="xs" />
                          <span>{getCountryName(r.fifaCode, language)}</span>
                        </div>
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-400 hidden sm:table-cell">
                        {r.lastSeasonPoints.toFixed(2)}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                        {r.currentSeasonLivePoints > 0
                          ? `+${r.currentSeasonLivePoints.toFixed(2)}`
                          : '0.00'}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                        {r.fiveYearTotal.toFixed(2)}
                      </td>
                      <td
                        className={`py-2 px-1.5 text-right font-mono font-bold tabular-nums ${
                          r.pointsDelta > 0.005
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : r.pointsDelta < -0.005
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {r.pointsDelta > 0.005
                          ? `+${r.pointsDelta.toFixed(2)}`
                          : r.pointsDelta < -0.005
                          ? r.pointsDelta.toFixed(2)
                          : '0.00'}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                        {uclTotal}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400 font-semibold">
                        {uelTotal}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums text-violet-700 dark:text-violet-400 font-semibold">
                        {r.slots.ueclQualifying}
                      </td>
                      <td className="py-2 pl-1.5 pr-3 text-right font-mono text-[10px]">
                        {r.epsBonus ? (
                          <span className="px-1.5 py-0.5 bg-[#059669] text-white font-bold">
                            +1 UCL EPS
                          </span>
                        ) : (
                          <span className="text-[#64748B]">—</span>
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
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-950 dark:text-amber-200">
            <strong>{comp.uefaCompactMode}</strong> {comp.uefaCompactDesc}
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
        /* UEFA Super Cup (Fixed stray subView bug!) */
        <div className="space-y-4">
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-5 space-y-4">
            <div>
              <h3 className="font-black text-sm text-[#0F172A] dark:text-white">
                {activeTournament.name} ({season})
              </h3>
              <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                UCL vs UEL • {comp.afcChampion}:{' '}
                {formatMoney(activeTournament.prizeChampionEur, currency)}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3">
              {groupUefaMatchesToTies(activeTournament.matches, clubMap, userClubId).map((tie) => (
                <KnockoutTieCard
                  key={tie.id}
                  tie={{
                    ...tie,
                    metaLabel: activeTournament.matches[0]
                      ? formatMatchDateLabel(
                          getUefaMatchDate(season, activeTournament.matches[0].matchdayTrigger, 'UCL'),
                          language
                        )
                      : undefined,
                  }}
                  language={language}
                  onInspectClub={onInspectClub}
                />
              ))}
            </div>
          </section>
          {renderChampionsHistoryCard('UEFA_SUPER_CUP', 'UEFA Super Cup')}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tournament Header Banner */}
          <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-black text-sm text-[#0F172A] dark:text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>
                  {activeTournament.name} ({activeTournament.shortName}) • {season}
                </span>
              </div>
              <div className="text-[#475569] dark:text-zinc-400 mt-0.5">
                36 {comp.teamsUnit} ({activeTournament.id === 'UECL' ? '6' : '8'}{' '}
                {comp.matchesUnit.toLowerCase()}) → Top 8 R16 • #9–24 Play-off •{' '}
                {comp.afcChampion}:{' '}
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {formatMoney(activeTournament.prizeChampionEur, currency)}
                </strong>
              </div>
            </div>
            {activeTournament.championId && (
              <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 font-mono text-xs font-bold text-amber-950 dark:text-amber-200">
                {comp.afcChampion}: {clubMap.get(activeTournament.championId)?.name ?? '—'}
              </div>
            )}
          </div>

          {/* SUBVIEW 1: LEAGUE PHASE STANDINGS */}
          {subView === 'table' ? (
            <div className="space-y-3">
              <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
                    {comp.standings} — {activeTournament.shortName}
                  </h3>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-mono font-bold">
                    <span className="px-1.5 py-0.5 border bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                      R16 #1–8
                    </span>
                    <span className="px-1.5 py-0.5 border bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800">
                      Play-off #9–24
                    </span>
                    <span className="px-1.5 py-0.5 border bg-red-50 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800">
                      {comp.tieEliminated} #25–36
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  {leaguePhaseRows.length === 0 ? (
                    <div className="p-8 text-center space-y-2.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                        {comp.uefaQualInProgress.replace(
                          '{phase}',
                          activeTournament.qualifyingPhase ?? 'Q1'
                        )}
                      </div>
                      <p className="text-xs text-[#475569] dark:text-zinc-400 max-w-md mx-auto">
                        {comp.uefaQualInProgressDesc}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSubView('qualifying')}
                        className="mt-1 px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:text-[#0F172A] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        {comp.uefaViewQualBtn}
                      </button>
                    </div>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                          <th className="py-2 pl-3 pr-1 text-left w-8">{comp.pos}</th>
                          <th className="py-2 px-1.5 text-left">{comp.club}</th>
                          <th className="py-2 px-1.5 text-right">{comp.played}</th>
                          <th className="py-2 px-1.5 text-right">{comp.won}</th>
                          <th className="py-2 px-1.5 text-right">{comp.drawn}</th>
                          <th className="py-2 px-1.5 text-right">{comp.lost}</th>
                          <th className="py-2 px-1.5 text-right hidden sm:table-cell">{comp.gf}</th>
                          <th className="py-2 px-1.5 text-right hidden sm:table-cell">{comp.ga}</th>
                          <th className="py-2 px-1.5 text-right">{comp.gd}</th>
                          <th className="py-2 pl-1.5 pr-3 text-right">{comp.pts}</th>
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
                              className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/50 ${zoneCls} ${
                                isUser ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold' : ''
                              }`}
                            >
                              <td className="py-2 pl-2.5 pr-1 font-mono tabular-nums text-[#475569] dark:text-zinc-400">
                                {rank}
                              </td>
                              <td className="py-2 px-1.5">
                                <div className="flex items-center gap-2">
                                  <CountryFlag code={country.fifaCode} size="xs" />
                                  <ClubBadge club={club} size="xs" />
                                  <span className="truncate text-[#0F172A] dark:text-zinc-100 hover:underline">
                                    {club.name}
                                  </span>
                                  {activeTournament.qualifiedViaQualifyingIds?.includes(club.id) && (
                                    <span className="px-1 py-0.5 text-[9px] font-mono font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                                      Q
                                    </span>
                                  )}
                                  {activeTournament.droppedFromHigherIds?.includes(club.id) && (
                                    <span className="px-1 py-0.5 text-[9px] font-mono font-bold bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                                      ↓{activeTournament.id === 'UEL' ? 'UCL' : 'UEL'}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                                {row.played}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                                {row.won}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                                {row.drawn}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                                {row.lost}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums hidden sm:table-cell">
                                {row.goalsFor}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums hidden sm:table-cell">
                                {row.goalsAgainst}
                              </td>
                              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                                {row.goalDifference > 0
                                  ? `+${row.goalDifference}`
                                  : row.goalDifference}
                              </td>
                              <td className="py-2 pl-1.5 pr-3 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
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
            </div>
          ) : subView === 'qualifying' ? (
            /* SUBVIEW 2: CLEAN ROUND-BY-ROUND QUALIFYING STEPPER (No overwhelming ALL dump, No fake 0-0!) */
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
                Math.max(
                  0,
                  activeTournament.leaguePhaseClubIds.length -
                    qualClubIds.length -
                    droppedClubIds.length
                );

              const sections = qualStageOrder
                .map((st) => {
                  const stageMatches = qualMatches.filter((m) => m.stage === st.stage);
                  const ties = groupUefaMatchesToTies(stageMatches, clubMap, userClubId, {
                    compId: activeTournament.id,
                    stage: st.stage,
                    getDropBadge,
                  });
                  return { ...st, ties };
                })
                .filter((sec) => sec.ties.length > 0);

              // Default automatically to the latest active qualifying round (NOT dumping all 4 rounds at once!)
              const defaultStage =
                sections.length > 0 ? sections[sections.length - 1].stage : null;
              const currentStage =
                selectedQualStage && sections.some((s) => s.stage === selectedQualStage)
                  ? selectedQualStage
                  : defaultStage;
              const activeSection = sections.find((s) => s.stage === currentStage);

              return (
                <div className="space-y-4">
                  {/* Compact Qualification Pathway Summary + Collapsible Club List */}
                  <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
                        {comp.uefaPathwayTitle.replace('{comp}', activeTournament.shortName)}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold">
                          {comp.uefaAutoLabel}: {directCount}
                        </span>
                        <span className="px-2 py-0.5 bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-bold">
                          {comp.uefaViaQualLabel}: {qualClubIds.length}
                        </span>
                        {droppedClubIds.length > 0 && (
                          <span className="px-2 py-0.5 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold">
                            {comp.uefaDroppedFrom.replace(
                              '{comp}',
                              activeTournament.id === 'UEL' ? 'UCL' : 'UEL'
                            )}
                            : {droppedClubIds.length}
                          </span>
                        )}
                        {(qualClubIds.length > 0 || droppedClubIds.length > 0) && (
                          <button
                            type="button"
                            onClick={() => setShowQualifiedList((v) => !v)}
                            className="px-2 py-0.5 border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 font-bold cursor-pointer"
                          >
                            <span>
                              {showQualifiedList
                                ? comp.uefaHideQualifiedClubs
                                : comp.uefaShowQualifiedClubs}
                            </span>
                            {showQualifiedList ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {showQualifiedList && (qualClubIds.length > 0 || droppedClubIds.length > 0) && (
                      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                        {qualClubIds.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {qualClubIds.map((cid) => {
                              const c = clubMap.get(cid);
                              if (!c) return null;
                              const ct = getCountryByLeagueId(c.leagueId);
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => onInspectClub(c.id)}
                                  className="px-2 py-1 border border-[#E2E8F0] dark:border-zinc-700 bg-[#F8FAFC] dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F172A] dark:text-zinc-100 cursor-pointer"
                                >
                                  <CountryFlag code={ct.fifaCode} size="xs" />
                                  <ClubBadge club={c} size="xs" />
                                  <span>{c.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {droppedClubIds.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {droppedClubIds.map((cid) => {
                              const c = clubMap.get(cid);
                              if (!c) return null;
                              const ct = getCountryByLeagueId(c.leagueId);
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => onInspectClub(c.id)}
                                  className="px-2 py-1 border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 hover:bg-amber-100/70 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F172A] dark:text-zinc-100 cursor-pointer"
                                >
                                  <CountryFlag code={ct.fifaCode} size="xs" />
                                  <ClubBadge club={c} size="xs" />
                                  <span>{c.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Clean Qualifying Round Stepper (1 Round Focused at a Time!) */}
                    {sections.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                        {sections.map((sec, idx) => {
                          const isSelected = sec.stage === currentStage;
                          return (
                            <button
                              key={sec.stage}
                              type="button"
                              onClick={() => setSelectedQualStage(sec.stage)}
                              className={`px-3 py-2 text-left border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-sky-700 dark:border-sky-600'
                                  : 'bg-[#F8FAFC] dark:bg-[#0F1319] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <div className="text-[10px] font-mono uppercase opacity-75">
                                {idx + 1}. {sec.short}
                              </div>
                              <div className="text-xs font-bold mt-0.5">
                                {sec.ties.length} {language === 'en' ? 'Ties' : 'Pertemuan'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {!activeSection ? (
                    <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-8 text-center text-xs text-[#475569] dark:text-zinc-400">
                      {comp.uefaNoQualMatches.replace('{season}', season)}
                    </div>
                  ) : (
                    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
                      <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
                        <span>{activeSection.label}</span>
                        <span className="text-[#475569] dark:text-zinc-400">
                          {activeSection.ties.length} {language === 'en' ? 'Ties' : 'Pertemuan'}
                        </span>
                      </div>
                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                        {activeSection.ties.map((tie) => (
                          <KnockoutTieCard
                            key={tie.id}
                            tie={tie}
                            language={language}
                            onInspectClub={onInspectClub}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              );
            })()
          ) : subView === 'fixtures' ? (
            /* SUBVIEW 3: LEAGUE PHASE FIXTURES */
            <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="p-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedLpMd((m) => Math.max(1, m - 1))}
                  disabled={safeLpIdx <= 1}
                  className="px-3 py-1.5 text-xs font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{tr.prev}</span>
                </button>
                <div className="text-xs font-mono font-bold uppercase text-center">
                  <div className="text-[#0F172A] dark:text-white">
                    League Phase {t.nav.matchdayShortPrefix}
                    {safeLpIdx} / {lpMatchdayTriggers.length || 1}
                  </div>
                  {activeTriggerMd !== undefined && (
                    <div className="text-[11px] font-normal text-[#475569] dark:text-zinc-400 normal-case">
                      {t.common.matchday} {activeTriggerMd} •{' '}
                      {formatMatchDateLabel(
                        getUefaMatchDate(season, activeTriggerMd, activeTournament.id),
                        language
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLpMd((m) => Math.min(lpMatchdayTriggers.length || 1, m + 1))
                  }
                  disabled={safeLpIdx >= lpMatchdayTriggers.length}
                  className="px-3 py-1.5 text-xs font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{tr.next}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                {lpRoundMatches.map((m) => {
                  const h = clubMap.get(m.homeClubId);
                  const a = clubMap.get(m.awayClubId);
                  if (!h || !a) return null;
                  const tie: KnockoutTieData = {
                    id: m.id,
                    clubA: h,
                    clubB: a,
                    isTwoLeg: false,
                    leg1A: m.homeGoals,
                    leg1B: m.awayGoals,
                    leg1Played: m.played,
                    winnerId: m.played
                      ? (m.homeGoals ?? 0) > (m.awayGoals ?? 0)
                        ? h.id
                        : (m.awayGoals ?? 0) > (m.homeGoals ?? 0)
                        ? a.id
                        : undefined
                      : undefined,
                    isUserTie: h.id === userClubId || a.id === userClubId,
                    showCountryFlags: true,
                  };
                  return (
                    <KnockoutTieCard
                      key={m.id}
                      tie={tie}
                      language={language}
                      onInspectClub={onInspectClub}
                      compact
                    />
                  );
                })}
              </div>
            </section>
          ) : subView === 'history' ? (
            /* SUBVIEW 4: CHAMPIONS HISTORY (Single home, no duplication in Knockout!) */
            renderChampionsHistoryCard(activeTournament.id, activeTournament.name)
          ) : (
            /* SUBVIEW 5: KNOCKOUT STAGE (Grouped 2-Leg Ties + Horizontal QF->SF->Final Bracket, NO duplicate Champions History!) */
            <div className="space-y-4">
              {(() => {
                const koSections = koStageOrder
                  .map((st) => {
                    const matches = activeTournament.matches.filter((m) => m.stage === st.stage);
                    const ties = groupUefaMatchesToTies(matches, clubMap, userClubId);
                    return { ...st, matches, ties };
                  })
                  .filter((s) => s.ties.length > 0);

                if (koSections.length === 0) {
                  return (
                    <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-8 text-center text-xs text-[#475569] dark:text-zinc-400">
                      {comp.uefaNoKoYet}
                    </div>
                  );
                }

                const qfSec = koSections.find((s) => s.stage === 'QF');
                const sfSec = koSections.find((s) => s.stage === 'SF');
                const finalSec = koSections.find((s) => s.stage === 'FINAL');
                const hasBracketStages = Boolean(qfSec || sfSec || finalSec);
                const earlySections = koSections.filter(
                  (s) => s.stage === 'R16' || s.stage === 'KO_PLAYOFF'
                );

                return (
                  <>
                    {hasBracketStages && (
                      <div className="flex justify-end">
                        <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B]">
                          <button
                            type="button"
                            onClick={() => setKoDisplayMode('bracket')}
                            className={`px-3 py-1.5 text-xs font-mono font-bold cursor-pointer ${
                              koDisplayMode === 'bracket'
                                ? 'bg-[#0F172A] text-white dark:bg-emerald-600'
                                : 'text-[#475569] dark:text-zinc-300'
                            }`}
                          >
                            {comp.uefaBracketView}
                          </button>
                          <button
                            type="button"
                            onClick={() => setKoDisplayMode('list')}
                            className={`px-3 py-1.5 text-xs font-mono font-bold border-l border-[#CBD5E1] dark:border-zinc-700 cursor-pointer ${
                              koDisplayMode === 'list'
                                ? 'bg-[#0F172A] text-white dark:bg-emerald-600'
                                : 'text-[#475569] dark:text-zinc-300'
                            }`}
                          >
                            {comp.uefaListView}
                          </button>
                        </div>
                      </div>
                    )}

                    {hasBracketStages && koDisplayMode === 'bracket' ? (
                      <>
                        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
                          <KnockoutBracketView
                            language={language}
                            onInspectClub={onInspectClub}
                            columns={[
                              ...(qfSec
                                ? [{ id: 'QF', title: comp.stageQF, ties: qfSec.ties }]
                                : []),
                              ...(sfSec
                                ? [{ id: 'SF', title: comp.stageSF, ties: sfSec.ties }]
                                : []),
                              ...(finalSec
                                ? [{ id: 'FINAL', title: comp.stageFinal, ties: finalSec.ties }]
                                : []),
                            ]}
                          />
                        </section>

                        {earlySections.map((sec) => (
                          <section
                            key={sec.stage}
                            className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800"
                          >
                            <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
                              <span>{sec.label}</span>
                              <span className="text-[#475569] dark:text-zinc-400">
                                {sec.ties.length} {language === 'en' ? 'Ties' : 'Pertemuan'}
                              </span>
                            </div>
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                              {sec.ties.map((tie) => (
                                <KnockoutTieCard
                                  key={tie.id}
                                  tie={tie}
                                  language={language}
                                  onInspectClub={onInspectClub}
                                />
                              ))}
                            </div>
                          </section>
                        ))}
                      </>
                    ) : (
                      koSections.map((sec) => (
                        <section
                          key={sec.stage}
                          className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800"
                        >
                          <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
                            <span>{sec.label}</span>
                            <span className="text-[#475569] dark:text-zinc-400">
                              {t.common.matchday} {sec.matches[0].matchdayTrigger} •{' '}
                              {formatMatchDateLabel(
                                getUefaMatchDate(
                                  season,
                                  sec.matches[0].matchdayTrigger,
                                  activeTournament.id as 'UCL' | 'UEL' | 'UECL'
                                ),
                                language
                              )}
                            </span>
                          </div>
                          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                            {sec.ties.map((tie) => (
                              <KnockoutTieCard
                                key={tie.id}
                                tie={tie}
                                language={language}
                                onInspectClub={onInspectClub}
                              />
                            ))}
                          </div>
                        </section>
                      ))
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
