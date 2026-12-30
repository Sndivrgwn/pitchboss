'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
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
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
const DbEditorModal = dynamic(
  () => import('@/components/DbEditorModal').then((m) => m.DbEditorModal),
  { ssr: false }
);
import { isPatchNonEmpty } from '@/lib/db/customDbPatch';
import {
  AFC_COUNTRIES,
  AFC_ZONE_LABELS,
  AFC_ZONES_ORDER,
  getCountryByLeagueId,
  type AfcZone,
} from '@/lib/constants/countries';
import { getForeignQuotaRules } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

type PickerScreen = 'menu' | 'saves' | 'leagues' | 'clubs';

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

  const [screen, setScreen] = useState<PickerScreen>('menu');
  const [selectedZone, setSelectedZone] = useState<AfcZone | 'ALL'>('ALL');
  const [leagueSearch, setLeagueSearch] = useState('');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(null);
  const [clubSearch, setClubSearch] = useState('');
  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [managerName, setManagerName] = useState<string>('Pelatih Kepala');
  const [starting, setStarting] = useState(false);

  // Modals
  const [dbEditorOpen, setDbEditorOpen] = useState(false);
  const [hallOfFameOpen, setHallOfFameOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [pendingDeleteSlotId, setPendingDeleteSlotId] = useState<string | null>(null);
  const pendingDeleteSlot = saveSlots.find((s) => s.id === pendingDeleteSlotId) ?? null;

  const latestSave = saveSlots[0] ?? null;

  // Precompute league cards metadata (avg OVR, stars, club count, country) for EAFC/eFootball-style grid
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
          clubCount: lgClubs.length,
          avgOvr,
          avgRep,
          stars,
          foreignQuota: getForeignQuotaRules(lg.id),
        };
      })
      .filter((item) => {
        if (item.clubCount === 0) return false;
        if (selectedZone !== 'ALL' && item.country.zone !== selectedZone) return false;
        if (!q) return true;
        return (
          item.league.name.toLowerCase().includes(q) ||
          item.country.name.toLowerCase().includes(q) ||
          item.country.fifaCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.avgOvr - a.avgOvr || a.league.tier - b.league.tier);
  }, [baseDb, selectedZone, leagueSearch]);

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
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-[#0B0D10] text-zinc-950 dark:text-zinc-100">
      {/* Top Bar */}
      <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111418]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setScreen('menu');
              setSelectedLeagueId(null);
            }}
            className="flex items-center gap-2.5 cursor-pointer text-left"
          >
            <div className="w-8 h-8 bg-emerald-600 text-white flex items-center justify-center font-mono font-black text-sm tracking-tighter">
              PB
            </div>
            <div>
              <h1 className="font-black tracking-tight text-sm sm:text-base leading-none">
                PITCHBOSS
              </h1>
              <p className="text-[10px] font-mono uppercase text-zinc-500 dark:text-zinc-400 mt-0.5">
                {t.appTagline}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
              className="px-2.5 py-1.5 text-xs font-mono font-bold border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {language.toUpperCase()}
            </button>
            <button
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Toggle theme"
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
            <section className="relative overflow-hidden bg-zinc-950 text-white border border-zinc-800 p-6 sm:p-10">
              <div
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 80% 25%, #10b981 0%, transparent 50%), repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 64px)',
                }}
              />
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold uppercase tracking-widest">
                    <Trophy className="w-3 h-3" />
                    Asian Football Manager • Musim {baseDb?.season ?? '2025/2026'}
                  </div>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-none">
                    PITCH<span className="text-emerald-400">BOSS</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400 max-w-xl">
                    Kelola taktik, bursa transfer, akademi, keuangan klub, dan taklukkan kompetisi domestik hingga AFC Champions League Elite lintas {AFC_COUNTRIES.length} negara Asia.
                  </p>
                </div>

                <div className="flex flex-col sm:items-end gap-2 shrink-0">
                  {latestSave ? (
                    <button
                      onClick={() => loadCareer(latestSave.id)}
                      className="w-full sm:w-auto px-6 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Lanjutkan • {latestSave.clubName}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => setScreen('leagues')}
                      className="w-full sm:w-auto px-6 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Mulai Permainan Baru</span>
                    </button>
                  )}
                  {latestSave && (
                    <span className="text-[11px] font-mono text-zinc-400">
                      {latestSave.season} • {t.common.matchday} {latestSave.matchday}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* Primary Game Menu Tile Grid (Inspired by True Football / World Soccer Champs) */}
            <section className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
              <button
                onClick={() => setScreen('leagues')}
                className="group bg-white dark:bg-[#13161B] border-2 border-zinc-200 dark:border-zinc-800 hover:border-emerald-600 dark:hover:border-emerald-400 p-5 text-left transition-all cursor-pointer space-y-3"
              >
                <div className="w-10 h-10 bg-emerald-600 text-white flex items-center justify-center">
                  <PlusCircle className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                    Permainan Baru
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Pilih liga &amp; klub dari {baseDb?.leagues.length ?? 0} kompetisi AFC
                  </div>
                </div>
              </button>

              <button
                onClick={() => setScreen('saves')}
                className="group bg-white dark:bg-[#13161B] border-2 border-zinc-200 dark:border-zinc-800 hover:border-sky-600 dark:hover:border-sky-400 p-5 text-left transition-all cursor-pointer space-y-3"
              >
                <div className="w-10 h-10 bg-sky-600 text-white flex items-center justify-center">
                  <FolderOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight group-hover:text-sky-600 dark:group-hover:text-sky-400">
                    Lanjutkan / Muat ({saveSlots.length})
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {saveSlots.length > 0
                      ? 'Kelola & lanjutkan slot karier tersimpan'
                      : 'Belum ada karier tersimpan'}
                  </div>
                </div>
              </button>

              <button
                onClick={() => setHallOfFameOpen(true)}
                className="group bg-white dark:bg-[#13161B] border-2 border-zinc-200 dark:border-zinc-800 hover:border-amber-500 dark:hover:border-amber-400 p-5 text-left transition-all cursor-pointer space-y-3"
              >
                <div className="w-10 h-10 bg-amber-500 text-zinc-950 flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight group-hover:text-amber-600 dark:group-hover:text-amber-400">
                    Hall of Fame
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Penghargaan, daftar klub elite &amp; rekor liga
                  </div>
                </div>
              </button>

              <button
                onClick={() => setDbEditorOpen(true)}
                className="group bg-white dark:bg-[#13161B] border-2 border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-white p-5 text-left transition-all cursor-pointer space-y-3"
              >
                <div className="w-10 h-10 bg-zinc-900 dark:bg-zinc-800 text-white flex items-center justify-center">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight flex items-center gap-2">
                    <span>Editor DB</span>
                    {isPatchNonEmpty(customDbPatch) && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 bg-emerald-600 text-white">
                        AKTIF
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Ubah klub, pemain, transfer &amp; piala domestik
                  </div>
                </div>
              </button>

              <button
                onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
                className="group bg-white dark:bg-[#13161B] border-2 border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-white p-5 text-left transition-all cursor-pointer space-y-3"
              >
                <div className="w-10 h-10 bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-white flex items-center justify-center">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight">
                    {language === 'id' ? 'Bahasa Indonesia' : 'English'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Klik untuk ganti bahasa antarmuka (ID / EN)
                  </div>
                </div>
              </button>

              <button
                onClick={() => setAboutOpen(true)}
                className="group bg-white dark:bg-[#13161B] border-2 border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-white p-5 text-left transition-all cursor-pointer space-y-3"
              >
                <div className="w-10 h-10 bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-white flex items-center justify-center">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm sm:text-base uppercase tracking-tight">
                    Tentang
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Info game, sistem simulasi &amp; database AFC
                  </div>
                </div>
              </button>
            </section>
          </div>
        )}

        {/* ==================== SCREEN 2: SAVED CAREERS ==================== */}
        {screen === 'saves' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setScreen('menu')}
                  className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h2 className="text-lg font-black tracking-tight">
                    {t.common.savedCareers} ({saveSlots.length})
                  </h2>
                  <p className="text-xs text-zinc-500">Pilih slot karier untuk melanjutkan</p>
                </div>
              </div>
              <button
                onClick={() => setScreen('leagues')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                + Permainan Baru
              </button>
            </div>

            {saveSlots.length === 0 ? (
              <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-10 text-center space-y-3">
                <p className="text-sm text-zinc-500">Belum ada karier yang tersimpan.</p>
                <button
                  onClick={() => setScreen('leagues')}
                  className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Mulai Karier Baru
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
                      className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {clubPreview && <ClubBadge club={clubPreview} size="md" />}
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate flex items-center gap-1.5">
                            <span className="truncate">{slot.clubName}</span>
                            {slot.isCustomDb && (
                              <span className="text-[9px] font-mono px-1 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 shrink-0">
                                Custom DB
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                            {slot.season} • {t.common.matchday} {slot.matchday}
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {slot.leagueName}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => loadCareer(slot.id)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          {t.common.continue}
                        </button>
                        <button
                          onClick={() => setPendingDeleteSlotId(slot.id)}
                          className="p-1.5 border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-red-600 hover:border-red-300 transition-colors cursor-pointer"
                          title={t.common.delete}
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

        {/* ==================== SCREEN 3: EAFC / eFootball LEAGUE PICKER ==================== */}
        {screen === 'leagues' && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setScreen('menu')}
                  className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h2 className="text-xl font-black tracking-tight">
                    Pilih Liga — Musim {baseDb?.season ?? '2025/2026'}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {loadingBaseDb || !baseDb
                      ? 'Memuat database 47 negara AFC...'
                      : `${leagueCards.length} kompetisi tersedia • Pilih liga untuk melihat daftar klub`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-mono text-zinc-500">Nama Manajer:</label>
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 w-44 font-semibold"
                />
              </div>
            </div>

            {/* Zone Filter + Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedZone('ALL')}
                  className={`px-3 py-1.5 text-xs font-mono font-bold border cursor-pointer ${
                    selectedZone === 'ALL'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                  }`}
                >
                  Semua Zona AFC
                </button>
                {AFC_ZONES_ORDER.map((z) => (
                  <button
                    key={z}
                    onClick={() => setSelectedZone(z)}
                    className={`px-3 py-1.5 text-xs font-mono font-bold border cursor-pointer ${
                      selectedZone === z
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                    }`}
                  >
                    {AFC_ZONE_LABELS[z]}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={leagueSearch}
                  onChange={(e) => setLeagueSearch(e.target.value)}
                  placeholder="Cari liga atau negara..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
                />
              </div>
            </div>

            {/* Sleek EAFC / eFootball-Style Compact League Emblem Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {leagueCards.map(({ league: lg, country: ct, clubCount, avgOvr, stars }) => (
                <button
                  key={lg.id}
                  onClick={() => handleSelectLeague(lg.id)}
                  className="group relative text-center bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 hover:border-emerald-600 dark:hover:border-emerald-400 hover:shadow-md px-3 py-4 transition-all cursor-pointer flex flex-col items-center justify-between gap-2.5"
                >
                  {/* Top corner country flag & tier pill */}
                  <div className="w-full flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-400 truncate max-w-[75%]">
                      <CountryFlag code={ct.fifaCode} size="xs" />
                      <span className="truncate">{ct.fifaCode}</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[9px] font-mono font-bold ${
                        lg.tier === 1
                          ? 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      T{lg.tier}
                    </span>
                  </div>

                  {/* Center League Logo (Large EAFC/eFootball Emblem Focus) */}
                  <div className="py-1 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="2xl" />
                  </div>

                  {/* League Name + Compact Meta */}
                  <div className="w-full space-y-1">
                    <h3 className="font-bold text-xs sm:text-[13px] tracking-tight leading-snug line-clamp-2 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                      {lg.name}
                    </h3>
                    <div className="flex items-center justify-center gap-1 text-[10px] font-mono text-zinc-500">
                      <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500 shrink-0" />
                      <span className="font-bold text-zinc-700 dark:text-zinc-300">
                        {stars.toFixed(1).replace('.0', '')}
                      </span>
                      <span className="text-zinc-300 dark:text-zinc-700">•</span>
                      <span>OVR {avgOvr}</span>
                      <span className="text-zinc-300 dark:text-zinc-700">•</span>
                      <span>{clubCount}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ==================== SCREEN 4: CLUB PICKER ==================== */}
        {screen === 'clubs' && activeLeague && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setScreen('leagues')}
                    className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <CompetitionLogo
                    logoUrl={activeLeague.logoUrl}
                    name={activeLeague.name}
                    size="md"
                  />
                  <div>
                    <h2 className="text-lg font-black tracking-tight">{activeLeague.name}</h2>
                    <p className="text-xs text-zinc-500">
                      {getCountryByLeagueId(activeLeague.id).name} • {leagueClubs.length} Klub
                    </p>
                  </div>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="Cari klub..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {leagueClubs.map((club) => {
                  const isSel = club.id === selectedClubId;
                  return (
                    <button
                      key={club.id}
                      onClick={() => setSelectedClubId(club.id)}
                      className={`p-3.5 border-2 text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                        isSel
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-600 dark:border-emerald-400'
                          : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubBadge club={club} size="md" />
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{club.name}</div>
                          <div className="text-[11px] text-zinc-500 truncate">
                            {club.city ?? club.stadiumName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <div className="text-xs font-black">REP {club.reputation}</div>
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                          {formatMoney(club.budget, currency)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Club Preview Sidebar */}
            <aside className="lg:col-span-4 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-5 sticky top-6">
              {selectedClub ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3.5">
                    <ClubBadge club={selectedClub} size="lg" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase text-zinc-500">
                        {activeLeague.name}
                      </div>
                      <h3 className="text-lg font-black tracking-tight leading-tight truncate">
                        {selectedClub.name}
                      </h3>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                        {selectedClub.city} • {selectedClub.stadiumName}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-y border-zinc-200 dark:border-zinc-800 py-4 text-xs">
                    <div>
                      <div className="text-zinc-500 uppercase font-mono text-[10px]">OVR XI</div>
                      <div className="font-mono font-black text-base text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {selectedClubStats.xiOvr}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 uppercase font-mono text-[10px]">Skuad</div>
                      <div className="font-mono font-bold text-sm mt-0.5">
                        {selectedClubStats.squadCount} pemain
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 uppercase font-mono text-[10px]">
                        {t.common.budget}
                      </div>
                      <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                        {formatMoney(selectedClub.budget, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 uppercase font-mono text-[10px]">
                        Total Market Value
                      </div>
                      <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                        {formatMoney(selectedClubStats.totalMV, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 uppercase font-mono text-[10px]">
                        {t.common.reputation}
                      </div>
                      <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                        {selectedClub.reputation} / 100
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 uppercase font-mono text-[10px]">Stadion</div>
                      <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                        {(selectedClub.stadiumCapacity ?? 15000).toLocaleString('id-ID')}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleStart}
                    disabled={starting}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trophy className="w-4 h-4" />
                    {starting ? 'Menyiapkan Musim...' : t.common.startCareer}
                  </button>
                </div>
              ) : (
                <div className="text-sm text-zinc-500">{t.common.selectClub}</div>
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
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setHallOfFameOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <h3 className="font-black text-base uppercase tracking-tight">
                  Hall of Fame &amp; Klub Elite Asia
                </h3>
              </div>
              <button
                onClick={() => setHallOfFameOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {saveSlots.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10px] font-mono uppercase font-bold text-zinc-500">
                  Karier Aktifmu ({saveSlots.length} Slot)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {saveSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-3 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{slot.clubName}</div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          {slot.leagueName} • {slot.season} (P{slot.matchday})
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setHallOfFameOpen(false);
                          loadCareer(slot.id);
                        }}
                        className="px-2.5 py-1 bg-emerald-600 text-white text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        Buka
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase font-bold text-zinc-500">
                Top 10 Klub Reputasi Tertinggi AFC
              </div>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800">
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
                          <span className="font-mono font-black text-zinc-400 w-5">#{idx + 1}</span>
                          <ClubBadge club={c} size="xs" />
                          <CountryFlag code={ct.fifaCode} size="xs" />
                          <span className="font-bold truncate">{c.name}</span>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <span className="font-black text-amber-500">REP {c.reputation}</span>
                          <span className="text-[10px] text-zinc-400 ml-2 hidden sm:inline">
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

      {/* About Modal */}
      {aboutOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setAboutOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 space-y-3 shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="font-black text-sm uppercase">Tentang PitchBoss</h3>
              <button
                onClick={() => setAboutOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <strong>PitchBoss</strong> adalah game simulasi manajemen sepak bola berfokus pada ekosistem liga Asia (AFC), lengkap dengan simulasi matchday interaktif, taktik &amp; formasi adaptif, sistem AI 3 level per liga, scouting wonderkid, akademi pemain muda, bursa transfer, dan kompetisi kontinental ACLE / ACL2 / ACGL.
            </p>
            <div className="p-3 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] space-y-1">
              <div>Database: {baseDb?.leagues.length ?? 0} Liga • {baseDb?.clubs.length ?? 0} Klub • {(baseDb?.players.length ?? 0).toLocaleString('id-ID')} Pemain</div>
              <div>Penyimpanan: Offline-first IndexedDB (PWA)</div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Saved Career Confirmation Modal */}
      {pendingDeleteSlot && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setPendingDeleteSlotId(null)}
        >
          <div
            className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 w-full max-w-sm p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm">Hapus Karier Tersimpan?</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Karier{' '}
                  <strong className="text-zinc-900 dark:text-white">
                    {pendingDeleteSlot.clubName}
                  </strong>{' '}
                  ({pendingDeleteSlot.season} • {t.common.matchday} {pendingDeleteSlot.matchday})
                  akan dihapus permanen dan tidak bisa dikembalikan.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                onClick={() => setPendingDeleteSlotId(null)}
                className="px-3.5 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={async () => {
                  const id = pendingDeleteSlot.id;
                  setPendingDeleteSlotId(null);
                  await deleteCareer(id);
                }}
                className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
