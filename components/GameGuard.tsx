'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import { motion } from 'motion/react';
import { AppShell } from '@/components/AppShell';
import { getT } from '@/lib/i18n/translations';
import { VIEW_TRANSITION } from '@/lib/motion';
import {
  getLastActiveSaveId,
  getTabFromPathname,
  registerNavigator,
  setLastActiveSaveId,
} from '@/lib/navigation/routes';
import { useGameStore } from '@/lib/store/useGameStore';

export function GameGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    initApp,
    baseDb,
    loadingBaseDb,
    baseDbError,
    userClubId,
    saveSlots,
    language,
    gameOverReason,
    loadCareer,
    exitToClubPicker,
  } = useGameStore(
    useShallow((s) => ({
      initApp: s.initApp,
      baseDb: s.baseDb,
      loadingBaseDb: s.loadingBaseDb,
      baseDbError: s.baseDbError,
      userClubId: s.userClubId,
      saveSlots: s.saveSlots,
      language: s.language,
      gameOverReason: s.gameOverReason,
      loadCareer: s.loadCareer,
      exitToClubPicker: s.exitToClubPicker,
    }))
  );

  const t = getT(language);
  const [resumingCareer, setResumingCareer] = useState(false);
  const resumeAttemptedRef = useRef(false);

  // Register Next.js App Router navigator so store actions & legacy callers route cleanly
  useEffect(() => {
    registerNavigator({
      push: (href) => router.push(href),
      replace: (href) => router.replace(href),
      back: () => router.back(),
    });
    return () => registerNavigator(null);
  }, [router]);

  // Keep store activeTab mirrored with the active URL pathname
  useEffect(() => {
    const tab = getTabFromPathname(pathname);
    if (tab && useGameStore.getState().activeTab !== tab) {
      useGameStore.setState({ activeTab: tab });
    }
  }, [pathname]);

  // Boot base database if not loaded yet (e.g. direct URL load or browser refresh)
  useEffect(() => {
    if (!baseDb && !loadingBaseDb && !baseDbError) {
      void initApp();
    }
  }, [baseDb, loadingBaseDb, baseDbError, initApp]);

  // Auto-resume last active career on refresh (Option 1), or redirect to ClubPicker if none
  useEffect(() => {
    if (!baseDb || loadingBaseDb || userClubId) return;
    if (resumeAttemptedRef.current) return;

    const lastSaveId = getLastActiveSaveId();
    const hasValidSave = lastSaveId ? saveSlots.some((s) => s.id === lastSaveId) : false;

    if (lastSaveId && hasValidSave) {
      resumeAttemptedRef.current = true;
      setResumingCareer(true);
      void loadCareer(lastSaveId, { skipNavigation: true }).finally(() => {
        setResumingCareer(false);
      });
    } else {
      if (lastSaveId && !hasValidSave) {
        setLastActiveSaveId(null);
      }
      resumeAttemptedRef.current = true;
      router.replace('/');
    }
  }, [baseDb, loadingBaseDb, userClubId, saveSlots, loadCareer, router]);

  const isLoading =
    loadingBaseDb || (!baseDb && !baseDbError) || resumingCareer || (!userClubId && !baseDbError);
  const isBlocked = isLoading || Boolean(baseDbError) || Boolean(gameOverReason);

  return (
    <>
      {isLoading && (
        <div
          className="fixed inset-0 z-50 bg-white dark:bg-[#0B0D10] flex items-center justify-center p-6"
          suppressHydrationWarning
        >
          <div className="text-center space-y-2.5" suppressHydrationWarning>
            <div
              className="w-11 h-11 mx-auto bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center font-mono font-black tracking-tight"
              suppressHydrationWarning
            >
              PB
            </div>
            <div className="w-24 h-0.5 mx-auto bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div className="h-full w-10 bg-emerald-600 dark:bg-emerald-400 animate-broadcast-scan" />
            </div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-zinc-500">
              {t.common.loading}
            </p>
          </div>
        </div>
      )}

      {!isLoading && baseDbError && (
        <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0D10] flex items-center justify-center p-6">
          <div className="max-w-md border border-red-300 bg-red-50 dark:bg-red-950/40 p-5 text-xs space-y-2">
            <div className="font-bold text-red-700 dark:text-red-300">Gagal Memuat Database</div>
            <p className="font-mono">{baseDbError}</p>
          </div>
        </div>
      )}

      {!isLoading && !baseDbError && gameOverReason && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-zinc-950 text-white">
          <div className="max-w-md w-full border border-red-600 bg-[#13161B] p-7 text-center space-y-4">
            <div className="text-xs font-mono uppercase tracking-widest text-red-500 font-black">
              GAME OVER • PAILIT
            </div>
            <h1 className="text-2xl font-black tracking-tight">Klub Dinyatakan Bangkrut</h1>
            <p className="text-xs text-zinc-300 leading-relaxed">{gameOverReason}</p>
            <button
              onClick={() => {
                exitToClubPicker();
                router.push('/');
              }}
              className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
            >
              Kembali ke Menu &amp; Mulai Karier Baru
            </button>
          </div>
        </div>
      )}

      {/* Always keep {children} in the render tree so Next.js 16 Instant Navigation can validate every segment */}
      <div className={isBlocked ? 'hidden' : undefined} aria-hidden={isBlocked || undefined}>
        <AppShell>
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={VIEW_TRANSITION}
          >
            {children}
          </motion.div>
        </AppShell>
      </div>
    </>
  );
}
