'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  Lock,
  LogOut,
  Moon,
  Play,
  Save,
  Settings,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import { CURRENCY_CODES, type CurrencyCode, type LanguageCode } from '@/lib/types/game';

const DbEditorModal = dynamic(
  () => import('@/components/DbEditorModal').then((m) => m.DbEditorModal),
  { ssr: false }
);

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

export function SettingsView() {
  const {
    language,
    currency,
    theme,
    season,
    currentMatchday,
    userClubId,
    clubs,
    saveId,
    saveSlots,
    lastSavedAt,
    setLanguage,
    setCurrency,
    setTheme,
    persistCurrentCareer,
    exportActiveSaveJson,
    exportActiveSaveCompressed,
    importSaveJson,
    loadCareer,
    deleteCareer,
    exitToClubPicker,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      theme: s.theme,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      saveId: s.saveId,
      saveSlots: s.saveSlots,
      lastSavedAt: s.lastSavedAt,
      setLanguage: s.setLanguage,
      setCurrency: s.setCurrency,
      setTheme: s.setTheme,
      persistCurrentCareer: s.persistCurrentCareer,
      exportActiveSaveJson: s.exportActiveSaveJson,
      exportActiveSaveCompressed: s.exportActiveSaveCompressed,
      importSaveJson: s.importSaveJson,
      loadCareer: s.loadCareer,
      deleteCareer: s.deleteCareer,
      exitToClubPicker: s.exitToClubPicker,
    }))
  );

  const t = getT(language);
  const st = t.settings;
  const dateLocale = language === 'en' ? 'en-GB' : 'id-ID';
  const deleteTitleId = useId();
  const [justSaved, setJustSaved] = useState(false);
  const [ioMsg, setIoMsg] = useState<string | null>(null);
  const [dbEditorOpen, setDbEditorOpen] = useState(false);
  const [pendingDeleteSlotId, setPendingDeleteSlotId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const userClub = clubs.find((c) => c.id === userClubId);
  const pendingDeleteSlot = saveSlots.find((s) => s.id === pendingDeleteSlotId) ?? null;

  // Escape key closes delete confirmation modal
  useEffect(() => {
    if (!pendingDeleteSlot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingDeleteSlotId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeleteSlot]);

  const handleSave = async () => {
    await persistCurrentCareer();
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  const handleExportGzip = async () => {
    const gzBytes = await exportActiveSaveCompressed();
    if (!gzBytes) return;
    const copy = new Uint8Array(gzBytes.byteLength);
    copy.set(gzBytes);
    const blob = new Blob([copy], { type: 'application/gzip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchboss-${userClub?.id ?? 'save'}-${season.replace('/', '-')}-md${currentMatchday}.json.gz`;
    a.click();
    URL.revokeObjectURL(url);
    setIoMsg(st.exportGzipDone);
    setTimeout(() => setIoMsg(null), 2600);
  };

  const handleExport = () => {
    const json = exportActiveSaveJson();
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchboss-${userClub?.id ?? 'save'}-${season.replace('/', '-')}-md${currentMatchday}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setIoMsg(st.exportJsonDone);
    setTimeout(() => setIoMsg(null), 2600);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const res = await importSaveJson(buf);
    setIoMsg(res.message);
    setTimeout(() => setIoMsg(null), 3200);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-[#0F172A] dark:bg-[#059669] text-white flex items-center justify-center shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black tracking-tight text-[#0F172A] dark:text-white">
              {st.title}
            </h1>
            {userClub && (
              <p className="text-xs font-mono text-[#475569] dark:text-zinc-400">
                {userClub.name} • {season} • {t.common.matchday} {currentMatchday}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={exitToClubPicker}
          className={`min-h-[36px] px-3.5 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#0F1319] hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-bold text-[#0F172A] dark:text-zinc-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t.common.backToMenu}</span>
        </button>
      </section>

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Preferences + Career DB Editor */}
        <div className="lg:col-span-6 space-y-5">
          {/* Preferences */}
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 divide-y divide-[#E2E8F0] dark:divide-zinc-800">
            <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#0F1319]">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
                {st.preferencesTitle}
              </h2>
            </div>

            {/* Language */}
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#0F172A] dark:text-white">{st.language}</div>
                <div className="text-xs text-[#475569] dark:text-zinc-400">{st.languageDesc}</div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {(['id', 'en'] as LanguageCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLanguage(code)}
                    className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                      language === code
                        ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                        : 'border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {code === 'id' ? 'Bahasa Indonesia' : 'English'}
                  </button>
                ))}
              </div>
            </div>

            {/* Currency */}
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#0F172A] dark:text-white">{st.currency}</div>
                <div className="text-xs text-[#475569] dark:text-zinc-400">{st.currencyDesc}</div>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0">
                {CURRENCY_CODES.map((c: CurrencyCode) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`px-3 py-1.5 text-xs font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                      currency === c
                        ? 'bg-[#059669] text-white border-[#059669]'
                        : 'border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme */}
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#0F172A] dark:text-white">{st.theme}</div>
                <div className="text-xs text-[#475569] dark:text-zinc-400">{st.themeDesc}</div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING} ${
                    theme === 'light'
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>{st.lightMode}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING} ${
                    theme === 'dark'
                      ? 'bg-white text-[#0F172A] border-white'
                      : 'border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>{st.darkMode}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Active Career DB Editor */}
          <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#059669]" />
                  <span>{st.careerDbTitle}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300 font-bold">
                    {st.careerDbBadge}
                  </span>
                </div>
                <p className="text-xs text-[#475569] dark:text-zinc-400 mt-1">{st.careerDbDesc}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDbEditorOpen(true)}
                className={`px-3.5 py-2 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 dark:text-[#0F172A] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>{st.openCareerDb}</span>
              </button>
              <button
                type="button"
                disabled
                title={st.globalDbLockedHint}
                className="px-3 py-2 border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-zinc-900/60 text-[#64748B] dark:text-zinc-500 text-xs font-bold inline-flex items-center gap-1.5 opacity-75 cursor-not-allowed"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{st.globalDbLockedBtn}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono text-[#475569] dark:text-zinc-400">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F8FAFC] dark:bg-zinc-900 border border-[#E2E8F0] dark:border-zinc-800">
                <Lock className="w-2.5 h-2.5" /> {st.lockOvr}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F8FAFC] dark:bg-zinc-900 border border-[#E2E8F0] dark:border-zinc-800">
                <Lock className="w-2.5 h-2.5" /> {st.lockTransfer}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F8FAFC] dark:bg-zinc-900 border border-[#E2E8F0] dark:border-zinc-800">
                <Lock className="w-2.5 h-2.5" /> {st.lockRep}
              </span>
            </div>
          </section>
        </div>

        {/* Right Column: IndexedDB Save Slot Manager */}
        <section className="lg:col-span-6 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
          <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
              {st.savesTitle}
            </h2>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
              {st.savedSlotsCount.replace('{count}', String(saveSlots.length))}
            </span>
          </div>

          <div className="p-4 space-y-4">
            {/* Active Career Summary + Primary Actions */}
            {userClub && (
              <div className="p-3 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubBadge club={userClub} size="sm" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase font-semibold text-[#475569] dark:text-zinc-400">
                      {st.activeCareerLabel}
                    </div>
                    <div className="text-xs font-black text-[#0F172A] dark:text-white truncate">
                      {userClub.name} • {season} ({t.nav.matchdayShortPrefix}
                      {currentMatchday})
                    </div>
                    {lastSavedAt && (
                      <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400">
                        {st.lastSavedPrefix} {new Date(lastSavedAt).toLocaleString(dateLocale)}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSave}
                  className={`px-3.5 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
                >
                  {justSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{justSaved ? t.common.saved : st.manualSave}</span>
                </button>
              </div>
            )}

            {/* Export / Import Row */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportGzip}
                className={`px-3 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-[#0F172A] dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{st.exportGzip}</span>
              </button>
              <button
                type="button"
                onClick={handleExport}
                className={`px-3 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-[#0F172A] dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{st.exportJson}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`px-3 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-[#0F172A] dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{st.importSave}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,application/gzip,.json,.gz"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {ioMsg && (
              <div className="px-3 py-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">
                {ioMsg}
              </div>
            )}

            {/* Save Slots List */}
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 border-t border-[#E2E8F0] dark:border-zinc-800">
              {saveSlots.map((slot) => (
                <div key={slot.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0F172A] dark:text-white flex flex-wrap items-center gap-1.5">
                      <span className="truncate">{slot.clubName}</span>
                      {slot.id === saveId && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                          {t.common.activeBadge}
                        </span>
                      )}
                      {slot.isCustomDb && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 font-bold">
                          Custom DB
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums mt-0.5">
                      {slot.season} • {t.common.matchday} {slot.matchday} •{' '}
                      {new Date(slot.updatedAt).toLocaleString(dateLocale)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {slot.id !== saveId && (
                      <button
                        type="button"
                        onClick={() => loadCareer(slot.id)}
                        className={`px-2.5 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-[#0F172A] dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer ${FOCUS_RING}`}
                      >
                        <Play className="w-3 h-3" />
                        <span>{t.common.load}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDeleteSlotId(slot.id)}
                      className={`p-1.5 text-[#475569] dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer ${FOCUS_RING}`}
                      title={t.common.delete}
                      aria-label={t.common.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {dbEditorOpen && (
        <DbEditorModal open={dbEditorOpen} mode="career" onClose={() => setDbEditorOpen(false)} />
      )}

      {/* Delete Saved Career Confirmation Modal (Portaled to document.body) */}
      {pendingDeleteSlot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setPendingDeleteSlotId(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={deleteTitleId}
              className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 w-full max-w-sm p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id={deleteTitleId} className="font-bold text-sm text-[#0F172A] dark:text-white">
                    {st.deleteModalTitle}
                  </h3>
                  <p className="text-xs text-[#475569] dark:text-zinc-400 mt-1">
                    {st.deleteModalDescPrefix}{' '}
                    <strong className="text-[#0F172A] dark:text-white">
                      {pendingDeleteSlot.clubName}
                    </strong>{' '}
                    ({pendingDeleteSlot.season} • {t.common.matchday} {pendingDeleteSlot.matchday}){' '}
                    {st.deleteModalDescSuffix}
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
                  {st.confirmDelete}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
