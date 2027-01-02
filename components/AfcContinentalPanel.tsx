'use client';

import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import {
  KnockoutBracketView,
  KnockoutTieCard,
  type KnockoutTieData,
} from '@/components/competitions/KnockoutTieCard';
import {
  computeAfcCoefficientRankings,
  type CountryCoefficientRow,
} from '@/lib/competition/afcCoefficientEngine';
import {
  computeAfcGroupStandings,
  type AfcCompetitionId,
  type AfcMatch,
} from '@/lib/competition/afcContinentalEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Club } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';

interface AfcContinentalPanelProps {
  onInspectClub: (clubId: string) => void;
}

function groupAfcStageToTies(
  stageMatches: AfcMatch[],
  clubMap: Map<string, Club>,
  userClubId: string | null
): KnockoutTieData[] {
  const isTwoLeg = stageMatches.some((m) => Boolean(m.tieId));
  const ties: KnockoutTieData[] = [];

  if (isTwoLeg) {
    const tieIds = Array.from(new Set(stageMatches.map((m) => m.tieId!)));
    for (const tieId of tieIds) {
      const l1 = stageMatches.find((m) => m.tieId === tieId && m.leg === 1);
      const l2 = stageMatches.find((m) => m.tieId === tieId && m.leg === 2);
      if (!l1 || !l2) continue;
      // Club A = Leg 2 home (higher seed), Club B = Leg 1 home (lower seed)
      const clubA = clubMap.get(l2.homeClubId);
      const clubB = clubMap.get(l1.homeClubId);
      if (!clubA || !clubB) continue;

      const leg1A = l1.played ? l1.awayGoals ?? 0 : undefined;
      const leg1B = l1.played ? l1.homeGoals ?? 0 : undefined;
      const leg2A = l2.played ? l2.homeGoals ?? 0 : undefined;
      const leg2B = l2.played ? l2.awayGoals ?? 0 : undefined;

      ties.push({
        id: tieId,
        clubA,
        clubB,
        isTwoLeg: true,
        leg1A,
        leg1B,
        leg1Played: l1.played,
        leg2A,
        leg2B,
        leg2Played: l2.played,
        aggA: (leg1A ?? 0) + (leg2A ?? 0),
        aggB: (leg1B ?? 0) + (leg2B ?? 0),
        penA: l2.penalties?.home,
        penB: l2.penalties?.away,
        winnerId: l2.winnerId,
        isUserTie: clubA.id === userClubId || clubB.id === userClubId,
        showCountryFlags: true,
      });
    }
  } else {
    for (const m of stageMatches) {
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

export function AfcContinentalPanel({ onInspectClub }: AfcContinentalPanelProps) {
  const {
    language,
    currency,
    userClubId,
    clubs,
    afcTournaments,
    afcChampionsHistory,
    afcCoefficients,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      afcTournaments: s.afcTournaments,
      afcChampionsHistory: s.afcChampionsHistory,
      afcCoefficients: s.afcCoefficients,
    }))
  );

  const t = getT(language);
  const comp = t.competitions;
  const tr = t.transfers;
  const locale = language === 'en' ? 'en-US' : 'id-ID';

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const userClub = clubs.find((c) => c.id === userClubId);
  const userCountryCode = userClub ? getCountryByLeagueId(userClub.leagueId).code : 'idn';

  const coeffRankings = useMemo(
    () => computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs),
    [afcCoefficients, afcTournaments, clubs]
  );

  const userTourn = useMemo(
    () => afcTournaments.find((tourn) => tourn.groups.some((g) => g.clubIds.includes(userClubId ?? ''))),
    [afcTournaments, userClubId]
  );

  const [activeId, setActiveId] = useState<AfcCompetitionId>(userTourn?.id ?? 'ACLE');
  const [tab, setTab] = useState<'groups' | 'knockout' | 'fixtures' | 'coefficients' | 'info'>(
    'groups'
  );
  const [coeffRegionFilter, setCoeffRegionFilter] = useState<'ALL' | 'WEST' | 'EAST'>('ALL');
  const [coeffViewMode, setCoeffViewMode] = useState<'compact' | 'full8'>('compact');
  const [selectedTrigger, setSelectedTrigger] = useState<number>(3);
  const [koDisplayMode, setKoDisplayMode] = useState<'bracket' | 'list'>('bracket');

  const activeTournament = afcTournaments.find((trItem) => trItem.id === activeId) ?? afcTournaments[0];

  if (!activeTournament) {
    const filteredHistory = afcChampionsHistory.filter((ch) => ch.competitionId === activeId);
    const activeTitle =
      activeId === 'ACLE'
        ? 'AFC Champions League Elite (ACLE)'
        : activeId === 'ACL2'
        ? 'AFC Champions League Two (ACL2)'
        : 'AFC Challenge League (ACGL)';

    return (
      <div className="space-y-4">
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-950 dark:text-amber-200">
          <strong>{comp.afcCompactTitle}</strong> {comp.afcCompactDesc}
        </div>

        <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3 flex flex-wrap gap-1.5">
          {(['ACLE', 'ACL2', 'ACGL'] as AfcCompetitionId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => setActiveId(cid)}
              className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                activeId === cid
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-white dark:bg-[#181C22] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {cid === 'ACLE'
                ? 'Champions League Elite (ACLE)'
                : cid === 'ACL2'
                ? 'Champions League Two (ACL2)'
                : 'Challenge League (ACGL)'}
            </button>
          ))}
        </div>

        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
              {comp.infoChampionsHistory} — {activeTitle}
            </h3>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
              {comp.uefaEditions.replace('{count}', String(filteredHistory.length))}
            </span>
          </div>
          {filteredHistory.length === 0 ? (
            <p className="text-xs text-[#475569] dark:text-zinc-400">{comp.infoNoChampions}</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
              {filteredHistory.map((ch, idx) => {
                const c = clubMap.get(ch.clubId);
                const ct = c ? getCountryByLeagueId(c.leagueId) : null;
                return (
                  <div
                    key={`${ch.season}-${ch.competitionId}-${idx}`}
                    onClick={() => c && onInspectClub(c.id)}
                    className={`py-2 flex items-center justify-between gap-2 px-1 ${
                      c ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/40' : ''
                    }`}
                  >
                    <span className="font-mono font-bold text-[#475569] dark:text-zinc-400">
                      {ch.season}
                    </span>
                    <div className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-white">
                      {c && <ClubBadge club={c} size="xs" />}
                      <span>{ch.clubName}</span>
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

        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
              {comp.afcCoeffTitle}
            </h3>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
              {coeffRankings.length} {language === 'en' ? 'Member Associations' : 'Asosiasi Anggota'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                  <th className="py-2 pl-3 pr-1 text-left w-8">#</th>
                  <th className="py-2 px-1.5 text-left">{tr.nationLabel}</th>
                  <th className="py-2 px-1.5 text-left">{tr.zoneLabel}</th>
                  <th className="py-2 px-1.5 text-right">{comp.pts}</th>
                  <th className="py-2 px-1.5 text-right">ACLE</th>
                  <th className="py-2 px-1.5 text-right">ACL2</th>
                  <th className="py-2 pl-1.5 pr-3 text-right">ACGL</th>
                </tr>
              </thead>
              <tbody>
                {coeffRankings.slice(0, 24).map((r: CountryCoefficientRow) => (
                  <tr
                    key={r.countryCode}
                    className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0"
                  >
                    <td className="py-2 pl-3 pr-1 font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                      {r.overallRank}
                    </td>
                    <td className="py-2 px-1.5">
                      <div className="flex items-center gap-2 text-[#0F172A] dark:text-zinc-100">
                        <CountryFlag code={r.fifaCode} size="xs" />
                        <span>{getCountryName(r.fifaCode, language)}</span>
                      </div>
                    </td>
                    <td className="py-2 px-1.5 font-mono text-[10px] text-[#475569] dark:text-zinc-400">
                      {r.region}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                      {r.weightedTotal.toFixed(2)}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                      {r.slots.acle}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400 font-semibold">
                      {r.slots.acl2}
                    </td>
                    <td className="py-2 pl-1.5 pr-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                      {r.slots.acgl}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  const knockoutMatches = activeTournament.matches.filter(
    (m) => m.stage !== 'GROUP' && m.stage !== 'LEAGUE' && m.stage !== 'PLAYOFF'
  );
  const playoffMatches = activeTournament.matches.filter((m) => m.stage === 'PLAYOFF');
  const champClub = activeTournament.championId
    ? clubMap.get(activeTournament.championId)
    : undefined;
  const runnerClub = activeTournament.runnerUpId
    ? clubMap.get(activeTournament.runnerUpId)
    : undefined;

  const triggerOptions = Array.from(
    new Set(activeTournament.matches.map((m) => m.matchdayTrigger))
  ).sort((a, b) => a - b);

  const currentTrigger = triggerOptions.includes(selectedTrigger)
    ? selectedTrigger
    : triggerOptions[0] ?? 3;

  const triggerMatches = activeTournament.matches.filter(
    (m) => m.matchdayTrigger === currentTrigger
  );

  const isLeagueStage = activeTournament.id === 'ACLE';

  const getStageLabel = (stage: 'FINAL' | 'SF' | 'QF' | 'R16'): string => {
    if (stage === 'FINAL') return comp.stageFinal;
    if (stage === 'SF') return comp.stageSF;
    if (stage === 'QF') return comp.stageQF;
    return comp.stageR16;
  };

  return (
    <div className="space-y-4">
      {/* Tournament Selector & Sub-tabs */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {afcTournaments.map((tourn) => {
              const isUserIn = tourn.groups.some((g) => g.clubIds.includes(userClubId ?? ''));
              const compLogo = tourn.logoUrl || `/logos/competitions/${tourn.id.toLowerCase()}.webp`;
              return (
                <button
                  key={tourn.id}
                  type="button"
                  onClick={() => setActiveId(tourn.id)}
                  className={`px-3.5 py-2 text-xs font-bold border inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    activeTournament.id === tourn.id
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white dark:bg-[#181C22] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <CompetitionLogo logoUrl={compLogo} name={tourn.name} size="xs" />
                  <span>{tourn.shortName}</span>
                  {isUserIn && (
                    <span className="px-1.5 py-0.5 text-[9px] font-mono bg-emerald-500 text-white font-bold uppercase">
                      {comp.yourClubTag}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['groups', isLeagueStage ? comp.afcLeagueStage : comp.afcGroupStandings],
                ['knockout', comp.uefaKnockoutTab],
                ['fixtures', comp.fixtures],
                ['coefficients', comp.afcCoeffTab],
                ['info', comp.afcInfoTab],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  tab === k
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'bg-white dark:bg-[#181C22] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-zinc-400 border-t border-slate-100 dark:border-zinc-800 pt-2.5">
          <div className="flex items-center gap-2.5">
            <CompetitionLogo
              logoUrl={
                activeTournament.logoUrl ||
                `/logos/competitions/${activeTournament.id.toLowerCase()}.webp`
              }
              name={activeTournament.name}
              size="md"
            />
            <div>
              <strong className="text-[#0F172A] dark:text-white">{activeTournament.name}</strong> •{' '}
              {t.common.season} {activeTournament.season} • {activeTournament.formatLabel}
            </div>
          </div>
          <div className="font-mono">
            {comp.afcChampion}:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatMoney(activeTournament.prizeChampionEur, currency)}
            </strong>
          </div>
        </div>

        {champClub && (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-amber-950 dark:text-amber-200">
              <span className="font-bold">
                {comp.afcChampion} {activeTournament.shortName}:
              </span>
              <ClubBadge club={champClub} size="xs" />
              <button
                type="button"
                onClick={() => onInspectClub(champClub.id)}
                className="font-black hover:underline cursor-pointer"
              >
                {champClub.name}
              </button>
            </div>
            {runnerClub && (
              <div className="text-[11px] text-[#475569] dark:text-zinc-400">
                {comp.afcRunnerUp}: <strong>{runnerClub.name}</strong>
              </div>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: LEAGUE STAGE / GROUP STANDINGS */}
      {tab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {activeTournament.groups.map((grp) => {
            const rows = computeAfcGroupStandings(activeTournament, grp.id);
            const qualLabel = grp.bestRunnerUpEligible
              ? language === 'en'
                ? 'GROUP WINNER (+1 BEST 2ND)'
                : 'JUARA GRUP (+1 RUNNER-UP TERBAIK)'
              : language === 'en'
              ? `TOP ${grp.qualifyTop} ADVANCE`
              : `TOP ${grp.qualifyTop} LOLOS`;

            return (
              <section
                key={grp.id}
                className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden"
              >
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between gap-2">
                  <h3 className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
                    {grp.name}
                  </h3>
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                    {qualLabel}
                  </span>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                      <th className="py-2 pl-3 pr-1 text-left w-7">{comp.pos}</th>
                      <th className="py-2 px-1.5 text-left">{comp.club}</th>
                      <th className="py-2 px-1.5 text-right">{comp.played}</th>
                      <th className="py-2 px-1.5 text-right">{comp.won}</th>
                      <th className="py-2 px-1.5 text-right">{comp.drawn}</th>
                      <th className="py-2 px-1.5 text-right">{comp.lost}</th>
                      <th className="py-2 px-1.5 text-right">{comp.gd}</th>
                      <th className="py-2 pl-1.5 pr-3 text-right">{comp.pts}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, idx) => {
                      const club = clubMap.get(row.clubId);
                      if (!club) return null;
                      const ct = getCountryByLeagueId(club.leagueId);
                      const isUser = club.id === userClubId;
                      const barClass =
                        idx < grp.qualifyTop
                          ? 'border-l-4 border-l-emerald-600'
                          : grp.bestRunnerUpEligible && idx === 1
                          ? 'border-l-4 border-l-amber-500'
                          : 'border-l-4 border-l-transparent';
                      return (
                        <tr
                          key={club.id}
                          onClick={() => onInspectClub(club.id)}
                          className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/40 ${barClass} ${
                            isUser ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold' : ''
                          }`}
                        >
                          <td className="py-2 pl-2.5 pr-1 font-mono text-[#475569] dark:text-zinc-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-1.5">
                            <div className="flex items-center gap-1.5 text-[#0F172A] dark:text-zinc-100">
                              <CountryFlag code={ct.fifaCode} size="xs" />
                              <ClubBadge club={club} size="xs" />
                              <span className="truncate hover:underline">{club.name}</span>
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
                          <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                            {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                          </td>
                          <td className="py-2 pl-1.5 pr-3 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                            {row.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            );
          })}
        </div>
      )}

      {/* TAB 2: KNOCKOUT BRACKET + PLAY-OFF QUALIFIERS */}
      {tab === 'knockout' && (
        <div className="space-y-4">
          {knockoutMatches.length === 0 ? (
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-8 text-center text-xs text-[#475569] dark:text-zinc-400">
              {comp.afcWaitingKo.replace(
                '{stage}',
                isLeagueStage ? comp.afcLeagueStage : comp.afcGroupStandings
              )}
            </div>
          ) : (
            (() => {
              const stageList = (['FINAL', 'SF', 'QF', 'R16'] as const)
                .map((stage) => {
                  const stageMatches = knockoutMatches.filter((m) => m.stage === stage);
                  return {
                    stage,
                    label: getStageLabel(stage),
                    matches: stageMatches,
                    ties: groupAfcStageToTies(stageMatches, clubMap, userClubId),
                  };
                })
                .filter((s) => s.ties.length > 0);

              const qfSec = stageList.find((s) => s.stage === 'QF');
              const sfSec = stageList.find((s) => s.stage === 'SF');
              const finalSec = stageList.find((s) => s.stage === 'FINAL');
              const r16Sec = stageList.find((s) => s.stage === 'R16');
              const hasBracket = Boolean(qfSec || sfSec || finalSec);

              return (
                <>
                  {hasBracket && (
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

                  {hasBracket && koDisplayMode === 'bracket' ? (
                    <>
                      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
                        <KnockoutBracketView
                          language={language}
                          onInspectClub={onInspectClub}
                          columns={[
                            ...(qfSec ? [{ id: 'QF', title: comp.stageQF, ties: qfSec.ties }] : []),
                            ...(sfSec ? [{ id: 'SF', title: comp.stageSF, ties: sfSec.ties }] : []),
                            ...(finalSec
                              ? [{ id: 'FINAL', title: comp.stageFinal, ties: finalSec.ties }]
                              : []),
                          ]}
                        />
                      </section>
                      {r16Sec && (
                        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
                          <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
                            <span>{r16Sec.label}</span>
                            <span className="text-[#475569] dark:text-zinc-400">
                              {r16Sec.ties.length} {language === 'en' ? 'Ties' : 'Pertemuan'}
                            </span>
                          </div>
                          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                            {r16Sec.ties.map((tie) => (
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
                    </>
                  ) : (
                    stageList.map((sec) => (
                      <section
                        key={sec.stage}
                        className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800"
                      >
                        <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center justify-between text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
                          <span>{sec.label}</span>
                          <span className="text-[#475569] dark:text-zinc-400">
                            {t.common.matchday} {sec.matches[0].matchdayTrigger}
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
            })()
          )}

          {playoffMatches.length > 0 && (
            <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2 text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
                <span>{comp.afcPlayoffResults.replace('{comp}', activeTournament.shortName)}</span>
              </div>
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                {groupAfcStageToTies(playoffMatches, clubMap, userClubId).map((tie) => (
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
      )}

      {/* TAB 3: FIXTURES & RESULTS */}
      {tab === 'fixtures' && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
              {comp.fixtures} • {t.common.matchday} {currentTrigger}
            </h3>
            <div className="flex flex-wrap gap-1">
              {triggerOptions.map((md) => (
                <button
                  key={md}
                  type="button"
                  onClick={() => setSelectedTrigger(md)}
                  className={`px-2 py-1 text-[10px] font-mono font-bold border cursor-pointer ${
                    currentTrigger === md
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                      : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
                  }`}
                >
                  {t.nav.matchdayShortPrefix}
                  {md}
                </button>
              ))}
            </div>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            {triggerMatches.map((m) => {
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
                winnerId: m.winnerId,
                metaLabel: m.groupId ? m.groupId.split('-')[1] : m.roundName,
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
      )}

      {/* TAB 4: AFC COEFFICIENTS */}
      {tab === 'coefficients' && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-white">
              {comp.afcCoeffTitle}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setCoeffViewMode('compact')}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                    coeffViewMode === 'compact'
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
                  }`}
                >
                  {comp.afcCompactBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setCoeffViewMode('full8')}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                    coeffViewMode === 'full8'
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
                  }`}
                >
                  {comp.afcFull8Btn}
                </button>
              </div>
              <div className="flex gap-1">
                {(
                  [
                    ['ALL', comp.afcAllRegions],
                    ['WEST', comp.afcWest],
                    ['EAST', comp.afcEast],
                  ] as const
                ).map(([rk, label]) => (
                  <button
                    key={rk}
                    type="button"
                    onClick={() => setCoeffRegionFilter(rk)}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                      coeffRegionFilter === rk
                        ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                        : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                  <th className="py-2 pl-4 pr-1 text-left w-10">AFC</th>
                  <th className="py-2 px-1.5 text-left w-12">{tr.zoneLabel}</th>
                  <th className="py-2 px-1.5 text-left">{tr.nationLabel}</th>
                  <th className="py-2 px-1.5 text-right">{comp.clubsUnit}</th>
                  <th className="py-2 px-1.5 text-right">
                    {coeffViewMode === 'full8' ? 'S-0 (100%)' : language === 'en' ? 'Live' : 'Kini'}
                  </th>
                  {coeffViewMode === 'full8' &&
                    [90, 80, 70, 60, 50, 40, 30].map((w, idx) => (
                      <th key={w} className="py-2 px-1.5 text-right whitespace-nowrap">
                        S-{idx + 1} ({w}%)
                      </th>
                    ))}
                  <th className="py-2 px-1.5 text-right">Total</th>
                  <th className="py-2 pl-1.5 pr-4 text-right">Slots</th>
                </tr>
              </thead>
              <tbody>
                {coeffRankings
                  .filter(
                    (r: CountryCoefficientRow) =>
                      coeffRegionFilter === 'ALL' || r.region === coeffRegionFilter
                  )
                  .map((r: CountryCoefficientRow) => {
                    const isUserCountry = r.countryCode === userCountryCode;
                    return (
                      <tr
                        key={r.countryCode}
                        className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 ${
                          isUserCountry
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold'
                            : 'hover:bg-slate-50 dark:hover:bg-zinc-800/30'
                        }`}
                      >
                        <td className="py-2 pl-4 pr-1 font-mono font-bold text-[#475569] dark:text-zinc-400">
                          #{r.overallRank}
                        </td>
                        <td className="py-2 px-1.5 font-mono text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 font-bold ${
                              r.region === 'WEST'
                                ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300'
                            }`}
                          >
                            {r.region === 'WEST' ? 'W' : 'E'}#{r.regionRank}
                          </span>
                        </td>
                        <td className="py-2 px-1.5 whitespace-nowrap">
                          <div className="flex items-center gap-2 text-[#0F172A] dark:text-zinc-100">
                            <CountryFlag code={r.fifaCode} size="xs" />
                            <span>{getCountryName(r.fifaCode, language)}</span>
                            <span className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                              {r.zone}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono text-[#475569] dark:text-zinc-400">
                          {r.activeClubsCount > 0 ? r.activeClubsCount : '–'}
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                          {r.currentSeasonPoints > 0
                            ? `+${r.currentSeasonPoints.toLocaleString(locale)}`
                            : '0'}
                        </td>
                        {coeffViewMode === 'full8' &&
                          Array.from({ length: 7 }).map((_, idx) => {
                            const val = r.pastSeasons[idx] ?? 0;
                            return (
                              <td
                                key={`past-${idx}`}
                                className="py-2 px-1.5 text-right font-mono text-[#475569] dark:text-zinc-400 tabular-nums"
                              >
                                {val > 0 ? val.toLocaleString(locale) : '–'}
                              </td>
                            );
                          })}
                        <td className="py-2 px-1.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                          {r.weightedTotal.toLocaleString(locale)}
                        </td>
                        <td className="py-2 pl-1.5 pr-4 text-right font-mono text-[10px]">
                          {r.slots.acle + r.slots.acl2 + r.slots.acgl === 0 ? (
                            <span className="text-[#64748B]">–</span>
                          ) : (
                            <span className="inline-flex gap-1">
                              {r.slots.acle > 0 && (
                                <span className="px-1.5 py-0.5 bg-[#059669] text-white font-bold">
                                  E:{r.slots.acleDirect ?? r.slots.acle}+{r.slots.aclePlayoff ?? 0}
                                </span>
                              )}
                              {r.slots.acl2 > 0 && (
                                <span className="px-1.5 py-0.5 bg-sky-600 text-white font-bold">
                                  2:{r.slots.acl2Direct ?? r.slots.acl2}+{r.slots.acl2Playoff ?? 0}
                                </span>
                              )}
                              {r.slots.acgl > 0 && (
                                <span className="px-1.5 py-0.5 bg-amber-500 text-[#0F172A] font-bold">
                                  G:{r.slots.acglDirect ?? r.slots.acgl}+{r.slots.acglPlayoff ?? 0}
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: INFO & HALL OF FAME */}
      {tab === 'info' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3 text-xs">
            <h3 className="font-mono font-bold uppercase text-[#0F172A] dark:text-white">
              {activeTournament.shortName} — {comp.tabInfo}
            </h3>
            <p className="text-[#475569] dark:text-zinc-400">{activeTournament.formatLabel}</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
                <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-mono">
                  {comp.afcChampion}
                </div>
                <div className="font-mono font-black text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                  {formatMoney(activeTournament.prizeChampionEur, currency)}
                </div>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
                <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-mono">
                  {comp.afcRunnerUp}
                </div>
                <div className="font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  {formatMoney(activeTournament.prizeRunnerUpEur, currency)}
                </div>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
                <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-mono">
                  {comp.afcKnockoutPrize}
                </div>
                <div className="font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  {formatMoney(activeTournament.prizeKnockoutEur, currency)}
                </div>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800">
                <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-mono">
                  {comp.afcWinPrize}
                </div>
                <div className="font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  {formatMoney(activeTournament.prizeGroupWinEur, currency)}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800">
              <div className="font-mono font-bold uppercase text-[10px] text-[#475569] dark:text-zinc-400 mb-2">
                {comp.afcDynamicSlots}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {coeffRankings
                  .filter((r) => r.slots.acle + r.slots.acl2 + r.slots.acgl > 0)
                  .slice(0, 18)
                  .map((r) => (
                    <div
                      key={r.countryCode}
                      className="flex items-center justify-between px-2 py-1 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate text-[#0F172A] dark:text-zinc-100">
                        <CountryFlag code={r.fifaCode} size="xs" />
                        <span className="truncate">{getCountryName(r.fifaCode, language)}</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#475569] dark:text-zinc-400 shrink-0">
                        {r.slots.acle > 0 ? `E:${r.slots.acle} ` : ''}
                        {r.slots.acl2 > 0 ? `2:${r.slots.acl2} ` : ''}
                        {r.slots.acgl > 0 ? `G:${r.slots.acgl}` : ''}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3 text-xs">
            <h3 className="font-mono font-bold uppercase text-[#0F172A] dark:text-white">
              {comp.infoChampionsHistory} — {activeTournament.shortName}
            </h3>
            {afcChampionsHistory.filter((h) => h.competitionId === activeTournament.id).length ===
            0 ? (
              <p className="text-[#475569] dark:text-zinc-400 py-4">{comp.infoNoChampions}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {afcChampionsHistory
                  .filter((h) => h.competitionId === activeTournament.id)
                  .map((h, i) => (
                    <div key={`${h.season}-${i}`} className="py-2 flex items-center justify-between">
                      <span className="font-mono font-bold text-[#475569] dark:text-zinc-400">
                        {h.season}
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-white">{h.clubName}</span>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
