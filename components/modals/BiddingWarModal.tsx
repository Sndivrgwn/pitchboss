'use client';

import React, { useEffect, useState } from 'react';
import { Flame, ShieldAlert, Swords, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { SQUAD_ROLE_LABELS, type SquadRole } from '@/lib/engine/managementEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

/**
 * Global Bidding War Modal — automatically appears whenever an AI rival hijacks
 * a hot transfer target the user is attempting to sign.
 */
export function BiddingWarModal() {
  const {
    language,
    currency,
    userClubId,
    clubs,
    activeBiddingWar,
    resolveActiveBiddingWar,
    cancelActiveBiddingWar,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      activeBiddingWar: s.activeBiddingWar,
      resolveActiveBiddingWar: s.resolveActiveBiddingWar,
      cancelActiveBiddingWar: s.cancelActiveBiddingWar,
    }))
  );

  const isEn = language === 'en';
  const userClub = clubs.find((c) => c.id === userClubId);

  const [feeInput, setFeeInput] = useState(0);
  const [wageInput, setWageInput] = useState(0);
  const [roleInput, setRoleInput] = useState<SquadRole>('KEY');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (activeBiddingWar) {
      setFeeInput(
        activeBiddingWar.rivalFeeEur > 0
          ? Math.round((activeBiddingWar.rivalFeeEur * 1.06) / 25_000) * 25_000
          : 0
      );
      setWageInput(Math.round((activeBiddingWar.rivalWageEur * 1.08) / 50) * 50);
      setRoleInput('KEY');
      setStatusMsg(null);
    }
  }, [activeBiddingWar]);

  if (!activeBiddingWar || !userClub) return null;

  const handleSubmit = () => {
    const res = resolveActiveBiddingWar(feeInput, wageInput, roleInput);
    if (res.outcome !== 'WON' && res.outcome !== 'LOST') {
      setStatusMsg(res.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#13161B] border-2 border-orange-500 max-w-xl w-full p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
          <div className="flex items-start gap-2.5">
            <Swords className="w-6 h-6 text-orange-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-[11px] font-mono font-bold uppercase text-orange-600 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? `BIDDING WAR · ROUND ${activeBiddingWar.round}/2`
                    : `PERANG TAWARAN · RONDE ${activeBiddingWar.round}/2`}
                </span>
              </div>
              <h2 className="text-base font-black text-[#0F172A] dark:text-white">
                {activeBiddingWar.rivalClubName}{' '}
                {isEn ? 'Hijacked' : 'Ikut Membajak'} {activeBiddingWar.playerName}!
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={cancelActiveBiddingWar}
            className="p-1 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Head-to-head Rival vs User */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="border border-red-300 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 p-3 space-y-1">
            <div className="text-[10px] font-mono font-bold uppercase text-red-700 dark:text-red-400">
              {isEn ? 'Rival Offer' : 'Tawaran Rival'}
            </div>
            <div className="font-black text-[#0F172A] dark:text-white">
              {activeBiddingWar.rivalClubName}
            </div>
            <div className="text-[11px] text-[#64748B] dark:text-zinc-400">
              Rep {activeBiddingWar.rivalReputation}
            </div>
            {activeBiddingWar.rivalFeeEur > 0 && (
              <div className="font-mono font-bold text-red-700 dark:text-red-300">
                Fee: {formatMoney(activeBiddingWar.rivalFeeEur, currency)}
              </div>
            )}
            <div className="font-mono font-bold text-red-700 dark:text-red-300">
              {isEn ? 'Wage:' : 'Gaji:'} {formatMoney(activeBiddingWar.rivalWageEur, currency)}/wk
            </div>
          </div>

          <div className="border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1">
            <div className="text-[10px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400">
              {isEn ? 'Your Club' : 'Klub Anda'}
            </div>
            <div className="font-black text-[#0F172A] dark:text-white">{userClub.name}</div>
            <div className="text-[11px] text-[#64748B] dark:text-zinc-400">
              Rep {userClub.reputation}
            </div>
            <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {isEn ? 'Budget:' : 'Kas:'} {formatMoney(userClub.budget, currency)}
            </div>
          </div>
        </div>

        {/* Counter Controls */}
        <div className="space-y-3 bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-zinc-800 p-3.5 text-xs">
          {activeBiddingWar.rivalFeeEur > 0 && (
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#64748B] dark:text-zinc-400 mb-1">
                {isEn ? 'Counter Transfer Fee (EUR)' : 'Tawaran Biaya Transfer Baru (EUR)'}
              </label>
              <input
                type="number"
                step={25000}
                min={0}
                value={feeInput}
                onChange={(e) => setFeeInput(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono font-bold"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#64748B] dark:text-zinc-400 mb-1">
                {isEn ? 'Counter Weekly Wage (EUR)' : 'Tawaran Gaji Mingguan (EUR)'}
              </label>
              <input
                type="number"
                step={100}
                min={350}
                value={wageInput}
                onChange={(e) => setWageInput(Math.max(350, Number(e.target.value)))}
                className="w-full px-3 py-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#64748B] dark:text-zinc-400 mb-1">
                {isEn ? 'Promised Squad Role' : 'Janji Peran Skuad'}
              </label>
              <select
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as SquadRole)}
                className="w-full px-3 py-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-bold"
              >
                {(['KEY', 'FIRST_TEAM', 'ROTATION', 'PROSPECT'] as SquadRole[]).map((r) => (
                  <option key={r} value={r}>
                    {SQUAD_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {statusMsg && (
          <div className="flex items-center gap-2 text-xs font-mono text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
          <button
            type="button"
            onClick={cancelActiveBiddingWar}
            className="px-3.5 py-2 border border-[#CBD5E1] dark:border-zinc-700 text-xs font-bold uppercase text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {isEn ? 'Walk Away' : 'Mundur'}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-black uppercase cursor-pointer"
          >
            {isEn ? 'Submit Counter-Bid' : 'Ajukan Tawaran Balasan'}
          </button>
        </div>
      </div>
    </div>
  );
}
