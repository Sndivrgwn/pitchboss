'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import {
  evaluateClubTransferBid,
  getEffectiveReleaseClauseEur,
  getExpectedRenewalWage,
  getFreeAgentSigningBonusEur,
  getLoanFeeEur,
  isTransferWindowOpen,
  type IncomingTransferOffer,
  type SquadRole,
} from '@/lib/engine/managementEngine';
import { localizeInboxText } from '@/lib/i18n/localizeInboxText';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE, modalBackdropVariants, modalPanelVariants } from '@/lib/motion';
import { useGameStore } from '@/lib/store/useGameStore';
import { showBroadcastToast } from '@/lib/store/useToastStore';
import type { Club, LanguageCode, Player } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';
import { POSITION_ZONE } from '@/lib/utils/positions';

const SQUAD_ROLES: SquadRole[] = ['KEY', 'FIRST_TEAM', 'ROTATION', 'PROSPECT'];

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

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
  if (z === 'GK') return 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300';
  if (z === 'DEF') return 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300';
  if (z === 'MID') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300';
  return 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-300';
}

function computeInitialNegotiationState(params: {
  mode: 'buy' | 'renew' | 'incoming_offer';
  initialDealType: 'PERMANENT' | 'LOAN';
  player: Player;
  userClub: Club;
  playerClub?: Club;
  incomingOffer?: IncomingTransferOffer | null;
  language: LanguageCode;
}) {
  const { mode, initialDealType, player, userClub, playerClub, incomingOffer, language } = params;
  const ng = getT(language).negotiation;
  const diff = player.overall - (userClub.reputation - 4);
  const defaultRole: SquadRole =
    diff >= 5 ? 'KEY' : diff >= -1 ? 'FIRST_TEAM' : player.age <= 21 ? 'PROSPECT' : 'ROTATION';

  if (mode === 'incoming_offer' && incomingOffer) {
    return {
      dealType: 'PERMANENT' as 'PERMANENT' | 'LOAN',
      stage: 'CLUB' as 'CLUB' | 'PLAYER' | 'DONE',
      offerFeeEur: incomingOffer.offerFeeEur,
      loanFeeEur: getLoanFeeEur(player),
      offerWageEur: Math.max(350, player.wage),
      years: 3,
      squadRole: defaultRole,
      statusTitle: ng.initIncoming,
      statusBody: localizeInboxText(incomingOffer.message, language),
    };
  }

  if (mode === 'renew') {
    const exp = getExpectedRenewalWage(player);
    return {
      dealType: 'PERMANENT' as 'PERMANENT' | 'LOAN',
      stage: 'PLAYER' as 'CLUB' | 'PLAYER' | 'DONE',
      offerFeeEur: 0,
      loanFeeEur: getLoanFeeEur(player),
      offerWageEur: exp.expectedWageEur,
      years: Math.min(5, Math.max(2, player.contractYears + 2)),
      squadRole: defaultRole,
      statusTitle: ng.initOpened,
      statusBody: ng.initRenewBody.replace('{player}', player.name),
    };
  }

  if (player.clubId === null) {
    return {
      dealType: 'PERMANENT' as 'PERMANENT' | 'LOAN',
      stage: 'PLAYER' as 'CLUB' | 'PLAYER' | 'DONE',
      offerFeeEur: 0,
      loanFeeEur: getLoanFeeEur(player),
      offerWageEur: Math.max(350, Math.round((player.wage * 1.05) / 50) * 50),
      years: 3,
      squadRole: defaultRole,
      statusTitle: ng.initFreeAgent,
      statusBody: ng.initFreeBody.replace('{player}', player.name),
    };
  }

  const nextDeal: 'PERMANENT' | 'LOAN' =
    !player.loanInfo && initialDealType === 'LOAN' ? 'LOAN' : 'PERMANENT';
  const initialFee = Math.min(
    Math.max(5_000, userClub.budget),
    Math.max(10_000, Math.round(player.marketValue / 5000) * 5000)
  );
  const clubLabel = playerClub?.name ?? (language === 'en' ? 'the selling club' : 'klub asal');

  return {
    dealType: nextDeal,
    stage: 'CLUB' as 'CLUB' | 'PLAYER' | 'DONE',
    offerFeeEur: initialFee,
    loanFeeEur: getLoanFeeEur(player),
    offerWageEur: Math.max(350, Math.round((player.wage * 1.1) / 50) * 50),
    years: 3,
    squadRole: defaultRole,
    statusTitle: ng.initOpened,
    statusBody:
      nextDeal === 'LOAN'
        ? ng.initLoanBody.replace('{club}', clubLabel)
        : ng.initClubBody.replace('{club}', clubLabel),
  };
}

