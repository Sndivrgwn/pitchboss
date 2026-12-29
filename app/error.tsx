'use client';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#0B0D10] p-6">
      <div className="max-w-md w-full bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 text-center">
        <div className="text-xs font-mono font-bold uppercase text-red-600 dark:text-red-400">
          Terjadi Kesalahan Runtime
        </div>
        <h2 className="text-lg font-black tracking-tight">PitchBoss Mengalami Kendala</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          {error.message || 'Gagal memuat tampilan. Data simpanan Anda tetap aman di IndexedDB.'}
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            onClick={reset}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            Coba Lagi
          </button>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold cursor-pointer"
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    </div>
  );
}
