'use client';

import { useState } from 'react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import {
  KnockoutTieCard,
  type KnockoutTieData,
} from '@/components/competitions/KnockoutTieCard';
import type { CountryConfig } from '@/lib/constants/countries';
import type { CupMatch } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type {
  Club,
  CurrencyCode,
  DomesticCupConfig,
  LanguageCode,
} from '@/lib/types/game';
import { formatMatchDateLabel, getCupMatchDate } from '@/lib/utils/calendar';
import { formatMoney } from '@/lib/utils/currency';

interface CompetitionCupPanelProps {
  language: LanguageCode;
  currency: CurrencyCode;
  season: string;
  userClubId: string | null;
  userCountry: CountryConfig;
  userCountryCupConfigs: DomesticCupConfig[];
  cupMatches: CupMatch[];
  clubMap: Map<string, Club>;
  maxMatchday: number;
  onInspectClub: (clubId: string) => void;
}

export function CompetitionCupPanel({
  language,
  currency,
  season,
  userClubId,
  userCountry,
  userCountryCupConfigs,
  cupMatches,
  clubMap,
  maxMatchday,
  onInspectClub,
}: CompetitionCupPanelProps) {
  const t = getT(language);
  const comp = t.competitions;
  const [activeCupIdx, setActiveCupIdx] = useState(0);
  const [cupGroupView, setCupGroupView] = useState<'standings' | 'fixtures'>('standings');

  const cfgById = new Map(userCountryCupConfigs.map((c) => [c.id, c]));
  const matchCupMap = new Map<
    string,
    {
      id: string;
      name: string;
      format: string;
      prizeEur: number;
      logoUrl?: string;
      eligibleTiers?: number[];
      isSuperCup?: boolean;
    }
  >();

  for (const cfg of userCountryCupConfigs) {
    matchCupMap.set(cfg.id, {
      id: cfg.id,
      name: cfg.name,
      format: cfg.format,
      prizeEur: cfg.prizeEur,
      logoUrl: cfg.logoUrl,
      eligibleTiers: cfg.eligibleTiers,
      isSuperCup: cfg.isSuperCup,
    });
  }
  for (const m of cupMatches) {
    const cid = m.cupId ?? 'default';
    if (!matchCupMap.has(cid)) {
      const cfg = cfgById.get(cid);
      matchCupMap.set(cid, {
        id: cid,
        name: m.cupName ?? cfg?.name ?? userCountry.domesticCupName ?? comp.scopeDomesticCup,
        format: m.cupFormat ?? cfg?.format ?? 'KNOCKOUT_SINGLE',
        prizeEur: m.cupPrizeEur ?? cfg?.prizeEur ?? userCountry.cupPrizeEur ?? 200_000,
        logoUrl: cfg?.logoUrl,
        eligibleTiers: cfg?.eligibleTiers,
        isSuperCup: cfg?.isSuperCup,
      });
    }
  }

  const cupGroups = Array.from(matchCupMap.values());
  const safeCupIdx = Math.min(activeCupIdx, Math.max(0, cupGroups.length - 1));
  const selectedCup = cupGroups[safeCupIdx] ?? cupGroups[0];
  const visibleCupMatches = selectedCup
    ? cupMatches.filter((m) => (m.cupId ?? 'default') === selectedCup.id)
    : cupMatches;

  const uniqueCupClubCount = new Set(
    visibleCupMatches.flatMap((m) => [m.homeClubId, m.awayClubId])
  ).size;

  const formatLabel = selectedCup?.isSuperCup
    ? comp.cupSuperCup
    : selectedCup?.format === 'KNOCKOUT_TWO_LEGS'
    ? comp.cupTwoLegs
    : selectedCup?.format === 'GROUP_KNOCKOUT'
    ? comp.cupGroupKo
    : comp.cupSingleLeg;

  const tierEligibilityLabel =
    selectedCup?.eligibleTiers && selectedCup.eligibleTiers.length > 0
      ? selectedCup.eligibleTiers.length === 1
        ? `Tier ${selectedCup.eligibleTiers[0]}`
        : `Tier ${selectedCup.eligibleTiers[0]}–${
            selectedCup.eligibleTiers[selectedCup.eligibleTiers.length - 1]
          }`
      : null;

  const userInSelectedCup = Boolean(
    userClubId &&
      visibleCupMatches.some((m) => m.homeClubId === userClubId || m.awayClubId === userClubId)
  );

  return (
    <div className="space-y-4">
      {/* Cup Switcher (for countries with multiple domestic cups) */}
      {cupGroups.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {cupGroups.map((cg, idx) => {
            const hasUser = Boolean(
              userClubId &&
                cupMatches.some(
                  (m) =>
                    (m.cupId ?? 'default') === cg.id &&
                    (m.homeClubId === userClubId || m.awayClubId === userClubId)
                )
            );
            return (
              <button
                key={cg.id}
                type="button"
                onClick={() => setActiveCupIdx(idx)}
                className={`px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  safeCupIdx === idx
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                <CompetitionLogo logoUrl={cg.logoUrl} name={cg.name} size="xs" />
                <span>{cg.name}</span>
                {hasUser && (
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 uppercase font-bold ${
                      safeCupIdx === idx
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
        </div>
      )}

      {/* Selected Cup Info Card */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <CompetitionLogo
            logoUrl={selectedCup?.logoUrl}
            name={selectedCup?.name ?? userCountry.domesticCupName}
            size="sm"
          />
          <div>
            <div className="font-black text-sm text-[#0F172A] dark:text-white flex flex-wrap items-center gap-2">
              <span>{selectedCup?.name ?? userCountry.domesticCupName ?? comp.scopeDomesticCup}</span>
              <span className="text-[11px] font-mono font-semibold text-[#475569] dark:text-zinc-400">
                ({formatLabel}
                {tierEligibilityLabel ? ` • ${tierEligibilityLabel}` : ''}
                {uniqueCupClubCount > 0 ? ` • ${uniqueCupClubCount} ${comp.clubsUnit}` : ''})
              </span>
            </div>
            <div className="text-[#475569] dark:text-zinc-400 mt-0.5">
              {comp.cupSubtitle.replace(
                '{prize}',
                formatMoney(selectedCup?.prizeEur ?? userCountry.cupPrizeEur ?? 200_000, currency)
              )}
              {!userInSelectedCup && visibleCupMatches.length > 0
                ? ` • ${comp.cupNotParticipating}`
                : ''}
            </div>
          </div>
        </div>
      </div>

      {visibleCupMatches.length === 0 && (
        <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-8 text-center text-xs text-[#475569] dark:text-zinc-400">
          {comp.cupStartsNextSeason.replace('{name}', selectedCup?.name ?? comp.scopeDomesticCup)}
        </div>
      )}

      {/* Rounds (Final -> SF -> QF -> R16 -> R32 -> Group Stage) */}
      {[5, 4, 3, 2, 1, 0].map((rIdx) => {
        const roundMatches = visibleCupMatches.filter((m) => m.roundIndex === rIdx);
        if (roundMatches.length === 0) return null;

        // Group Stage (rIdx === 0)
        if (rIdx === 0) {
          const groupMap = new Map<string, typeof roundMatches>();
          for (const m of roundMatches) {
            const gKey = m.groupName ?? 'Group A';
            const arr = groupMap.get(gKey) ?? [];
            arr.push(m);
            groupMap.set(gKey, arr);
          }
          const groupNames = Array.from(groupMap.keys()).sort();
          const triggerMds = Array.from(new Set(roundMatches.map((m) => m.matchdayTrigger))).sort(
            (a, b) => a - b
          );

          return (
            <section
              key={rIdx}
              className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800"
            >
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-100">
                  <span>{comp.cupGroupStage.replace('{count}', String(groupNames.length))}</span>
                  <span className="text-[#475569] dark:text-zinc-500">•</span>
                  <span className="text-[#475569] dark:text-zinc-400">
                    {t.common.matchday} {triggerMds[0]}
                    {triggerMds.length > 1 ? `–${triggerMds[triggerMds.length - 1]}` : ''}
                  </span>
                </div>
                <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700">
                  <button
                    type="button"
                    onClick={() => setCupGroupView('standings')}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold cursor-pointer ${
                      cupGroupView === 'standings'
                        ? 'bg-[#059669] text-white'
                        : 'bg-white dark:bg-[#0B0D10] text-[#475569] dark:text-zinc-300'
                    }`}
                  >
                    {comp.cupGroupStandings}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCupGroupView('fixtures')}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold border-l border-[#CBD5E1] dark:border-zinc-700 cursor-pointer ${
                      cupGroupView === 'fixtures'
                        ? 'bg-[#059669] text-white'
                        : 'bg-white dark:bg-[#0B0D10] text-[#475569] dark:text-zinc-300'
                    }`}
                  >
                    {comp.cupGroupFixtures}
                  </button>
                </div>
              </div>

              {cupGroupView === 'standings' ? (
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {groupNames.map((gName) => {
                      const gms = groupMap.get(gName) ?? [];
                      const tableMap = new Map<
                        string,
                        {
                          clubId: string;
                          played: number;
                          won: number;
                          drawn: number;
                          lost: number;
                          gf: number;
                          ga: number;
                          gd: number;
                          pts: number;
                        }
                      >();
                      const ensureRow = (cid: string) => {
                        let row = tableMap.get(cid);
                        if (!row) {
                          row = {
                            clubId: cid,
                            played: 0,
                            won: 0,
                            drawn: 0,
                            lost: 0,
                            gf: 0,
                            ga: 0,
                            gd: 0,
                            pts: 0,
                          };
                          tableMap.set(cid, row);
                        }
                        return row;
                      };
                      for (const m of gms) {
                        const hr = ensureRow(m.homeClubId);
                        const ar = ensureRow(m.awayClubId);
                        if (!m.played) continue;
                        const hg = m.homeGoals ?? 0;
                        const ag = m.awayGoals ?? 0;
                        hr.played += 1;
                        ar.played += 1;
                        hr.gf += hg;
                        hr.ga += ag;
                        hr.gd = hr.gf - hr.ga;
                        ar.gf += ag;
                        ar.ga += hg;
                        ar.gd = ar.gf - ar.ga;
                        if (hg > ag) {
                          hr.won += 1;
                          hr.pts += 3;
                          ar.lost += 1;
                        } else if (ag > hg) {
                          ar.won += 1;
                          ar.pts += 3;
                          hr.lost += 1;
                        } else {
                          hr.drawn += 1;
                          ar.drawn += 1;
                          hr.pts += 1;
                          ar.pts += 1;
                        }
                      }
                      const rows = Array.from(tableMap.values()).sort(
                        (a, b) =>
                          b.pts - a.pts ||
                          b.gd - a.gd ||
                          b.gf - a.gf ||
                          (clubMap.get(a.clubId)?.name ?? '').localeCompare(
                            clubMap.get(b.clubId)?.name ?? ''
                          )
                      );

                      return (
                        <div
                          key={gName}
                          className="border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden"
                        >
                          <div className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between">
                            <span className="text-xs font-mono font-black uppercase text-[#0F172A] dark:text-white">
                              {gName}
                            </span>
                            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                              {gms.filter((x) => x.played).length}/{gms.length} {comp.matchesUnit}
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                                  <th className="py-1.5 pl-2.5 pr-1 text-left w-7">{comp.pos}</th>
                                  <th className="py-1.5 px-1 text-left">{comp.club}</th>
                                  <th className="py-1.5 px-1.5 text-right">{comp.played}</th>
                                  <th className="py-1.5 px-1.5 text-right">{comp.won}</th>
                                  <th className="py-1.5 px-1.5 text-right">{comp.drawn}</th>
                                  <th className="py-1.5 px-1.5 text-right">{comp.lost}</th>
                                  <th className="py-1.5 px-1.5 text-right">{comp.gd}</th>
                                  <th className="py-1.5 pl-1.5 pr-2.5 text-right">{comp.pts}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                                {rows.map((r, idx) => {
                                  const c = clubMap.get(r.clubId);
                                  if (!c) return null;
                                  const isUser = c.id === userClubId;
                                  const qualifies = idx < 2;
                                  return (
                                    <tr
                                      key={c.id}
                                      className={`${
                                        qualifies
                                          ? 'border-l-4 border-l-emerald-600'
                                          : 'border-l-4 border-l-transparent'
                                      } ${
                                        isUser
                                          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold'
                                          : ''
                                      }`}
                                    >
                                      <td className="py-1.5 pl-2 pr-1 font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                                        {idx + 1}
                                      </td>
                                      <td className="py-1.5 px-1">
                                        <button
                                          type="button"
                                          onClick={() => onInspectClub(c.id)}
                                          className="flex items-center gap-1.5 min-w-0 hover:underline cursor-pointer text-left text-[#0F172A] dark:text-zinc-100"
                                        >
                                          <ClubBadge club={c} size="xs" />
                                          <span className="truncate max-w-[160px]">{c.name}</span>
                                        </button>
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                                        {r.played}
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                                        {r.won}
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                                        {r.drawn}
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                                        {r.lost}
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                                        {r.gd > 0 ? `+${r.gd}` : r.gd}
                                      </td>
                                      <td className="py-1.5 pl-1.5 pr-2.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                                        {r.pts}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                    <span className="inline-block w-2.5 h-2.5 bg-emerald-600" />
                    <span>{comp.cupTop2Qualify}</span>
                  </div>
                </div>
              ) : (
                <div className="p-4 space-y-4">
                  {groupNames.map((gName) => {
                    const gms = [...(groupMap.get(gName) ?? [])].sort(
                      (a, b) => a.matchdayTrigger - b.matchdayTrigger
                    );
                    return (
                      <div key={gName} className="border border-[#E2E8F0] dark:border-zinc-800">
                        <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 text-[11px] font-mono font-black uppercase text-[#0F172A] dark:text-white">
                          {gName}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3">
                          {gms.map((m) => {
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
                              metaLabel: `${t.nav.matchdayShortPrefix}${m.matchdayTrigger}`,
                              isUserTie: h.id === userClubId || a.id === userClubId,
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
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        }

        // Knockout Rounds (grouped into 2-leg ties when tieId exists, else clean single-leg cards)
        const hasTwoLeg = roundMatches.some((m) => Boolean(m.tieId) && (m.leg === 1 || m.leg === 2));
        const ties: KnockoutTieData[] = [];

        if (hasTwoLeg) {
          const byTie = new Map<string, { l1?: CupMatch; l2?: CupMatch }>();
          for (const m of roundMatches) {
            const key = m.tieId ?? m.id;
            const entry = byTie.get(key) ?? {};
            if (m.leg === 2) entry.l2 = m;
            else entry.l1 = m;
            byTie.set(key, entry);
          }
          for (const [tieId, { l1, l2 }] of byTie.entries()) {
            const ref = l1 ?? l2;
            if (!ref) continue;
            const clubA = clubMap.get(l1 ? l1.homeClubId : ref.homeClubId);
            const clubB = clubMap.get(l1 ? l1.awayClubId : ref.awayClubId);
            if (!clubA || !clubB) continue;
            const l1Played = Boolean(l1?.played);
            const l2Played = Boolean(l2?.played);
            const leg1A = l1Played ? l1?.homeGoals ?? 0 : undefined;
            const leg1B = l1Played ? l1?.awayGoals ?? 0 : undefined;
            const leg2A = l2Played ? l2?.awayGoals ?? 0 : undefined;
            const leg2B = l2Played ? l2?.homeGoals ?? 0 : undefined;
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
              penA: l2?.penalties?.away,
              penB: l2?.penalties?.home,
              winnerId: l2?.winnerId ?? l1?.winnerId,
              isUserTie: clubA.id === userClubId || clubB.id === userClubId,
            });
          }
        } else {
          for (const m of roundMatches) {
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
            });
          }
        }

        return (
          <section
            key={rIdx}
            className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800"
          >
            <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2 text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-100">
              <span>{roundMatches[0].roundName}</span>
              <span className="text-[#475569] dark:text-zinc-400 font-semibold">
                {t.common.matchday} {roundMatches[0].matchdayTrigger} •{' '}
                {formatMatchDateLabel(
                  getCupMatchDate(season, roundMatches[0].matchdayTrigger, maxMatchday),
                  language
                )}
              </span>
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {ties.map((tie) => (
                <KnockoutTieCard
                  key={tie.id}
                  tie={tie}
                  language={language}
                  onInspectClub={onInspectClub}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
