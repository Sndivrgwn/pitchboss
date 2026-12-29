'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Database, Moon, Play, Search, Sun, Trash2, Trophy } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import { DbEditorModal } from '@/components/DbEditorModal';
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
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

export function ClubPicker() {
  const {
    baseDb,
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
  } = useGameStore();
  const t = getT(language);

  // Step 1: pick Zone -> Country -> League Card -> Club
  const [selectedZone, setSelectedZone] = useState<AfcZone>('AFF');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('idn');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [managerName, setManagerName] = useState<string>('Pelatih Kepala');
  const [starting, setStarting] = useState(false);

  // Pre-Game DB Editor Modal
  const [dbEditorOpen, setDbEditorOpen] = useState(false);

  // Confirm Delete Save Slot Modal
  const [pendingDeleteSlotId, setPendingDeleteSlotId] = useState<string | null>(null);
  const pendingDeleteSlot = saveSlots.find((s) => s.id === pendingDeleteSlotId) ?? null;

  const leagueClubs = useMemo(() => {
    if (!baseDb || !selectedLeagueId) return [];
    const q = search.trim().toLowerCase();
    return baseDb.clubs.filter((c) => {
      if (c.leagueId !== selectedLeagueId) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortCode.toLowerCase().includes(q) ||
        (c.city ?? '').toLowerCase().includes(q)
      );
    });
  }, [baseDb, selectedLeagueId, search]);

  const activeLeague = baseDb?.leagues.find((l) => l.id === selectedLeagueId);
  const selectedClub = baseDb?.clubs.find((c) => c.id === selectedClubId);
  const selectedClubTotalMV = useMemo(() => {
    if (!baseDb || !selectedClubId) return 0;
    return baseDb.players
      .filter((p) => p.clubId === selectedClubId)
      .reduce((sum, p) => sum + p.marketValue, 0);
  }, [baseDb, selectedClubId]);

  const handleSelectLeague = (leagueId: string) => {
    setSelectedLeagueId(leagueId);
    setSearch('');
    const firstClub = baseDb?.clubs.find((c) => c.leagueId === leagueId);
    setSelectedClubId(firstClub?.id ?? '');
  };

  const handleStart = async () => {
    if (!selectedClubId || starting) return;
    setStarting(true);
    await startNewCareer(selectedClubId, managerName);
    setStarting(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Editorial Header */}
      <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111418]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center font-mono font-black text-sm tracking-tighter">
              PB
            </div>
            <div>
              <h1 className="font-bold tracking-tight text-base leading-none">PITCHBOSS</h1>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{t.appTagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setDbEditorOpen(true)}
              className={`px-3 py-1.5 text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                isPatchNonEmpty(customDbPatch)
                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                  : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>DB Editor</span>
              {isPatchNonEmpty(customDbPatch) && (
                <span className="text-[9px] font-mono px-1 bg-white/20">AKTIF</span>
              )}
            </button>
            <button
              onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
              className="px-2.5 py-1.5 text-xs font-mono font-semibold border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Saved Careers */}
        {saveSlots.length > 0 && !selectedLeagueId && (
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {t.common.savedCareers} ({saveSlots.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {saveSlots.map((slot) => {
                const clubPreview =
                  slot.clubs.find((c) => c.id === slot.clubId) ??
                  baseDb?.clubs.find((c) => c.id === slot.clubId);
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
          </section>
        )}

        {/* STEP 1: CHOOSE LEAGUE CARD (or Create Custom Club) */}
        {!selectedLeagueId ? (
          <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Mulai Karier Baru — Pilih Liga</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Musim {baseDb?.season} • Pilih negara dan kompetisi untuk melihat daftar klub.
                </p>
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

            {/* 5 Official AFC Sub-Confederations */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {AFC_ZONES_ORDER.map((z) => {
                  const zoneCount = AFC_COUNTRIES.filter(
                    (c) =>
                      c.zone === z && baseDb?.leagues.some((l) => l.id.startsWith(`${c.code}-`))
                  ).length;
                  if (zoneCount === 0) return null;
                  return (
                    <button
                      key={z}
                      onClick={() => {
                        setSelectedZone(z);
                        const firstInZone = AFC_COUNTRIES.find(
                          (c) =>
                            c.zone === z &&
                            baseDb?.leagues.some((l) => l.id.startsWith(`${c.code}-`))
                        );
                        if (firstInZone) setSelectedCountryCode(firstInZone.code);
                      }}
                      className={`px-3 py-1.5 text-xs font-mono font-bold border cursor-pointer ${
                        selectedZone === z
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                      }`}
                    >
                      {AFC_ZONE_LABELS[z]}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {AFC_COUNTRIES.filter((ct) => ct.zone === selectedZone).map((ct) => {
                  const hasLeagues = baseDb?.leagues.some((l) => l.id.startsWith(`${ct.code}-`));
                  if (!hasLeagues) return null;
                  return (
                    <button
                      key={ct.code}
                      onClick={() => setSelectedCountryCode(ct.code)}
                      className={`px-3 py-1.5 text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                        selectedCountryCode === ct.code
                          ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                          : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                      }`}
                    >
                      <CountryFlag code={ct.fifaCode} size="xs" />
                      {ct.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {baseDb?.leagues
                .filter((lg) => lg.id.startsWith(`${selectedCountryCode}-`))
                .map((lg) => {
                  const count = baseDb.clubs.filter((c) => c.leagueId === lg.id).length;
                  const fRules = getForeignQuotaRules(lg.id);
                  const ct = getCountryByLeagueId(lg.id);
                  const isL1 = lg.tier === 1;
                  return (
                    <button
                      key={lg.id}
                      onClick={() => handleSelectLeague(lg.id)}
                      className="text-left bg-white dark:bg-[#13161B] border-2 border-zinc-200 dark:border-zinc-800 hover:border-zinc-950 dark:hover:border-emerald-400 p-6 transition-all cursor-pointer group space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="lg" />
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-zinc-500">
                              <CountryFlag code={ct.fifaCode} size="sm" />
                              <span className="truncate">
                                {ct.name} • Tier {lg.tier} • {ct.domesticCupName}
                              </span>
                            </div>
                            <h3 className="text-xl font-black tracking-tight group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                              {lg.name}
                            </h3>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 text-xs font-mono font-black shrink-0 ${
                            isL1
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-500 text-zinc-950'
                          }`}
                        >
                          TIER {lg.tier}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs font-mono">
                        <div>
                          <div className="text-[10px] text-zinc-400 uppercase">Peserta</div>
                          <div className="font-bold mt-0.5">{count} Klub</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-400 uppercase">Format</div>
                          <div className="font-bold mt-0.5">
                            {lg.format === 'REGIONAL_GROUPS_PLAYOFF'
                              ? '2 Grup + Playoff'
                              : `${(count - 1) * 2} Pekan`}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-400 uppercase">Asing (D/M/L)</div>
                          <div className="font-bold mt-0.5">
                            {fRules.maxRegistered}/{fRules.maxMatchdaySquad}/{fRules.maxOnPitch}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        Pilih Klub di {lg.name} →
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>
        ) : (
          /* STEP 2: CLUB SELECTION INSIDE SELECTED LEAGUE */
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSelectedLeagueId(null)}
                    className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    title="Kembali pilih liga"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <h2 className="text-lg font-bold tracking-tight">{activeLeague?.name}</h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Pilih klub yang akan kamu latih ({leagueClubs.length} klub)
                    </p>
                  </div>
                </div>
                <div className="relative sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.common.searchClub}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
                {leagueClubs.map((club) => {
                  const active = club.id === selectedClubId;
                  return (
                    <button
                      key={club.id}
                      onClick={() => setSelectedClubId(club.id)}
                      className={`text-left p-3 border transition-colors flex items-center gap-3 cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#181C22] border-zinc-950 dark:border-white ring-1 ring-zinc-950 dark:ring-white'
                          : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                      }`}
                    >
                      <ClubBadge club={club} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm truncate">{club.name}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center justify-between mt-0.5">
                          <span className="truncate">{club.city}</span>
                          <span className="font-mono tabular-nums">REP {club.reputation}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Club Detail Panel */}
            <aside className="lg:col-span-4 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-5 sticky top-6">
              {selectedClub ? (
                <div className="space-y-5">
                  <div
                    className="h-1.5 -mx-5 -mt-5"
                    style={{ backgroundColor: selectedClub.primaryColor }}
                  />
                  <div className="flex items-center gap-4">
                    <ClubBadge club={selectedClub} size="xl" />
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <CompetitionLogo
                          logoUrl={activeLeague?.logoUrl}
                          name={activeLeague?.name ?? 'Liga'}
                          size="xs"
                        />
                        <span>{activeLeague?.name}</span>
                      </div>
                      <h3 className="text-xl font-bold tracking-tight leading-tight mt-0.5">
                        {selectedClub.name}
                      </h3>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        {selectedClub.city} • {selectedClub.stadiumName}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-y border-zinc-200 dark:border-zinc-800 py-4 text-xs">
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
                        {formatMoney(selectedClubTotalMV, currency)}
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
                    className="w-full py-3 bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trophy className="w-4 h-4" />
                    {t.common.startCareer}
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
      <DbEditorModal open={dbEditorOpen} onClose={() => setDbEditorOpen(false)} />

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
                  Karier <strong className="text-zinc-900 dark:text-white">{pendingDeleteSlot.clubName}</strong> ({pendingDeleteSlot.season} • {t.common.matchday} {pendingDeleteSlot.matchday}) akan dihapus permanen dan tidak bisa dikembalikan.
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
