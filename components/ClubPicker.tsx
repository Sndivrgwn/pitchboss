'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  ChevronRight,
  Database,
  FolderOpen,
  Globe,
  Info,
  Moon,
  Play,
  PlusCircle,
  Search,
  Star,
  Sun,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import { APP_VERSION, CHANGELOG } from '@/lib/constants/changelog';
import {
  AFC_ZONES_ORDER,
  UEFA_ZONES_ORDER,
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryRegistrationRule,
  type ContinentZone,
} from '@/lib/constants/countries';
import { isPatchNonEmpty } from '@/lib/db/customDbPatch';
import { getForeignQuotaRules } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';
import { getCountryName, getCountrySearchText } from '@/lib/utils/flags';

const DbEditorModal = dynamic(
  () => import('@/components/DbEditorModal').then((m) => m.DbEditorModal),
  { ssr: false }
);

type PickerScreen = 'menu' | 'saves' | 'leagues' | 'clubs';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

export function ClubPicker() {
  const {
    baseDb,
    loadingBaseDb,
    customDbPatch,
    saveSlots,
    language,
    currency,
    theme,
    setTheme,
    setLanguage,
    startNewCareer,
    loadCareer,
    deleteCareer,
  } = useGameStore(
    useShallow((s) => ({
      baseDb: s.baseDb,
      loadingBaseDb: s.loadingBaseDb,
      customDbPatch: s.customDbPatch,
      saveSlots: s.saveSlots,
      language: s.language,
      currency: s.currency,
      theme: s.theme,
      setTheme: s.setTheme,
      setLanguage: s.setLanguage,
      startNewCareer: s.startNewCareer,
      loadCareer: s.loadCareer,
      deleteCareer: s.deleteCareer,
    }))
  );
  const t = getT(language);
  const hm = t.home;
  const numLocale = language === 'en' ? 'en-US' : 'id-ID';

  const shortZoneLabels: Record<ContinentZone, string> = {
    AFF: 'AFF',
    EAFF: 'EAFF',
    WAFF: 'WAFF',
    CAFA: 'CAFA',
    SAFF: 'SAFF',
    UEFA_WEST: hm.zoneWest,
    UEFA_SOUTH: hm.zoneSouth,
    UEFA_CENTRAL: hm.zoneCentral,
    UEFA_NORTH: hm.zoneNorth,
    UEFA_EAST: hm.zoneEast,
  };

  const [screen, setScreen] = useState<PickerScreen>('menu');
  const [selectedConfederation, setSelectedConfederation] = useState<'ALL' | 'UEFA' | 'AFC'>('UEFA');
  const [selectedZone, setSelectedZone] = useState<ContinentZone | 'ALL'>('ALL');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('eng');
  const [mobileShowPyramid, setMobileShowPyramid] = useState(false);
  const [leagueSearch, setLeagueSearch] = useState('');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(null);
  const [clubSearch, setClubSearch] = useState('');
  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [managerNameInput, setManagerNameInput] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const managerName = managerNameInput ?? hm.defaultManagerName;

  // Modals
  const [dbEditorOpen, setDbEditorOpen] = useState(false);
  const [hallOfFameOpen, setHallOfFameOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [pendingDeleteSlotId, setPendingDeleteSlotId] = useState<string | null>(null);
  const pendingDeleteSlot = saveSlots.find((s) => s.id === pendingDeleteSlotId) ?? null;

  const latestSave = saveSlots[0] ?? null;

  // Escape key closes open Home modals
  useEffect(() => {
    if (!hallOfFameOpen && !aboutOpen && !pendingDeleteSlotId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHallOfFameOpen(false);
        setAboutOpen(false);
        setPendingDeleteSlotId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hallOfFameOpen, aboutOpen, pendingDeleteSlotId]);

  const leagueCards = useMemo(() => {
    if (!baseDb) return [];
    const playersByClub = new Map<string, number[]>();
    for (const p of baseDb.players) {
      if (!p.clubId) continue;
      let arr = playersByClub.get(p.clubId);
      if (!arr) {
        arr = [];
        playersByClub.set(p.clubId, arr);
      }
      arr.push(p.overall);
    }

    const q = leagueSearch.trim().toLowerCase();
    return baseDb.leagues
      .map((lg) => {
        const ct = getCountryByLeagueId(lg.id);
        const lgClubs = baseDb.clubs.filter((c) => c.leagueId === lg.id);
        const avgRep =
          lgClubs.length > 0
            ? Math.round(lgClubs.reduce((s, c) => s + c.reputation, 0) / lgClubs.length)
            : 55;
        let xiSum = 0;
        let xiClubs = 0;
        for (const c of lgClubs) {
          const ovrs = playersByClub.get(c.id);
          if (ovrs && ovrs.length > 0) {
            const top11 = [...ovrs].sort((a, b) => b - a).slice(0, 11);
            xiSum += top11.reduce((s, v) => s + v, 0) / top11.length;
            xiClubs += 1;
          }
        }
        const avgOvr = xiClubs > 0 ? Math.round(xiSum / xiClubs) : avgRep;
        const stars =
          avgOvr >= 75
            ? 5
            : avgOvr >= 70
            ? 4.5
            : avgOvr >= 66
            ? 4
            : avgOvr >= 62
            ? 3.5
            : avgOvr >= 58
            ? 3
            : avgOvr >= 54
            ? 2.5
            : 2;
        return {
          league: lg,
          country: ct,
          localizedCountryName: getCountryName(ct.fifaCode, language),
          countrySearchText: getCountrySearchText(ct.fifaCode, ct.name),
          clubCount: lgClubs.length,
          avgOvr,
          avgRep,
          stars,
          foreignQuota: getForeignQuotaRules(lg.id),
        };
      })
      .filter((item) => {
        if (item.clubCount === 0) return false;
        if (
          selectedConfederation !== 'ALL' &&
          getCountryConfederation(item.country) !== selectedConfederation
        ) {
          return false;
        }
        if (selectedZone !== 'ALL' && item.country.zone !== selectedZone) return false;
        if (!q) return true;
        return item.league.name.toLowerCase().includes(q) || item.countrySearchText.includes(q);
      })
      .sort((a, b) => b.avgOvr - a.avgOvr || a.league.tier - b.league.tier);
  }, [baseDb, selectedConfederation, selectedZone, leagueSearch, language]);

  const countryGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        country: (typeof leagueCards)[number]['country'];
        localizedName: string;
        leagues: typeof leagueCards;
        topOvr: number;
        totalClubs: number;
        tierCount: number;
      }
    >();
    for (const card of leagueCards) {
      const code = card.country.code;
      let grp = map.get(code);
      if (!grp) {
        grp = {
          country: card.country,
          localizedName: card.localizedCountryName,
          leagues: [],
          topOvr: card.avgOvr,
          totalClubs: 0,
          tierCount: 0,
        };
        map.set(code, grp);
      }
      grp.leagues.push(card);
      grp.topOvr = Math.max(grp.topOvr, card.avgOvr);
      grp.totalClubs += card.clubCount;
    }
    const list = Array.from(map.values());
    for (const grp of list) {
      grp.leagues.sort(
        (a, b) => a.league.tier - b.league.tier || a.league.name.localeCompare(b.league.name)
      );
      grp.tierCount = new Set(grp.leagues.map((l) => l.league.tier)).size;
    }
    return list.sort(
      (a, b) =>
        b.topOvr - a.topOvr ||
        b.tierCount - a.tierCount ||
        a.localizedName.localeCompare(b.localizedName)
    );
  }, [leagueCards]);

  const activeCountryGroup = useMemo(() => {
    return (
      countryGroups.find((g) => g.country.code === selectedCountryCode) ?? countryGroups[0] ?? null
    );
  }, [countryGroups, selectedCountryCode]);

  const leagueClubs = useMemo(() => {
    if (!baseDb || !selectedLeagueId) return [];
    const q = clubSearch.trim().toLowerCase();
    return baseDb.clubs
      .filter((c) => {
        if (c.leagueId !== selectedLeagueId) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.shortCode.toLowerCase().includes(q) ||
          (c.city ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.reputation - a.reputation);
  }, [baseDb, selectedLeagueId, clubSearch]);

  const activeLeague = baseDb?.leagues.find((l) => l.id === selectedLeagueId);
  const selectedClub = baseDb?.clubs.find((c) => c.id === selectedClubId);
  const selectedClubStats = useMemo(() => {
    if (!baseDb || !selectedClubId) return { totalMV: 0, xiOvr: 0, squadCount: 0 };
    const sq = baseDb.players.filter((p) => p.clubId === selectedClubId);
    const totalMV = sq.reduce((sum, p) => sum + p.marketValue, 0);
    const top11 = [...sq].sort((a, b) => b.overall - a.overall).slice(0, 11);
    const xiOvr =
      top11.length > 0 ? Math.round(top11.reduce((s, p) => s + p.overall, 0) / top11.length) : 60;
    return { totalMV, xiOvr, squadCount: sq.length };
  }, [baseDb, selectedClubId]);

  const handleSelectLeague = (leagueId: string) => {
    setSelectedLeagueId(leagueId);
    setClubSearch('');
    const clubsInLg = baseDb?.clubs
      .filter((c) => c.leagueId === leagueId)
      .sort((a, b) => b.reputation - a.reputation);
    setSelectedClubId(clubsInLg?.[0]?.id ?? '');
    setScreen('clubs');
  };

  const handleStart = async () => {
    if (!selectedClubId || starting) return;
    setStarting(true);
    await startNewCareer(selectedClubId, managerName);
    setStarting(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B0D10] text-[#0F172A] dark:text-zinc-100">
      {/* Top Bar */}
      <header className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-white dark:bg-[#111418]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setScreen('menu');
              setSelectedLeagueId(null);
            }}
            className={`flex items-center gap-2.5 cursor-pointer text-left ${FOCUS_RING}`}
          >
            <div className="w-8 h-8 bg-[#059669] text-white flex items-center justify-center font-mono font-black text-sm tracking-tighter">
              PB
            </div>
            <div>
              <h1 className="font-black tracking-tight text-sm sm:text-base leading-none text-[#0F172A] dark:text-white">
                PITCHBOSS
              </h1>
              <p className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 mt-0.5">
                {t.appTagline}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
              className={`px-2.5 py-1.5 text-xs font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              {language.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className={`p-2 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${FOCUS_RING}`}
              aria-label={t.nav.toggleTheme}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* ==================== SCREEN 1: MAIN MENU ==================== */}
        {screen === 'menu' && (
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Hero Broadcast Banner */}
            <section className="relative overflow-hidden bg-[#0F172A] text-white border border-slate-800 p-6 sm:p-10">
              <div
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 80% 25%, #059669 0%, transparent 50%), repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 64px)',
                }}
              />
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold uppercase tracking-widest">
                    <Trophy className="w-3 h-3" />
                    <span>{hm.heroBadge.replace('{season}', baseDb?.season ?? '2025/2026')}</span>
                  </div>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-none">
                    PITCH<span className="text-emerald-400">BOSS</span>
                  </h2>
                </div>

                <div className="flex flex-col sm:items-end gap-2 shrink-0">
                  {latestSave ? (
                    <button
                      type="button"
                      onClick={() => loadCareer(latestSave.id)}
                      className={`w-full sm:w-auto px-6 py-3.5 bg-[#059669] hover:bg-[#047857] text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${FOCUS_RING}`}
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>{hm.continueClub.replace('{club}', latestSave.clubName)}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setScreen('leagues')}
                      className={`w-full sm:w-auto px-6 py-3.5 bg-[#059669] hover:bg-[#047857] text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${FOCUS_RING}`}
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>{hm.startNewGame}</span>
                    </button>
                  )}
                  {latestSave && (
                    <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                      {latestSave.season} • {t.common.matchday} {latestSave.matchday}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* Primary Game Menu Tile Grid */}
            <section className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => setScreen('leagues')}
                className={`group bg-white dark:bg-[#13161B] border-2 border-[#E2E8F0] dark:border-zinc-800 hover:border-[#059669] dark:hover:border-emerald-400 p-5 text-left transition-all cursor-pointer space-y-3 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 bg-[#059669] text-white flex items-center justify-center">
                  <PlusCircle className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight text-[#0F172A] dark:text-white group-hover:text-[#059669] dark:group-hover:text-emerald-400">
                    {hm.tileNewGame}
                  </div>
                  <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5 tabular-nums">
                    {hm.tileLeaguesCount.replace('{count}', String(baseDb?.leagues.length ?? 0))}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setScreen('saves')}
                className={`group bg-white dark:bg-[#13161B] border-2 border-[#E2E8F0] dark:border-zinc-800 hover:border-sky-600 dark:hover:border-sky-400 p-5 text-left transition-all cursor-pointer space-y-3 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 bg-sky-600 text-white flex items-center justify-center">
                  <FolderOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight text-[#0F172A] dark:text-white group-hover:text-sky-700 dark:group-hover:text-sky-400">
                    {hm.tileLoadGame.replace('{count}', String(saveSlots.length))}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setHallOfFameOpen(true)}
                className={`group bg-white dark:bg-[#13161B] border-2 border-[#E2E8F0] dark:border-zinc-800 hover:border-amber-500 dark:hover:border-amber-400 p-5 text-left transition-all cursor-pointer space-y-3 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 bg-amber-500 text-slate-950 flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight text-[#0F172A] dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-400">
                    {hm.tileHallOfFame}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDbEditorOpen(true)}
                className={`group bg-white dark:bg-[#13161B] border-2 border-[#E2E8F0] dark:border-zinc-800 hover:border-[#0F172A] dark:hover:border-white p-5 text-left transition-all cursor-pointer space-y-3 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 bg-[#0F172A] dark:bg-zinc-800 text-white flex items-center justify-center">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
                    <span>{hm.tileDbEditor}</span>
                    {isPatchNonEmpty(customDbPatch) && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 bg-[#059669] text-white">
                        {t.common.activeBadge}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
                className={`group bg-white dark:bg-[#13161B] border-2 border-[#E2E8F0] dark:border-zinc-800 hover:border-[#0F172A] dark:hover:border-white p-5 text-left transition-all cursor-pointer space-y-3 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 bg-slate-200 dark:bg-zinc-800 text-[#0F172A] dark:text-white flex items-center justify-center">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight text-[#0F172A] dark:text-white">
                    {language === 'id' ? 'Bahasa Indonesia' : 'English'}
                  </div>
                  <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5">
                    ID / EN
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAboutOpen(true)}
                className={`group bg-white dark:bg-[#13161B] border-2 border-[#E2E8F0] dark:border-zinc-800 hover:border-[#0F172A] dark:hover:border-white p-5 text-left transition-all cursor-pointer space-y-3 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 bg-slate-200 dark:bg-zinc-800 text-[#0F172A] dark:text-white flex items-center justify-center">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight text-[#0F172A] dark:text-white">
                    {hm.tileAbout}
                  </div>
                  <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5">
                    v{APP_VERSION}
                  </div>
                </div>
              </button>
            </section>
          </div>
        )}

        {/* ==================== SCREEN 2: SAVED CAREERS ==================== */}
        {screen === 'saves' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setScreen('menu')}
                  className={`p-2 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <h2 className="text-lg font-black tracking-tight text-[#0F172A] dark:text-white">
                  {t.common.savedCareers} ({saveSlots.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setScreen('leagues')}
                className={`px-3.5 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                {hm.newGameBtn}
              </button>
            </div>

            {saveSlots.length === 0 ? (
              <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-10 text-center space-y-3">
                <p className="text-sm text-[#475569] dark:text-zinc-400">{hm.noSavedDesc}</p>
                <button
                  type="button"
                  onClick={() => setScreen('leagues')}
                  className={`px-4 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer ${FOCUS_RING}`}
                >
                  {hm.startNewCareerBtn}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {saveSlots.map((slot) => {
                  const clubPreview =
                    slot.clubPreview ?? baseDb?.clubs.find((c) => c.id === slot.clubId);
                  return (
                    <div
                      key={slot.id}
                      className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {clubPreview && <ClubBadge club={clubPreview} size="md" />}
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#0F172A] dark:text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{slot.clubName}</span>
                            {slot.isCustomDb && (
                              <span className="text-[9px] font-mono px-1 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 shrink-0 font-bold">
                                Custom DB
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#475569] dark:text-zinc-400 font-mono tabular-nums">
                            {slot.season} • {t.common.matchday} {slot.matchday}
                          </div>
                          <div className="text-[11px] text-[#475569] dark:text-zinc-400 truncate">
                            {slot.leagueName}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => loadCareer(slot.id)}
                          className={`px-3 py-1.5 bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${FOCUS_RING}`}
                        >
                          <Play className="w-3 h-3" />
                          <span>{t.common.continue}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteSlotId(slot.id)}
                          className={`p-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] hover:text-red-600 hover:border-red-300 transition-colors cursor-pointer ${FOCUS_RING}`}
                          title={t.common.delete}
                          aria-label={t.common.delete}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== SCREEN 3: SPLIT-PANE COUNTRY & PYRAMID PICKER ==================== */}
        {screen === 'leagues' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileShowPyramid(false);
                    setScreen('menu');
                  }}
                  className={`p-2 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h2 className="text-xl font-black tracking-tight text-[#0F172A] dark:text-white">
                    {hm.selectCountryLeague.replace('{season}', baseDb?.season ?? '2025/2026')}
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-zinc-400 font-mono tabular-nums">
                    {loadingBaseDb || !baseDb
                      ? hm.loadingDbDesc
                      : hm.countriesLeaguesCount
                          .replace('{countries}', String(countryGroups.length))
                          .replace('{leagues}', String(leagueCards.length))}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-mono text-[#475569] dark:text-zinc-400 font-semibold">
                  {hm.managerNameLabel}
                </label>
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerNameInput(e.target.value)}
                  className={`px-2.5 py-1.5 text-xs bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white w-44 font-semibold ${FOCUS_RING}`}
                />
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-800 bg-white dark:bg-[#13161B]">
                  {(
                    [
                      ['UEFA', 'UEFA (55)'],
                      ['AFC', 'AFC (47)'],
                      ['ALL', hm.confAll],
                    ] as const
                  ).map(([confKey, confLabel]) => (
                    <button
                      key={confKey}
                      type="button"
                      onClick={() => {
                        setSelectedConfederation(confKey);
                        setSelectedZone('ALL');
                        setMobileShowPyramid(false);
                      }}
                      className={`px-3 py-1.5 text-xs font-mono font-bold transition-colors cursor-pointer ${FOCUS_RING} ${
                        selectedConfederation === confKey
                          ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                          : 'text-[#475569] dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {confLabel}
                    </button>
                  ))}
                </div>

                {selectedConfederation !== 'ALL' && (
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedZone('ALL')}
                      className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                        selectedZone === 'ALL'
                          ? 'bg-[#059669] text-white border-[#059669]'
                          : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#475569] dark:text-zinc-400 hover:border-[#CBD5E1]'
                      }`}
                    >
                      {hm.zoneAll}
                    </button>
                    {(selectedConfederation === 'UEFA' ? UEFA_ZONES_ORDER : AFC_ZONES_ORDER).map(
                      (z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => setSelectedZone(z)}
                          className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                            selectedZone === z
                              ? 'bg-[#059669] text-white border-[#059669]'
                              : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#475569] dark:text-zinc-400 hover:border-[#CBD5E1]'
                          }`}
                        >
                          {shortZoneLabels[z]}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569] dark:text-zinc-400 pointer-events-none" />
                <input
                  type="text"
                  value={leagueSearch}
                  onChange={(e) => setLeagueSearch(e.target.value)}
                  placeholder={hm.searchCountryLeague}
                  className={`w-full pl-8 pr-8 py-1.5 text-xs bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white placeholder:text-[#64748B] ${FOCUS_RING}`}
                />
                {leagueSearch && (
                  <button
                    type="button"
                    onClick={() => setLeagueSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Split-Pane Master-Detail */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* LEFT PANE: Flag-First Country Selector */}
              <div
                className={`lg:col-span-5 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 ${
                  mobileShowPyramid ? 'hidden lg:block' : 'block'
                }`}
              >
                <div className="px-3 py-2 border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between bg-[#F8FAFC] dark:bg-zinc-900/60">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
                    {hm.countryListTitle.replace('{count}', String(countryGroups.length))}
                  </span>
                  <span className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                    {hm.sortByStrength}
                  </span>
                </div>
                <div className="p-2 grid grid-cols-2 gap-1.5 max-h-[64vh] overflow-y-auto">
                  {countryGroups.map((grp) => {
                    const isSelected = activeCountryGroup?.country.code === grp.country.code;
                    return (
                      <button
                        key={grp.country.code}
                        type="button"
                        onClick={() => {
                          setSelectedCountryCode(grp.country.code);
                          setMobileShowPyramid(true);
                        }}
                        className={`text-left px-2.5 py-2 border transition-all cursor-pointer flex items-center gap-2.5 ${FOCUS_RING} ${
                          isSelected
                            ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#059669] dark:text-white dark:border-emerald-500 shadow-xs'
                            : 'bg-white dark:bg-[#111418] border-[#E2E8F0] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-100 hover:border-[#059669] dark:hover:border-emerald-400'
                        }`}
                      >
                        <CountryFlag code={grp.country.fifaCode} size="lg" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate leading-tight">
                            {grp.localizedName}
                          </div>
                          <div
                            className={`text-[10px] font-mono tabular-nums mt-0.5 flex items-center gap-1.5 ${
                              isSelected
                                ? 'text-emerald-300 dark:text-emerald-100'
                                : 'text-[#475569] dark:text-zinc-400'
                            }`}
                          >
                            <span>{hm.tiersUnit.replace('{count}', String(grp.tierCount))}</span>
                            <span>•</span>
                            <span>OVR {grp.topOvr}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT PANE: Selected Country Pyramid */}
              <div
                className={`lg:col-span-7 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 ${
                  mobileShowPyramid ? 'block' : 'hidden lg:block'
                }`}
              >
                {activeCountryGroup ? (
                  <div>
                    <div className="p-4 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-900/50 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setMobileShowPyramid(false)}
                          className={`lg:hidden p-1.5 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                          aria-label={t.clubProfile.back}
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <CountryFlag code={activeCountryGroup.country.fifaCode} size="xl" />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-black tracking-tight leading-none text-[#0F172A] dark:text-white">
                              {activeCountryGroup.localizedName}
                            </h3>
                            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#0F172A] text-white dark:bg-zinc-100 dark:text-[#0F172A]">
                              {getCountryConfederation(activeCountryGroup.country)}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-1 tabular-nums">
                            {hm.tiersUnit.replace('{count}', String(activeCountryGroup.tierCount))} •{' '}
                            {hm.clubsUnit.replace('{count}', String(activeCountryGroup.totalClubs))}{' '}
                            • {hm.cupLabel}{' '}
                            <span className="text-[#0F172A] dark:text-zinc-200 font-semibold">
                              {activeCountryGroup.country.domesticCupName}
                            </span>
                            {activeCountryGroup.country.superCupName
                              ? ` & ${activeCountryGroup.country.superCupName}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="inline-block px-2 py-0.5 text-[10px] font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300">
                          {(() => {
                            const rule = getCountryRegistrationRule(activeCountryGroup.country);
                            if (rule === 'HOMEGROWN_ENGLAND') return hm.ruleHomegrown;
                            if (rule === 'NON_EU_LIMIT')
                              return hm.ruleNonEu.replace(
                                '{limit}',
                                String(activeCountryGroup.country.nonEuLimit ?? 3)
                              );
                            if (rule === 'OPEN_EUROPE') return hm.ruleOpenEurope;
                            return hm.ruleForeignT1.replace(
                              '{limit}',
                              String(activeCountryGroup.country.foreignRulesTier1.maxRegistered)
                            );
                          })()}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-[#E2E8F0] dark:divide-zinc-800">
                      {activeCountryGroup.leagues.map(({ league: lg, clubCount, avgOvr, stars }) => (
                        <button
                          key={lg.id}
                          type="button"
                          onClick={() => handleSelectLeague(lg.id)}
                          className={`w-full text-left px-4 py-3.5 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/25 transition-colors cursor-pointer flex items-center justify-between gap-3 group ${FOCUS_RING}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 text-center py-1 text-[11px] font-mono font-black shrink-0 ${
                                lg.tier === 1
                                  ? 'bg-[#059669] text-white'
                                  : lg.tier === 2
                                  ? 'bg-[#0F172A] text-white dark:bg-zinc-200 dark:text-[#0F172A]'
                                  : 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300'
                              }`}
                            >
                              T{lg.tier}
                            </span>
                            <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="md" />
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-[#0F172A] dark:text-white truncate group-hover:text-[#059669] dark:group-hover:text-emerald-400">
                                {lg.name}
                              </div>
                              <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                <span>{hm.clubsUnit.replace('{count}', String(clubCount))}</span>
                                <span>•</span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                  {stars.toFixed(1).replace('.0', '')}
                                </span>
                                <span>•</span>
                                <span>OVR {avgOvr}</span>
                                {lg.promotionSpots > 0 && (
                                  <>
                                    <span>•</span>
                                    <span className="text-[#059669] dark:text-emerald-400 font-semibold">
                                      ↑ {lg.promotionSpots}
                                      {lg.promotionPlayoffSpots ? `+PO` : ''}
                                    </span>
                                  </>
                                )}
                                {lg.relegationSpots > 0 && (
                                  <>
                                    <span>•</span>
                                    <span className="text-red-600 dark:text-red-400 font-semibold">
                                      ↓ {lg.relegationSpots}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#475569] dark:text-zinc-400 group-hover:text-[#059669] dark:group-hover:text-emerald-400 shrink-0">
                            <span className="hidden sm:inline">{hm.pickClub}</span>
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-10 text-center text-xs font-mono text-[#475569] dark:text-zinc-400">
                    {hm.noCountryMatch}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ==================== SCREEN 4: CLUB PICKER ==================== */}
        {screen === 'clubs' && activeLeague && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setScreen('leagues')}
                    className={`p-2 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <CompetitionLogo
                    logoUrl={activeLeague.logoUrl}
                    name={activeLeague.name}
                    size="md"
                  />
                  <div>
                    <h2 className="text-lg font-black tracking-tight text-[#0F172A] dark:text-white">
                      {activeLeague.name}
                    </h2>
                    <p className="text-xs text-[#475569] dark:text-zinc-400">
                      {getCountryName(getCountryByLeagueId(activeLeague.id).fifaCode, language)} •{' '}
                      {hm.clubsUnit.replace('{count}', String(leagueClubs.length))}
                    </p>
                  </div>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569] dark:text-zinc-400 pointer-events-none" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder={hm.searchClubPlaceholder}
                    className={`w-full pl-8 pr-8 py-1.5 text-xs bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white placeholder:text-[#64748B] ${FOCUS_RING}`}
                  />
                  {clubSearch && (
                    <button
                      type="button"
                      onClick={() => setClubSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {leagueClubs.map((club) => {
                  const isSel = club.id === selectedClubId;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => setSelectedClubId(club.id)}
                      className={`p-3.5 border-2 text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${FOCUS_RING} ${
                        isSel
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-[#059669] dark:border-emerald-400'
                          : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 hover:border-[#CBD5E1] dark:hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubBadge club={club} size="md" />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#0F172A] dark:text-white truncate">
                            {club.name}
                          </div>
                          <div className="text-[11px] text-[#475569] dark:text-zinc-400 truncate">
                            {club.city ?? club.stadiumName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0 tabular-nums">
                        <div className="text-xs font-black text-[#0F172A] dark:text-white">
                          REP {club.reputation}
                        </div>
                        <div className="text-[10px] text-[#059669] dark:text-emerald-400 font-semibold">
                          {formatMoney(club.budget, currency)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Club Preview Sidebar */}
            <aside className="lg:col-span-4 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-5 sticky top-6">
              {selectedClub ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3.5">
                    <ClubBadge club={selectedClub} size="lg" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
                        {activeLeague.name}
                      </div>
                      <h3 className="text-lg font-black tracking-tight leading-tight text-[#0F172A] dark:text-white truncate">
                        {selectedClub.name}
                      </h3>
                      <div className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5 truncate">
                        {selectedClub.city} • {selectedClub.stadiumName}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-y border-[#E2E8F0] dark:border-zinc-800 py-4 text-xs">
                    <div>
                      <div className="text-[#475569] dark:text-zinc-400 uppercase font-mono text-[10px] font-semibold">
                        {hm.ovrXi}
                      </div>
                      <div className="font-mono font-black text-base text-[#059669] dark:text-emerald-400 mt-0.5 tabular-nums">
                        {selectedClubStats.xiOvr}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#475569] dark:text-zinc-400 uppercase font-mono text-[10px] font-semibold">
                        {hm.squadLabel}
                      </div>
                      <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                        {hm.playersUnit.replace('{count}', String(selectedClubStats.squadCount))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#475569] dark:text-zinc-400 uppercase font-mono text-[10px] font-semibold">
                        {t.common.budget}
                      </div>
                      <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                        {formatMoney(selectedClub.budget, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#475569] dark:text-zinc-400 uppercase font-mono text-[10px] font-semibold">
                        {hm.totalMv}
                      </div>
                      <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                        {formatMoney(selectedClubStats.totalMV, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#475569] dark:text-zinc-400 uppercase font-mono text-[10px] font-semibold">
                        {t.common.reputation}
                      </div>
                      <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                        {selectedClub.reputation} / 100
                      </div>
                    </div>
                    <div>
                      <div className="text-[#475569] dark:text-zinc-400 uppercase font-mono text-[10px] font-semibold">
                        {hm.stadiumLabel}
                      </div>
                      <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                        {(selectedClub.stadiumCapacity ?? 15000).toLocaleString(numLocale)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleStart}
                    disabled={starting}
                    className={`w-full py-3 bg-[#059669] hover:bg-[#047857] text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    <Trophy className="w-4 h-4" />
                    <span>{starting ? hm.preparingSeason : t.common.startCareer}</span>
                  </button>
                </div>
              ) : (
                <div className="text-sm text-[#475569] dark:text-zinc-400">{t.common.selectClub}</div>
              )}
            </aside>
          </section>
        )}
      </main>

      {/* Pre-Game Global DB Editor Modal */}
      {dbEditorOpen && (
        <DbEditorModal open={dbEditorOpen} mode="global" onClose={() => setDbEditorOpen(false)} />
      )}

      {/* Hall of Fame Modal */}
      {hallOfFameOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setHallOfFameOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <h3 className="font-black text-base uppercase tracking-tight text-[#0F172A] dark:text-white">
                  {hm.hofTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHallOfFameOpen(false)}
                className={`p-1 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {saveSlots.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10px] font-mono uppercase font-bold text-[#475569] dark:text-zinc-400">
                  {hm.hofYourCareers.replace('{count}', String(saveSlots.length))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {saveSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-3 border border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A] dark:text-white truncate">
                          {slot.clubName}
                        </div>
                        <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                          {slot.leagueName} • {slot.season} ({t.nav.matchdayShortPrefix}
                          {slot.matchday})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setHallOfFameOpen(false);
                          loadCareer(slot.id);
                        }}
                        className={`px-2.5 py-1 bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold cursor-pointer shrink-0 ${FOCUS_RING}`}
                      >
                        {hm.hofOpenBtn}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase font-bold text-[#475569] dark:text-zinc-400">
                {hm.hofTop10}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-zinc-800 border border-[#E2E8F0] dark:border-zinc-800">
                {(baseDb?.clubs ?? [])
                  .slice()
                  .sort((a, b) => b.reputation - a.reputation)
                  .slice(0, 10)
                  .map((c, idx) => {
                    const lg = baseDb?.leagues.find((l) => l.id === c.leagueId);
                    const ct = getCountryByLeagueId(c.leagueId);
                    return (
                      <div
                        key={c.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono font-black text-[#475569] dark:text-zinc-400 w-5 tabular-nums">
                            #{idx + 1}
                          </span>
                          <ClubBadge club={c} size="xs" />
                          <CountryFlag code={ct.fifaCode} size="xs" />
                          <span className="font-bold text-[#0F172A] dark:text-white truncate">
                            {c.name}
                          </span>
                        </div>
                        <div className="text-right font-mono shrink-0 tabular-nums">
                          <span className="font-black text-amber-600 dark:text-amber-400">
                            REP {c.reputation}
                          </span>
                          <span className="text-[10px] text-[#475569] dark:text-zinc-400 ml-2 hidden sm:inline">
                            {lg?.name}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* About & Changelog Modal */}
      {aboutOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setAboutOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 px-5 py-3.5 shrink-0">
              <div className="flex items-center gap-2">
                <h3 className="font-black text-sm uppercase tracking-tight text-[#0F172A] dark:text-white">
                  {language === 'en' ? 'About PitchBoss' : 'Tentang PitchBoss'}
                </h3>
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-emerald-600/15 text-[#059669] dark:text-emerald-400 border border-emerald-600/30">
                  v{APP_VERSION}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAboutOpen(false)}
                className={`p-1 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
                aria-label={t.negotiation.closeLabel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <p className="text-[#475569] dark:text-zinc-300 leading-relaxed">
                <strong className="text-[#0F172A] dark:text-white">PitchBoss</strong> —{' '}
                {language === 'en'
                  ? 'Fast-paced global football management simulation across 102 nations (55 UEFA & 47 AFC), built offline-first.'
                  : 'Simulasi manajemen sepak bola global mencakup 102 negara (55 UEFA & 47 AFC) yang cepat, mendalam, dan bisa dimainkan offline.'}
              </p>

              <div className="grid grid-cols-3 border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0B0D10] divide-x divide-[#E2E8F0] dark:divide-zinc-800">
                <div className="p-2.5 text-center">
                  <div className="font-mono font-black text-sm tabular-nums text-[#0F172A] dark:text-white">
                    {(baseDb?.leagues.length ?? 0).toLocaleString(numLocale)}
                  </div>
                  <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                    {language === 'en' ? 'Leagues' : 'Liga'}
                  </div>
                </div>
                <div className="p-2.5 text-center">
                  <div className="font-mono font-black text-sm tabular-nums text-[#0F172A] dark:text-white">
                    {(baseDb?.clubs.length ?? 0).toLocaleString(numLocale)}
                  </div>
                  <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                    {language === 'en' ? 'Clubs' : 'Klub'}
                  </div>
                </div>
                <div className="p-2.5 text-center">
                  <div className="font-mono font-black text-sm tabular-nums text-[#0F172A] dark:text-white">
                    {(baseDb?.players.length ?? 0).toLocaleString(numLocale)}
                  </div>
                  <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                    {language === 'en' ? 'Players' : 'Pemain'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between px-3 py-2 bg-[#F8FAFC] dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-800 font-mono text-[10px] text-[#475569] dark:text-zinc-400">
                <span>
                  {language === 'en' ? 'Storage' : 'Penyimpanan'}: Offline-first IndexedDB (PWA)
                </span>
                <span>DB {baseDb?.version ?? APP_VERSION}</span>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-1.5">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                    {language === 'en' ? 'Changelog' : 'Riwayat Pembaruan (Changelog)'}
                  </span>
                  <span className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                    {CHANGELOG.length} {language === 'en' ? 'releases' : 'rilis'}
                  </span>
                </div>

                <div className="space-y-3">
                  {CHANGELOG.map((entry, idx) => (
                    <div
                      key={entry.version}
                      className={`p-3 border ${
                        idx === 0
                          ? 'border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/15'
                          : 'border-[#E2E8F0] dark:border-zinc-800 bg-white dark:bg-[#111418]'
                      } space-y-1.5`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-mono font-black ${
                              idx === 0
                                ? 'bg-[#059669] text-white'
                                : 'bg-[#0F172A] dark:bg-zinc-700 text-white'
                            }`}
                          >
                            v{entry.version}
                          </span>
                          <span className="text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300">
                            {entry.tag}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                          {entry.date}
                        </span>
                      </div>

                      <div className="font-bold text-xs text-[#0F172A] dark:text-zinc-100">
                        {entry.title[language]}
                      </div>

                      <ul className="space-y-1 text-[11px] text-[#475569] dark:text-zinc-400 list-disc pl-4 leading-snug">
                        {entry.highlights[language].map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Saved Career Confirmation Modal */}
      {pendingDeleteSlot && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPendingDeleteSlotId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 w-full max-w-sm p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[#0F172A] dark:text-white">
                  {t.settings.deleteModalTitle}
                </h3>
                <p className="text-xs text-[#475569] dark:text-zinc-400 mt-1">
                  {t.settings.deleteModalDescPrefix}{' '}
                  <strong className="text-[#0F172A] dark:text-white">
                    {pendingDeleteSlot.clubName}
                  </strong>{' '}
                  ({pendingDeleteSlot.season} • {t.common.matchday} {pendingDeleteSlot.matchday}){' '}
                  {t.settings.deleteModalDescSuffix}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0] dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setPendingDeleteSlotId(null)}
                className={`px-3.5 py-2 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-[#0F172A] dark:text-zinc-200 cursor-pointer ${FOCUS_RING}`}
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDeleteSlot.id;
                  setPendingDeleteSlotId(null);
                  await deleteCareer(id);
                }}
                className={`px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer ${FOCUS_RING}`}
              >
                {t.settings.confirmDelete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
