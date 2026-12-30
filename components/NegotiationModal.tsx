'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  CreditCard,
  Tag,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import {
  evaluateClubTransferBid,
  getExpectedRenewalWage,
  getFreeAgentSigningBonusEur,
  getLoanFeeEur,
  isTransferWindowOpen,
  SQUAD_ROLE_LABELS,
  type IncomingTransferOffer,
  type SquadRole,
} from '@/lib/engine/managementEngine';
import { BROADCAST_EASE, modalBackdropVariants, modalPanelVariants } from '@/lib/motion';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { showBroadcastToast } from '@/lib/store/useToastStore';
import { formatMoney } from '@/lib/utils/currency';
import { POSITION_ZONE } from '@/lib/utils/positions';

const SQUAD_ROLES: SquadRole[] = ['KEY', 'FIRST_TEAM', 'ROTATION', 'PROSPECT'];

export interface NegotiationModalProps {
  open: boolean;
  mode: 'buy' | 'renew' | 'incoming_offer';
  initialDealType?: 'PERMANENT' | 'LOAN';
  playerId: string | null;
  incomingOffer?: IncomingTransferOffer | null;
  onClose: () => void;
}

function posBadgeCls(pos: string) {
  const z = POSITION_ZONE[pos as keyof typeof POSITION_ZONE];
  if (z === 'GK') return 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  if (z === 'DEF') return 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200';
  if (z === 'MID') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  return 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200';
}

export function NegotiationModal(props: NegotiationModalProps) {
  return (
    <AnimatePresence>
      {props.open && <NegotiationModalContent key="negotiation-modal" {...props} />}
    </AnimatePresence>
  );
}

