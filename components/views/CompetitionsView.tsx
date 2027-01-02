'use client';

import { useMemo, useState } from 'react';
import { Award, Calendar, ChevronLeft, ChevronRight, Star, Target } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { AfcContinentalPanel } from '@/components/AfcContinentalPanel';
import { ClubBadge } from '@/components/ClubBadge';
import { ClubRankingPanel } from '@/components/ClubRankingPanel';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CompetitionCupPanel } from '@/components/competitions/CompetitionCupPanel';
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
import { getEffectiveDomesticCups } from '@/lib/db/customDbPatch';
import { getForeignQuotaRules, isForeignPlayer } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import type { LanguageCode, StandingRow } from '@/lib/types/game';
import { formatMatchDateLabel, getMatchdayDate } from '@/lib/utils/calendar';
import { formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';

function localizeZoneText(text: string, language: LanguageCode): string {
  if (language !== 'en') return text;
  return text
    .replace(/Kualifikasi UEFA Champions League/gi, 'UEFA Champions League Qualifying')
    .replace(/Degradasi ke divisi amatir\/regional/gi, 'Relegation to amateur/regional division')
    .replace(/Juara Grup & Promosi/gi, 'Group Winner & Promotion')
    .replace(/Juara Liga/gi, 'League Champion')
    .replace(/Zona Degradasi/gi, 'Relegation Zone')
    .replace(/Playoff Deg\./gi, 'Releg. Playoff')
    .replace(/Playoff Degradasi/gi, 'Relegation Playoff')
    .replace(/Playoff Promosi/gi, 'Promotion Playoff')
    .replace(/Degradasi Langsung/gi, 'Direct Relegation')
    .replace(/Promosi Langsung/gi, 'Direct Promotion')
    .replace(/Degradasi/gi, 'Relegation')
    .replace(/Promosi/gi, 'Promotion')
    .replace(/Juara/gi, 'Champion');
}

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

  const t = getT(language);
  const comp = t.competitions;
  const d = t.dashboard;
  const tr = t.transfers;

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

  const userClub = clubs.find((c) => c.id === userClubId);
  const initialCountryCode = userClub ? getCountryByLeagueId(userClub.leagueId).code : 'idn';
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(initialCountryCode);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(
    userClub?.leagueId ?? 'idn-liga-1'
  );
  const [showCup, setShowCup] = useState(false);
  const [continentalView, setContinentalView] = useState<'NONE' | 'UEFA' | 'AFC'>('NONE');
  const [showRankings, setShowRankings] = useState(false);
  const [subView, setSubView] = useState<'standings' | 'clubStats' | 'fixtures' | 'stats' | 'info'>(
    'standings'
  );
  const [clubStatsSortBy, setClubStatsSortBy] = useState<
    'mv' | 'squadCount' | 'foreignCount' | 'xiOvr' | 'avgOvr' | 'avgAge' | 'wage'
  >('mv');
  const [clubStatsSortDir, setClubStatsSortDir] = useState<'asc' | 'desc'>('desc');
  const [fixtureMd, setFixtureMd] = useState<number>(currentMatchday);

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

  const safeFixtureMd = Math.min(Math.max(1, fixtureMd), maxMatchday);
  const mdFixtures = useMemo(
    () => leagueFixtures.filter((f) => f.matchday === safeFixtureMd),
    [leagueFixtures, safeFixtureMd]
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

  const visibleLeagues = useMemo(
    () => leagues.filter((l) => l.id.startsWith(`${selectedCountryCode}-`)),
    [leagues, selectedCountryCode]
  );
  const availableCountryCodes = useMemo(
    () =>
      new Set(
        ALL_COUNTRIES.filter((ct) => leagues.some((l) => l.id.startsWith(`${ct.code}-`))).map(
          (ct) => ct.code
        )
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
      ? `${comp.scopeDomesticCup} (${userCountryCupConfigs.length})`
      : userCountry.domesticCupName;

  const isDomesticLeagueMode = continentalView === 'NONE' && !showCup && !showRankings;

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
        className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CompetitionLogo
              logoUrl={selectedLeague?.logoUrl}
              name={selectedLeague?.name ?? title}
              size="sm"
            />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
              {title}
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
            {rows.length} {comp.clubsUnit}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                <th className="py-2.5 pl-3 pr-1 text-left w-8">{comp.pos}</th>
                <th className="py-2.5 px-1.5 text-left">{comp.club}</th>
                <th className="py-2.5 px-1.5 text-right">{comp.played}</th>
                <th className="py-2.5 px-1.5 text-right">{comp.won}</th>
                <th className="py-2.5 px-1.5 text-right">{comp.drawn}</th>
                <th className="py-2.5 px-1.5 text-right">{comp.lost}</th>
                <th className="py-2.5 px-1.5 text-right hidden sm:table-cell">{comp.gf}</th>
                <th className="py-2.5 px-1.5 text-right hidden sm:table-cell">{comp.ga}</th>
                <th className="py-2.5 px-1.5 text-right">{comp.gd}</th>
                <th className="py-2.5 px-2 text-right">{comp.pts}</th>
                <th className="py-2.5 pl-1.5 pr-3 text-right hidden md:table-cell">{comp.form}</th>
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
                    onClick={() => openClubProfile(club.id)}
                    className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/50 transition-colors ${
                      rowZone ? rowZone.borderClass : 'border-l-4 border-l-transparent'
                    } ${isUser ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold' : ''}`}
                  >
                    <td
                      title={rowZone ? localizeZoneText(rowZone.label, language) : undefined}
                      className="py-2 pl-2.5 pr-1 font-mono tabular-nums text-[#475569] dark:text-zinc-400"
                    >
                      {idx + 1}
                    </td>
                    <td className="py-2 px-1.5">
                      <div className="flex items-center gap-2">
                        <ClubBadge club={club} size="xs" />
                        <span className="truncate text-[#0F172A] dark:text-zinc-100 hover:underline">
                          {club.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                      {row.played}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {row.won}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {row.drawn}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {row.lost}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300 hidden sm:table-cell">
                      {row.goalsFor}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300 hidden sm:table-cell">
                      {row.goalsAgainst}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                      {row.points}
                    </td>
                    <td className="py-2 pl-1.5 pr-3 text-right hidden md:table-cell">
                      <div className="inline-flex gap-0.5">
                        {row.form.map((res, fIdx) => {
                          const code =
                            res === 'W' ? d.winShort : res === 'D' ? d.drawShort : d.lossShort;
                          return (
                            <span
                              key={fIdx}
                              className={`w-4 h-4 text-[9px] font-mono font-bold inline-flex items-center justify-center ${
                                res === 'W'
                                  ? 'bg-emerald-600 text-white'
                                  : res === 'D'
                                  ? 'bg-slate-500 text-white'
                                  : 'bg-red-600 text-white'
                              }`}
                            >
                              {code}
                            </span>
                          );
                        })}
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

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Structured 2-Row Competition Navigation Header */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 divide-y divide-[#E2E8F0] dark:divide-zinc-800">
        {/* Row 1: Primary Scope Bar */}
        <div className="p-3 flex overflow-x-auto no-scrollbar gap-1.5">
          <button
            type="button"
            onClick={() => {
              setContinentalView('NONE');
              setShowCup(false);
              setShowRankings(false);
            }}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isDomesticLeagueMode
                ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            {comp.scopeDomesticLeague}
          </button>

          <button
            type="button"
            onClick={() => {
              setContinentalView('NONE');
              setShowCup(true);
              setShowRankings(false);
            }}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showCup
                ? 'bg-amber-500 text-[#0F172A] border-amber-500'
                : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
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
                type="button"
                onClick={() => {
                  setContinentalView(conf);
                  setShowCup(false);
                  setShowRankings(false);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 text-xs font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-sky-700 text-white border-sky-700'
                    : isActiveConf
                    ? 'border-[#CBD5E1] dark:border-zinc-700 text-sky-800 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30'
                    : 'border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {conf}
                {isActiveConf ? ` ${comp.activeTag}` : ''}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setContinentalView('NONE');
              setShowCup(false);
              setShowRankings(true);
            }}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showRankings
                ? 'bg-[#059669] text-white border-[#059669]'
                : 'border-[#CBD5E1] dark:border-zinc-700 text-emerald-800 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
            }`}
          >
            {comp.scopeRankings}
          </button>
        </div>

        {/* Row 2: Country + League Tier Selector (Full width so 7-tier nations like England never clip sub-tabs) */}
        {isDomesticLeagueMode && (
          <div className="p-3 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center gap-2">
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
            <div className="flex flex-wrap gap-1.5">
              {visibleLeagues.map((lg) => (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => {
                    setSelectedLeagueId(lg.id);
                    setFixtureMd(Math.min(currentMatchday, lg.tier === 1 ? 34 : 19));
                  }}
                  className={`px-3 py-1.5 text-xs font-bold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    selectedLeague?.id === lg.id
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                      : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="xs" />
                  <span>{lg.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Row 3: Domestic League Sub-View Tabs (Always 100% visible, never clipped) */}
        {isDomesticLeagueMode && (
          <div className="px-3 py-2.5 bg-white dark:bg-[#13161B] flex flex-wrap gap-1.5">
            {(
              [
                { id: 'standings', label: comp.standings },
                { id: 'clubStats', label: comp.tabClubStats },
                { id: 'fixtures', label: comp.fixtures },
                { id: 'stats', label: comp.tabLeagueStats },
                { id: 'info', label: comp.tabInfo },
              ] as const
            ).map((sv) => (
              <button
                key={sv.id}
                type="button"
                onClick={() => setSubView(sv.id)}
                className={`px-3 py-1.5 text-xs font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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

      {/* Main Content Area */}
      {showRankings ? (
        <ClubRankingPanel onInspectClub={openClubProfile} />
      ) : continentalView === 'UEFA' ? (
        <UefaContinentalPanel onInspectClub={openClubProfile} />
      ) : continentalView === 'AFC' ? (
        <AfcContinentalPanel onInspectClub={openClubProfile} />
      ) : showCup ? (
        <CompetitionCupPanel
          language={language}
          currency={currency}
          season={season}
          userClubId={userClubId}
          userCountry={userCountry}
          userCountryCupConfigs={userCountryCupConfigs}
          cupMatches={cupMatches}
          clubMap={clubMap}
          maxMatchday={maxMatchday}
          onInspectClub={openClubProfile}
        />
      ) : subView === 'standings' ? (
        <div className="space-y-5">
          {leagueFixtures.length === 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-950 dark:text-amber-200">
              <strong>{comp.lightSimTitle}</strong>{' '}
              {comp.lightSimDesc.replace('{conf}', isUefaCareer ? 'UEFA' : 'AFC')}
            </div>
          )}

          <div
            className={`grid grid-cols-1 ${
              standingsTables.length > 1 ? 'xl:grid-cols-2' : ''
            } gap-5`}
          >
            {standingsTables.map((tb) => renderTable(tb.title, tb.rows, tb.isLiga2Group))}
          </div>

          {/* Single Clean Zone Legend (No duplication in table headers) */}
          {primaryZoneSpec && primaryZoneSpec.zones.length > 0 && (
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 px-4 py-3 space-y-2">
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-mono text-[#0F172A] dark:text-zinc-200">
                {primaryZoneSpec.zones.map((z) => (
                  <span key={z.id} className="inline-flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 inline-block shrink-0 ${z.dotClass}`} />
                    <span className="font-semibold">{localizeZoneText(z.label, language)}</span>
                    <span className="text-[#475569] dark:text-zinc-400">
                      ({formatRankRange(z.startRank, z.endRank)} • {z.count}{' '}
                      {language === 'en' ? (z.count === 1 ? 'team' : 'teams') : comp.teamsUnit})
                    </span>
                  </span>
                ))}
              </div>
              {primaryZoneSpec.relegationNote && (
                <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                  * {localizeZoneText(primaryZoneSpec.relegationNote, language)}
                </div>
              )}
            </div>
          )}

          {/* Playoffs Box */}
          {(selectedLeague?.format === 'REGIONAL_GROUPS_PLAYOFF' || playoffFixtures.length > 0) && (
            <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
                  {comp.playoffs}
                </h3>
                {playoffFixtures.length > 0 && (
                  <span className="text-xs font-mono text-[#475569] dark:text-zinc-400">
                    {playoffFixtures.length} {comp.matchesUnit}
                  </span>
                )}
              </div>
              {playoffFixtures.length === 0 ? (
                <p className="text-xs text-[#475569] dark:text-zinc-400">{comp.noPlayoffsYet}</p>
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
                            : 'border-[#E2E8F0] dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase font-bold text-emerald-700 dark:text-emerald-400 truncate">
                            {pf.roundLabel ?? pf.stage.replace('_', ' ')}
                          </span>
                          <span className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 shrink-0">
                            {t.nav.matchdayShortPrefix}
                            {pf.matchday}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A] dark:text-white">
                          <span className="truncate">{h.name}</span>
                          <span className="font-mono font-black px-2 tabular-nums">
                            {pf.played ? `${pf.homeGoals} – ${pf.awayGoals}` : 'vs'}
                          </span>
                          <span className="truncate text-right">{a.name}</span>
                        </div>
                        {pf.penalties && (
                          <div className="text-[11px] font-mono text-center text-[#475569] dark:text-zinc-400">
                            {comp.penaltiesLabel}: {pf.penalties.home} – {pf.penalties.away}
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
      ) : subView === 'clubStats' && selectedLeague ? (
        /* Fixed: Cleanly renders ONLY Club Stats without Fixtures above it! */
        (() => {
          const lgClubs = clubs.filter((c) => c.leagueId === selectedLeague.id);
          const foreignMax = getForeignQuotaRules(selectedLeague.id).maxRegistered;
          const toggleSort = (
            field: 'mv' | 'squadCount' | 'foreignCount' | 'xiOvr' | 'avgOvr' | 'avgAge' | 'wage'
          ) => {
            if (clubStatsSortBy === field) {
              setClubStatsSortDir((dir) => (dir === 'desc' ? 'asc' : 'desc'));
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
            <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CompetitionLogo
                    logoUrl={selectedLeague.logoUrl}
                    name={selectedLeague.name}
                    size="sm"
                  />
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
                    {comp.clubStatsTitle} — {selectedLeague.name}
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                  {comp.clubStatsHint.replace('{count}', String(rows.length))}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 select-none">
                      <th className="py-2.5 pl-3 pr-1 text-left w-8">#</th>
                      <th className="py-2.5 px-1.5 text-left">{comp.club}</th>
                      <th
                        onClick={() => toggleSort('squadCount')}
                        className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                      >
                        {comp.colPlayers}{' '}
                        {clubStatsSortBy === 'squadCount' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('foreignCount')}
                        className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                      >
                        {comp.colForeign}{' '}
                        {clubStatsSortBy === 'foreignCount' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('xiOvr')}
                        className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                      >
                        {comp.colOvrXi}{' '}
                        {clubStatsSortBy === 'xiOvr' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('avgOvr')}
                        className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                      >
                        {comp.colAvgOvr}{' '}
                        {clubStatsSortBy === 'avgOvr' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('avgAge')}
                        className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                      >
                        {comp.colAvgAge}{' '}
                        {clubStatsSortBy === 'avgAge' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('mv')}
                        className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                      >
                        {comp.colTotalMv}{' '}
                        {clubStatsSortBy === 'mv' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th
                        onClick={() => toggleSort('wage')}
                        className="py-2.5 pl-1.5 pr-3 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                      >
                        {comp.colWageWk}{' '}
                        {clubStatsSortBy === 'wage' ? (clubStatsSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => {
                      const isUser = r.club.id === userClubId;
                      return (
                        <tr
                          key={r.club.id}
                          onClick={() => openClubProfile(r.club.id)}
                          className={`border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/50 transition-colors ${
                            isUser ? 'bg-emerald-50/80 dark:bg-emerald-950/30 font-bold' : ''
                          }`}
                        >
                          <td className="py-2.5 pl-3 pr-1 font-mono tabular-nums text-[#475569] dark:text-zinc-400">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-1.5">
                            <div className="flex items-center gap-2">
                              <ClubBadge club={r.club} size="xs" />
                              <span className="truncate text-[#0F172A] dark:text-zinc-100 hover:underline">
                                {r.club.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                            {r.squadCount}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                            {r.foreignCount}
                            <span className="text-[#475569] dark:text-zinc-400 text-[10px] font-normal">
                              /{foreignMax}
                            </span>
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                            {r.xiOvr}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                            {r.avgOvr}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-400">
                            {r.avgAge}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                            {formatMoney(r.mv, currency)}
                          </td>
                          <td className="py-2.5 pl-1.5 pr-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400 font-semibold">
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
      ) : subView === 'stats' ? (
        /* League Player Stats */
        (() => {
          const leagueClubSet = new Set(
            clubs.filter((c) => c.leagueId === selectedLeague?.id).map((c) => c.id)
          );
          const leaguePlayers = players.filter((p) => p.clubId && leagueClubSet.has(p.clubId));
          const topGoals = [...leaguePlayers]
            .filter((p) => p.seasonStats.goals > 0)
            .sort(
              (a, b) =>
                b.seasonStats.goals - a.seasonStats.goals ||
                b.seasonStats.avgRating - a.seasonStats.avgRating
            )
            .slice(0, 10);
          const topAssists = [...leaguePlayers]
            .filter((p) => p.seasonStats.assists > 0)
            .sort(
              (a, b) =>
                b.seasonStats.assists - a.seasonStats.assists ||
                b.seasonStats.avgRating - a.seasonStats.avgRating
            )
            .slice(0, 10);
          const topRatings = [...leaguePlayers]
            .filter((p) => p.seasonStats.appearances > 0)
            .sort((a, b) => b.seasonStats.avgRating - a.seasonStats.avgRating)
            .slice(0, 10);

          const renderStatCard = (
            title: string,
            Icon: typeof Target,
            list: typeof leaguePlayers,
            valFn: (p: (typeof leaguePlayers)[number]) => string
          ) => (
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
                <Icon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{title}</span>
              </div>
              {list.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-1.5">
                  <Icon className="w-6 h-6 mx-auto text-slate-300 dark:text-zinc-700" />
                  <p className="text-xs text-[#475569] dark:text-zinc-400">{comp.noStatsYet}</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {list.map((p, idx) => {
                    const c = p.clubId ? clubMap.get(p.clubId) : undefined;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openPlayerProfile(p.id)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-left hover:bg-slate-50 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[#475569] dark:text-zinc-400 w-5 tabular-nums">
                            {idx + 1}.
                          </span>
                          {c && <ClubBadge club={c} size="xs" />}
                          <div className="min-w-0">
                            <div className="font-bold text-[#0F172A] dark:text-white truncate group-hover:underline group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                              {p.name}
                            </div>
                            <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                              {c?.shortCode} • {p.position} • {p.seasonStats.appearances}{' '}
                              {comp.appsUnit}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-black text-sm tabular-nums text-[#0F172A] dark:text-white">
                          {valFn(p)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );

          return (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {renderStatCard(comp.topScorersLeague, Target, topGoals, (p) => `${p.seasonStats.goals}`)}
              {renderStatCard(comp.topAssistsLeague, Award, topAssists, (p) => `${p.seasonStats.assists}`)}
              {renderStatCard(comp.topRatingsLeague, Star, topRatings, (p) =>
                p.seasonStats.avgRating.toFixed(2)
              )}
            </div>
          );
        })()
      ) : subView === 'info' && selectedLeague ? (
        /* League Info & Champions History */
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
          const regSummary = getRegistrationRuleSummary(leagueCountry, selectedLeague.tier, language);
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
          const playoffDesc = describePlayoffFormat(infoZoneSpec.playoffFormat, language);
          const transferWindowDesc = getTransferWindowDescription(leagueCountry, selectedLeague.tier);
          const continentalZones = infoZoneSpec.zones.filter((z) =>
            ['ucl', 'uel', 'uecl', 'acle', 'acl2', 'acgl'].includes(z.id)
          );

          return (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
                  <div className="text-[11px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                    {comp.infoParticipants}
                  </div>
                  <div className="text-2xl font-mono font-black text-[#0F172A] dark:text-white mt-1 tabular-nums">
                    {leagueClubsList.length} {comp.clubsUnit}
                  </div>
                  <div className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                    {comp.infoTierLabel.replace('{tier}', String(selectedLeague.tier))} •{' '}
                    {getCountryName(leagueCountry.fifaCode, language)} ({leagueConf})
                  </div>
                </div>

                <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
                  <div className="text-[11px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                    {comp.infoSquadRules}
                  </div>
                  <div className="text-xl font-mono font-black text-emerald-700 dark:text-emerald-400 mt-1">
                    {regSummary.title}
                  </div>
                  <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5">
                    {regSummary.detail}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
                  <div className="text-[11px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                    {selectedLeague.tier === 1 ? comp.infoQualReleg : comp.infoPromoReleg}
                  </div>
                  <div className="text-xl font-mono font-black text-[#0F172A] dark:text-white mt-1 tabular-nums">
                    {selectedLeague.tier === 1
                      ? `${continentalZones.reduce((s, z) => s + z.count, 0)} ${leagueConf} / ${
                          infoZoneSpec.directRelegation + infoZoneSpec.relegationPlayoff
                        } ${comp.infoDown}`
                      : `${infoZoneSpec.directPromotion}${
                          infoZoneSpec.promotionPlayoff > 0
                            ? ` (+${infoZoneSpec.promotionPlayoff} PO)`
                            : ''
                        } ${comp.infoUp} / ${infoZoneSpec.directRelegation}${
                          infoZoneSpec.relegationPlayoff > 0
                            ? ` (+${infoZoneSpec.relegationPlayoff} PO)`
                            : ''
                        } ${comp.infoDown}`}
                  </div>
                  <div className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                    {selectedLeague.format === 'ROUND_ROBIN'
                      ? comp.infoRoundRobin.replace('{mds}', String(actualMatchdays))
                      : comp.infoRegionalGroups}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
                  <div className="text-[11px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
                    {comp.infoGoalProd}
                  </div>
                  <div className="text-2xl font-mono font-black text-[#0F172A] dark:text-white mt-1 tabular-nums">
                    {avgGoals}
                  </div>
                  <div className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                    {comp.infoGoalsFromMatches
                      .replace('{goals}', String(totalGoals))
                      .replace('{matches}', String(playedLeagueFixes.length))}
                  </div>
                </div>
              </div>

              {infoZoneSpec.zones.length > 0 && (
                <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
                    {comp.infoZoneAlloc} ({selectedLeague.name})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {infoZoneSpec.zones.map((z) => (
                      <div
                        key={z.id}
                        className={`p-3 border flex items-center justify-between gap-2 text-xs ${z.badgeClass}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${z.dotClass}`} />
                          <span className="font-bold truncate">
                            {localizeZoneText(z.label, language)}
                          </span>
                        </div>
                        <span className="font-mono font-black shrink-0 tabular-nums">
                          {formatRankRange(z.startRank, z.endRank)} ({z.count})
                        </span>
                      </div>
                    ))}
                  </div>
                  {playoffDesc && (
                    <div className="text-xs text-[#475569] dark:text-zinc-400">
                      <strong className="text-[#0F172A] dark:text-zinc-200">
                        {comp.infoPlayoffFormat}
                      </strong>{' '}
                      {playoffDesc}
                    </div>
                  )}
                </section>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-6 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
                    {comp.infoRulesStats}
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#475569] dark:text-zinc-400">{comp.infoCompFormat}</span>
                      <span className="font-semibold text-[#0F172A] dark:text-zinc-100 text-right">
                        {selectedLeague.format === 'ROUND_ROBIN'
                          ? comp.infoHomeAway.replace('{mds}', String(actualMatchdays))
                          : comp.infoGroupsPlayoff}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#475569] dark:text-zinc-400">{comp.infoTieBreaker}</span>
                      <span className="font-mono text-[#0F172A] dark:text-zinc-100 text-right">
                        {comp.infoTieBreakerVal}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#475569] dark:text-zinc-400">
                        {comp.infoTransferWindow}
                      </span>
                      <span className="font-mono text-[#0F172A] dark:text-zinc-100 text-right">
                        {transferWindowDesc}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#475569] dark:text-zinc-400">{comp.infoBestAttack}</span>
                      <span className="font-semibold text-[#0F172A] dark:text-zinc-100">
                        {bestAttack && bestAttack.played > 0
                          ? `${clubMap.get(bestAttack.clubId)?.name} (${bestAttack.goalsFor} ${comp.infoGoalsUnit})`
                          : '—'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#475569] dark:text-zinc-400">
                        {comp.infoBestDefense}
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-zinc-100">
                        {bestDefense
                          ? `${clubMap.get(bestDefense.clubId)?.name} (${bestDefense.goalsAgainst} ${comp.infoConcededUnit})`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="lg:col-span-6 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
                    {comp.infoChampionsHistory} — {selectedLeague.name}
                  </h3>
                  {champs.length === 0 ? (
                    <p className="text-xs text-[#475569] dark:text-zinc-400">
                      {comp.infoNoChampions}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
                      {champs.map((ch, idx) => {
                        const c = clubMap.get(ch.clubId);
                        return (
                          <div
                            key={`${ch.season}-${idx}`}
                            onClick={() => c && openClubProfile(c.id)}
                            className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/40 px-1"
                          >
                            <span className="font-mono font-bold text-[#475569] dark:text-zinc-400">
                              {ch.season}
                            </span>
                            <div className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-white">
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
        /* Fixtures Subview with Current MD Quick-Jump */
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
          <div className="p-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setFixtureMd((m) => Math.max(1, m - 1))}
              disabled={safeFixtureMd <= 1}
              className="px-3 py-1.5 text-xs font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{tr.prev}</span>
            </button>

            <div className="text-xs font-mono font-bold uppercase text-center flex flex-col items-center">
              <div className="text-[#0F172A] dark:text-white">
                {t.common.matchday} {safeFixtureMd} / {maxMatchday}
              </div>
              <div className="text-[11px] font-normal text-[#475569] dark:text-zinc-400 normal-case">
                {formatMatchDateLabel(getMatchdayDate(season, safeFixtureMd, maxMatchday), language)}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {safeFixtureMd !== Math.min(currentMatchday, maxMatchday) && (
                <button
                  type="button"
                  onClick={() => setFixtureMd(Math.min(currentMatchday, maxMatchday))}
                  className="px-2.5 py-1.5 text-xs font-mono font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Calendar className="w-3 h-3" />
                  <span>{comp.currentMdBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFixtureMd((m) => Math.min(maxMatchday, m + 1))}
                disabled={safeFixtureMd >= maxMatchday}
                className="px-3 py-1.5 text-xs font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{tr.next}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
            {mdFixtures.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#475569] dark:text-zinc-400">
                {comp.lightSimDesc.replace('{conf}', isUefaCareer ? 'UEFA' : 'AFC')}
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
                    className={`px-3 sm:px-4 py-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/30 transition-colors ${
                      isUserMatch ? 'bg-emerald-50/70 dark:bg-emerald-950/25 font-bold' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openClubProfile(h.id)}
                      className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 cursor-pointer hover:underline text-[#0F172A] dark:text-zinc-100"
                    >
                      <span className="truncate text-right">{h.name}</span>
                      <span className="shrink-0">
                        <ClubBadge club={h} size="xs" />
                      </span>
                    </button>
                    <div className="text-center font-mono font-black shrink-0">
                      {f.played ? (
                        <span className="inline-flex items-center justify-center whitespace-nowrap min-w-[54px] px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-white tabular-nums">
                          {f.homeGoals} – {f.awayGoals}
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center whitespace-nowrap min-w-[44px] text-[#475569] dark:text-zinc-400">
                          vs
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openClubProfile(a.id)}
                      className="flex items-center justify-start gap-1.5 sm:gap-2 min-w-0 cursor-pointer hover:underline text-[#0F172A] dark:text-zinc-100"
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
    </div>
  );
}