export function NegotiationModal(props: NegotiationModalProps) {
  if (typeof document === 'undefined') return null;
  const instanceKey = `${props.mode}-${props.playerId ?? props.incomingOffer?.id ?? 'none'}-${props.initialDealType ?? 'PERMANENT'}`;

  return createPortal(
    <AnimatePresence>
      {props.open && <NegotiationModalContent key={instanceKey} {...props} />}
    </AnimatePresence>,
    document.body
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
    language,
    currency,
    season,
    currentMatchday,
    userClubId,
    clubs,
    players,
    fixtures,
    scoutReports,
    attemptTransfer,
    loanInPlayer,
    renewPlayerContract,
    acceptIncomingOffer,
    rejectIncomingOffer,
    counterIncomingOffer,
    sparkOfferBiddingWar,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      currency: s.currency,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      players: s.players,
      fixtures: s.fixtures,
      scoutReports: s.scoutReports,
      attemptTransfer: s.attemptTransfer,
      loanInPlayer: s.loanInPlayer,
      renewPlayerContract: s.renewPlayerContract,
      acceptIncomingOffer: s.acceptIncomingOffer,
      rejectIncomingOffer: s.rejectIncomingOffer,
      counterIncomingOffer: s.counterIncomingOffer,
      sparkOfferBiddingWar: s.sparkOfferBiddingWar,
    }))
  );

  const ng = getT(language).negotiation;
  const titleId = useId();

  const resolvedPlayerId = mode === 'incoming_offer' ? incomingOffer?.playerId ?? null : playerId;
  const player = players.find((p) => p.id === resolvedPlayerId);
  const userClub = clubs.find((c) => c.id === userClubId);
  const playerClub = player?.clubId ? clubs.find((c) => c.id === player.clubId) : undefined;
  const biddingClub = incomingOffer
    ? clubs.find((c) => c.id === incomingOffer.fromClubId)
    : undefined;

  const userLeagueTotalMds = useMemo(() => {
    if (!userClub) return 38;
    const maxMd = fixtures
      .filter(
        (f) => f.leagueId === userClub.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
      )
      .reduce((m, f) => Math.max(m, f.matchday), 0);
    return maxMd > 0 ? maxMd : 38;
  }, [fixtures, userClub]);

  const windowOpen = isTransferWindowOpen(
    currentMatchday,
    season,
    userLeagueTotalMds,
    userClub?.leagueId
  );

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const init = useMemo(
    () =>
      player && userClub
        ? computeInitialNegotiationState({
            mode,
            initialDealType,
            player,
            userClub,
            playerClub,
            incomingOffer,
            language,
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [dealType, setDealType] = useState<'PERMANENT' | 'LOAN'>(init?.dealType ?? initialDealType);
  const [loanFeeEur, setLoanFeeEur] = useState(init?.loanFeeEur ?? 10_000);
  const [loanWageSharePct, setLoanWageSharePct] = useState<40 | 60 | 80 | 100>(60);
  const [loanWithBuyOption, setLoanWithBuyOption] = useState(false);

  const [stage, setStage] = useState<'CLUB' | 'PLAYER' | 'DONE'>(init?.stage ?? 'CLUB');
  const [offerFeeEur, setOfferFeeEur] = useState(init?.offerFeeEur ?? 0);
  const [offerWageEur, setOfferWageEur] = useState(init?.offerWageEur ?? 500);
  const [years, setYears] = useState(init?.years ?? 3);
  const [squadRole, setSquadRole] = useState<SquadRole>(init?.squadRole ?? 'FIRST_TEAM');
  const [statusTitle, setStatusTitle] = useState(init?.statusTitle ?? ng.initOpened);
  const [statusBody, setStatusBody] = useState(init?.statusBody ?? '');
  const [statusTone, setStatusTone] = useState<'neutral' | 'success' | 'error' | 'warn'>('neutral');
  const [counterFeeHint, setCounterFeeHint] = useState<number | null>(null);
  const [counterWageHint, setCounterWageHint] = useState<number | null>(null);
  const [sellOnPct, setSellOnPct] = useState<0 | 10 | 15 | 20>(0);
  const [rcTier, setRcTier] = useState<'NONE' | 'LOW' | 'MED'>('NONE');

  if (!open || !player || !userClub) return null;

  const isFreeAgent = mode === 'buy' && player.clubId === null;
  const canSwitchLoan = mode === 'buy' && !isFreeAgent && !player.loanInfo;
  const isIncomingLoan = mode === 'incoming_offer' && incomingOffer?.offerType === 'LOAN';
  const isOwnPlayer = player.clubId === userClubId;

  const roleLabels: Record<SquadRole, string> = {
    KEY: ng.roleKey,
    FIRST_TEAM: ng.roleFirstTeam,
    ROTATION: ng.roleRotation,
    PROSPECT: ng.roleProspect,
  };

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
      if (offerFeeEur === incomingOffer.offerFeeEur && sellOnPct === 0) {
        const res = acceptIncomingOffer(incomingOffer.id);
        setStatusTitle(
          res.ok
            ? language === 'en'
              ? 'Transfer Accepted'
              : 'Transfer Disetujui'
            : language === 'en'
            ? 'Failed'
            : 'Gagal'
        );
        setStatusBody(localizeInboxText(res.message, language));
        setStatusTone(res.ok ? 'success' : 'error');
        if (res.ok) setStage('DONE');
      } else {
        const res = counterIncomingOffer(incomingOffer.id, offerFeeEur, sellOnPct);
        if (res.outcome === 'ACCEPTED') {
          setStatusTitle(
            language === 'en' ? 'Counter Offer Accepted' : 'Tawaran Balik Disetujui'
          );
          setStatusBody(localizeInboxText(res.message, language));
          setStatusTone('success');
          setStage('DONE');
        } else if (res.outcome === 'COUNTERED' && res.revisedFeeEur) {
          setOfferFeeEur(res.revisedFeeEur);
          setStatusTitle(language === 'en' ? 'Club Final Offer' : 'Tawaran Terakhir Klub');
          setStatusBody(
            language === 'en'
              ? `Final offer revised to ${formatMoney(res.revisedFeeEur, currency)}. Click Accept to agree.`
              : `${res.message} (${formatMoney(res.revisedFeeEur, currency)}). Klik Terima untuk menyetujui.`
          );
          setStatusTone('warn');
        } else {
          setStatusTitle(language === 'en' ? 'Negotiation Collapsed' : 'Negosiasi Batal');
          setStatusBody(localizeInboxText(res.message, language));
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
          setStatusTitle(language === 'en' ? 'Loan Bid Rejected' : 'Tawaran Pinjaman Ditolak');
          setStatusBody(
            loanRes.counterFeeEur
              ? language === 'en'
                ? `Minimum loan fee required: ${formatMoney(loanRes.counterFeeEur, currency)}.`
                : `${loanRes.message} Permintaan minimal: ${formatMoney(loanRes.counterFeeEur, currency)}.`
              : localizeInboxText(loanRes.message, language)
          );
          setStatusTone('error');
          setCounterFeeHint(loanRes.counterFeeEur ?? null);
          return;
        }
        setCounterFeeHint(null);
        setStatusTitle(ng.stageLoanDone);
        setStatusBody(localizeInboxText(loanRes.message, language));
        setStatusTone('success');
        setStage('DONE');
        showBroadcastToast({
          title: ng.toastLoanTitle,
          message: ng.toastLoanMsg.replace('{player}', player.name),
          tone: 'success',
          accentColor: userClub.primaryColor,
        });
        return;
      }

      const clubRes = evaluateClubTransferBid(player, playerClub, userClub, offerFeeEur);
      if (!clubRes.accepted) {
        setStatusTitle(language === 'en' ? 'Bid Rejected by Club' : 'Tawaran Ditolak Klub');
        setStatusBody(
          clubRes.counterFeeEur
            ? language === 'en'
              ? `Minimum asking price: ${formatMoney(clubRes.counterFeeEur, currency)}.`
              : `${clubRes.reason} Permintaan minimal: ${formatMoney(clubRes.counterFeeEur, currency)}.`
            : localizeInboxText(clubRes.reason, language)
        );
        setStatusTone('error');
        setCounterFeeHint(clubRes.counterFeeEur ?? null);
        return;
      }

      setCounterFeeHint(null);
      setStage('PLAYER');
      setStatusTitle(
        language === 'en' ? 'Step 1 Complete • Club Agreed' : 'Tahap 1 Selesai • Klub Setuju'
      );
      setStatusBody(
        language === 'en'
          ? `${playerClub?.name ?? 'Selling club'} accepted ${formatMoney(offerFeeEur, currency)}. Now negotiate personal terms with ${player.name}.`
          : `${playerClub?.name ?? 'Klub asal'} menyetujui biaya ${formatMoney(offerFeeEur, currency)}. Sekarang negosiasikan kontrak langsung dengan ${player.name}.`
      );
      setStatusTone('success');
      return;
    }

    const chosenRcEur =
      rcTier === 'LOW'
        ? Math.max(250_000, Math.round((player.marketValue * 1.65) / 50_000) * 50_000)
        : rcTier === 'MED'
        ? Math.max(300_000, Math.round((player.marketValue * 2.05) / 50_000) * 50_000)
        : undefined;

    if (mode === 'buy' && stage === 'PLAYER') {
      const res = attemptTransfer(
        player.id,
        isFreeAgent ? 0 : offerFeeEur,
        offerWageEur,
        years,
        squadRole,
        chosenRcEur
      );
      if (!res.accepted) {
        if (useGameStore.getState().activeBiddingWar) {
          onClose();
          return;
        }
        setStatusTitle(language === 'en' ? 'Player Rejected Terms' : 'Pemain Menolak');
        setStatusBody(
          res.counterWageEur
            ? language === 'en'
              ? `Expected wage: ${formatMoney(res.counterWageEur, currency)}/wk.`
              : `${res.reason} Harapan gaji: ${formatMoney(res.counterWageEur, currency)}/mgg.`
            : localizeInboxText(res.reason, language)
        );
        setStatusTone('error');
        setCounterWageHint(res.counterWageEur ?? null);
        return;
      }
      setCounterWageHint(null);
      setStatusTitle(ng.stageDone);
      setStatusBody(localizeInboxText(res.reason, language));
      setStatusTone('success');
      setStage('DONE');
      showBroadcastToast({
        title: ng.toastTransferTitle,
        message: ng.toastTransferMsg
          .replace('{player}', player.name)
          .replace('{club}', userClub.name),
        tone: 'success',
        accentColor: userClub.primaryColor,
      });
      return;
    }

    if (mode === 'renew' && stage === 'PLAYER') {
      const res = renewPlayerContract(player.id, years, offerWageEur, squadRole, chosenRcEur);
      if (!res.accepted) {
        setStatusTitle(language === 'en' ? 'Offer Rejected' : 'Tawaran Ditolak');
        setStatusBody(
          res.counterWageEur
            ? language === 'en'
              ? `Expected wage: ${formatMoney(res.counterWageEur, currency)}/wk.`
              : `${res.reason} Harapan gaji: ${formatMoney(res.counterWageEur, currency)}/mgg.`
            : localizeInboxText(res.reason, language)
        );
        setStatusTone('error');
        setCounterWageHint(res.counterWageEur ?? null);
        return;
      }
      setCounterWageHint(null);
      setStatusTitle(ng.toastRenewTitle);
      setStatusBody(localizeInboxText(res.reason, language));
      setStatusTone('success');
      setStage('DONE');
      showBroadcastToast({
        title: ng.toastRenewTitle,
        message: ng.toastRenewMsg
          .replace('{player}', player.name)
          .replace('{years}', String(years)),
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
      ? ng.done
      : mode === 'incoming_offer' && incomingOffer
      ? offerFeeEur === incomingOffer.offerFeeEur
        ? ng.accept
        : ng.counterPrice
      : mode === 'renew'
      ? ng.sendOffer
      : stage === 'CLUB'
      ? ng.sendOffer
      : ng.signContract;

  const stageLabel =
    mode === 'incoming_offer'
      ? (isIncomingLoan ? ng.stageIncomingLoan : ng.stageIncomingPerm).replace(
          '{club}',
          incomingOffer?.fromClubName ?? 'Club'
        )
      : mode === 'renew'
      ? ng.stageRenew
      : isFreeAgent
      ? ng.stageFreeAgent
      : dealType === 'LOAN'
      ? stage === 'DONE'
        ? ng.stageLoanDone
        : ng.stageLoan
      : stage === 'CLUB'
      ? ng.stageClub
      : stage === 'PLAYER'
      ? ng.stagePlayer
      : ng.stageDone;

  const potBadgeText = isOwnPlayer
    ? `POT ${player.potential}`
    : scoutReports[player.id]
    ? `POT ${scoutReports[player.id].estimatedPotMin}-${scoutReports[player.id].estimatedPotMax}`
    : 'POT ?';

  return (
    <m.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <m.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        variants={modalPanelVariants}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-[#F8FAFC] dark:bg-[#0B0D10] text-[#0F172A] dark:text-zinc-100 border-t sm:border border-[#CBD5E1] dark:border-zinc-700 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Club Color Accent Strip */}
        <div className="h-1 w-full shrink-0" style={{ backgroundColor: userClub.primaryColor }} />

        {/* Header Bar */}
        <div className="bg-white dark:bg-[#13161B] border-b border-[#E2E8F0] dark:border-zinc-800 px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0 ${FOCUS_RING}`}
              aria-label={ng.closeLabel}
            >
              <X className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-xs sm:text-sm font-black uppercase tracking-wider leading-tight text-[#0F172A] dark:text-white"
              >
                {ng.title}
              </h2>
              <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 truncate">
                {stageLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {stage !== 'DONE' && (
              <button
                type="button"
                onClick={handleRejectOrClose}
                className={`px-3 sm:px-4 py-1.5 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 text-[11px] sm:text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                {ng.reject}
              </button>
            )}
            <button
              type="button"
              onClick={handlePrimarySubmit}
              className={`px-3.5 sm:px-5 py-1.5 bg-[#059669] hover:bg-[#047857] text-white text-[11px] sm:text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              {primaryButtonText}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-3.5 sm:p-5 space-y-3.5 overflow-y-auto">
          {/* Broadcast Deal Sealed OR Deal Collapsed Banner when negotiation finishes */}
          <AnimatePresence>
            {stage === 'DONE' && (
              <m.div
                key={`deal-outcome-${statusTone}`}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: BROADCAST_EASE }}
                className="relative overflow-hidden bg-[#0F172A] text-white border border-slate-800 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-1.5"
                  style={{
                    backgroundColor:
                      statusTone === 'error' ? '#DC2626' : userClub.primaryColor,
                  }}
                />
                <div className="flex items-center gap-3 pl-1.5 min-w-0">
                  <ClubBadge club={userClub} size="sm" />
                  <div className="min-w-0">
                    <div
                      className={`text-[10px] font-mono uppercase tracking-widest font-bold ${
                        statusTone === 'error' ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {statusTone === 'error'
                        ? language === 'en'
                          ? 'NEGOTIATION COLLAPSED'
                          : 'NEGOSIASI BATAL'
                        : mode === 'renew'
                        ? ng.sealedRenew
                        : mode === 'incoming_offer'
                        ? ng.sealedIncoming
                        : dealType === 'LOAN'
                        ? ng.sealedLoan
                        : ng.sealedTransfer}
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
                  className={`px-2.5 py-1 border-2 font-mono font-black text-[11px] uppercase tracking-widest shrink-0 ${
                    statusTone === 'error'
                      ? 'border-red-500 text-red-400'
                      : 'border-emerald-400 text-emerald-400'
                  }`}
                >
                  {statusTone === 'error'
                    ? language === 'en'
                      ? 'DEAL CANCELLED'
                      : 'BATAL • CANCELLED'
                    : ng.sealedStamp}
                </m.div>
              </m.div>
            )}
          </AnimatePresence>

          {/* Progress Bar */}
          {mode === 'buy' &&
            !isFreeAgent &&
            (dealType === 'LOAN' ? (
              <div
                className={`px-3 py-2 text-[11px] font-bold flex items-center justify-center gap-1.5 border ${
                  stage === 'DONE'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                    : 'bg-sky-600 text-white border-sky-600'
                }`}
              >
                <span className="font-mono">1/1.</span>
                <span>{ng.stepLoanFull}</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div
                  className={`px-3 py-2 text-[11px] font-bold flex items-center justify-center gap-1.5 border ${
                    stage === 'CLUB'
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  <span className="font-mono">1.</span>
                  <span>{ng.stepClub}</span>
                </div>
                <div
                  className={`px-3 py-2 text-[11px] font-bold flex items-center justify-center gap-1.5 border ${
                    stage === 'PLAYER'
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                      : stage === 'DONE'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#475569] dark:text-zinc-400'
                  }`}
                >
                  <span className="font-mono">2.</span>
                  <span>{ng.stepPlayer}</span>
                </div>
              </div>
            ))}

          {/* Main 2-Column Editorial Layout */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
            {/* LEFT CARD: Player Info & Negotiation Status */}
            <section className="md:col-span-5 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] flex flex-col items-center justify-center shrink-0">
                  <span className="text-lg font-mono font-black leading-none tabular-nums">
                    {player.overall}
                  </span>
                  <span className="text-[9px] font-mono opacity-80 mt-0.5 tabular-nums">
                    {potBadgeText}
                  </span>
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <CountryFlag code={player.nationality} size="sm" />
                    <span className="font-black text-sm text-[#0F172A] dark:text-white truncate">
                      {player.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`px-1.5 py-0.5 font-mono font-black text-[10px] ${posBadgeCls(
                        player.position
                      )}`}
                    >
                      {player.position}
                    </span>
                    <span className="font-mono text-[#475569] dark:text-zinc-400">
                      {player.age} {ng.ageSuffix}
                    </span>
                    <span className="text-slate-300 dark:text-zinc-700">•</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-zinc-200 truncate max-w-[140px]">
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
                        <span className="text-[#059669] dark:text-emerald-400">Free Agent</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Market Value & Current Wage */}
              <div className="grid grid-cols-2 gap-2 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Tag className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
                      {ng.marketValue}
                    </div>
                    <div className="text-xs font-mono font-black text-[#0F172A] dark:text-white truncate tabular-nums">
                      {formatMoney(player.marketValue, currency)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <Coins className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
                      {ng.currentWage}
                    </div>
                    <div className="text-xs font-mono font-black text-[#0F172A] dark:text-white truncate tabular-nums">
                      {formatMoney(player.wage, currency)}
                      {ng.wageSuffix}
                    </div>
                  </div>
                </div>
              </div>

              {/* Negotiation Status */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                  {ng.statusHeader}
                </div>
                <m.div
                  key={`${statusTone}-${statusTitle}-${statusBody.slice(0, 20)}`}
                  initial={statusTone === 'error' ? { x: -5 } : { opacity: 0.6, y: 3 }}
                  animate={
                    statusTone === 'error' ? { x: [0, -5, 5, -3, 0] } : { opacity: 1, y: 0 }
                  }
                  transition={{
                    duration: statusTone === 'error' ? 0.3 : 0.18,
                    ease: BROADCAST_EASE,
                  }}
                  className={`p-3 border space-y-1.5 text-xs ${
                    statusTone === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                      : statusTone === 'error'
                      ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                      : statusTone === 'warn'
                      ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                      : 'bg-[#F8FAFC] dark:bg-[#0F1319] border-[#E2E8F0] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] font-mono">
                    {statusTone === 'success' && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] dark:text-emerald-400 shrink-0" />
                    )}
                    {statusTone === 'error' && (
                      <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    )}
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
                      className={`mt-1.5 px-2.5 py-1 bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] text-[11px] font-bold cursor-pointer ${FOCUS_RING}`}
                    >
                      {ng.matchDemand.replace('{amount}', formatMoney(counterFeeHint, currency))}
                    </button>
                  )}
                  {counterWageHint !== null && stage === 'PLAYER' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOfferWageEur(counterWageHint);
                        setCounterWageHint(null);
                      }}
                      className={`mt-1.5 px-2.5 py-1 bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] text-[11px] font-bold cursor-pointer ${FOCUS_RING}`}
                    >
                      {ng.matchDemand.replace(
                        '{amount}',
                        `${formatMoney(counterWageHint, currency)}${ng.wageSuffix}`
                      )}
                    </button>
                  )}
                </m.div>
              </div>
            </section>

            {/* RIGHT CARD: Negotiation Controls */}
            <section className="md:col-span-7 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3.5">
              {stage === 'CLUB' || (mode === 'buy' && dealType === 'LOAN' && stage === 'DONE') ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-2.5">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                      {mode === 'incoming_offer' ? ng.incomingDetails : ng.clubOfferDetails}
                    </span>

                    {canSwitchLoan ? (
                      <div className="inline-flex p-0.5 bg-[#F8FAFC] dark:bg-zinc-800/90 border border-[#E2E8F0] dark:border-zinc-700">
                        <button
                          type="button"
                          disabled={stage === 'DONE'}
                          onClick={() => {
                            setDealType('PERMANENT');
                            setCounterFeeHint(null);
                            setStatusTone('neutral');
                            setStatusTitle(ng.permanentTab);
                            setStatusBody(
                              ng.initClubBody.replace(
                                '{club}',
                                playerClub?.name ?? (language === 'en' ? 'the club' : 'klub asal')
                              )
                            );
                          }}
                          className={`px-2.5 py-1 text-[10px] font-mono font-black uppercase transition-colors cursor-pointer ${FOCUS_RING} ${
                            dealType === 'PERMANENT'
                              ? 'bg-[#059669] text-white'
                              : 'text-[#475569] dark:text-zinc-300 hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          {ng.permanentTab}
                        </button>
                        <button
                          type="button"
                          disabled={stage === 'DONE'}
                          onClick={() => {
                            setDealType('LOAN');
                            setCounterFeeHint(null);
                            setStatusTone(windowOpen ? 'neutral' : 'warn');
                            setStatusTitle(ng.loanTab);
                            setStatusBody(
                              windowOpen
                                ? ng.initLoanBody.replace(
                                    '{club}',
                                    playerClub?.name ??
                                      (language === 'en' ? 'the club' : 'klub asal')
                                  )
                                : ng.initLoanWindowClosed
                            );
                          }}
                          className={`px-2.5 py-1 text-[10px] font-mono font-black uppercase transition-colors cursor-pointer ${FOCUS_RING} ${
                            dealType === 'LOAN'
                              ? 'bg-sky-600 text-white'
                              : 'text-[#475569] dark:text-zinc-300 hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          {ng.loanTab}
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 ${
                          isIncomingLoan
                            ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300'
                            : 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {mode === 'incoming_offer'
                          ? isIncomingLoan
                            ? ng.incomingLoanBadge.replace(
                                '{pct}',
                                String(incomingOffer?.wageSharePct ?? 70)
                              )
                            : ng.playerSaleBadge
                          : ng.permanentBadge}
                      </span>
                    )}
                  </div>

                  {mode === 'buy' && dealType === 'LOAN' ? (
                    (() => {
                      const baseLoan = getLoanFeeEur(player);
                      const maxLoanFee = Math.max(
                        baseLoan * 3,
                        Math.min(userClub.budget, player.marketValue * 0.6),
                        50_000
                      );
                      const buyoutClauseEur = Math.max(
                        25_000,
                        Math.round((player.marketValue * 1.1) / 5_000) * 5_000
                      );
                      const weeklyShareEur = Math.round((player.wage * loanWageSharePct) / 100);
                      return (
                        <div className="space-y-3">
                          <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                                {ng.loanFeeLabel}
                              </span>
                              <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 p-0.5">
                                <button
                                  type="button"
                                  disabled={stage === 'DONE'}
                                  onClick={() =>
                                    setLoanFeeEur((prev) => Math.max(0, prev - 5_000))
                                  }
                                  className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                                <span className="min-w-[108px] text-center font-mono font-black text-xs sm:text-sm text-sky-700 dark:text-sky-400 tabular-nums">
                                  {formatMoney(loanFeeEur, currency)}
                                </span>
                                <button
                                  type="button"
                                  disabled={stage === 'DONE'}
                                  onClick={() =>
                                    setLoanFeeEur((prev) =>
                                      Math.min(Math.round(maxLoanFee), prev + 5_000)
                                    )
                                  }
                                  className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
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
                            <div className="flex justify-between text-[10px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                              <span>{formatMoney(0, currency)}</span>
                              <span>
                                {ng.standardFee.replace('{amount}', formatMoney(baseLoan, currency))}
                              </span>
                              <span>{formatMoney(maxLoanFee, currency)}</span>
                            </div>
                          </div>

                          <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3.5 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                                {ng.wageShareLabel}
                              </span>
                              <span className="font-mono font-black text-sky-700 dark:text-sky-400 tabular-nums">
                                {formatMoney(weeklyShareEur, currency)}
                                {ng.wageSuffix} ({loanWageSharePct}%)
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {([40, 60, 80, 100] as const).map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  disabled={stage === 'DONE'}
                                  onClick={() => setLoanWageSharePct(pct)}
                                  className={`py-1.5 text-xs font-mono font-bold border cursor-pointer disabled:opacity-40 ${FOCUS_RING} ${
                                    loanWageSharePct === pct
                                      ? 'bg-sky-600 text-white border-sky-600'
                                      : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                              {ng.buyOptionLabel}
                            </span>
                            <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B]">
                              <button
                                type="button"
                                disabled={stage === 'DONE'}
                                onClick={() => setLoanWithBuyOption(false)}
                                className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${FOCUS_RING} ${
                                  !loanWithBuyOption
                                    ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                                    : 'text-[#475569] dark:text-zinc-400'
                                }`}
                              >
                                {ng.noOption}
                              </button>
                              <button
                                type="button"
                                disabled={stage === 'DONE'}
                                onClick={() => setLoanWithBuyOption(true)}
                                className={`px-2.5 py-1 text-[11px] font-bold border-l border-[#CBD5E1] dark:border-zinc-700 cursor-pointer ${FOCUS_RING} ${
                                  loanWithBuyOption
                                    ? 'bg-[#059669] text-white'
                                    : 'text-[#475569] dark:text-zinc-400'
                                }`}
                              >
                                {ng.withBuyOption.replace(
                                  '{amount}',
                                  formatMoney(buyoutClauseEur, currency)
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-[#475569] dark:text-zinc-400">
                                <CreditCard className="w-3.5 h-3.5" />
                                {ng.availableBudget}
                              </span>
                              <span className="font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                                {formatMoney(userClub.budget, currency)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between border-t border-[#E2E8F0] dark:border-zinc-800 pt-2">
                              <span className="flex items-center gap-1.5 text-[#475569] dark:text-zinc-400">
                                <Wallet className="w-3.5 h-3.5" />
                                {ng.loanFeeNow}
                              </span>
                              <span
                                className={`font-mono font-black tabular-nums ${
                                  loanFeeEur > userClub.budget
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-sky-700 dark:text-sky-400'
                                }`}
                              >
                                {formatMoney(loanFeeEur, currency)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <>
                      <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                            {isIncomingLoan ? ng.incomingLoanFee : ng.transferFeeLabel}
                          </span>
                          <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 p-0.5">
                            <button
                              type="button"
                              onClick={() => adjustFee(-feeStep)}
                              className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer ${FOCUS_RING}`}
                              aria-label="-"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="min-w-[108px] text-center font-mono font-black text-xs sm:text-sm text-[#059669] dark:text-emerald-400 tabular-nums">
                              {formatMoney(offerFeeEur, currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustFee(feeStep)}
                              className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer ${FOCUS_RING}`}
                              aria-label="+"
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
                          className="w-full accent-[#059669] cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                          <span>{formatMoney(5_000, currency)}</span>
                          <span>MV: {formatMoney(player.marketValue, currency)}</span>
                          <span>{formatMoney(maxClubFee, currency)}</span>
                        </div>
                      </div>

                      {/* Point 3: Release Clause 1-Click Trigger (Buy Mode) */}
                      {mode === 'buy' &&
                        dealType === 'PERMANENT' &&
                        (() => {
                          const rcEur = getEffectiveReleaseClauseEur(player, playerClub);
                          if (!rcEur) return null;
                          const canAffordRc = userClub.budget >= rcEur;
                          return (
                            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div>
                                <div className="text-[10px] font-mono font-black uppercase text-amber-800 dark:text-amber-300">
                                  {language === 'en' ? 'Release Clause Active' : 'Klausul Pelepasan Aktif'}
                                </div>
                                <div className="font-mono font-black text-[#0F172A] dark:text-white">
                                  {formatMoney(rcEur, currency)}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={!canAffordRc || stage === 'DONE'}
                                onClick={() => setOfferFeeEur(rcEur)}
                                className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-mono font-black text-[10px] uppercase cursor-pointer disabled:opacity-40"
                              >
                                {language === 'en' ? 'Match Release Clause' : 'Tebus Release Clause'}
                              </button>
                            </div>
                          );
                        })()}

                      {/* Point 3: Sell-on Clause (%) + Spark Bidding War (Incoming Offer Mode) */}
                      {mode === 'incoming_offer' && incomingOffer && stage !== 'DONE' && (
                        <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
                              {language === 'en' ? 'Sell-on Clause (%)' : 'Klausul Jual Kembali (Sell-on)'}
                            </span>
                            <div className="flex gap-1">
                              {([0, 10, 15, 20] as const).map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => setSellOnPct(pct)}
                                  className={`px-2 py-1 text-[10px] font-mono font-bold border cursor-pointer ${
                                    sellOnPct === pct
                                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                                      : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                                  }`}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                          </div>
                          {!incomingOffer.biddingWarSparked && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = sparkOfferBiddingWar(incomingOffer.id);
                                if (res.outcome === 'RAISED' && res.newFeeEur) {
                                  setOfferFeeEur(res.newFeeEur);
                                  setStatusTitle(
                                    language === 'en' ? 'Bidding War Sparked!' : 'Perang Harga Dipicu!'
                                  );
                                  setStatusBody(res.message);
                                  setStatusTone('success');
                                } else {
                                  setStatusTitle(
                                    language === 'en' ? 'Suitor Withdrew' : 'Klub Peminat Mundur'
                                  );
                                  setStatusBody(res.message);
                                  setStatusTone('error');
                                  setStage('DONE');
                                }
                              }}
                              className="w-full py-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-mono font-black text-[11px] uppercase cursor-pointer"
                            >
                              🔥{' '}
                              {language === 'en'
                                ? 'Spark Bidding War (+12–25% Fee · Risk Walk-Away)'
                                : 'Picu Perang Harga (+12–25% Fee · Risiko Mundur)'}
                            </button>
                          )}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                          {ng.budgetAndCost}
                        </div>
                        <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-[#475569] dark:text-zinc-400">
                              <CreditCard className="w-3.5 h-3.5" />
                              {ng.availableBudget}
                            </span>
                            <span className="font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                              {formatMoney(userClub.budget, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-t border-[#E2E8F0] dark:border-zinc-800 pt-2">
                            <span className="flex items-center gap-1.5 text-[#475569] dark:text-zinc-400">
                              <Wallet className="w-3.5 h-3.5" />
                              {mode === 'incoming_offer' ? ng.fundsIncoming : ng.estimatedCost}
                            </span>
                            <span
                              className={`font-mono font-black tabular-nums ${
                                mode === 'incoming_offer'
                                  ? 'text-[#059669] dark:text-emerald-400'
                                  : offerFeeEur > userClub.budget
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-[#0F172A] dark:text-white'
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
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                      {ng.contractDetails}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300">
                      {mode === 'renew'
                        ? ng.renewBadge
                        : isFreeAgent
                        ? ng.freeAgentBadge
                        : ng.newContractBadge}
                    </span>
                  </div>

                  {/* Weekly Wage */}
                  <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                        {ng.wagePerWk}
                      </span>
                      <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 p-0.5">
                        <button
                          type="button"
                          onClick={() => adjustWage(-wageStep)}
                          disabled={stage === 'DONE'}
                          className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="min-w-[108px] text-center font-mono font-black text-xs sm:text-sm text-[#059669] dark:text-emerald-400 tabular-nums">
                          {formatMoney(offerWageEur, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustWage(wageStep)}
                          disabled={stage === 'DONE'}
                          className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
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
                      className="w-full accent-[#059669] cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                      <span>
                        {ng.wageBudgetLabel.replace(
                          '{amount}',
                          formatMoney(userClub.wageBudget, currency)
                        )}
                      </span>
                      <span>
                        {ng.oldWageLabel.replace('{amount}', formatMoney(player.wage, currency))}
                      </span>
                    </div>
                  </div>

                  {/* Point 3: Optional Release Clause (Lowers Wage Demand 11%–15% at Buyout Risk) */}
                  <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
                      <span>
                        {language === 'en'
                          ? 'Optional Release Clause (Cuts Wage Demand)'
                          : 'Release Clause Opsional (Potong Tuntutan Gaji)'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'NONE', label: language === 'en' ? 'No Clause' : 'Tanpa RC' },
                          { id: 'LOW', label: '1.65x MV (-15%)' },
                          { id: 'MED', label: '2.05x MV (-11%)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={stage === 'DONE'}
                          onClick={() => setRcTier(opt.id)}
                          className={`py-1.5 px-2 text-[10px] font-mono font-bold border cursor-pointer disabled:opacity-40 ${
                            rcTier === opt.id
                              ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                              : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Duration */}
                  <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                      {mode === 'renew' ? ng.extensionLabel : ng.durationLabel}
                    </span>
                    <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 p-0.5">
                      <button
                        type="button"
                        onClick={() => setYears((y) => Math.max(1, y - 1))}
                        disabled={stage === 'DONE' || years <= 1}
                        className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="min-w-[88px] text-center font-mono font-black text-xs text-[#0F172A] dark:text-white tabular-nums">
                        {ng.yearsVal.replace('{years}', String(years))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setYears((y) => Math.min(5, y + 1))}
                        disabled={stage === 'DONE' || years >= 5}
                        className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Squad Role */}
                  <div className="bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                      {ng.squadRoleLabel}
                    </span>
                    <div className="flex items-center gap-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 p-0.5">
                      <button
                        type="button"
                        onClick={() => cycleRole(-1)}
                        disabled={stage === 'DONE'}
                        className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="min-w-[102px] text-center font-bold text-xs text-[#0F172A] dark:text-white">
                        {roleLabels[squadRole]}
                      </span>
                      <button
                        type="button"
                        onClick={() => cycleRole(1)}
                        disabled={stage === 'DONE'}
                        className={`w-7 h-7 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-40 ${FOCUS_RING}`}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {mode === 'buy' && isFreeAgent && (
                    <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 px-3.5 py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-amber-900 dark:text-amber-200 font-semibold">
                          {ng.signingBonusLabel}
                        </span>
                        <strong
                          className={`font-mono tabular-nums ${
                            getFreeAgentSigningBonusEur(player) > userClub.budget
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {formatMoney(getFreeAgentSigningBonusEur(player), currency)}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-zinc-400">
                        <span>{ng.availableBudget}:</span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatMoney(userClub.budget, currency)}
                        </span>
                      </div>
                    </div>
                  )}

                  {mode === 'buy' && !isFreeAgent && (
                    <div className="bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 px-3.5 py-2 flex items-center justify-between text-xs">
                      <span className="text-emerald-900 dark:text-emerald-200">
                        {ng.agreedClubFee}
                      </span>
                      <strong className="font-mono text-[#059669] dark:text-emerald-300 tabular-nums">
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
