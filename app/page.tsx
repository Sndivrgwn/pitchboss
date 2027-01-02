'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ClubPicker } from '@/components/ClubPicker';
import { getT } from '@/lib/i18n/translations';
import { registerNavigator } from '@/lib/navigation/routes';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';

export default function HomePage() {
  const router = useRouter();
  const {
    initApp,
    ensureBaseDbLoaded,
    appInitialized,
    baseDb,
    loadingBaseDb,
    baseDbError,
    userClubId,
    language,
  } = useGameStore(
    useShallow((s) => ({
      initApp: s.initApp,
      ensureBaseDbLoaded: s.ensureBaseDbLoaded,
      appInitialized: s.appInitialized,
      baseDb: s.baseDb,
      loadingBaseDb: s.loadingBaseDb,
      baseDbError: s.baseDbError,
      userClubId: s.userClubId,
      language: s.language,
    }))
  );
  const t = getT(language);

  useEffect(() => {
    registerNavigator({
      push: (href) => router.push(href),
      replace: (href) => router.replace(href),
      back: () => router.back(),
    });
    return () => registerNavigator(null);
  }, [router]);

  useEffect(() => {
    if (!appInitialized && !baseDbError) {
      void initApp();
    }
  }, [appInitialized, baseDbError, initApp]);

  useEffect(() => {
    if (appInitialized && !userClubId && !baseDb && !loadingBaseDb && !baseDbError) {
      void ensureBaseDbLoaded();
    }
  }, [appInitialized, userClubId, baseDb, loadingBaseDb, baseDbError, ensureBaseDbLoaded]);

  useEffect(() => {
    if (userClubId) {
      router.replace('/dashboard');
    }
  }, [userClubId, router]);

  if ((!appInitialized && !baseDbError) || userClubId) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6"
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
    );
  }

  if (baseDbError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-5 text-xs space-y-2">
          <div className="font-bold text-red-700 dark:text-red-300">
            {t.home.dbLoadErrorTitle}
          </div>
          <p className="font-mono text-[#0F172A] dark:text-zinc-200">{baseDbError}</p>
        </div>
      </div>
    );
  }

  return <ClubPicker />;
}
