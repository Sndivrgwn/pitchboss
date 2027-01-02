'use client';

import React, { useEffect, useState } from 'react';
import {
  Clock,
  Flame,
  Newspaper,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  DEADLINE_HOUR_SLOTS,
  type DeadlineBargainItem,
} from '@/lib/engine/managementEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';

interface DeadlineDayModalProps {
  open: boolean;
  windowKey: string;
  windowLabel: string;
  onClose: () => void;
}

export function DeadlineDayModal({
  open,
  windowKey,
  windowLabel,
  onClose,
}: DeadlineDayModalProps) {
  const {
    language,
    currency,
    userClubId,
    clubs,
    players,
    incomingOffers,
    activeDeadlineDay,
    advanceDeadlineDayHour,
    claimDeadlineDayBargain,
    acceptIncomingOffer,
    rejectIncomingOffer,
    sparkOfferBiddingWar,
    attemptTransfer,
    loanInPlayer,
    markDeadlineDayCompleted,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      userClubId: s.userClubId,
      clubs: s.clubs,
      players: s.players,
      incomingOffers: s.incomingOffers,
      activeDeadlineDay: s.activeDeadlineDay,
      advanceDeadlineDayHour: s.advanceDeadlineDayHour,
      claimDeadlineDayBargain: s.claimDeadlineDayBargain,
      acceptIncomingOffer: s.acceptIncomingOffer,
      rejectIncomingOffer: s.rejectIncomingOffer,
      sparkOfferBiddingWar: s.sparkOfferBiddingWar,
      attemptTransfer: s.attemptTransfer,
      loanInPlayer: s.loanInPlayer,
      markDeadlineDayCompleted: s.markDeadlineDayCompleted,
    }))
  );

  const isEn = language === 'en';
  const userClub = clubs.find((c) => c.id === userClubId);

  const [feedback, setFeedback] = useState<string | null>(null);
  const MAX_BARGAINS_PER_WINDOW = 2;

  const session = activeDeadlineDay?.windowKey === windowKey ? activeDeadlineDay : null;
  const hourIndex = session?.hourIndex ?? 0;
  const ticker = session?.ticker ?? [];
  const bargains = session?.bargains ?? [];
  const claimedCount = session?.claimedCount ?? 0;

  useEffect(() => {
    if (open && userClub && !session) {
      advanceDeadlineDayHour(windowKey);
    }
  }, [open, userClub, session, advanceDeadlineDayHour, windowKey]);

  if (!open || !userClub) return null;

  const pendingPanicOffers = incomingOffers.filter((o) => o.status === 'PENDING');
  const currentHour = DEADLINE_HOUR_SLOTS[hourIndex] ?? '23:00';
  const isFinalHour = hourIndex >= DEADLINE_HOUR_SLOTS.length - 1;

  const handleCloseAndComplete = () => {
    markDeadlineDayCompleted(windowKey);
    onClose();
  };

  const handleQuickBuyBargain = (b: DeadlineBargainItem) => {
    if (claimedCount >= MAX_BARGAINS_PER_WINDOW) {
      setFeedback(
        isEn
          ? `Deadline Day limit reached (max ${MAX_BARGAINS_PER_WINDOW} last-minute signings per window).`
          : `Batas rekrutan Deadline Day tercapai (maks ${MAX_BARGAINS_PER_WINDOW} pemain diskon per jendela).`
      );
      return;
    }
    const p = players.find((x) => x.id === b.playerId);
    if (!p) return;
    const wageOffer = Math.max(500, Math.round((p.wage * 1.18) / 50) * 50);
    const res = attemptTransfer(
      p.id,
      b.discountedFeeEur,
      wageOffer,
      3,
      'FIRST_TEAM',
      undefined,
      false,
      true
    );
    setFeedback(res.reason);
    if (res.accepted) {
      claimDeadlineDayBargain(b.id);
    }
  };

  const handleQuickLoanBargain = (b: DeadlineBargainItem) => {
    if (claimedCount >= MAX_BARGAINS_PER_WINDOW) {
      setFeedback(
        isEn
          ? `Deadline Day limit reached (max ${MAX_BARGAINS_PER_WINDOW} last-minute signings per window).`
          : `Batas rekrutan Deadline Day tercapai (maks ${MAX_BARGAINS_PER_WINDOW} pemain diskon per jendela).`
      );
      return;
    }
    const res = loanInPlayer(b.playerId, 65, b.loanOptionToBuyEur, b.loanFeeEur);
    setFeedback(res.message);
    if (res.ok) {
      claimDeadlineDayBargain(b.id);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/90 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white dark:bg-[#101318] border-2 border-amber-400 max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Sky Sports Style Broadcast Header */}
        <div className="bg-zinc-950 text-white px-4 sm:px-6 py-3.5 border-b-2 border-amber-400 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="px-2.5 py-1 bg-amber-400 text-zinc-950 font-mono font-black text-xs uppercase flex items-center gap-1">
              <Zap className="w-3.5 h-3.5" />
              <span>LIVE</span>
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-amber-400 leading-tight">
                {windowLabel}
              </h2>
              <div className="text-[11px] font-mono text-zinc-300">
                {userClub.name} · {isEn ? 'Budget:' : 'Kas Klub:'}{' '}
                <strong className="text-emerald-400">{formatMoney(userClub.budget, currency)}</strong>
              </div>
            </div>
          </div>

          {/* 4-Hour Clock Progress */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-700 px-3 py-1.5">
              <Clock className="w-4 h-4 text-amber-400" />
              <span className="font-mono font-black text-base tabular-nums text-amber-400">
                {currentHour}
              </span>
              <span className="text-[10px] font-mono text-zinc-400 ml-1">
                ({hourIndex + 1}/4)
              </span>
            </div>

            {!isFinalHour ? (
              <button
                type="button"
                onClick={() => advanceDeadlineDayHour(windowKey)}
                className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-mono font-black text-xs uppercase cursor-pointer"
              >
                {isEn
                  ? `Next Hour (${DEADLINE_HOUR_SLOTS[hourIndex + 1]}) →`
                  : `Lanjut Jam (${DEADLINE_HOUR_SLOTS[hourIndex + 1]}) →`}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCloseAndComplete}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-black text-xs uppercase cursor-pointer"
              >
                {isEn ? 'Close Window ✓' : 'Tutup Bursa ✓'}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              title={isEn ? 'Minimize (keeps your current Deadline Day progress)' : 'Tutup sementara (progres Deadline Day tetap tersimpan)'}
              className="p-1.5 text-zinc-400 hover:text-white border border-zinc-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Feedback Strip */}
        {feedback && (
          <div className="bg-emerald-950/90 text-emerald-200 border-b border-emerald-700 px-4 py-2 text-xs font-mono flex items-center justify-between">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-emerald-400 hover:text-white text-[10px] uppercase cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Main 12-Col Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 8 cols: Panic Bids + Last-Minute Bargains */}
          <div className="lg:col-span-8 space-y-5">
            {/* AI Panic Bids */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-2">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-red-600" />
                  <h3 className="text-xs font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
                    {isEn
                      ? `AI Panic Bids for Your Players (${pendingPanicOffers.length})`
                      : `Tawaran Panik AI untuk Pemainmu (${pendingPanicOffers.length})`}
                  </h3>
                </div>
              </div>

              {pendingPanicOffers.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pendingPanicOffers.map((offer) => (
                    <div
                      key={offer.id}
                      className="border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-[#0F172A] dark:text-white">
                            {offer.playerName}{' '}
                            <span className="font-mono text-[10px] text-[#64748B]">
                              {offer.playerPosition} · OVR {offer.playerOvr}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-zinc-400">
                            {isEn ? 'From:' : 'Dari:'} <strong>{offer.fromClubName}</strong>
                          </div>
                        </div>
                        <div className="text-right font-mono font-black text-sm text-emerald-700 dark:text-emerald-400">
                          {formatMoney(offer.offerFeeEur, currency)}
                        </div>
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-zinc-300">{offer.message}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setFeedback(acceptIncomingOffer(offer.id).message)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-mono font-bold uppercase cursor-pointer"
                        >
                          {isEn ? 'Accept' : 'Terima'}
                        </button>
                        {!offer.biddingWarSparked && (
                          <button
                            type="button"
                            onClick={() => setFeedback(sparkOfferBiddingWar(offer.id).message)}
                            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-zinc-950 text-[10px] font-mono font-bold uppercase cursor-pointer"
                          >
                            {isEn ? 'Spark Bidding War' : 'Picu Perang Harga'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => rejectIncomingOffer(offer.id)}
                          className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 text-[10px] font-mono font-bold uppercase text-[#475569] dark:text-zinc-300 cursor-pointer"
                        >
                          {isEn ? 'Reject' : 'Tolak'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B] dark:text-zinc-400 py-2">
                  {isEn
                    ? 'No pending offers right now. Advance to the next hour to see late panic bids!'
                    : 'Belum ada tawaran masuk. Klik Lanjut Jam untuk memicu tawaran panik menit akhir!'}
                </p>
              )}
            </section>

            {/* Last-Minute Bargains & Panic Loans */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-2">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
                    {isEn
                      ? `Last-Minute Bargains & Panic Loans (${claimedCount}/${MAX_BARGAINS_PER_WINDOW} used)`
                      : `Pemain Diskon Menit Akhir & Pinjaman (${claimedCount}/${MAX_BARGAINS_PER_WINDOW} dipakai)`}
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {bargains.map((b) => (
                  <div
                    key={b.id}
                    className={`border p-3 space-y-2 ${
                      b.claimed
                        ? 'opacity-50 border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-[#CBD5E1] dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-[#0F172A] dark:text-white">
                          {b.playerName}{' '}
                          <span className="font-mono text-[10px] text-[#64748B]">
                            {b.position} · {b.age}y · OVR {b.overall}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-zinc-400 flex items-center gap-1.5 flex-wrap">
                          <span>{b.sellerClubName}</span>
                          <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase bg-slate-200 dark:bg-zinc-800 text-[#334155] dark:text-zinc-300">
                            {isEn ? b.reasonEn : b.reasonId}
                          </span>
                        </div>
                      </div>
                      <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 flex items-center gap-0.5">
                        <Tag className="w-3 h-3" />-{b.discountPct}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="line-through text-[#94A3B8]">
                        {formatMoney(b.marketValueEur, currency)}
                      </span>
                      <span className="font-black text-emerald-700 dark:text-emerald-400">
                        {formatMoney(b.discountedFeeEur, currency)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={b.claimed || userClub.budget < b.discountedFeeEur}
                        onClick={() => handleQuickBuyBargain(b)}
                        className="px-2.5 py-1 bg-[#0F172A] hover:bg-emerald-700 text-white dark:bg-white dark:text-[#0F172A] text-[10px] font-mono font-bold uppercase cursor-pointer disabled:opacity-40"
                      >
                        {b.claimed
                          ? isEn
                            ? 'Signed ✓'
                            : 'Direkrut ✓'
                          : isEn
                          ? 'Quick Buy'
                          : 'Beli Cepat'}
                      </button>
                      {b.loanAvailable && !b.claimed && (
                        <button
                          type="button"
                          disabled={userClub.budget < b.loanFeeEur}
                          onClick={() => handleQuickLoanBargain(b)}
                          className="px-2.5 py-1 border border-sky-500 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-[10px] font-mono font-bold uppercase cursor-pointer disabled:opacity-40"
                        >
                          {isEn ? 'Loan' : 'Pinjam'} ({formatMoney(b.loanFeeEur, currency)})
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right 4 cols: Live World Transfer Ticker */}
          <aside className="lg:col-span-4 border border-[#CBD5E1] dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 p-3.5 space-y-3">
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-2">
              <Newspaper className="w-4 h-4 text-amber-500" />
              <h3 className="text-xs font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
                {isEn ? 'World Transfer Ticker' : 'Ticker Transfer Dunia'}
              </h3>
            </div>

            <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
              {ticker.map((item) => (
                <div
                  key={item.id}
                  className={`p-2.5 border text-xs space-y-1 ${
                    item.isMajor
                      ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
                      : 'border-[#E2E8F0] dark:border-zinc-800 bg-white dark:bg-[#14181F]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      {item.isMajor && <Sparkles className="w-3 h-3" />}
                      {item.hour}
                    </span>
                    {item.feeEur && (
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {formatMoney(item.feeEur, currency)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#0F172A] dark:text-zinc-200 leading-snug">
                    {isEn ? item.headlineEn : item.headlineId}
                  </p>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
