import { Suspense, type ReactNode } from 'react';
import { GameGuard } from '@/components/GameGuard';
import { BiddingWarModal } from '@/components/modals/BiddingWarModal';
import { CareerLifecycleModals } from '@/components/modals/CareerLifecycleModals';

function GameShellFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="text-center space-y-2.5">
        <div className="w-11 h-11 mx-auto bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center font-mono font-black tracking-tight">
          PB
        </div>
        <div className="w-24 h-0.5 mx-auto bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div className="h-full w-10 bg-emerald-600 dark:bg-emerald-400 animate-broadcast-scan" />
        </div>
      </div>
    </div>
  );
}

export default function GameLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<GameShellFallback />}>
      <GameGuard>
        {children}
        <CareerLifecycleModals />
        <BiddingWarModal />
      </GameGuard>
    </Suspense>
  );
}
