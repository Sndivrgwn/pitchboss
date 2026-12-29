import { create } from 'zustand';

export type ToastTone = 'success' | 'info' | 'warn' | 'error';

export interface BroadcastToastItem {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
  accentColor?: string;
}

interface ToastStore {
  toasts: BroadcastToastItem[];
  push: (
    item: Omit<BroadcastToastItem, 'id' | 'tone'> & {
      tone?: ToastTone;
      durationMs?: number;
    }
  ) => void;
  dismiss: (id: string) => void;
}

const MAX_VISIBLE_TOASTS = 3;

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: ({ title, message, tone = 'info', accentColor, durationMs = 2800 }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts, { id, title, message, tone, accentColor }].slice(
        -MAX_VISIBLE_TOASTS
      ),
    }));
    if (typeof window !== 'undefined' && durationMs > 0) {
      window.setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      }, durationMs);
    }
  },
  dismiss: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

export function showBroadcastToast(
  input: Omit<BroadcastToastItem, 'id' | 'tone'> & {
    tone?: ToastTone;
    durationMs?: number;
  }
) {
  useToastStore.getState().push(input);
}
