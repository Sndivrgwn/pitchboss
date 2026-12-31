'use client';

import { useMemo, useState } from 'react';
import { AfcContinentalPanel } from '@/components/AfcContinentalPanel';
import { ClubBadge } from '@/components/ClubBadge';
import { ClubRankingPanel } from '@/components/ClubRankingPanel';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { AfcCountryPicker } from '@/components/DbEditorPickers';
import { UefaContinentalPanel } from '@/components/UefaContinentalPanel';
import {
  buildDynamicSlotsByLeague,
  computeAfcCoefficientRankings,
} from '@/lib/competition/afcCoefficientEngine';
import { computeStandings } from '@/lib/competition/competitionEngine';
import {
  describePlayoffFormat,
  formatRankRange,
  getLeagueZoneSpec,
  getRegistrationRuleSummary,
  getTransferWindowDescription,
  getZoneForRank,
} from '@/lib/competition/leagueZones';
import { computeUefaCoefficientRankings } from '@/lib/competition/uefaCoefficientEngine';
import {
  ALL_COUNTRIES,
  getCountryByLeagueId,
  getCountryConfederation,
} from '@/lib/constants/countries';
import { getForeignQuotaRules, isForeignPlayer } from '@/lib/engine/managementEngine';
import { getEffectiveDomesticCups } from '@/lib/db/customDbPatch';
import { getT } from '@/lib/i18n/translations';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import type { StandingRow } from '@/lib/types/game';
import { formatShortDateId, getCupMatchDate, getMatchdayDate } from '@/lib/utils/calendar';
import { formatMoney } from '@/lib/utils/currency';

