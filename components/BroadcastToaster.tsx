'use client';

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toastVariants } from '@/lib/motion';
import { useToastStore, type ToastTone } from '@/lib/store/useToastStore';

function getToneAccent(tone: ToastTone) {
  switch (tone) {
    case 'success':
      return {
        bar: '#10B981',
        icon: CheckCircle2,
        iconCls: 'text-emerald-600 dark:text-emerald-400',
      };
    case 'warn':
      return {
        bar: '#F59E0B',
        icon: AlertTriangle,
        iconCls: 'text-amber-600 dark:text-amber-400',
      };
    case 'error':
      return {
        bar: '#EF4444',
        icon: XCircle,
        iconCls: 'text-rose-600 dark:text-rose-400',
      };
    case 'info':
    default:
      return {
        bar: '#18181B',
        icon: Info,
        iconCls: 'text-zinc-700 dark:text-zinc-300',
      };
  }
}

export function BroadcastToaster() {
  const { toasts, dismiss } = useToastStore();

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed z-[70] top-16 inset-x-3 sm:inset-x-auto sm:right-4 sm:w-80 pointer-events-none flex flex-col gap-2"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {toasts.map((toast) => {
          const meta = getToneAccent(toast.tone);
          const Icon = meta.icon;
          const barColor = toast.accentColor ?? meta.bar;

          return (
            <motion.div
              key={toast.id}
              layout
              variants={toastVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="pointer-events-auto relative overflow-hidden bg-white/95 dark:bg-[#13161B]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-lg flex items-start gap-2.5 pl-3.5 pr-2.5 py-2.5"
            >
              {/* Left Broadcast Accent Bar */}
              <span
                className="absolute left-0 top-0 bottom-0 w-1"
                style={{ backgroundColor: barColor }}
              />
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${meta.iconCls}`} />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-black uppercase tracking-wider text-zinc-950 dark:text-zinc-100 leading-tight">
                  {toast.title}
                </div>
                {toast.message && (
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-snug mt-0.5">
                    {toast.message}
                  </p>
                )}
              </div>
              <button
                onClick={() => dismiss(toast.id)}
                className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer shrink-0"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
