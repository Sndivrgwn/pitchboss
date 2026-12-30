'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ClubPicker } from '@/components/ClubPicker';
import { getT } from '@/lib/i18n/translations';
import { registerNavigator } from '@/lib/navigation/routes';
import { useGameStore } from '@/lib/store/useGameStore';

export default function HomePage() {
  const router = useRouter();
  const {
    initApp,
    baseDb,
    loadingBaseDb,
    baseDbError,
    userClubId,
    language,
  } = useGameStore();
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
    if (!baseDb && !loadingBaseDb && !baseDbError) {
      void initApp();
    }
  }, [baseDb, loadingBaseDb, baseDbError, initApp]);

  useEffect(() => {
    if (userClubId) {
      router.replace('/dashboard');
    }
  }, [userClubId, router]);

  if (loadingBaseDb || (!baseDb && !baseDbError) || userClubId) {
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
        <div className="max-w-md border border-red-300 bg-red-50 dark:bg-red-950/40 p-5 text-xs space-y-2">
          <div className="font-bold text-red-700 dark:text-red-300">Gagal Memuat Database</div>
          <p className="font-mono">{baseDbError}</p>
        </div>
      </div>
    );
  }

  return <ClubPicker />;
}
