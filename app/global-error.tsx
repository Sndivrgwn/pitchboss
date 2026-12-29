'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen flex items-center justify-center bg-[#0B0D10] text-white p-6 font-sans">
        <div className="max-w-md w-full bg-[#13161B] border border-zinc-800 p-6 space-y-4 text-center">
          <div className="text-xs font-mono font-bold uppercase text-red-400">
            Error Kritis Aplikasi
          </div>
          <h2 className="text-lg font-black">PitchBoss Tidak Dapat Dimuat</h2>
          <p className="text-xs text-zinc-400">
            {error.message || 'Data karier lokal Anda di IndexedDB tetap tersimpan.'}
          </p>
          <button
            onClick={reset}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            Muat Ulang
          </button>
        </div>
      </body>
    </html>
  );
}
