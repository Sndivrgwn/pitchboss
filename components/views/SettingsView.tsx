'use client';

import { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertTriangle, Check, Database, Download, Lock, LogOut, Moon, Play, Save, Sun, Trash2, Upload } from 'lucide-react';
const DbEditorModal = dynamic(
  () => import('@/components/DbEditorModal').then((m) => m.DbEditorModal),
  { ssr: false }
);
import { getT } from '@/lib/i18n/translations';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { CURRENCY_CODES, type CurrencyCode, type LanguageCode } from '@/lib/types/game';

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
  const dateLocale = language === 'en' ? 'en-GB' : 'id-ID';
  const [justSaved, setJustSaved] = useState(false);
  const [ioMsg, setIoMsg] = useState<string | null>(null);
  const [dbEditorOpen, setDbEditorOpen] = useState(false);
  const [pendingDeleteSlotId, setPendingDeleteSlotId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingDeleteSlot = saveSlots.find((s) => s.id === pendingDeleteSlotId) ?? null;

  const handleSave = async () => {
    await persistCurrentCareer();
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  const handleExportGzip = async () => {
    const gzBytes = await exportActiveSaveCompressed();
    if (!gzBytes) return;
    const club = clubs.find((c) => c.id === userClubId);
    const copy = new Uint8Array(gzBytes.byteLength);
    copy.set(gzBytes);
    const blob = new Blob([copy], { type: 'application/gzip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchboss-${club?.id ?? 'save'}-${season.replace('/', '-')}-md${currentMatchday}.json.gz`;
    a.click();
    URL.revokeObjectURL(url);
    setIoMsg(t.settings.exportGzipDone);
    setTimeout(() => setIoMsg(null), 2600);
  };

  const handleExport = () => {
    const json = exportActiveSaveJson();
    if (!json) return;
    const club = clubs.find((c) => c.id === userClubId);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchboss-${club?.id ?? 'save'}-${season.replace('/', '-')}-md${currentMatchday}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setIoMsg(t.settings.exportJsonDone);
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
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
        <h2 className="text-lg font-bold tracking-tight">{t.settings.title}</h2>
        <button
          onClick={exitToClubPicker}
          className="px-3 py-1.5 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          {t.common.backToMenu}
        </button>
      </div>

      {/* Preferences Card */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
        {/* Language */}
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold">{t.settings.language}</div>
            <div className="text-xs text-zinc-500">Indonesia (default) / English</div>
          </div>
          <div className="flex gap-1.5">
            {(['id', 'en'] as LanguageCode[]).map((code) => (
              <button
                key={code}
                onClick={() => setLanguage(code)}
                className={`px-3.5 py-1.5 text-xs font-bold border cursor-pointer ${
                  language === code
                    ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200 dark:border-zinc-700'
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
            <div className="text-sm font-bold">{t.settings.currency}</div>
            <div className="text-xs text-zinc-500">EUR (€) • GBP (£) • USD ($) • IDR (Rp)</div>
          </div>
          <div className="flex gap-1.5">
            {CURRENCY_CODES.map((c: CurrencyCode) => (
              <button
                key={c}
                onClick={() => setCurrency(c)}
                className={`px-3 py-1.5 text-xs font-mono font-bold border cursor-pointer ${
                  currency === c
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-zinc-200 dark:border-zinc-700'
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
            <div className="text-sm font-bold">{t.settings.theme}</div>
            <div className="text-xs text-zinc-500">Editorial Light / Broadcast Dark</div>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => setTheme('light')}
              className={`px-3 py-1.5 text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                theme === 'light'
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              {t.settings.lightMode}
            </button>
            <button
              onClick={() => setTheme('dark')}
              className={`px-3 py-1.5 text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                theme === 'dark'
                  ? 'bg-white text-zinc-950 border-white'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              {t.settings.darkMode}
            </button>
          </div>
        </div>
      </section>

      {/* IndexedDB Save Manager */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">{t.settings.savesTitle}</h3>
            {lastSavedAt && (
              <p className="text-[11px] font-mono text-zinc-500">
                {t.settings.lastSavedPrefix} {new Date(lastSavedAt).toLocaleString(dateLocale)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={handleSave}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {justSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {justSaved ? t.common.saved : t.settings.manualSave}
            </button>
            <button
              onClick={handleExportGzip}
              className="px-3 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.settings.exportGzip}
            </button>
            <button
              onClick={handleExport}
              className="px-3 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.settings.exportJson}
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {t.settings.importSave}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,application/gzip,.json,.gz"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>
        {ioMsg && (
          <div className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
            {ioMsg}
          </div>
        )}

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border-t border-zinc-200 dark:border-zinc-800">
          {saveSlots.map((slot) => (
            <div key={slot.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold flex items-center gap-2">
                  {slot.clubName}
                  {slot.id === saveId && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      {t.common.activeBadge}
                    </span>
                  )}
                  {slot.isCustomDb && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      Custom DB
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-zinc-500">
                  {slot.season} • {t.common.matchday} {slot.matchday} •{' '}
                  {new Date(slot.updatedAt).toLocaleString(dateLocale)}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {slot.id !== saveId && (
                  <button
                    onClick={() => loadCareer(slot.id)}
                    className="px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    {t.common.load}
                  </button>
                )}
                <button
                  onClick={() => setPendingDeleteSlotId(slot.id)}
                  className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                  title={t.common.delete}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* DB Editor Karier Aktif (Terpisah dari Global DB Editor) */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              <span>{t.settings.careerDbTitle}</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                {t.settings.careerDbBadge}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              {t.settings.careerDbDesc}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setDbEditorOpen(true)}
              className="px-3 py-1.5 bg-zinc-950 hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              {t.settings.openCareerDb}
            </button>
            <button
              disabled
              title={t.settings.globalDbLockedHint}
              className="px-3 py-1.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-400 dark:text-zinc-500 text-xs font-bold flex items-center gap-1.5 opacity-65 cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5" />
              {t.settings.globalDbLockedBtn}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono text-zinc-400">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <Lock className="w-2.5 h-2.5" /> {t.settings.lockOvr}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <Lock className="w-2.5 h-2.5" /> {t.settings.lockTransfer}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <Lock className="w-2.5 h-2.5" /> {t.settings.lockRep}
          </span>
        </div>
      </section>

      {dbEditorOpen && (
        <DbEditorModal open={dbEditorOpen} mode="career" onClose={() => setDbEditorOpen(false)} />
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
                <h3 className="font-bold text-sm">{t.settings.deleteModalTitle}</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {t.settings.deleteModalDescPrefix} <strong className="text-zinc-900 dark:text-white">{pendingDeleteSlot.clubName}</strong> ({pendingDeleteSlot.season} • {t.common.matchday} {pendingDeleteSlot.matchday}) {t.settings.deleteModalDescSuffix}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                onClick={() => setPendingDeleteSlotId(null)}
                className="px-3.5 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                onClick={async () => {
                  const id = pendingDeleteSlot.id;
                  setPendingDeleteSlotId(null);
                  await deleteCareer(id);
                }}
                className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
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