export function CompetitionsView() {
  const {
    language,
    currency,
    season,
    userClubId,
    currentMatchday,
    leagues,
    clubs,
    players,
    fixtures,
    cupMatches,
    domesticCupConfigs,
    customDbPatch,
    afcTournaments,
    afcCoefficients,
    uefaCoefficients,
    leagueChampionsHistory,
    openClubProfile,
    openPlayerProfile,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      season: s.season,
      userClubId: s.userClubId,
      currentMatchday: s.currentMatchday,
      leagues: s.leagues,
      clubs: s.clubs,
      players: s.players,
      fixtures: s.fixtures,
      cupMatches: s.cupMatches,
      domesticCupConfigs: s.domesticCupConfigs,
      customDbPatch: s.customDbPatch,
      afcTournaments: s.afcTournaments,
      afcCoefficients: s.afcCoefficients,
      uefaCoefficients: s.uefaCoefficients,
      leagueChampionsHistory: s.leagueChampionsHistory,
      openClubProfile: s.openClubProfile,
      openPlayerProfile: s.openPlayerProfile,
    }))
  );

  const dynamicSlotsByLeague = useMemo(
    () =>
      buildDynamicSlotsByLeague(
        computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs)
      ),
    [afcCoefficients, afcTournaments, clubs]
  );
  const uefaCoeffRankings = useMemo(
    () => computeUefaCoefficientRankings(uefaCoefficients),
    [uefaCoefficients]
  );
  const t = getT(language);

  const userClub = clubs.find((c) => c.id === userClubId);
  const initialCountryCode = userClub ? getCountryByLeagueId(userClub.leagueId).code : 'idn';
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(initialCountryCode);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(
    userClub?.leagueId ?? 'idn-liga-1'
  );
  const [showCup, setShowCup] = useState(false);
  const [activeCupIdx, setActiveCupIdx] = useState(0);
  const [cupGroupView, setCupGroupView] = useState<'standings' | 'fixtures'>('standings');
  const [continentalView, setContinentalView] = useState<'NONE' | 'UEFA' | 'AFC'>('NONE');
  const [showRankings, setShowRankings] = useState(false);
  const [subView, setSubView] = useState<'standings' | 'clubStats' | 'fixtures' | 'stats' | 'info'>('standings');
  const [clubStatsSortBy, setClubStatsSortBy] = useState<
    'mv' | 'squadCount' | 'foreignCount' | 'xiOvr' | 'avgOvr' | 'avgAge' | 'wage'
  >('mv');
  const [clubStatsSortDir, setClubStatsSortDir] = useState<'asc' | 'desc'>('desc');
  const [fixtureMd, setFixtureMd] = useState<number>(currentMatchday);
  const setInspectClubId = (cid: string | null) => {
    if (cid) openClubProfile(cid);
  };

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const selectedLeague = leagues.find((l) => l.id === selectedLeagueId) ?? leagues[0];

  const leagueFixtures = useMemo(
    () => fixtures.filter((f) => f.leagueId === selectedLeague?.id),
    [fixtures, selectedLeague]
  );

  const maxMatchday = useMemo(
    () => leagueFixtures.reduce((m, f) => Math.max(m, f.matchday), 1),
    [leagueFixtures]
  );

  const playoffFixtures = useMemo(
    () =>
      fixtures.filter(
        (f) =>
          (f.leagueId === selectedLeague?.id || f.targetLeagueId === selectedLeague?.id) &&
          (f.stage === 'FINAL' ||
            f.stage === 'PROMOTION_PLAYOFF' ||
            f.stage === 'RELEGATION_PLAYOFF')
      ),
    [fixtures, selectedLeague?.id]
  );

  const standingsTables = useMemo(() => {
    if (!selectedLeague) return [];
    if (selectedLeague.format === 'REGIONAL_GROUPS_PLAYOFF' && selectedLeague.groups) {
      return selectedLeague.groups.map((grp) => ({
        title: grp.name,
        rows: computeStandings(
          grp.clubIds,
          leagueFixtures.filter((f) => f.groupId === grp.id && f.stage === 'GROUP')
        ),
        isLiga2Group: true,
      }));
    }
    const clubIds = clubs.filter((c) => c.leagueId === selectedLeague.id).map((c) => c.id);
    return [
      {
        title: selectedLeague.name,
        rows: computeStandings(clubIds, leagueFixtures),
        isLiga2Group: false,
      },
    ];
  }, [selectedLeague, clubs, leagueFixtures]);

  const mdFixtures = useMemo(
    () => leagueFixtures.filter((f) => f.matchday === Math.min(fixtureMd, maxMatchday)),
    [leagueFixtures, fixtureMd, maxMatchday]
  );

  const primaryZoneSpec = useMemo(() => {
    if (!selectedLeague) return null;
    const sampleRows = standingsTables[0]?.rows.length ?? 0;
    const isLiga2 = standingsTables[0]?.isLiga2Group ?? false;
    return getLeagueZoneSpec({
      league: selectedLeague,
      totalRows: sampleRows,
      leagues,
      clubs,
      isLiga2Group: isLiga2,
      afcSlots: dynamicSlotsByLeague[selectedLeague.id],
      uefaCoeffRankings,
    });
  }, [selectedLeague, standingsTables, leagues, clubs, dynamicSlotsByLeague, uefaCoeffRankings]);

  const renderTable = (title: string, rows: StandingRow[], isLiga2Group: boolean) => {
    const zoneSpec = selectedLeague
      ? getLeagueZoneSpec({
          league: selectedLeague,
          totalRows: rows.length,
          leagues,
          clubs,
          isLiga2Group,
          afcSlots: dynamicSlotsByLeague[selectedLeague.id],
          uefaCoeffRankings,
        })
      : null;

    return (
    <div
      key={title}
      className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
    >
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CompetitionLogo
            logoUrl={selectedLeague?.logoUrl}
            name={selectedLeague?.name ?? title}
            size="sm"
          />
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider">{title}</h3>
        </div>
        {zoneSpec && zoneSpec.zones.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {zoneSpec.zones.map((z) => (
              <span
                key={z.id}
                title={`${z.label} (${formatRankRange(z.startRank, z.endRank)})`}
                className={`px-1.5 py-0.5 text-[10px] font-mono font-bold border inline-flex items-center gap-1 ${z.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${z.dotClass}`} />
                <span>{z.shortLabel}</span>
                <span className="opacity-75">{formatRankRange(z.startRank, z.endRank)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
              <th className="py-2 pl-3 pr-1 text-left w-8">{t.competitions.pos}</th>
              <th className="py-2 px-1.5 text-left">{t.competitions.club}</th>
              <th className="py-2 px-1.5 text-right">{t.competitions.played}</th>
              <th className="py-2 px-1.5 text-right">{t.competitions.won}</th>
              <th className="py-2 px-1.5 text-right">{t.competitions.drawn}</th>
              <th className="py-2 px-1.5 text-right">{t.competitions.lost}</th>
              <th className="py-2 px-1.5 text-right hidden sm:table-cell">{t.competitions.gf}</th>
              <th className="py-2 px-1.5 text-right hidden sm:table-cell">{t.competitions.ga}</th>
              <th className="py-2 px-1.5 text-right">{t.competitions.gd}</th>
              <th className="py-2 px-2 text-right">{t.competitions.pts}</th>
              <th className="py-2 pl-1.5 pr-3 text-right hidden md:table-cell">
                {t.competitions.form}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const club = clubMap.get(row.clubId);
              if (!club) return null;
              const isUser = row.clubId === userClubId;
              const rowZone = zoneSpec ? getZoneForRank(idx + 1, zoneSpec) : undefined;
              return (
                <tr
                  key={row.clubId}
                  onClick={() => setInspectClubId(club.id)}
                  className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                    rowZone ? rowZone.borderClass : 'border-l-4 border-l-transparent'
                  } ${isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''}`}
                >
                  <td
                    title={rowZone?.label}
                    className="py-2 pl-2.5 pr-1 font-mono tabular-nums text-zinc-500"
                  >
                    {idx + 1}
                  </td>
                  <td className="py-2 px-1.5">
                    <div className="flex items-center gap-2">
                      <ClubBadge club={club} size="xs" />
                      <span className="truncate hover:underline">{club.name}</span>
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
                  <td className="py-2 px-2 text-right font-mono font-black tabular-nums">
                    {row.points}
                  </td>
                  <td className="py-2 pl-1.5 pr-3 text-right hidden md:table-cell">
                    <div className="inline-flex gap-0.5">
                      {row.form.map((res, fIdx) => (
                        <span
                          key={fIdx}
                          className={`w-4 h-4 text-[9px] font-mono font-bold inline-flex items-center justify-center ${
                            res === 'W'
                              ? 'bg-emerald-600 text-white'
                              : res === 'D'
                              ? 'bg-zinc-400 text-white'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {res}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
    );
  };

  const visibleLeagues = useMemo(
    () => leagues.filter((l) => l.id.startsWith(`${selectedCountryCode}-`)),
    [leagues, selectedCountryCode]
  );
  const availableCountryCodes = useMemo(
    () =>
      new Set(
        ALL_COUNTRIES.filter((ct) =>
          leagues.some((l) => l.id.startsWith(`${ct.code}-`))
        ).map((ct) => ct.code)
      ),
    [leagues]
  );
  const userCountry = userClub ? getCountryByLeagueId(userClub.leagueId) : ALL_COUNTRIES[0];
  const isUefaCareer = getCountryConfederation(userCountry) === 'UEFA';
  const userCountryCupConfigs = useMemo(
    () => getEffectiveDomesticCups(userCountry.code, customDbPatch, domesticCupConfigs),
    [userCountry.code, customDbPatch, domesticCupConfigs]
  );
  const cupTabLabel =
    userCountryCupConfigs.length > 1
      ? `Piala Domestik (${userCountryCupConfigs.length})`
      : userCountry.domesticCupName;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Single-Row Competition Bar (FM Mobile horizontal scroll on small screens) */}
      <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-none p-3 space-y-2.5 lg:space-y-0 lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          {/* Primary Scope: Domestic League / Domestic Cup / Continental (UEFA | AFC) / Rankings */}
          <div className="flex overflow-x-auto no-scrollbar border border-zinc-200 dark:border-zinc-700 rounded-xl sm:rounded-none">
            <button
              onClick={() => {
                setContinentalView('NONE');
                setShowCup(false);
                setShowRankings(false);
              }}
              className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                continentalView === 'NONE' && !showCup && !showRankings
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              Liga Domestik
            </button>
            <button
              onClick={() => {
                setContinentalView('NONE');
                setShowCup(true);
                setShowRankings(false);
              }}
              className={`px-3 py-1.5 text-xs font-bold border-l border-zinc-200 dark:border-zinc-700 whitespace-nowrap shrink-0 cursor-pointer ${
                showCup
                  ? 'bg-amber-500 text-zinc-950'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {cupTabLabel}
            </button>
            {(isUefaCareer ? (['UEFA', 'AFC'] as const) : (['AFC', 'UEFA'] as const)).map((conf) => {
              const isActiveConf = (conf === 'UEFA') === isUefaCareer;
              const selected = continentalView === conf;
              return (
                <button
                  key={conf}
                  onClick={() => {
                    setContinentalView(conf);
                    setShowCup(false);
                    setShowRankings(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-bold border-l border-zinc-200 dark:border-zinc-700 whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-sky-700 text-white'
                      : isActiveConf
                      ? 'text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {conf}
                  {isActiveConf ? ' (Aktif)' : ''}
                </button>
              );
            })}
            <button
              onClick={() => {
                setContinentalView('NONE');
                setShowCup(false);
                setShowRankings(true);
              }}
              className={`px-3 py-1.5 text-xs font-bold border-l border-zinc-200 dark:border-zinc-700 whitespace-nowrap shrink-0 cursor-pointer ${
                showRankings
                  ? 'bg-emerald-600 text-white'
                  : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
              }`}
            >
              Peringkat Klub
            </button>
          </div>

          {/* Country Picker + Tier Switcher (only in Domestic League mode) */}
          {continentalView === 'NONE' && !showCup && !showRankings && (
            <div className="flex flex-wrap items-center gap-2 sm:pl-2 sm:border-l sm:border-zinc-200 sm:dark:border-zinc-800">
              <AfcCountryPicker
                value={selectedCountryCode}
                availableCountryCodes={availableCountryCodes}
                onChange={(code) => {
                  const ct = ALL_COUNTRIES.find((c) => c.code === code);
                  if (!ct) return;
                  setSelectedCountryCode(ct.code);
                  setSelectedLeagueId(ct.tier1LeagueId);
                  setFixtureMd(Math.min(currentMatchday, 34));
                }}
              />

              <div className="flex flex-wrap gap-1">
                {visibleLeagues.map((lg) => (
                  <button
                    key={lg.id}
                    onClick={() => {
                      setSelectedLeagueId(lg.id);
                      setFixtureMd(Math.min(currentMatchday, lg.tier === 1 ? 34 : 19));
                    }}
                    className={`px-3 py-1.5 text-xs font-bold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      selectedLeague?.id === lg.id
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                        : 'bg-white dark:bg-[#181C22] border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="xs" />
                    <span>{lg.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* SubView Switcher */}
        {continentalView === 'NONE' && !showCup && !showRankings && (
        <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
          <button
            onClick={() => setSubView('standings')}
            className={`px-3 py-1.5 rounded-lg sm:rounded-none text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'standings'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800'
            }`}
          >
            {t.competitions.standings}
          </button>
          <button
            onClick={() => setSubView('clubStats')}
            className={`px-3 py-1.5 rounded-lg sm:rounded-none text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'clubStats'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800'
            }`}
          >
            Statistik Klub
          </button>
          <button
            onClick={() => setSubView('fixtures')}
            className={`px-3 py-1.5 rounded-lg sm:rounded-none text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'fixtures'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800'
            }`}
          >
            {t.competitions.fixtures}
          </button>
          <button
            onClick={() => setSubView('stats')}
            className={`px-3 py-1.5 rounded-lg sm:rounded-none text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'stats'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800'
            }`}
          >
            Statistik Liga
          </button>
          <button
            onClick={() => setSubView('info')}
            className={`px-3 py-1.5 rounded-lg sm:rounded-none text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'info'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800'
            }`}
          >
            Info Kompetisi
          </button>
        </div>
        )}
      </div>

      {showRankings ? (
        <ClubRankingPanel onInspectClub={(cid) => setInspectClubId(cid)} />
      ) : continentalView === 'UEFA' ? (
        <UefaContinentalPanel onInspectClub={(cid) => setInspectClubId(cid)} />
      ) : continentalView === 'AFC' ? (
        <AfcContinentalPanel onInspectClub={(cid) => setInspectClubId(cid)} />
      ) : showCup ? (
        /* Domestic Cup(s) Bracket & Group Stage */
        <div className="space-y-4">
          {(() => {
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
                  name: m.cupName ?? cfg?.name ?? userCountry.domesticCupName ?? 'Piala Domestik',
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
              ? 'Piala Super'
              : selectedCup?.format === 'KNOCKOUT_TWO_LEGS'
              ? 'Sistem Gugur 2 Leg'
              : selectedCup?.format === 'GROUP_KNOCKOUT'
              ? 'Fase Grup + Gugur'
              : 'Sistem Gugur 1 Leg';
            const tierEligibilityLabel =
              selectedCup?.eligibleTiers && selectedCup.eligibleTiers.length > 0
                ? selectedCup.eligibleTiers.length === 1
                  ? `Tier ${selectedCup.eligibleTiers[0]}`
                  : `Tier ${selectedCup.eligibleTiers[0]}–${selectedCup.eligibleTiers[selectedCup.eligibleTiers.length - 1]}`
                : null;
            const userInSelectedCup = Boolean(
              userClubId &&
                visibleCupMatches.some(
                  (m) => m.homeClubId === userClubId || m.awayClubId === userClubId
                )
            );

            return (
              <>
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
                          onClick={() => setActiveCupIdx(idx)}
                          className={`px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                            safeCupIdx === idx
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <CompetitionLogo logoUrl={cg.logoUrl} name={cg.name} size="xs" />
                          <span>{cg.name}</span>
                          {hasUser && (
                            <span
                              className={`text-[9px] font-mono px-1 py-0.5 uppercase ${
                                safeCupIdx === idx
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
                  </div>
                )}

                <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <CompetitionLogo
                      logoUrl={selectedCup?.logoUrl}
                      name={selectedCup?.name ?? userCountry.domesticCupName}
                      size="sm"
                    />
                    <div>
                      <div className="font-bold text-sm flex flex-wrap items-center gap-2">
                        <span>
                          {selectedCup?.name ?? userCountry.domesticCupName ?? 'Piala Domestik'}
                        </span>
                        <span className="text-[11px] font-mono font-normal text-zinc-500">
                          ({formatLabel}
                          {tierEligibilityLabel ? ` • ${tierEligibilityLabel}` : ''}
                          {uniqueCupClubCount > 0 ? ` • ${uniqueCupClubCount} Klub` : ''})
                        </span>
                      </div>
                      <div className="text-zinc-500">
                        Dimainkan otomatis di sela jadwal liga • Hadiah Juara:{' '}
                        {formatMoney(
                          selectedCup?.prizeEur ?? userCountry.cupPrizeEur ?? 200_000,
                          currency
                        )}
                        {!userInSelectedCup && visibleCupMatches.length > 0
                          ? ' • Klubmu tidak berpartisipasi di kompetisi ini musim ini.'
                          : '.'}
                      </div>
                    </div>
                  </div>
                </div>

                {visibleCupMatches.length === 0 && (
                  <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
                    Jadwal {selectedCup?.name ?? 'piala ini'} akan dimulai pada musim berikutnya.
                  </div>
                )}

                {[5, 4, 3, 2, 1, 0].map((rIdx) => {
                  const roundMatches = visibleCupMatches.filter((m) => m.roundIndex === rIdx);
                  if (roundMatches.length === 0) return null;

                  // Dedicated Group Stage Standings + Fixtures view for GROUP_KNOCKOUT cups
                  if (rIdx === 0) {
                    const groupMap = new Map<string, typeof roundMatches>();
                    for (const m of roundMatches) {
                      const gKey = m.groupName ?? 'Grup A';
                      const arr = groupMap.get(gKey) ?? [];
                      arr.push(m);
                      groupMap.set(gKey, arr);
                    }
                    const groupNames = Array.from(groupMap.keys()).sort();
                    const triggerMds = Array.from(
                      new Set(roundMatches.map((m) => m.matchdayTrigger))
                    ).sort((a, b) => a - b);

                    return (
                      <section
                        key={rIdx}
                        className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
                      >
                        <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-zinc-500">
                            <span>Fase Grup ({groupNames.length} Grup)</span>
                            <span className="text-zinc-400">•</span>
                            <span>
                              Pekan {triggerMds[0]}
                              {triggerMds.length > 1 ? `–${triggerMds[triggerMds.length - 1]}` : ''}
                            </span>
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setCupGroupView('standings')}
                              className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                                cupGroupView === 'standings'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white dark:bg-[#0B0D10] border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                              }`}
                            >
                              Klasemen Grup
                            </button>
                            <button
                              type="button"
                              onClick={() => setCupGroupView('fixtures')}
                              className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                                cupGroupView === 'fixtures'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white dark:bg-[#0B0D10] border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                              }`}
                            >
                              Jadwal & Hasil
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
                                    className="border border-zinc-200 dark:border-zinc-800 overflow-hidden"
                                  >
                                    <div className="px-3 py-2 bg-zinc-50 dark:bg-[#0E1116] border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                                      <span className="text-xs font-mono font-black uppercase tracking-wider">
                                        {gName}
                                      </span>
                                      <span className="text-[10px] font-mono text-zinc-500">
                                        {gms.filter((x) => x.played).length}/{gms.length} laga
                                      </span>
                                    </div>
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-xs">
                                        <thead>
                                          <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                                            <th className="py-1.5 pl-2.5 pr-1 text-left w-7">#</th>
                                            <th className="py-1.5 px-1 text-left">Klub</th>
                                            <th className="py-1.5 px-1.5 text-right">M</th>
                                            <th className="py-1.5 px-1.5 text-right">Mn</th>
                                            <th className="py-1.5 px-1.5 text-right">S</th>
                                            <th className="py-1.5 px-1.5 text-right">K</th>
                                            <th className="py-1.5 px-1.5 text-right">SG</th>
                                            <th className="py-1.5 pl-1.5 pr-2.5 text-right">Poin</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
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
                                                    ? 'border-l-2 border-l-emerald-500'
                                                    : 'border-l-2 border-l-transparent'
                                                } ${
                                                  isUser
                                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold'
                                                    : ''
                                                }`}
                                              >
                                                <td className="py-1.5 pl-2 pr-1 font-mono text-zinc-500 tabular-nums">
                                                  {idx + 1}
                                                </td>
                                                <td className="py-1.5 px-1">
                                                  <button
                                                    type="button"
                                                    onClick={() => setInspectClubId(c.id)}
                                                    className="flex items-center gap-1.5 min-w-0 hover:underline cursor-pointer text-left"
                                                  >
                                                    <ClubBadge club={c} size="xs" />
                                                    <span className="truncate max-w-[140px] sm:max-w-[190px]">
                                                      {c.name}
                                                    </span>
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
                                                <td className="py-1.5 pl-1.5 pr-2.5 text-right font-mono font-black tabular-nums">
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
                            <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-500">
                              <span className="inline-block w-2.5 h-2.5 bg-emerald-500" />
                              <span>2 tim teratas tiap grup lolos ke Fase Gugur</span>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 space-y-4">
                            {groupNames.map((gName) => {
                              const gms = [...(groupMap.get(gName) ?? [])].sort(
                                (a, b) => a.matchdayTrigger - b.matchdayTrigger
                              );
                              return (
                                <div
                                  key={gName}
                                  className="border border-zinc-200 dark:border-zinc-800"
                                >
                                  <div className="px-3 py-1.5 bg-zinc-50 dark:bg-[#0E1116] border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono font-black uppercase">
                                    {gName}
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
                                    {gms.map((m) => {
                                      const h = clubMap.get(m.homeClubId);
                                      const a = clubMap.get(m.awayClubId);
                                      if (!h || !a) return null;
                                      const isUser = h.id === userClubId || a.id === userClubId;
                                      return (
                                        <div
                                          key={m.id}
                                          className={`px-3 py-2 bg-white dark:bg-[#13161B] flex items-center justify-between gap-2 text-xs ${
                                            isUser
                                              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold'
                                              : ''
                                          }`}
                                        >
                                          <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                                            P{m.matchdayTrigger}
                                          </span>
                                          <button
                                            onClick={() => setInspectClubId(h.id)}
                                            className="flex items-center gap-1.5 min-w-0 flex-1 justify-end cursor-pointer"
                                          >
                                            <span className="truncate">{h.name}</span>
                                            <ClubBadge club={h} size="xs" />
                                          </button>
                                          <div className="font-mono font-black px-2 text-center shrink-0 tabular-nums">
                                            {m.played ? (
                                              <span>
                                                {m.homeGoals}–{m.awayGoals}
                                              </span>
                                            ) : (
                                              <span className="text-zinc-400">vs</span>
                                            )}
                                          </div>
                                          <button
                                            onClick={() => setInspectClubId(a.id)}
                                            className="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer"
                                          >
                                            <ClubBadge club={a} size="xs" />
                                            <span className="truncate">{a.name}</span>
                                          </button>
                                        </div>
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

                  return (
                    <section
                      key={rIdx}
                      className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
                    >
                      <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-mono font-bold uppercase text-zinc-500">
                        <span>{roundMatches[0].roundName}</span>
                        <span>
                          Pekan {roundMatches[0].matchdayTrigger} •{' '}
                          {formatShortDateId(
                            getCupMatchDate(season, roundMatches[0].matchdayTrigger, maxMatchday)
                          )}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-zinc-100 dark:bg-zinc-800">
                        {roundMatches.map((m) => {
                          const h = clubMap.get(m.homeClubId);
                          const a = clubMap.get(m.awayClubId);
                          if (!h || !a) return null;
                          const isUser = h.id === userClubId || a.id === userClubId;
                          return (
                            <div
                              key={m.id}
                              className={`px-4 py-2.5 bg-white dark:bg-[#13161B] flex items-center justify-between gap-2 text-xs ${
                                isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                              }`}
                            >
                              <button
                                onClick={() => setInspectClubId(h.id)}
                                className={`flex items-center gap-1.5 min-w-0 flex-1 justify-end cursor-pointer ${
                                  m.winnerId === h.id ? 'font-black text-emerald-700 dark:text-emerald-400' : ''
                                }`}
                              >
                                <span className="truncate">{h.name}</span>
                                <ClubBadge club={h} size="xs" />
                              </button>
                              <div className="font-mono font-black px-2 text-center shrink-0">
                                {m.played ? (
                                  <span>
                                    {m.homeGoals}–{m.awayGoals}
                                    {m.penalties ? ` (${m.penalties.home}-${m.penalties.away}p)` : ''}
                                  </span>
                                ) : (
                                  <span className="text-zinc-400">
                                    {m.groupName ? m.groupName.replace('Grup ', 'G') : m.leg ? `L${m.leg}` : 'vs'}
                                  </span>
                                )}
                              </div>
                              <button
                                onClick={() => setInspectClubId(a.id)}
                                className={`flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer ${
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
                  );
                })}
              </>
            );
          })()}
        </div>
      ) : subView === 'standings' ? (
        <div className="space-y-5">
          {leagueFixtures.length === 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              <strong>Mode Simulasi Ringan:</strong> Liga ini tidak disimulasikan secara penuh musim ini karena tidak memiliki wakil di fase utama kompetisi {isUefaCareer ? 'UEFA' : 'AFC'}.
            </div>
          )}
          <div
            className={`grid grid-cols-1 ${
              standingsTables.length > 1 ? 'xl:grid-cols-2' : ''
            } gap-5`}
          >
            {standingsTables.map((tb) => renderTable(tb.title, tb.rows, tb.isLiga2Group))}
          </div>

          {/* Zone Legend */}
          {primaryZoneSpec && primaryZoneSpec.zones.length > 0 && (
            <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 px-4 py-3 space-y-2">
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
                {primaryZoneSpec.zones.map((z) => (
                  <span key={z.id} className="flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 inline-block shrink-0 ${z.dotClass}`} />
                    <span className="font-semibold">{z.label}</span>
                    <span className="text-zinc-400">
                      ({formatRankRange(z.startRank, z.endRank)} • {z.count} tim)
                    </span>
                  </span>
                ))}
              </div>
              {primaryZoneSpec.relegationNote && (
                <div className="text-[10px] font-mono text-zinc-400">
                  * {primaryZoneSpec.relegationNote}
                </div>
              )}
            </div>
          )}

          {/* Promotion / Relegation Playoff Box (Indonesia Liga 2 & All European/Multi-Tier Playoffs) */}
          {(selectedLeague?.format === 'REGIONAL_GROUPS_PLAYOFF' || playoffFixtures.length > 0) && (
            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                  {t.competitions.playoffs}
                </h3>
                {playoffFixtures.length > 0 && (
                  <span className="text-[10px] font-mono text-zinc-400">
                    {playoffFixtures.length} Laga
                  </span>
                )}
              </div>
              {playoffFixtures.length === 0 ? (
                <p className="text-xs text-zinc-500">{t.competitions.noPlayoffsYet}</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {playoffFixtures.map((pf) => {
                    const h = clubMap.get(pf.homeClubId);
                    const a = clubMap.get(pf.awayClubId);
                    if (!h || !a) return null;
                    const isUserTie = h.id === userClubId || a.id === userClubId;
                    return (
                      <div
                        key={pf.id}
                        className={`border p-3 space-y-2 ${
                          isUserTie
                            ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase font-bold text-emerald-600 dark:text-emerald-400 truncate">
                            {pf.roundLabel ?? pf.stage.replace('_', ' ')}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                            P{pf.matchday}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="truncate">{h.name}</span>
                          <span className="font-mono font-black px-2 tabular-nums">
                            {pf.played ? `${pf.homeGoals} - ${pf.awayGoals}` : 'vs'}
                          </span>
                          <span className="truncate text-right">{a.name}</span>
                        </div>
                        {pf.penalties && (
                          <div className="text-[10px] font-mono text-center text-zinc-500">
                            Penalti: {pf.penalties.home} – {pf.penalties.away}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      ) : subView === 'stats' ? (
        /* League Player Stats: Top Scorers, Top Assists, Best Rating */
        (() => {
          const leagueClubSet = new Set(
            clubs.filter((c) => c.leagueId === selectedLeague?.id).map((c) => c.id)
          );
          const leaguePlayers = players.filter((p) => p.clubId && leagueClubSet.has(p.clubId));
          const topGoals = [...leaguePlayers]
            .filter((p) => p.seasonStats.goals > 0)
            .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.seasonStats.avgRating - a.seasonStats.avgRating)
            .slice(0, 10);
          const topAssists = [...leaguePlayers]
            .filter((p) => p.seasonStats.assists > 0)
            .sort((a, b) => b.seasonStats.assists - a.seasonStats.assists || b.seasonStats.avgRating - a.seasonStats.avgRating)
            .slice(0, 10);
          const topRatings = [...leaguePlayers]
            .filter((p) => p.seasonStats.appearances > 0)
            .sort((a, b) => b.seasonStats.avgRating - a.seasonStats.avgRating)
            .slice(0, 10);

          const renderStatCard = (
            title: string,
            list: typeof leaguePlayers,
            valFn: (p: (typeof leaguePlayers)[number]) => string
          ) => (
            <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                {title}
              </div>
              {list.length === 0 ? (
                <div className="p-6 text-xs text-zinc-400 text-center">Belum ada data statistik.</div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {list.map((p, idx) => {
                    const c = p.clubId ? clubMap.get(p.clubId) : undefined;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openPlayerProfile(p.id)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-zinc-400 w-5">{idx + 1}.</span>
                          {c && <ClubBadge club={c} size="xs" />}
                          <div className="min-w-0">
                            <div className="font-semibold truncate group-hover:underline group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                              {p.name}
                            </div>
                            <div className="text-[10px] font-mono text-zinc-400">
                              {c?.shortCode} • {p.position} • {p.seasonStats.appearances} main
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-black text-sm tabular-nums">{valFn(p)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );

          return (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {renderStatCard('Top Skor Liga', topGoals, (p) => `${p.seasonStats.goals}`)}
              {renderStatCard('Top Assist Liga', topAssists, (p) => `${p.seasonStats.assists}`)}
              {renderStatCard('Rating Tertinggi', topRatings, (p) => p.seasonStats.avgRating.toFixed(2))}
            </div>
          );
        })()
      ) : subView === 'info' && selectedLeague ? (
        /* Competition Info, Rules, Stats & Champions History */
        (() => {
          const leagueClubsList = clubs.filter((c) => c.leagueId === selectedLeague.id);
          const playedLeagueFixes = leagueFixtures.filter((f) => f.played);
          const totalGoals = playedLeagueFixes.reduce(
            (sum, f) => sum + (f.homeGoals ?? 0) + (f.awayGoals ?? 0),
            0
          );
          const avgGoals =
            playedLeagueFixes.length > 0 ? (totalGoals / playedLeagueFixes.length).toFixed(2) : '0.00';

          const allRows = standingsTables.flatMap((tb) => tb.rows);
          const bestAttack = [...allRows].sort((a, b) => b.goalsFor - a.goalsFor)[0];
          const bestDefense = [...allRows]
            .filter((r) => r.played > 0)
            .sort((a, b) => a.goalsAgainst - b.goalsAgainst)[0];

          const champs = leagueChampionsHistory.filter((ch) => ch.leagueId === selectedLeague.id);
          const leagueCountry = getCountryByLeagueId(selectedLeague.id);
          const leagueConf = getCountryConfederation(leagueCountry);
          const regSummary = getRegistrationRuleSummary(leagueCountry, selectedLeague.tier);
          const actualMatchdays =
            maxMatchday > 1
              ? maxMatchday
              : selectedLeague.format === 'REGIONAL_GROUPS_PLAYOFF'
              ? 18
              : Math.max(1, (leagueClubsList.length - 1) * 2);
          const infoZoneSpec = getLeagueZoneSpec({
            league: selectedLeague,
            totalRows: Math.max(1, standingsTables[0]?.rows.length ?? leagueClubsList.length),
            leagues,
            clubs,
            isLiga2Group: selectedLeague.format === 'REGIONAL_GROUPS_PLAYOFF',
            afcSlots: dynamicSlotsByLeague[selectedLeague.id],
            uefaCoeffRankings,
          });
          const playoffDesc = describePlayoffFormat(infoZoneSpec.playoffFormat);
          const transferWindowDesc = getTransferWindowDescription(
            leagueCountry,
            selectedLeague.tier
          );
          const continentalZones = infoZoneSpec.zones.filter((z) =>
            ['ucl', 'uel', 'uecl', 'acle', 'acl2', 'acgl'].includes(z.id)
          );

          return (
            <div className="space-y-5">
              {/* Rules & Overview Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Jumlah Peserta</div>
                  <div className="text-2xl font-mono font-black mt-1">
                    {leagueClubsList.length} Klub
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Divisi Tier {selectedLeague.tier} • {leagueCountry.name} ({leagueConf})
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    Regulasi Skuad / Asing
                  </div>
                  <div className="text-xl font-mono font-black text-emerald-600 dark:text-emerald-400 mt-1">
                    {regSummary.title}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    {regSummary.detail}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    {selectedLeague.tier === 1
                      ? 'Kualifikasi & Degradasi'
                      : 'Promosi & Degradasi'}
                  </div>
                  <div className="text-xl font-mono font-black mt-1">
                    {selectedLeague.tier === 1
                      ? `${continentalZones.reduce((s, z) => s + z.count, 0)} ${leagueConf} / ${
                          infoZoneSpec.directRelegation + infoZoneSpec.relegationPlayoff
                        } Turun`
                      : `${infoZoneSpec.directPromotion}${
                          infoZoneSpec.promotionPlayoff > 0
                            ? ` (+${infoZoneSpec.promotionPlayoff} PO)`
                            : ''
                        } Naik / ${infoZoneSpec.directRelegation}${
                          infoZoneSpec.relegationPlayoff > 0
                            ? ` (+${infoZoneSpec.relegationPlayoff} PO)`
                            : ''
                        } Turun`}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {selectedLeague.format === 'ROUND_ROBIN'
                      ? `Double Round-Robin (${actualMatchdays} Pekan)`
                      : '2 Grup Wilayah + Playoff & Final'}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    Produktivitas Gol
                  </div>
                  <div className="text-2xl font-mono font-black mt-1">{avgGoals}</div>
                  <div className="text-[11px] text-zinc-500">
                    {totalGoals} gol dari {playedLeagueFixes.length} laga
                  </div>
                </div>
              </div>

              {/* Qualification / Promotion / Relegation Breakdown */}
              {infoZoneSpec.zones.length > 0 && (
                <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                    Alokasi Zona Klasemen ({selectedLeague.name})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {infoZoneSpec.zones.map((z) => (
                      <div
                        key={z.id}
                        className={`p-3 border flex items-center justify-between gap-2 text-xs ${z.badgeClass}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${z.dotClass}`} />
                          <span className="font-bold truncate">{z.label}</span>
                        </div>
                        <span className="font-mono font-black shrink-0">
                          {formatRankRange(z.startRank, z.endRank)} ({z.count})
                        </span>
                      </div>
                    ))}
                  </div>
                  {playoffDesc && (
                    <div className="text-xs text-zinc-500">
                      <strong className="text-zinc-700 dark:text-zinc-300">Format Playoff:</strong>{' '}
                      {playoffDesc}
                    </div>
                  )}
                </section>
              )}

              {/* Season Summary & Champions History */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-6 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                    Regulasi &amp; Statistik Musim Ini
                  </h3>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-zinc-500">Format Kompetisi</span>
                      <span className="font-semibold text-right">
                        {selectedLeague.format === 'ROUND_ROBIN'
                          ? `Kandang-Tandang (${actualMatchdays} Pekan)`
                          : 'Grup Barat & Timur (18 Pekan) + Playoff'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-zinc-500">Aturan Tie-Breaker</span>
                      <span className="font-mono text-right">Poin → H2H → SG → GM</span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-zinc-500">Bursa Transfer</span>
                      <span className="font-mono text-right">{transferWindowDesc}</span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-zinc-500">Serangan Terbaik</span>
                      <span className="font-semibold">
                        {bestAttack && bestAttack.played > 0
                          ? `${clubMap.get(bestAttack.clubId)?.name} (${bestAttack.goalsFor} gol)`
                          : '—'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-zinc-500">Pertahanan Terbaik</span>
                      <span className="font-semibold">
                        {bestDefense
                          ? `${clubMap.get(bestDefense.clubId)?.name} (${bestDefense.goalsAgainst} kebobolan)`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="lg:col-span-6 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                    Riwayat Juara {selectedLeague.name}
                  </h3>
                  {champs.length === 0 ? (
                    <p className="text-xs text-zinc-400">Belum ada riwayat juara tercatat.</p>
                  ) : (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                      {champs.map((ch, idx) => {
                        const c = clubMap.get(ch.clubId);
                        return (
                          <div
                            key={`${ch.season}-${idx}`}
                            onClick={() => c && setInspectClubId(c.id)}
                            className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40 px-1"
                          >
                            <span className="font-mono font-bold text-zinc-500">{ch.season}</span>
                            <div className="flex items-center gap-2 font-bold">
                              {c && <ClubBadge club={c} size="xs" />}
                              <span>{ch.clubName}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          );
        })()
      ) : (
        /* Fixtures Subview */
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
          <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <button
              onClick={() => setFixtureMd((m) => Math.max(1, m - 1))}
              disabled={fixtureMd <= 1}
              className="px-3 py-1 text-xs font-mono font-bold border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
            >
              ← Prev
            </button>
            <div className="text-xs font-mono font-bold uppercase text-center">
              <div>
                {t.common.matchday} {Math.min(fixtureMd, maxMatchday)} / {maxMatchday}
              </div>
              <div className="text-[10px] font-normal text-zinc-500">
                {formatShortDateId(
                  getMatchdayDate(season, Math.min(fixtureMd, maxMatchday), maxMatchday)
                )}
              </div>
            </div>
            <button
              onClick={() => setFixtureMd((m) => Math.min(maxMatchday, m + 1))}
              disabled={fixtureMd >= maxMatchday}
              className="px-3 py-1 text-xs font-mono font-bold border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
            >
              Next →
            </button>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {mdFixtures.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                Liga ini tidak disimulasikan musim ini (tidak ada wakil di fase utama AFC).
              </div>
            ) : (
              mdFixtures.map((f) => {
                const h = clubMap.get(f.homeClubId);
                const a = clubMap.get(f.awayClubId);
                if (!h || !a) return null;
                const isUserMatch = f.homeClubId === userClubId || f.awayClubId === userClubId;
                return (
                  <div
                    key={f.id}
                    className={`px-3 sm:px-4 py-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 text-xs ${
                      isUserMatch ? 'bg-emerald-50/60 dark:bg-emerald-950/25 font-bold' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setInspectClubId(h.id)}
                      className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 cursor-pointer hover:underline"
                    >
                      <span className="truncate text-right">{h.name}</span>
                      <span className="shrink-0">
                        <ClubBadge club={h} size="xs" />
                      </span>
                    </button>
                    <div className="text-center font-mono font-black shrink-0">
                      {f.played ? (
                        <span className="inline-flex items-center justify-center whitespace-nowrap min-w-[54px] px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 tabular-nums">
                          {f.homeGoals} - {f.awayGoals}
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center whitespace-nowrap min-w-[44px] text-zinc-400">
                          vs
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectClubId(a.id)}
                      className="flex items-center justify-start gap-1.5 sm:gap-2 min-w-0 cursor-pointer hover:underline"
                    >
                      <span className="shrink-0">
                        <ClubBadge club={a} size="xs" />
                      </span>
                      <span className="truncate text-left">{a.name}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* CLUB SQUAD & MARKET VALUE STATS TABLE */}
      {continentalView === 'NONE' && !showCup && !showRankings && subView === 'clubStats' && selectedLeague && (
        (() => {
          const lgClubs = clubs.filter((c) => c.leagueId === selectedLeague.id);
          const foreignMax = getForeignQuotaRules(selectedLeague.id).maxRegistered;
          const toggleSort = (
            field: 'mv' | 'squadCount' | 'foreignCount' | 'xiOvr' | 'avgOvr' | 'avgAge' | 'wage'
          ) => {
            if (clubStatsSortBy === field) {
              setClubStatsSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
            } else {
              setClubStatsSortBy(field);
              setClubStatsSortDir(field === 'avgAge' ? 'asc' : 'desc');
            }
          };
          const dir = clubStatsSortDir === 'asc' ? 1 : -1;
          const rows = lgClubs
            .map((c) => {
              const sq = players.filter((p) => p.clubId === c.id);
              const sortedOvr = sq.map((p) => p.overall).sort((a, b) => b - a);
              const top11 = sortedOvr.slice(0, 11);
              const xiOvr =
                top11.length > 0
                  ? Number((top11.reduce((s, v) => s + v, 0) / top11.length).toFixed(1))
                  : 0;
              const avgOvr =
                sq.length > 0
                  ? Number((sq.reduce((s, p) => s + p.overall, 0) / sq.length).toFixed(1))
                  : 0;
              const avgAge =
                sq.length > 0
                  ? Number((sq.reduce((s, p) => s + p.age, 0) / sq.length).toFixed(1))
                  : 0;
              const foreignCount = sq.filter((p) =>
                isForeignPlayer(p.nationality, c.leagueId)
              ).length;
              const mv = sq.reduce((s, p) => s + p.marketValue, 0);
              const wage = sq.reduce((s, p) => s + p.wage, 0);
              return { club: c, squadCount: sq.length, foreignCount, xiOvr, avgOvr, avgAge, mv, wage };
            })
            .sort((a, b) => (a[clubStatsSortBy] - b[clubStatsSortBy]) * dir);

          return (
            <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CompetitionLogo
                    logoUrl={selectedLeague.logoUrl}
                    name={selectedLeague.name}
                    size="sm"
                  />
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider">
                    Statistik Skuad &amp; Valuasi — {selectedLeague.name}
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-zinc-500">
                  {rows.length} Klub • Klik header untuk urutkan
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500 select-none">
                      <th className="py-2 pl-3 pr-1 text-left w-8">#</th>
                      <th className="py-2 px-1.5 text-left">Klub</th>
                      <th
                        onClick={() => toggleSort('squadCount')}
                        className="py-2 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        Pemain {clubStatsSortBy === 'squadCount' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('foreignCount')}
                        className="py-2 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        Asing {clubStatsSortBy === 'foreignCount' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('xiOvr')}
                        className="py-2 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        OVR XI {clubStatsSortBy === 'xiOvr' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('avgOvr')}
                        className="py-2 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        Avg OVR {clubStatsSortBy === 'avgOvr' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('avgAge')}
                        className="py-2 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        Avg Usia {clubStatsSortBy === 'avgAge' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('mv')}
                        className="py-2 px-1.5 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        Total MV {clubStatsSortBy === 'mv' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('wage')}
                        className="py-2 pl-1.5 pr-3 text-right cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        Gaji/Mgg {clubStatsSortBy === 'wage' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => {
                      const isUser = r.club.id === userClubId;
                      return (
                        <tr
                          key={r.club.id}
                          onClick={() => setInspectClubId(r.club.id)}
                          className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                            isUser ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold' : ''
                          }`}
                        >
                          <td className="py-2 pl-3 pr-1 font-mono tabular-nums text-zinc-500">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-1.5">
                            <div className="flex items-center gap-2">
                              <ClubBadge club={r.club} size="xs" />
                              <span className="truncate hover:underline">{r.club.name}</span>
                            </div>
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                            {r.squadCount}
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            {r.foreignCount}
                            <span className="text-zinc-400 text-[10px]">/{foreignMax}</span>
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                            {r.xiOvr}
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                            {r.avgOvr}
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono tabular-nums text-zinc-500">
                            {r.avgAge}
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono font-bold tabular-nums">
                            {formatMoney(r.mv, currency)}
                          </td>
                          <td className="py-2 pl-1.5 pr-3 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                            {formatMoney(r.wage, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()
      )}
    </div>
  );
}
