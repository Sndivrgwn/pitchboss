'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  computeAmbitiousBudgetBonusEur,
  elevateBoardTarget,
  getBoardTargetLabel,
  MANAGER_ARCHETYPES,
  type ManagerArchetype,
} from '@/lib/engine/managementEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';
import { useShallow } from 'zustand/react/shallow';

/**
 * Renders the 3 high-priority lifecycle modals for Point 4:
 * 1. BoardSackingRescueModal (when sacked -> pick 1 of 3 emergency rescue clubs or start new career)
 * 2. ManagerArchetypeModal (when managerProfile.archetype is unset -> new career or legacy save migration)
 * 3. SeasonExpectationModal (start of season -> Standard vs Ambitious board negotiation)
 */
export function CareerLifecycleModals() {
  const {
    language,
    currency,
    season,
    currentMatchday,
    userClubId,
    clubs,
    leagues,
    managerProfile,
    boardState,
    gameOverReason,
    chooseManagerArchetype,
    setSeasonBoardExpectation,
    acceptRescueOffer,
    exitToClubPicker,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      leagues: s.leagues,
      managerProfile: s.managerProfile,
      boardState: s.boardState,
      gameOverReason: s.gameOverReason,
      chooseManagerArchetype: s.chooseManagerArchetype,
      setSeasonBoardExpectation: s.setSeasonBoardExpectation,
      acceptRescueOffer: s.acceptRescueOffer,
      exitToClubPicker: s.exitToClubPicker,
    }))
  );

  const [busyId, setBusyId] = useState<string | null>(null);
  const isEn = language === 'en';

  if (!userClubId || gameOverReason) return null;
  const userClub = clubs.find((c) => c.id === userClubId);
  if (!userClub) return null;
  const userLeague = leagues.find((l) => l.id === userClub.leagueId);

  // PRIORITY 1: SACKED -> EMERGENCY RESCUE OFFERS MODAL
  if (boardState?.sacked) {
    return (
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white dark:bg-[#13161B] border-2 border-red-600 max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
          <div className="flex items-start gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
            <ShieldAlert className="w-7 h-7 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-[11px] font-mono font-bold uppercase text-red-600">
                {isEn ? 'BREAKING · CONTRACT TERMINATED' : 'BREAKING · PEMUTUSAN KONTRAK'}
              </div>
              <h2 className="text-lg font-black text-[#0F172A] dark:text-white">
                {isEn
                  ? `${userClub.name} Have Sacked You`
                  : `${userClub.name} Resmi Memecat Anda`}
              </h2>
              <p className="text-xs text-[#475569] dark:text-zinc-300 mt-1">
                {isEn
                  ? 'Your career is not over! Choose one of these rescue clubs to rebuild your reputation in Journeyman mode, or start a fresh career.'
                  : 'Karier Anda belum berakhir! Pilih salah satu tawaran klub penyelamat di bawah ini untuk bangkit kembali (Mode Journeyman), atau mulai karier baru.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {boardState.rescueOffers.map((offer) => (
              <div
                key={offer.id}
                className="border border-[#CBD5E1] dark:border-zinc-800 p-3.5 flex flex-col justify-between gap-3 bg-slate-50 dark:bg-zinc-900/60"
              >
                <div>
                  <div className="text-sm font-black text-[#0F172A] dark:text-white">
                    {offer.clubName}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-zinc-400">
                    {offer.leagueName}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#64748B] dark:text-zinc-400">Rep {offer.reputation}</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(offer.budgetEur, currency)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={async () => {
                    setBusyId(offer.id);
                    await acceptRescueOffer(offer.id);
                    setBusyId(null);
                  }}
                  className="w-full py-2 bg-[#0F172A] hover:bg-emerald-700 text-white dark:bg-white dark:text-[#0F172A] text-xs font-bold uppercase cursor-pointer disabled:opacity-50"
                >
                  {busyId === offer.id
                    ? '...'
                    : isEn
                    ? 'Take Charge'
                    : 'Ambil Alih Klub'}
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
            <button
              type="button"
              onClick={exitToClubPicker}
              className="px-3.5 py-2 text-xs font-bold border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {isEn ? 'Exit to Club Picker' : 'Keluar ke Pilih Klub'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // PRIORITY 2: MANAGER ARCHETYPE SELECTION (NEW CAREER OR LEGACY SAVE MIGRATION)
  if (!managerProfile.archetype) {
    const archetypes = Object.values(MANAGER_ARCHETYPES);
    return (
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 max-w-3xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
          <div className="border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
            <div className="text-[11px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isEn ? 'MANAGER PHILOSOPHY' : 'FILOSOFI KEPELATIHAN'}</span>
            </div>
            <h2 className="text-lg font-black text-[#0F172A] dark:text-white mt-0.5">
              {isEn
                ? 'Choose Your Coaching Archetype'
                : 'Pilih Gaya Kepelatihan Anda'}
            </h2>
            <p className="text-xs text-[#475569] dark:text-zinc-300 mt-1">
              {isEn
                ? 'Your archetype grants a permanent passive bonus, unlocks 3 upgradeable perks as you level up, and shapes which clubs target you in the Job Market.'
                : 'Gaya kepelatihan memberi bonus pasif permanen, membuka 3 skill perk yang bisa di-upgrade tiap naik level, dan memengaruhi klub mana yang mengincar Anda di Bursa Pelatih.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {archetypes.map((arch) => (
              <button
                key={arch.id}
                type="button"
                onClick={() => chooseManagerArchetype(arch.id as ManagerArchetype)}
                className="text-left border border-[#CBD5E1] dark:border-zinc-700 hover:border-[#0F172A] dark:hover:border-white p-4 space-y-2.5 bg-white dark:bg-[#171B22] transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-sm font-black uppercase tracking-wide"
                    style={{ color: arch.accentColor }}
                  >
                    {isEn ? arch.nameEn : arch.nameId}
                  </span>
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-200 group-hover:bg-[#0F172A] group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-[#0F172A]">
                    {isEn ? 'Select' : 'Pilih'}
                  </span>
                </div>
                <p className="text-xs text-[#475569] dark:text-zinc-300">
                  {isEn ? arch.taglineEn : arch.taglineId}
                </p>
                <div className="text-[11px] font-semibold text-[#0F172A] dark:text-white bg-slate-50 dark:bg-zinc-900/70 px-2.5 py-1.5 border-l-2 border-emerald-600">
                  {isEn ? arch.passiveEn : arch.passiveId}
                </div>
                <div className="text-[10px] font-mono text-[#64748B] dark:text-zinc-400">
                  Perks: {arch.perks.map((p) => (isEn ? p.nameEn : p.nameId)).join(' · ')}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // PRIORITY 3: START-OF-SEASON BOARD EXPECTATION NEGOTIATION
  if (
    boardState &&
    boardState.expectationDecidedSeason !== season &&
    currentMatchday <= 2
  ) {
    const standardLabel = getBoardTargetLabel(boardState.baseTarget, language);
    const ambitiousTarget = elevateBoardTarget(boardState.baseTarget, userLeague);
    const ambitiousLabel = getBoardTargetLabel(ambitiousTarget, language);
    const budgetBonusEur = computeAmbitiousBudgetBonusEur(userClub, userLeague);

    return (
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 max-w-2xl w-full p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E2E8F0] dark:border-zinc-800 pb-3 flex items-start gap-3">
            <Target className="w-6 h-6 text-[#0F172A] dark:text-white shrink-0 mt-0.5" />
            <div>
              <div className="text-[11px] font-mono font-bold uppercase text-[#64748B] dark:text-zinc-400">
                {isEn ? `BOARDROOM MEETING · ${season}` : `RAPAT DIREKSI · MUSIM ${season}`}
              </div>
              <h2 className="text-lg font-black text-[#0F172A] dark:text-white">
                {isEn
                  ? `${userClub.name} Season Expectations`
                  : `Target Musim ${userClub.name}`}
              </h2>
              <p className="text-xs text-[#475569] dark:text-zinc-300 mt-1">
                {isEn
                  ? 'Confirm your league expectation with the board. Promising an ambitious target unlocks extra transfer funds immediately—at the cost of stricter board pressure.'
                  : 'Sepakati target liga bersama direksi. Memilih target Ambisius langsung mengucurkan tambahan dana transfer, namun tekanan direksi akan jauh lebih ketat jika meleset.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSeasonBoardExpectation('STANDARD')}
              className="text-left border border-[#CBD5E1] dark:border-zinc-700 hover:border-[#0F172A] dark:hover:border-white p-4 space-y-2.5 cursor-pointer bg-white dark:bg-[#171B22]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-sky-700 dark:text-sky-400">
                  {isEn ? 'Standard' : 'Standar'}
                </span>
                <CheckCircle2 className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-base font-black text-[#0F172A] dark:text-white">
                {standardLabel}
              </div>
              <ul className="text-[11px] text-[#475569] dark:text-zinc-300 space-y-1">
                <li>• {isEn ? 'Normal board pressure & patience' : 'Tekanan & kesabaran direksi normal'}</li>
                <li>• {isEn ? 'Standard XP & Reputation reward' : 'Bonus XP & Reputasi standar'}</li>
              </ul>
            </button>

            <button
              type="button"
              onClick={() => setSeasonBoardExpectation('AMBITIOUS')}
              className="text-left border-2 border-amber-500/80 hover:border-amber-500 p-4 space-y-2.5 cursor-pointer bg-amber-50/50 dark:bg-amber-950/20"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-amber-700 dark:text-amber-400">
                  {isEn ? 'Ambitious (Risk vs Reward)' : 'Ambisius (Risk vs Reward)'}
                </span>
                <Briefcase className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-base font-black text-[#0F172A] dark:text-white">
                {ambitiousLabel}
              </div>
              <ul className="text-[11px] text-[#475569] dark:text-zinc-300 space-y-1">
                <li className="font-bold text-emerald-700 dark:text-emerald-400">
                  • +{formatMoney(budgetBonusEur, currency)}{' '}
                  {isEn ? 'instant transfer budget' : 'tambahan kas transfer'}
                </li>
                <li>• {isEn ? '+60% Bonus Manager XP & +4 Rep if achieved' : '+60% Bonus XP & +4 Reputasi jika tercapai'}</li>
                <li className="text-red-700 dark:text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>{isEn ? '1.35x harsher board penalty if behind target' : 'Penalti direksi 1.35x lebih keras jika meleset'}</span>
                </li>
              </ul>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
