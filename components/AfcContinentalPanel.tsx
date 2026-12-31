'use client';

import { useMemo, useState } from 'react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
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
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

interface AfcContinentalPanelProps {
  onInspectClub: (clubId: string) => void;
}

export function AfcContinentalPanel({ onInspectClub }: AfcContinentalPanelProps) {
  const {
    currency,
    userClubId,
    clubs,
    afcTournaments,
    afcChampionsHistory,
    afcCoefficients,
  } = useGameStore(
    useShallow((s) => ({
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      afcTournaments: s.afcTournaments,
      afcChampionsHistory: s.afcChampionsHistory,
      afcCoefficients: s.afcCoefficients,
    }))
  );
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const userClub = clubs.find((c) => c.id === userClubId);
  const userCountryCode = userClub ? getCountryByLeagueId(userClub.leagueId).code : 'idn';

  const coeffRankings = useMemo(
    () => computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs),
    [afcCoefficients, afcTournaments, clubs]
  );

  const userTourn = useMemo(
    () => afcTournaments.find((t) => t.groups.some((g) => g.clubIds.includes(userClubId ?? ''))),
    [afcTournaments, userClubId]
  );

  const [activeId, setActiveId] = useState<AfcCompetitionId>(userTourn?.id ?? 'ACLE');
  const [tab, setTab] = useState<'groups' | 'knockout' | 'fixtures' | 'coefficients' | 'info'>('groups');
  const [coeffRegionFilter, setCoeffRegionFilter] = useState<'ALL' | 'WEST' | 'EAST'>('ALL');
  const [coeffViewMode, setCoeffViewMode] = useState<'compact' | 'full8'>('compact');
  const [selectedTrigger, setSelectedTrigger] = useState<number>(3);

  const activeTournament =
    afcTournaments.find((t) => t.id === activeId) ?? afcTournaments[0];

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
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <strong>Mode Ringkas AFC:</strong> Karena kamu sedang melatih di Eropa (UEFA), kompetisi AFC (ACLE / ACL2 / ACGL) tidak disimulasikan tiap pekan agar performa game tetap cepat. Juara AFC tiap musim tetap ditentukan otomatis di akhir musim.
        </div>

        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-3 flex flex-wrap gap-1.5">
          {(['ACLE', 'ACL2', 'ACGL'] as AfcCompetitionId[]).map((cid) => (
            <button
              key={cid}
              onClick={() => setActiveId(cid)}
              className={`px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                activeId === cid
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-white dark:bg-[#181C22] border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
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

        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
              Riwayat Juara — {activeTitle}
            </h3>
            <span className="text-[10px] font-mono text-zinc-400">
              {filteredHistory.length} Edisi
            </span>
          </div>
          {filteredHistory.length === 0 ? (
            <p className="text-xs text-zinc-400">Belum ada riwayat juara tercatat.</p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
              {filteredHistory.map((ch, idx) => {
                const c = clubMap.get(ch.clubId);
                const ct = c ? getCountryByLeagueId(c.leagueId) : null;
                return (
                  <div
                    key={`${ch.season}-${ch.competitionId}-${idx}`}
                    onClick={() => c && onInspectClub(c.id)}
                    className={`py-2 flex items-center justify-between gap-2 px-1 ${
                      c ? 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40' : ''
                    }`}
                  >
                    <span className="font-mono font-bold text-zinc-500">{ch.season}</span>
                    <div className="flex items-center gap-2 font-bold">
                      {c && <ClubBadge club={c} size="xs" />}
                      <span>{ch.clubName}</span>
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

        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider">
              Peringkat Koefisien Asosiasi AFC
            </h3>
            <span className="text-[10px] font-mono text-zinc-500">
              {coeffRankings.length} Asosiasi Anggota
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                  <th className="py-2 pl-3 pr-1 text-left w-8">#</th>
                  <th className="py-2 px-1.5 text-left">Negara</th>
                  <th className="py-2 px-1.5 text-left">Zona</th>
                  <th className="py-2 px-1.5 text-right">Poin</th>
                  <th className="py-2 px-1.5 text-right">ACLE</th>
                  <th className="py-2 px-1.5 text-right">ACL2</th>
                  <th className="py-2 pl-1.5 pr-3 text-right">ACGL</th>
                </tr>
              </thead>
              <tbody>
                {coeffRankings.slice(0, 24).map((r: CountryCoefficientRow) => (
                  <tr
                    key={r.countryCode}
                    className="border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0"
                  >
                    <td className="py-2 pl-3 pr-1 font-mono text-zinc-500 tabular-nums">
                      {r.overallRank}
                    </td>
                    <td className="py-2 px-1.5">
                      <div className="flex items-center gap-2">
                        <CountryFlag code={r.fifaCode} size="xs" />
                        <span>{r.countryName}</span>
                      </div>
                    </td>
                    <td className="py-2 px-1.5 font-mono text-[10px] text-zinc-500">{r.region}</td>
                    <td className="py-2 px-1.5 text-right font-mono font-bold tabular-nums">
                      {r.weightedTotal.toFixed(2)}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {r.slots.acle}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                      {r.slots.acl2}
                    </td>
                    <td className="py-2 pl-1.5 pr-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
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
  const champClub = activeTournament.championId ? clubMap.get(activeTournament.championId) : undefined;
  const runnerClub = activeTournament.runnerUpId ? clubMap.get(activeTournament.runnerUpId) : undefined;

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

  const renderKnockoutStage = (
    stage: 'FINAL' | 'SF' | 'QF' | 'R16',
    stageMatches: AfcMatch[]
  ) => {
    const isTwoLeg = stageMatches.some((m) => m.tieId);
    const stageTitle =
      stage === 'FINAL'
        ? activeTournament.id === 'ACLE'
          ? 'Final ACLE (1 Leg • Arab Saudi)'
          : `Final ${activeTournament.shortName} (1 Leg)`
        : stage === 'SF'
        ? activeTournament.id === 'ACLE'
          ? 'Semifinal ACLE (1 Leg • Arab Saudi)'
          : 'Semifinal Wilayah (2 Leg)'
        : stage === 'QF'
        ? activeTournament.id === 'ACLE'
          ? 'Perempat Final ACLE (1 Leg • Arab Saudi • Lintas Wilayah)'
          : 'Perempat Final Wilayah (2 Leg)'
        : 'Babak 16 Besar (2 Leg • Per Wilayah)';

    if (isTwoLeg) {
      // Group Leg 1 + Leg 2 by tieId
      const tieIds = Array.from(new Set(stageMatches.map((m) => m.tieId!)));
      const leg1Md = stageMatches.find((m) => m.leg === 1)?.matchdayTrigger;
      const leg2Md = stageMatches.find((m) => m.leg === 2)?.matchdayTrigger;

      return (
        <section
          key={stage}
          className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
        >
          <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-mono font-bold uppercase text-zinc-500">
            <span>{stageTitle}</span>
            <span>
              Leg 1: P{leg1Md} • Leg 2: P{leg2Md}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
            {tieIds.map((tieId) => {
              const l1 = stageMatches.find((m) => m.tieId === tieId && m.leg === 1);
              const l2 = stageMatches.find((m) => m.tieId === tieId && m.leg === 2);
              if (!l1 || !l2) return null;
              // Club A = Leg 2 home (higher seed), Club B = Leg 1 home (lower seed)
              const clubA = clubMap.get(l2.homeClubId);
              const clubB = clubMap.get(l1.homeClubId);
              if (!clubA || !clubB) return null;
              const ctA = getCountryByLeagueId(clubA.leagueId);
              const ctB = getCountryByLeagueId(clubB.leagueId);
              const aggA = (l1.played ? l1.awayGoals ?? 0 : 0) + (l2.played ? l2.homeGoals ?? 0 : 0);
              const aggB = (l1.played ? l1.homeGoals ?? 0 : 0) + (l2.played ? l2.awayGoals ?? 0 : 0);
              const winnerId = l2.winnerId;

              return (
                <div
                  key={tieId}
                  className="bg-white dark:bg-[#13161B] p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => onInspectClub(clubA.id)}
                      className={`flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                        winnerId === clubA.id
                          ? 'font-black text-emerald-700 dark:text-emerald-400'
                          : ''
                      }`}
                    >
                      <CountryFlag code={ctA.fifaCode} size="xs" />
                      <ClubBadge club={clubA} size="xs" />
                      <span className="truncate">{clubA.name}</span>
                    </button>

                    <div className="font-mono font-black px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 text-center shrink-0">
                      {l1.played || l2.played ? (
                        <span>
                          {aggA} – {aggB}
                          {l2.penalties
                            ? ` (${l2.penalties.home}-${l2.penalties.away}p)`
                            : ''}
                        </span>
                      ) : (
                        <span className="text-zinc-400">VS</span>
                      )}
                    </div>

                    <button
                      onClick={() => onInspectClub(clubB.id)}
                      className={`flex items-center justify-end gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                        winnerId === clubB.id
                          ? 'font-black text-emerald-700 dark:text-emerald-400'
                          : ''
                      }`}
                    >
                      <span className="truncate text-right">{clubB.name}</span>
                      <ClubBadge club={clubB} size="xs" />
                      <CountryFlag code={ctB.fifaCode} size="xs" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                    <span>
                      Leg 1 ({clubB.shortCode}):{' '}
                      {l1.played ? `${l1.homeGoals}-${l1.awayGoals}` : `Pekan ${l1.matchdayTrigger}`}
                    </span>
                    <span>
                      Leg 2 ({clubA.shortCode}):{' '}
                      {l2.played ? `${l2.homeGoals}-${l2.awayGoals}` : `Pekan ${l2.matchdayTrigger}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    return (
      <section
        key={stage}
        className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
      >
        <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-mono font-bold uppercase text-zinc-500">
          <span>{stageTitle}</span>
          <span>Pekan {stageMatches[0].matchdayTrigger}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
          {stageMatches.map((m) => {
            const h = clubMap.get(m.homeClubId);
            const a = clubMap.get(m.awayClubId);
            if (!h || !a) return null;
            const hCt = getCountryByLeagueId(h.leagueId);
            const aCt = getCountryByLeagueId(a.leagueId);
            return (
              <div
                key={m.id}
                className="bg-white dark:bg-[#13161B] p-3 flex items-center justify-between gap-2 text-xs"
              >
                <button
                  onClick={() => onInspectClub(h.id)}
                  className={`flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                    m.winnerId === h.id ? 'font-black text-emerald-700 dark:text-emerald-400' : ''
                  }`}
                >
                  <CountryFlag code={hCt.fifaCode} size="xs" />
                  <ClubBadge club={h} size="xs" />
                  <span className="truncate">{h.name}</span>
                </button>

                <div className="font-mono font-black px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 text-center shrink-0">
                  {m.played ? (
                    <span>
                      {m.homeGoals} – {m.awayGoals}
                      {m.penalties ? ` (${m.penalties.home}-${m.penalties.away}p)` : ''}
                    </span>
                  ) : (
                    <span className="text-zinc-400">VS</span>
                  )}
                </div>

                <button
                  onClick={() => onInspectClub(a.id)}
                  className={`flex items-center justify-end gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                    m.winnerId === a.id ? 'font-black text-emerald-700 dark:text-emerald-400' : ''
                  }`}
                >
                  <span className="truncate text-right">{a.name}</span>
                  <ClubBadge club={a} size="xs" />
                  <CountryFlag code={aCt.fifaCode} size="xs" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-4">
      {/* Tournament Selector & Sub-tabs */}
      <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {afcTournaments.map((t) => {
              const isUserIn = t.groups.some((g) => g.clubIds.includes(userClubId ?? ''));
              const compLogo = t.logoUrl || `/logos/competitions/${t.id.toLowerCase()}.webp`;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveId(t.id)}
                  className={`px-3.5 py-2 text-xs font-bold border inline-flex items-center gap-2 cursor-pointer ${
                    activeTournament.id === t.id
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white dark:bg-[#181C22] border-zinc-200 dark:border-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  <CompetitionLogo logoUrl={compLogo} name={t.name} size="xs" />
                  <span>{t.shortName}</span>
                  {isUserIn && (
                    <span className="px-1 py-0.5 text-[9px] font-mono bg-emerald-500 text-white">
                      KLUBMU
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['groups', isLeagueStage ? 'League Stage' : 'Klasemen Grup'],
                ['knockout', 'Fase Gugur'],
                ['fixtures', 'Jadwal & Hasil'],
                ['coefficients', 'Ranking Koefisien'],
                ['info', 'Info & Juara'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  tab === k
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-[#181C22] border-zinc-200 dark:border-zinc-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 border-t border-zinc-100 dark:border-zinc-800 pt-2.5">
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
              <strong className="text-zinc-900 dark:text-zinc-100">{activeTournament.name}</strong>{' '}
              • Musim {activeTournament.season} • {activeTournament.formatLabel}
            </div>
          </div>
          <div className="font-mono">
            Hadiah Juara:{' '}
            <strong className="text-emerald-600">
              {formatMoney(activeTournament.prizeChampionEur, currency)}
            </strong>
          </div>
        </div>

        {champClub && (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold">Juara {activeTournament.shortName}:</span>
              <ClubBadge club={champClub} size="xs" />
              <button
                onClick={() => onInspectClub(champClub.id)}
                className="font-black hover:underline cursor-pointer"
              >
                {champClub.name}
              </button>
            </div>
            {runnerClub && (
              <div className="text-[11px] text-zinc-500">
                Runner-up: <strong>{runnerClub.name}</strong>
              </div>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: LEAGUE STAGE (ACLE) / GROUP STANDINGS (ACL2 & ACGL) */}
      {tab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {activeTournament.groups.map((grp) => {
            const rows = computeAfcGroupStandings(activeTournament, grp.id);
            const qualLabel = grp.bestRunnerUpEligible
              ? 'JUARA GRUP (+1 RUNNER-UP TERBAIK)'
              : `TOP ${grp.qualifyTop} LOLOS`;
            return (
              <section
                key={grp.id}
                className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
              >
                <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-mono font-bold uppercase">{grp.name}</h3>
                  <span className="text-[10px] font-mono text-emerald-600 font-bold">
                    {qualLabel}
                  </span>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                      <th className="py-2 pl-3 pr-1 text-left w-7">#</th>
                      <th className="py-2 px-1.5 text-left">Klub</th>
                      <th className="py-2 px-1.5 text-right">M</th>
                      <th className="py-2 px-1.5 text-right">W</th>
                      <th className="py-2 px-1.5 text-right">D</th>
                      <th className="py-2 px-1.5 text-right">L</th>
                      <th className="py-2 px-1.5 text-right">SG</th>
                      <th className="py-2 pl-1.5 pr-3 text-right">PTS</th>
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
                          className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40 ${barClass} ${
                            isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                          }`}
                        >
                          <td className="py-2 pl-2.5 pr-1 font-mono text-zinc-500">{idx + 1}</td>
                          <td className="py-2 px-1.5">
                            <div className="flex items-center gap-1.5">
                              <CountryFlag code={ct.fifaCode} size="xs" />
                              <ClubBadge club={club} size="xs" />
                              <span className="truncate hover:underline">{club.name}</span>
                            </div>
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono">{row.played}</td>
                          <td className="py-2 px-1.5 text-right font-mono">{row.won}</td>
                          <td className="py-2 px-1.5 text-right font-mono">{row.drawn}</td>
                          <td className="py-2 px-1.5 text-right font-mono">{row.lost}</td>
                          <td className="py-2 px-1.5 text-right font-mono">
                            {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                          </td>
                          <td className="py-2 pl-1.5 pr-3 text-right font-mono font-black">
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
            <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
              Menunggu {isLeagueStage ? 'League Stage' : 'Fase Grup'} selesai.
            </div>
          ) : (
            (['FINAL', 'SF', 'QF', 'R16'] as const).map((stage) => {
              const stageMatches = knockoutMatches.filter((m) => m.stage === stage);
              if (stageMatches.length === 0) return null;
              return renderKnockoutStage(stage, stageMatches);
            })
          )}

          {playoffMatches.length > 0 && (
            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
              <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono font-bold uppercase text-zinc-500">
                <span>Hasil Babak Play-off Kualifikasi {activeTournament.shortName}</span>
                <span className="text-[10px] font-normal">
                  {activeTournament.id === 'ACLE'
                    ? 'Kalah otomatis turun ke Fase Grup ACL2'
                    : activeTournament.id === 'ACL2'
                    ? 'Kalah otomatis turun ke Fase Grup ACGL'
                    : 'Pemenang masuk Fase Grup ACGL'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
                {playoffMatches.map((m) => {
                  const h = clubMap.get(m.homeClubId);
                  const a = clubMap.get(m.awayClubId);
                  if (!h || !a) return null;
                  const hCt = getCountryByLeagueId(h.leagueId);
                  const aCt = getCountryByLeagueId(a.leagueId);
                  return (
                    <div
                      key={m.id}
                      className="bg-white dark:bg-[#13161B] p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        onClick={() => onInspectClub(h.id)}
                        className={`flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                          m.winnerId === h.id ? 'font-black text-emerald-700 dark:text-emerald-400' : 'text-zinc-500'
                        }`}
                      >
                        <CountryFlag code={hCt.fifaCode} size="xs" />
                        <ClubBadge club={h} size="xs" />
                        <span className="truncate">{h.name}</span>
                      </button>
                      <div className="font-mono font-black px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-center shrink-0">
                        {m.homeGoals} – {m.awayGoals}
                        {m.penalties ? ` (${m.penalties.home}-${m.penalties.away}p)` : ''}
                      </div>
                      <button
                        onClick={() => onInspectClub(a.id)}
                        className={`flex items-center justify-end gap-1.5 min-w-0 flex-1 cursor-pointer hover:underline ${
                          m.winnerId === a.id ? 'font-black text-emerald-700 dark:text-emerald-400' : 'text-zinc-500'
                        }`}
                      >
                        <span className="truncate text-right">{a.name}</span>
                        <ClubBadge club={a} size="xs" />
                        <CountryFlag code={aCt.fifaCode} size="xs" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: FIXTURES & RESULTS */}
      {tab === 'fixtures' && (
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase">
              Jadwal & Hasil • Pekan {currentTrigger}
            </h3>
            <div className="flex flex-wrap gap-1">
              {triggerOptions.map((tr) => (
                <button
                  key={tr}
                  onClick={() => setSelectedTrigger(tr)}
                  className={`px-2 py-1 text-[10px] font-mono font-bold border cursor-pointer ${
                    currentTrigger === tr
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  P{tr}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {triggerMatches.map((m) => {
              const h = clubMap.get(m.homeClubId);
              const a = clubMap.get(m.awayClubId);
              if (!h || !a) return null;
              const hCt = getCountryByLeagueId(h.leagueId);
              const aCt = getCountryByLeagueId(a.leagueId);
              const isUserMatch = m.homeClubId === userClubId || m.awayClubId === userClubId;
              return (
                <div
                  key={m.id}
                  className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    isUserMatch ? 'bg-emerald-50/60 dark:bg-emerald-950/25' : ''
                  }`}
                >
                  <div className="text-[10px] font-mono text-zinc-400 w-28 shrink-0 truncate">
                    {m.groupId ? m.groupId.split('-')[1] : m.roundName}
                  </div>
                  <button
                    onClick={() => onInspectClub(h.id)}
                    className="flex items-center justify-end gap-1.5 flex-1 min-w-0 cursor-pointer hover:underline"
                  >
                    <span className="truncate font-semibold">{h.name}</span>
                    <ClubBadge club={h} size="xs" />
                    <CountryFlag code={hCt.fifaCode} size="xs" />
                  </button>
                  <div className="font-mono font-black w-20 text-center shrink-0">
                    {m.played ? `${m.homeGoals} – ${m.awayGoals}` : 'vs'}
                  </div>
                  <button
                    onClick={() => onInspectClub(a.id)}
                    className="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer hover:underline"
                  >
                    <CountryFlag code={aCt.fifaCode} size="xs" />
                    <ClubBadge club={a} size="xs" />
                    <span className="truncate font-semibold">{a.name}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 4: AFC MEMBER ASSOCIATION COEFFICIENT RANKING (THOUSAND-SCALE, ROLLING 8 YEARS) */}
      {tab === 'coefficients' && (
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-mono font-bold uppercase">
              Ranking Koefisien Asosiasi AFC (8 Musim)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1">
                <button
                  onClick={() => setCoeffViewMode('compact')}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                    coeffViewMode === 'compact'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  Ringkas
                </button>
                <button
                  onClick={() => setCoeffViewMode('full8')}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                    coeffViewMode === 'full8'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  Lengkap (8 Musim)
                </button>
              </div>
              <div className="flex gap-1">
              {(
                [
                  ['ALL', 'Semua (47)'],
                  ['WEST', 'Barat (25)'],
                  ['EAST', 'Timur (22)'],
                ] as const
              ).map(([rk, label]) => (
                <button
                  key={rk}
                  onClick={() => setCoeffRegionFilter(rk)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                    coeffRegionFilter === rk
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200 dark:border-zinc-700'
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
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                  <th className="py-2 pl-4 pr-1 text-left w-10">AFC</th>
                  <th className="py-2 px-1.5 text-left w-12">Wil.</th>
                  <th className="py-2 px-1.5 text-left">Negara / Zona</th>
                  <th className="py-2 px-1.5 text-right">Wakil</th>
                  <th className="py-2 px-1.5 text-right">
                    {coeffViewMode === 'full8' ? 'M-0 (100%)' : 'Musim Ini'}
                  </th>
                  {coeffViewMode === 'full8' &&
                    [90, 80, 70, 60, 50, 40, 30].map((w, idx) => (
                      <th key={w} className="py-2 px-1.5 text-right whitespace-nowrap">
                        M-{idx + 1} ({w}%)
                      </th>
                    ))}
                  <th className="py-2 px-1.5 text-right">Total 8 Musim</th>
                  <th className="py-2 pl-1.5 pr-4 text-right">Slot Musim Depan</th>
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
                        className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 ${
                          isUserCountry
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/30'
                        }`}
                      >
                        <td className="py-2 pl-4 pr-1 font-mono font-bold text-zinc-500">
                          #{r.overallRank}
                        </td>
                        <td className="py-2 px-1.5 font-mono text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 font-bold ${
                              r.region === 'WEST'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                            }`}
                          >
                            {r.region === 'WEST' ? 'B' : 'T'}#{r.regionRank}
                          </span>
                        </td>
                        <td className="py-2 px-1.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <CountryFlag code={r.fifaCode} size="xs" />
                            <span>{r.countryName}</span>
                            <span className="text-[10px] font-mono text-zinc-400">{r.zone}</span>
                          </div>
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono text-zinc-500">
                          {r.activeClubsCount > 0 ? r.activeClubsCount : '–'}
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono text-emerald-600 font-semibold">
                          {r.currentSeasonPoints > 0
                            ? `+${r.currentSeasonPoints.toLocaleString('id-ID')}`
                            : '0'}
                        </td>
                        {coeffViewMode === 'full8' &&
                          Array.from({ length: 7 }).map((_, idx) => {
                            const val = r.pastSeasons[idx] ?? 0;
                            return (
                              <td
                                key={`past-${idx}`}
                                className="py-2 px-1.5 text-right font-mono text-zinc-500"
                              >
                                {val > 0 ? val.toLocaleString('id-ID') : '–'}
                              </td>
                            );
                          })}
                        <td className="py-2 px-1.5 text-right font-mono font-black">
                          {r.weightedTotal.toLocaleString('id-ID')}
                        </td>
                        <td className="py-2 pl-1.5 pr-4 text-right font-mono text-[10px]">
                          {r.slots.acle + r.slots.acl2 + r.slots.acgl === 0 ? (
                            <span className="text-zinc-400">–</span>
                          ) : (
                            <span className="inline-flex gap-1">
                              {r.slots.acle > 0 && (
                                <span className="px-1.5 py-0.5 bg-emerald-600 text-white font-bold">
                                  E:{r.slots.acleDirect ?? r.slots.acle}+{r.slots.aclePlayoff ?? 0}
                                </span>
                              )}
                              {r.slots.acl2 > 0 && (
                                <span className="px-1.5 py-0.5 bg-sky-600 text-white font-bold">
                                  2:{r.slots.acl2Direct ?? r.slots.acl2}+{r.slots.acl2Playoff ?? 0}
                                </span>
                              )}
                              {r.slots.acgl > 0 && (
                                <span className="px-1.5 py-0.5 bg-amber-500 text-zinc-950 font-bold">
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
          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 text-xs">
            <h3 className="font-mono font-bold uppercase text-zinc-500">
              Hadiah & Format Resmi {activeTournament.shortName}
            </h3>
            <p className="text-zinc-600 dark:text-zinc-400">{activeTournament.formatLabel}</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] text-zinc-500 uppercase font-mono">Juara</div>
                <div className="font-mono font-black text-emerald-600 mt-0.5">
                  {formatMoney(activeTournament.prizeChampionEur, currency)}
                </div>
              </div>
              <div className="p-2.5 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] text-zinc-500 uppercase font-mono">Runner-Up</div>
                <div className="font-mono font-black mt-0.5">
                  {formatMoney(activeTournament.prizeRunnerUpEur, currency)}
                </div>
              </div>
              <div className="p-2.5 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] text-zinc-500 uppercase font-mono">Lolos Knockout</div>
                <div className="font-mono font-black mt-0.5">
                  {formatMoney(activeTournament.prizeKnockoutEur, currency)}
                </div>
              </div>
              <div className="p-2.5 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] text-zinc-500 uppercase font-mono">Menang Laga</div>
                <div className="font-mono font-black mt-0.5">
                  {formatMoney(activeTournament.prizeGroupWinEur, currency)}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <div className="font-mono font-bold uppercase text-[10px] text-zinc-500 mb-2">
                Alokasi Slot Dinamis (Berdasarkan Ranking Koefisien AFC)
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {coeffRankings
                  .filter((r) => r.slots.acle + r.slots.acl2 + r.slots.acgl > 0)
                  .slice(0, 18)
                  .map((r) => (
                    <div
                      key={r.countryCode}
                      className="flex items-center justify-between px-2 py-1 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <CountryFlag code={r.fifaCode} size="xs" />
                        <span className="truncate">{r.countryName}</span>
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                        {r.slots.acle > 0 ? `E:${r.slots.acle} ` : ''}
                        {r.slots.acl2 > 0 ? `2:${r.slots.acl2} ` : ''}
                        {r.slots.acgl > 0 ? `G:${r.slots.acgl}` : ''}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 text-xs">
            <h3 className="font-mono font-bold uppercase text-zinc-500">
              Riwayat Juara {activeTournament.shortName}
            </h3>
            {afcChampionsHistory.filter((h) => h.competitionId === activeTournament.id).length ===
            0 ? (
              <p className="text-zinc-500 py-4">Belum ada riwayat juara.</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {afcChampionsHistory
                  .filter((h) => h.competitionId === activeTournament.id)
                  .map((h, i) => (
                    <div key={`${h.season}-${i}`} className="py-2 flex items-center justify-between">
                      <span className="font-mono font-bold text-zinc-500">{h.season}</span>
                      <span className="font-bold">
                        {h.clubName}
                      </span>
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
