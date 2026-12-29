'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AppShell } from '@/components/AppShell';
import { ClubPicker } from '@/components/ClubPicker';
import { CalendarView } from '@/components/views/CalendarView';
import { ClubManagementView } from '@/components/views/ClubManagementView';
import { ClubProfileView } from '@/components/views/ClubProfileView';
import { CompetitionsView } from '@/components/views/CompetitionsView';
import { DashboardView } from '@/components/views/DashboardView';
import { MatchdayView } from '@/components/views/MatchdayView';
import { NewsInboxView } from '@/components/views/NewsInboxView';
import { PlayerProfileView } from '@/components/views/PlayerProfileView';
import { SettingsView } from '@/components/views/SettingsView';
import { SquadTacticsView } from '@/components/views/SquadTacticsView';
import { TransferView } from '@/components/views/TransferView';
import { getT } from '@/lib/i18n/translations';
import { VIEW_TRANSITION } from '@/lib/motion';
import { useGameStore } from '@/lib/store/useGameStore';

export default function HomePage() {
  const {
    initApp,
    baseDb,
    loadingBaseDb,
    baseDbError,
    userClubId,
    activeTab,
    language,
    gameOverReason,
    exitToClubPicker,
  } = useGameStore();
  const t = getT(language);

  useEffect(() => {
    initApp();
  }, [initApp]);

  if (loadingBaseDb || (!baseDb && !baseDbError)) {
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

  if (!userClubId) {
    return <ClubPicker />;
  }

  if (gameOverReason) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-zinc-950 text-white">
        <div className="max-w-md w-full border border-red-600 bg-[#13161B] p-7 text-center space-y-4">
          <div className="text-xs font-mono uppercase tracking-widest text-red-500 font-black">
            GAME OVER • PAILIT
          </div>
          <h1 className="text-2xl font-black tracking-tight">Klub Dinyatakan Bangkrut</h1>
          <p className="text-xs text-zinc-300 leading-relaxed">{gameOverReason}</p>
          <button
            onClick={exitToClubPicker}
            className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Kembali ke Menu &amp; Mulai Karier Baru
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={VIEW_TRANSITION}
        >
          {activeTab === 'dashboard' && <DashboardView />}
          {activeTab === 'squad' && <SquadTacticsView />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'transfers' && <TransferView />}
          {activeTab === 'inbox' && <NewsInboxView />}
          {activeTab === 'club' && <ClubManagementView />}
          {activeTab === 'competitions' && <CompetitionsView />}
          {activeTab === 'matchday' && <MatchdayView />}
          {activeTab === 'settings' && <SettingsView />}
          {activeTab === 'player_profile' && <PlayerProfileView />}
          {activeTab === 'club_profile' && <ClubProfileView />}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
}