function NegotiationModalContent({
  open,
  mode,
  initialDealType = 'PERMANENT',
  playerId,
  incomingOffer,
  onClose,
}: NegotiationModalProps) {
  const {
    currency,
    currentMatchday,
    userClubId,
    clubs,
    players,
    scoutReports,
    attemptTransfer,
    loanInPlayer,
    renewPlayerContract,
    acceptIncomingOffer,
    rejectIncomingOffer,
    counterIncomingOffer,
  } = useGameStore(
    useShallow((s) => ({
      currency: s.currency,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      players: s.players,
      scoutReports: s.scoutReports,
      attemptTransfer: s.attemptTransfer,
      loanInPlayer: s.loanInPlayer,
      renewPlayerContract: s.renewPlayerContract,
      acceptIncomingOffer: s.acceptIncomingOffer,
      rejectIncomingOffer: s.rejectIncomingOffer,
      counterIncomingOffer: s.counterIncomingOffer,
    }))
  );

  const resolvedPlayerId = mode === 'incoming_offer' ? incomingOffer?.playerId ?? null : playerId;
  const player = players.find((p) => p.id === resolvedPlayerId);
  const userClub = clubs.find((c) => c.id === userClubId);
  const playerClub = player?.clubId ? clubs.find((c) => c.id === player.clubId) : undefined;
  const biddingClub = incomingOffer
    ? clubs.find((c) => c.id === incomingOffer.fromClubId)
    : undefined;

  const isFreeAgent = mode === 'buy' && player?.clubId === null;
  const canSwitchLoan = mode === 'buy' && !isFreeAgent && !player?.loanInfo;
  const isIncomingLoan = mode === 'incoming_offer' && incomingOffer?.offerType === 'LOAN';
  const windowOpen = isTransferWindowOpen(currentMatchday);

  // Deal type switch inside "RINCIAN TAWARAN KLUB": PERMANENT vs LOAN (1 season)
  const [dealType, setDealType] = useState<'PERMANENT' | 'LOAN'>(initialDealType);
  const [loanFeeEur, setLoanFeeEur] = useState(10_000);
  const [loanWageSharePct, setLoanWageSharePct] = useState<40 | 60 | 80 | 100>(60);
  const [loanWithBuyOption, setLoanWithBuyOption] = useState(false);

  // 2-stage flow: CLUB -> PLAYER (free agents & renewals go straight to PLAYER)
  const [stage, setStage] = useState<'CLUB' | 'PLAYER' | 'DONE'>('CLUB');
  const [offerFeeEur, setOfferFeeEur] = useState(0);
  const [offerWageEur, setOfferWageEur] = useState(500);
  const [years, setYears] = useState(3);
  const [squadRole, setSquadRole] = useState<SquadRole>('FIRST_TEAM');
  const [statusTitle, setStatusTitle] = useState('Negosiasi Dibuka');
  const [statusBody, setStatusBody] = useState('Buat tawaran untuk memulai negosiasi.');
  const [statusTone, setStatusTone] = useState<'neutral' | 'success' | 'error' | 'warn'>('neutral');
  const [counterFeeHint, setCounterFeeHint] = useState<number | null>(null);
  const [counterWageHint, setCounterWageHint] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !player || !userClub) return;

    setCounterFeeHint(null);
    setCounterWageHint(null);
    setStatusTone('neutral');

    const diff = player.overall - (userClub.reputation - 4);
    const defaultRole: SquadRole =
      diff >= 5 ? 'KEY' : diff >= -1 ? 'FIRST_TEAM' : player.age <= 21 ? 'PROSPECT' : 'ROTATION';
    setSquadRole(defaultRole);

    if (mode === 'incoming_offer' && incomingOffer) {
      setStage('CLUB');
      setOfferFeeEur(incomingOffer.offerFeeEur);
      setStatusTitle('Tawaran Masuk');
      setStatusBody(incomingOffer.message);
    } else if (mode === 'renew') {
      setStage('PLAYER');
      const exp = getExpectedRenewalWage(player);
      setOfferWageEur(exp.expectedWageEur);
      setYears(Math.min(5, Math.max(2, player.contractYears + 2)));
      setStatusTitle('Negosiasi Dibuka');
      setStatusBody(
        exp.demandReason
          ? `Tawarkan perpanjangan kontrak. ${player.name} ${exp.demandReason}.`
          : 'Tawarkan perpanjangan kontrak baru.'
      );
    } else if (player.clubId === null) {
      setStage('PLAYER');
      setOfferFeeEur(0);
      setOfferWageEur(Math.max(350, Math.round((player.wage * 1.05) / 50) * 50));
      setYears(3);
      setStatusTitle('Free Agent');
      setStatusBody(`Negosiasikan gaji, durasi, dan peran di skuad langsung dengan ${player.name}.`);
    } else {
      setStage('CLUB');
      const nextDeal = !player.loanInfo && initialDealType === 'LOAN' ? 'LOAN' : 'PERMANENT';
      setDealType(nextDeal);
      const initialFee = Math.min(
        Math.max(5_000, userClub.budget),
        Math.max(10_000, Math.round(player.marketValue / 5000) * 5000)
      );
      setOfferFeeEur(initialFee);
      setLoanFeeEur(getLoanFeeEur(player));
      setLoanWageSharePct(60);
      setLoanWithBuyOption(false);
      setOfferWageEur(Math.max(350, Math.round((player.wage * 1.1) / 50) * 50));
      setYears(3);
      setStatusTitle('Negosiasi Dibuka');
      setStatusBody(
        nextDeal === 'LOAN'
          ? `Ajukan biaya pinjaman dan pembagian gaji mingguan ke ${playerClub?.name ?? 'klub asal'}.`
          : `Ajukan biaya transfer ke ${playerClub?.name ?? 'klub asal'} terlebih dahulu.`
      );
    }
  }, [open, mode, initialDealType, player?.id, incomingOffer?.id]);

  if (!open || !player || !userClub) return null;

  const feeStep = Math.max(
    5_000,
    Math.round((Math.max(player.marketValue, 50_000) * 0.05) / 5_000) * 5_000
  );
  const wageStep = Math.max(50, Math.round((Math.max(player.wage, 500) * 0.05) / 50) * 50);

  const maxClubFee =
    mode === 'incoming_offer'
      ? Math.max(player.marketValue * 2.2, (incomingOffer?.offerFeeEur ?? 100_000) * 2)
      : Math.max(userClub.budget, player.marketValue * 1.8);
  const maxWage = Math.max(player.wage * 3, offerWageEur * 1.6, 5_000);

  const adjustFee = (delta: number) => {
    setOfferFeeEur((prev) => Math.max(5_000, Math.round((prev + delta) / 5_000) * 5_000));
  };

  const adjustWage = (delta: number) => {
    setOfferWageEur((prev) => Math.max(250, Math.round((prev + delta) / 50) * 50));
  };

  const cycleRole = (dir: -1 | 1) => {
    const idx = SQUAD_ROLES.indexOf(squadRole);
    const nextIdx = (idx + dir + SQUAD_ROLES.length) % SQUAD_ROLES.length;
    setSquadRole(SQUAD_ROLES[nextIdx]);
  };

  const handlePrimarySubmit = () => {
    if (stage === 'DONE') {
      onClose();
      return;
    }

    if (mode === 'incoming_offer' && incomingOffer) {
      if (offerFeeEur === incomingOffer.offerFeeEur) {
        const res = acceptIncomingOffer(incomingOffer.id);
        setStatusTitle(res.ok ? 'Transfer Disetujui' : 'Gagal');
        setStatusBody(res.message);
        setStatusTone(res.ok ? 'success' : 'error');
        if (res.ok) setStage('DONE');
      } else {
        const res = counterIncomingOffer(incomingOffer.id, offerFeeEur);
        if (res.outcome === 'ACCEPTED') {
          setStatusTitle('Tawaran Balik Disetujui');
          setStatusBody(res.message);
          setStatusTone('success');
          setStage('DONE');
        } else if (res.outcome === 'COUNTERED' && res.revisedFeeEur) {
          setOfferFeeEur(res.revisedFeeEur);
          setStatusTitle('Tawaran Terakhir Klub');
          setStatusBody(
            `${res.message} (${formatMoney(res.revisedFeeEur, currency)}). Klik Terima untuk menyetujui.`
          );
          setStatusTone('warn');
        } else {
          setStatusTitle('Negosiasi Batal');
          setStatusBody(res.message);
          setStatusTone('error');
          setStage('DONE');
        }
      }
      return;
    }

    if (mode === 'buy' && stage === 'CLUB') {
      if (dealType === 'LOAN') {
        const buyoutEur = loanWithBuyOption
          ? Math.max(25_000, Math.round((player.marketValue * 1.1) / 5_000) * 5_000)
          : undefined;
        const loanRes = loanInPlayer(player.id, loanWageSharePct, buyoutEur, loanFeeEur);
        if (!loanRes.ok) {
          setStatusTitle('Tawaran Pinjaman Ditolak');
          setStatusBody(
            loanRes.counterFeeEur
              ? `${loanRes.message} Permintaan minimal: ${formatMoney(loanRes.counterFeeEur, currency)}.`
              : loanRes.message
          );
          setStatusTone('error');
          setCounterFeeHint(loanRes.counterFeeEur ?? null);
          return;
        }
        setCounterFeeHint(null);
        setStatusTitle('Kesepakatan Pinjaman Tercapai');
        setStatusBody(loanRes.message);
        setStatusTone('success');
        setStage('DONE');
        showBroadcastToast({
          title: 'Pinjaman Disepakati',
          message: `${player.name} bergabung dengan status pinjaman 1 musim.`,
          tone: 'success',
          accentColor: userClub.primaryColor,
        });
        return;
      }

      const clubRes = evaluateClubTransferBid(player, playerClub, userClub, offerFeeEur);
      if (!clubRes.accepted) {
        setStatusTitle('Tawaran Ditolak Klub');
        setStatusBody(
          clubRes.counterFeeEur
            ? `${clubRes.reason} Permintaan minimal: ${formatMoney(clubRes.counterFeeEur, currency)}.`
            : clubRes.reason
        );
        setStatusTone('error');
        setCounterFeeHint(clubRes.counterFeeEur ?? null);
        return;
      }

      setCounterFeeHint(null);
      setStage('PLAYER');
      setStatusTitle('Tahap 1 Selesai • Klub Setuju');
      setStatusBody(
        `${playerClub?.name ?? 'Klub asal'} menyetujui biaya ${formatMoney(offerFeeEur, currency)}. Sekarang negosiasikan kontrak langsung dengan ${player.name}.`
      );
      setStatusTone('success');
      return;
    }

    if (mode === 'buy' && stage === 'PLAYER') {
      const res = attemptTransfer(
        player.id,
        isFreeAgent ? 0 : offerFeeEur,
        offerWageEur,
        years,
        squadRole
      );
      if (!res.accepted) {
        setStatusTitle('Pemain Menolak');
        setStatusBody(
          res.counterWageEur
            ? `${res.reason} Harapan gaji: ${formatMoney(res.counterWageEur, currency)}/mgg.`
            : res.reason
        );
        setStatusTone('error');
        setCounterWageHint(res.counterWageEur ?? null);
        return;
      }
      setCounterWageHint(null);
      setStatusTitle('Kesepakatan Tercapai');
      setStatusBody(res.reason);
      setStatusTone('success');
      setStage('DONE');
      showBroadcastToast({
        title: 'Transfer Resmi',
        message: `${player.name} resmi bergabung ke ${userClub.name}.`,
        tone: 'success',
        accentColor: userClub.primaryColor,
      });
      return;
    }

    if (mode === 'renew' && stage === 'PLAYER') {
      const res = renewPlayerContract(player.id, years, offerWageEur, squadRole);
      if (!res.accepted) {
        setStatusTitle('Tawaran Ditolak');
        setStatusBody(
          res.counterWageEur
            ? `${res.reason} Harapan gaji: ${formatMoney(res.counterWageEur, currency)}/mgg.`
            : res.reason
        );
        setStatusTone('error');
        setCounterWageHint(res.counterWageEur ?? null);
        return;
      }
      setCounterWageHint(null);
      setStatusTitle('Kontrak Diperpanjang');
      setStatusBody(res.reason);
      setStatusTone('success');
      setStage('DONE');
      showBroadcastToast({
        title: 'Kontrak Diperpanjang',
        message: `${player.name} menandatangani kontrak ${years} tahun.`,
        tone: 'success',
        accentColor: userClub.primaryColor,
      });
    }
  };

  const handleRejectOrClose = () => {
    if (mode === 'incoming_offer' && incomingOffer && stage !== 'DONE') {
      rejectIncomingOffer(incomingOffer.id);
    }
    onClose();
  };

  const primaryButtonText =
    stage === 'DONE'
      ? 'Selesai'
      : mode === 'incoming_offer' && incomingOffer
      ? offerFeeEur === incomingOffer.offerFeeEur
        ? 'Terima'
        : 'Nego Harga'
      : mode === 'renew'
      ? 'Kirim Tawaran'
      : stage === 'CLUB'
      ? 'Kirim Tawaran'
      : 'Sepakati Kontrak';

  const stageLabel =
    mode === 'incoming_offer'
      ? `${isIncomingLoan ? 'Tawaran Pinjaman' : 'Tawaran'} dari ${incomingOffer?.fromClubName ?? 'Klub'}`
      : mode === 'renew'
      ? 'Perpanjangan Kontrak'
      : isFreeAgent
      ? 'Rekrut Free Agent'
      : dealType === 'LOAN'
      ? stage === 'DONE'
        ? 'Pinjaman Disepakati'
        : 'Negosiasi Pinjaman 1 Musim'
      : stage === 'CLUB'
      ? 'Tahap 1/2 • Negosiasi Klub'
      : stage === 'PLAYER'
      ? 'Tahap 2/2 • Kontrak Pemain'
      : 'Kesepakatan Selesai';

  return (
    <m.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <m.div
        variants={modalPanelVariants}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-[#F7F7F5] dark:bg-[#0B0D10] text-zinc-950 dark:text-zinc-100 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-none shadow-2xl overflow-hidden max-h-[94vh] flex flex-col"
      >
        {/* Club Color Accent Strip (matches AppShell & PlayerProfileView) */}
        <div
          className="h-1 w-full shrink-0"
          style={{ backgroundColor: userClub.primaryColor }}
        />

        {/* Header Bar */}
        <div className="bg-white dark:bg-[#13161B] border-b border-zinc-200 dark:border-zinc-800 px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg sm:rounded-none border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black uppercase tracking-wider leading-tight">
                Negosiasi
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                {stageLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {stage !== 'DONE' && (
              <button
                onClick={handleRejectOrClose}
                className="px-3 sm:px-4 py-1.5 rounded-lg sm:rounded-none border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] sm:text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer"
              >
                Tolak
              </button>
            )}
            <button
              onClick={handlePrimarySubmit}
              className="px-3.5 sm:px-5 py-1.5 rounded-lg sm:rounded-none bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer"
            >
              {primaryButtonText}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-3.5 sm:p-5 space-y-3.5 overflow-y-auto">
          {/* Broadcast "OFFICIAL • DEAL SEALED" Banner when negotiation completes */}
          <AnimatePresence>
            {stage === 'DONE' && (
              <m.div
                key="deal-sealed-banner"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: BROADCAST_EASE }}
                className="relative overflow-hidden bg-zinc-950 text-white border border-zinc-800 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-1.5"
                  style={{ backgroundColor: userClub.primaryColor }}
                />
                <div className="flex items-center gap-3 pl-1.5 min-w-0">
                  <ClubBadge club={userClub} size="sm" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
                      {mode === 'renew'
                        ? 'KONTRAK DIPERPANJANG'
                        : mode === 'incoming_offer'
                        ? 'KESEPAKATAN TRANSFER'
                        : dealType === 'LOAN'
                        ? 'PINJAMAN 1 MUSIM'
                        : 'TRANSFER RESMI'}
                    </div>
                    <div className="text-sm sm:text-base font-black tracking-tight truncate">
                      {player.name} — {userClub.name}
                    </div>
                  </div>
                </div>
                <m.div
                  initial={{ scale: 1.55, opacity: 0, rotate: -7 }}
                  animate={{ scale: 1, opacity: 1, rotate: -2 }}
                  transition={{ duration: 0.28, delay: 0.06, ease: BROADCAST_EASE }}
                  className="px-2.5 py-1 border-2 border-emerald-400 text-emerald-400 font-mono font-black text-[11px] uppercase tracking-widest shrink-0"
                >
                  RESMI • DEAL SEALED
                </m.div>
              </m.div>
            )}
          </AnimatePresence>

          {/* Progress Bar for Club -> Player Transfer (2-stage) or Loan (1-stage) */}
          {mode === 'buy' && !isFreeAgent && (
            dealType === 'LOAN' ? (
              <div
                className={`px-3 py-2 rounded-xl sm:rounded-none text-[11px] font-bold flex items-center justify-center gap-1.5 border ${
                  stage === 'DONE'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                    : 'bg-sky-600 text-white border-sky-600'
                }`}
              >
                <span className="font-mono">1/1.</span>
                <span>Kesepakatan Pinjaman Antar-Klub (1 Musim)</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div
                  className={`px-3 py-2 rounded-xl sm:rounded-none text-[11px] font-bold flex items-center justify-center gap-1.5 border ${
                    stage === 'CLUB'
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  <span className="font-mono">1.</span>
                  <span>Negosiasi Klub</span>
                </div>
                <div
                  className={`px-3 py-2 rounded-xl sm:rounded-none text-[11px] font-bold flex items-center justify-center gap-1.5 border ${
                    stage === 'PLAYER'
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white'
                      : stage === 'DONE'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                      : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-800 text-zinc-400'
                  }`}
                >
                  <span className="font-mono">2.</span>
                  <span>Kontrak Pemain</span>
                </div>
              </div>
            )
          )}

          {/* Main 2-Column Editorial Layout */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
            {/* LEFT CARD: Player Info & Negotiation Status */}
            <section className="md:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-4 space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl sm:rounded-none bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex flex-col items-center justify-center shrink-0">
                  <span className="text-lg font-mono font-black leading-none">{player.overall}</span>
                  <span className="text-[9px] font-mono opacity-75 mt-0.5">
                    {scoutReports[player.id]
                      ? `POT ${scoutReports[player.id].estimatedPotMin}-${scoutReports[player.id].estimatedPotMax}`
                      : 'POT ?'}
                  </span>
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <CountryFlag code={player.nationality} size="sm" />
                    <span className="font-black text-sm truncate">{player.name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`px-1.5 py-0.5 font-mono font-black text-[10px] ${posBadgeCls(
                        player.position
                      )}`}
                    >
                      {player.position}
                    </span>
                    <span className="font-mono text-zinc-500">{player.age} thn</span>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span className="inline-flex items-center gap-1 font-semibold truncate max-w-[140px]">
                      {mode === 'incoming_offer' && biddingClub ? (
                        <>
                          <ClubBadge club={biddingClub} size="xs" />
                          <span className="truncate">{biddingClub.name}</span>
                        </>
                      ) : playerClub ? (
                        <>
                          <ClubBadge club={playerClub} size="xs" />
                          <span className="truncate">{playerClub.name}</span>
                        </>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">Free Agent</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Market Value & Current Wage */}
              <div className="grid grid-cols-2 gap-2 bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200/80 dark:border-zinc-800 rounded-lg sm:rounded-none p-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Tag className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">Nilai Pasar</div>
                    <div className="text-xs font-mono font-black truncate">
                      {formatMoney(player.marketValue, currency)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <Coins className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">Gaji Saat Ini</div>
                    <div className="text-xs font-mono font-black truncate">
                      {formatMoney(player.wage, currency)}/mgg
                    </div>
                  </div>
                </div>
              </div>

              {/* Status Negosiasi */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                  Status Negosiasi
                </div>
                <m.div
                  key={`${statusTone}-${statusTitle}-${statusBody.slice(0, 20)}`}
                  initial={
                    statusTone === 'error'
                      ? { x: -5 }
                      : { opacity: 0.6, y: 3 }
                  }
                  animate={
                    statusTone === 'error'
                      ? { x: [0, -5, 5, -3, 0] }
                      : { opacity: 1, y: 0 }
                  }
                  transition={{
                    duration: statusTone === 'error' ? 0.3 : 0.18,
                    ease: BROADCAST_EASE,
                  }}
                  className={`p-3 rounded-lg sm:rounded-none border space-y-1.5 text-xs ${
                    statusTone === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                      : statusTone === 'error'
                      ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                      : statusTone === 'warn'
                      ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                      : 'bg-zinc-50 dark:bg-[#0F1216] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] font-mono">
                    {statusTone === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                    {statusTone === 'error' && <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />}
                    <span>{statusTitle}</span>
                  </div>
                  <p className="leading-relaxed">{statusBody}</p>

                  {counterFeeHint !== null && stage === 'CLUB' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (dealType === 'LOAN') {
                          setLoanFeeEur(counterFeeHint);
                        } else {
                          setOfferFeeEur(counterFeeHint);
                        }
                        setCounterFeeHint(null);
                      }}
                      className="mt-1.5 px-2.5 py-1 rounded sm:rounded-none bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-[11px] font-bold cursor-pointer"
                    >
                      Samakan Permintaan ({formatMoney(counterFeeHint, currency)})
                    </button>
                  )}
                  {counterWageHint !== null && stage === 'PLAYER' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOfferWageEur(counterWageHint);
                        setCounterWageHint(null);
                      }}
                      className="mt-1.5 px-2.5 py-1 rounded sm:rounded-none bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-[11px] font-bold cursor-pointer"
                    >
                      Samakan Permintaan ({formatMoney(counterWageHint, currency)}/mgg)
                    </button>
                  )}
                </m.div>
              </div>
            </section>

            {/* RIGHT CARD: Negotiation Controls */}
            <section className="md:col-span-7 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-none p-4 space-y-3.5">
              {stage === 'CLUB' || (mode === 'buy' && dealType === 'LOAN' && stage === 'DONE') ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                      {mode === 'incoming_offer' ? 'Rincian Tawaran Masuk' : 'Rincian Tawaran Klub'}
                    </span>

                    {canSwitchLoan ? (
                      <div className="inline-flex p-0.5 bg-zinc-100 dark:bg-zinc-800/90 border border-zinc-200 dark:border-zinc-700">
                        <button
                          type="button"
                          disabled={stage === 'DONE'}
                          onClick={() => {
                            setDealType('PERMANENT');
                            setCounterFeeHint(null);
                            setStatusTone('neutral');
                            setStatusTitle('Transfer Permanen');
                            setStatusBody(
                              `Ajukan biaya transfer permanen ke ${playerClub?.name ?? 'klub asal'}.`
                            );
                          }}
                          className={`px-2.5 py-1 text-[10px] font-mono font-black uppercase transition-colors cursor-pointer ${
                            dealType === 'PERMANENT'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                          }`}
                        >
                          Transfer Permanen
                        </button>
                        <button
                          type="button"
                          disabled={stage === 'DONE'}
                          onClick={() => {
                            setDealType('LOAN');
                            setCounterFeeHint(null);
                            setStatusTone(windowOpen ? 'neutral' : 'warn');
                            setStatusTitle('Pinjaman 1 Musim');
                            setStatusBody(
                              windowOpen
                                ? `Atur biaya pinjaman, porsi tanggungan gaji, dan opsi beli ke ${playerClub?.name ?? 'klub asal'}.`
                                : 'Bursa transfer sedang ditutup. Pinjaman hanya dapat diajukan saat bursa dibuka.'
                            );
                          }}
                          className={`px-2.5 py-1 text-[10px] font-mono font-black uppercase transition-colors cursor-pointer ${
                            dealType === 'LOAN'
                              ? 'bg-sky-600 text-white shadow-xs'
                              : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                          }`}
                        >
                          Pinjaman 1 Musim
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 ${
                          isIncomingLoan
                            ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                            : 'bg-zinc-100 dark:bg-zinc-800'
                        }`}
                      >
                        {mode === 'incoming_offer'
                          ? isIncomingLoan
                            ? `TAWARAN PINJAMAN • GAJI ${incomingOffer?.wageSharePct ?? 70}%`
                            : 'PENJUALAN PEMAIN'
                          : 'TRANSFER PERMANEN'}
                      </span>
                    )}
                  </div>

                  {mode === 'buy' && dealType === 'LOAN' ? (
                    <>
                      {/* Biaya Pinjaman */}
                      {(() => {
                        const baseLoan = getLoanFeeEur(player);
                        const maxLoanFee = Math.max(baseLoan * 3, Math.min(userClub.budget, player.marketValue * 0.6), 50_000);
                        const buyoutClauseEur = Math.max(
                          25_000,
                          Math.round((player.marketValue * 1.1) / 5_000) * 5_000
                        );
                        const weeklyShareEur = Math.round((player.wage * loanWageSharePct) / 100);
                        return (
                          <div className="space-y-3">
                            <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none p-3.5 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                                  Biaya Pinjaman (1 Musim)
                                </span>
                                <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 rounded-lg sm:rounded-none p-0.5">
                                  <button
                                    type="button"
                                    disabled={stage === 'DONE'}
                                    onClick={() =>
                                      setLoanFeeEur((prev) => Math.max(0, prev - 5_000))
                                    }
                                    className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                                  >
                                    <ChevronLeft className="w-4 h-4" />
                                  </button>
                                  <span className="min-w-[108px] text-center font-mono font-black text-xs sm:text-sm text-sky-600 dark:text-sky-400 tabular-nums">
                                    {formatMoney(loanFeeEur, currency)}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={stage === 'DONE'}
                                    onClick={() =>
                                      setLoanFeeEur((prev) => Math.min(Math.round(maxLoanFee), prev + 5_000))
                                    }
                                    className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                                  >
                                    <ChevronRight className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={Math.round(maxLoanFee)}
                                step={5_000}
                                disabled={stage === 'DONE'}
                                value={Math.min(loanFeeEur, Math.round(maxLoanFee))}
                                onChange={(e) => setLoanFeeEur(Number(e.target.value))}
                                className="w-full accent-sky-600 cursor-pointer"
                              />
                              <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                                <span>{formatMoney(0, currency)}</span>
                                <span>Standar: {formatMoney(baseLoan, currency)}</span>
                                <span>{formatMoney(maxLoanFee, currency)}</span>
                              </div>
                            </div>

                            {/* Porsi Tanggungan Gaji */}
                            <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none p-3.5 space-y-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                                  Tanggungan Gaji Mingguan
                                </span>
                                <span className="font-mono font-black text-sky-600 dark:text-sky-400">
                                  {formatMoney(weeklyShareEur, currency)}/mgg ({loanWageSharePct}%)
                                </span>
                              </div>
                              <div className="grid grid-cols-4 gap-1.5">
                                {([40, 60, 80, 100] as const).map((pct) => (
                                  <button
                                    key={pct}
                                    type="button"
                                    disabled={stage === 'DONE'}
                                    onClick={() => setLoanWageSharePct(pct)}
                                    className={`py-1.5 text-xs font-mono font-bold border cursor-pointer disabled:opacity-40 ${
                                      loanWageSharePct === pct
                                        ? 'bg-sky-600 text-white border-sky-600'
                                        : 'bg-white dark:bg-[#13161B] border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                    }`}
                                  >
                                    {pct}%
                                  </button>
                                ))}
                              </div>
                              <p className="text-[10px] text-zinc-500">
                                Semakin besar porsi gaji yang ditanggung klubmu (80–100%), semakin kecil biaya pinjaman minimal yang diminta klub asal.
                              </p>
                            </div>

                            {/* Klausul Opsi Beli Permanen */}
                            <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                                Klausul Opsi Beli
                              </span>
                              <div className="inline-flex border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#13161B]">
                                <button
                                  type="button"
                                  disabled={stage === 'DONE'}
                                  onClick={() => setLoanWithBuyOption(false)}
                                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                    !loanWithBuyOption
                                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                                      : 'text-zinc-500'
                                  }`}
                                >
                                  Tanpa Opsi
                                </button>
                                <button
                                  type="button"
                                  disabled={stage === 'DONE'}
                                  onClick={() => setLoanWithBuyOption(true)}
                                  className={`px-2.5 py-1 text-[11px] font-bold border-l border-zinc-200 dark:border-zinc-700 cursor-pointer ${
                                    loanWithBuyOption
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-zinc-500'
                                  }`}
                                >
                                  + Opsi Beli ({formatMoney(buyoutClauseEur, currency)})
                                </button>
                              </div>
                            </div>

                            {/* Ringkasan Kas */}
                            <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none p-3 space-y-2 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5 text-zinc-500">
                                  <CreditCard className="w-3.5 h-3.5" />
                                  Anggaran tersedia
                                </span>
                                <span className="font-mono font-black tabular-nums">
                                  {formatMoney(userClub.budget, currency)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800 pt-2">
                                <span className="flex items-center gap-1.5 text-zinc-500">
                                  <Wallet className="w-3.5 h-3.5" />
                                  Biaya pinjaman dibayar sekarang
                                </span>
                                <span
                                  className={`font-mono font-black tabular-nums ${
                                    loanFeeEur > userClub.budget ? 'text-red-600 dark:text-red-400' : 'text-sky-600 dark:text-sky-400'
                                  }`}
                                >
                                  {formatMoney(loanFeeEur, currency)}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <>
                      {/* Biaya Transfer */}
                      <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                            {isIncomingLoan ? 'Biaya Pinjaman Masuk' : 'Biaya Transfer'}
                          </span>
                          <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 rounded-lg sm:rounded-none p-0.5">
                            <button
                              type="button"
                              onClick={() => adjustFee(-feeStep)}
                              className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                              aria-label="Kurangi biaya"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="min-w-[108px] text-center font-mono font-black text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {formatMoney(offerFeeEur, currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustFee(feeStep)}
                              className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                              aria-label="Tambah biaya"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <input
                          type="range"
                          min={5_000}
                          max={Math.max(50_000, Math.round(maxClubFee))}
                          step={5_000}
                          value={Math.min(offerFeeEur, Math.max(50_000, Math.round(maxClubFee)))}
                          onChange={(e) => setOfferFeeEur(Number(e.target.value))}
                          className="w-full accent-emerald-600 cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                          <span>{formatMoney(5_000, currency)}</span>
                          <span>MV: {formatMoney(player.marketValue, currency)}</span>
                          <span>{formatMoney(maxClubFee, currency)}</span>
                        </div>
                      </div>

                      {/* Anggaran & Biaya */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                          Anggaran &amp; Biaya
                        </div>
                        <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-zinc-500">
                              <CreditCard className="w-3.5 h-3.5" />
                              Anggaran tersedia
                            </span>
                            <span className="font-mono font-black tabular-nums">
                              {formatMoney(userClub.budget, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800 pt-2">
                            <span className="flex items-center gap-1.5 text-zinc-500">
                              <Wallet className="w-3.5 h-3.5" />
                              {mode === 'incoming_offer' ? 'Dana masuk ke kas' : 'Perkiraan biaya'}
                            </span>
                            <span
                              className={`font-mono font-black tabular-nums ${
                                mode === 'incoming_offer'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : offerFeeEur > userClub.budget
                                  ? 'text-red-600 dark:text-red-400'
                                  : ''
                              }`}
                            >
                              {mode === 'incoming_offer' ? '+' : ''}
                              {formatMoney(offerFeeEur, currency)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                      Rincian Kontrak Pemain
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800">
                      {mode === 'renew'
                        ? 'PERPANJANGAN KONTRAK'
                        : isFreeAgent
                        ? 'FREE AGENT'
                        : 'KONTRAK BARU'}
                    </span>
                  </div>

                  {/* Gaji / Minggu */}
                  <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                        Gaji / Minggu
                      </span>
                      <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 rounded-lg sm:rounded-none p-0.5">
                        <button
                          type="button"
                          onClick={() => adjustWage(-wageStep)}
                          disabled={stage === 'DONE'}
                          className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="min-w-[108px] text-center font-mono font-black text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatMoney(offerWageEur, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustWage(wageStep)}
                          disabled={stage === 'DONE'}
                          className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={250}
                      max={Math.round(maxWage)}
                      step={50}
                      disabled={stage === 'DONE'}
                      value={Math.min(offerWageEur, Math.round(maxWage))}
                      onChange={(e) => setOfferWageEur(Number(e.target.value))}
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                      <span>Batas Gaji: {formatMoney(userClub.wageBudget, currency)}/mgg</span>
                      <span>Gaji Lama: {formatMoney(player.wage, currency)}/mgg</span>
                    </div>
                  </div>

                  {/* Durasi Kontrak */}
                  <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                      {mode === 'renew' ? 'Perpanjangan' : 'Durasi Kontrak'}
                    </span>
                    <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 rounded-lg sm:rounded-none p-0.5">
                      <button
                        type="button"
                        onClick={() => setYears((y) => Math.max(1, y - 1))}
                        disabled={stage === 'DONE' || years <= 1}
                        className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="min-w-[88px] text-center font-mono font-black text-xs">
                        + {years} Tahun
                      </span>
                      <button
                        type="button"
                        onClick={() => setYears((y) => Math.min(5, y + 1))}
                        disabled={stage === 'DONE' || years >= 5}
                        className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Peran di Skuad */}
                  <div className="bg-zinc-50 dark:bg-[#0F1216] border border-zinc-200 dark:border-zinc-800 rounded-lg sm:rounded-none px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                      Peran di Skuad
                    </span>
                    <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-700 rounded-lg sm:rounded-none p-0.5">
                      <button
                        type="button"
                        onClick={() => cycleRole(-1)}
                        disabled={stage === 'DONE'}
                        className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="min-w-[102px] text-center font-bold text-xs">
                        {SQUAD_ROLE_LABELS[squadRole]}
                      </span>
                      <button
                        type="button"
                        onClick={() => cycleRole(1)}
                        disabled={stage === 'DONE'}
                        className="w-7 h-7 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {mode === 'buy' && isFreeAgent && (
                    <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 rounded-lg sm:rounded-none px-3.5 py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-amber-900 dark:text-amber-200 font-semibold">
                          Biaya Tanda Tangan / Agen (15% MV):
                        </span>
                        <strong
                          className={`font-mono ${
                            getFreeAgentSigningBonusEur(player) > userClub.budget
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {formatMoney(getFreeAgentSigningBonusEur(player), currency)}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>Anggaran tersedia:</span>
                        <span className="font-mono font-bold">
                          {formatMoney(userClub.budget, currency)}
                        </span>
                      </div>
                    </div>
                  )}

                  {mode === 'buy' && !isFreeAgent && (
                    <div className="bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 rounded-lg sm:rounded-none px-3.5 py-2 flex items-center justify-between text-xs">
                      <span className="text-emerald-800 dark:text-emerald-200">
                        Biaya transfer disepakati dengan klub:
                      </span>
                      <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                        {formatMoney(offerFeeEur, currency)}
                      </strong>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      </m.div>
    </m.div>
  );
}
