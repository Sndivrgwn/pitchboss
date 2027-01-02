'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  UserCheck,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getBoardStatusMeta,
  getBoardTargetLabel,
  getClubActiveRivals,
  MANAGER_ARCHETYPES,
  MANAGER_XP_PER_LEVEL,
  type BoardState,
  type DynamicRivalryRecord,
  type JobMarketVacancy,
  type JobOffer,
  type ManagerArchetype,
  type ManagerPerkId,
  type ManagerProfile,
} from '@/lib/engine/managementEngine';
import type { Club, CurrencyCode, LanguageCode, League } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface ClubBoardCareerTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  userClub: Club;
  userLeague: League | undefined;
  clubs: Club[];
  boardState: BoardState | null;
  managerProfile: ManagerProfile;
  jobOffers: JobOffer[];
  jobVacancies: JobMarketVacancy[];
  appliedJobClubIds: string[];
  dynamicRivalries: Record<string, DynamicRivalryRecord>;
  onChooseArchetype: (archetype: ManagerArchetype) => void;
  onUpgradePerk: (perkId: ManagerPerkId) => { ok: boolean; message: string };
  onApplyForJob: (vacancyId: string) => { ok: boolean; accepted: boolean; message: string };
  onAcceptJobOffer: (offerId: string) => Promise<{ ok: boolean; message: string }>;
  onFeedback: (msg: string) => void;
}

export function ClubBoardCareerTab({
  language,
  currency,
  userClub,
  clubs,
  boardState,
  managerProfile,
  jobOffers = [],
  jobVacancies = [],
  appliedJobClubIds = [],
  dynamicRivalries = {},
  onChooseArchetype,
  onUpgradePerk,
  onApplyForJob,
  onAcceptJobOffer,
  onFeedback,
}: ClubBoardCareerTabProps) {
  const isEn = language === 'en';
  const [jobTab, setJobTab] = useState<'offers' | 'vacancies'>(
    jobOffers.length > 0 ? 'offers' : 'vacancies'
  );
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  const statusMeta = boardState ? getBoardStatusMeta(boardState.confidence) : null;
  const activeRivals = useMemo(
    () => getClubActiveRivals(userClub, clubs, dynamicRivalries),
    [userClub, clubs, dynamicRivalries]
  );

  const archMeta = managerProfile.archetype
    ? MANAGER_ARCHETYPES[managerProfile.archetype]
    : null;
  const totalXp = Math.max(0, managerProfile.xp ?? 0);
  const xpInCurrentLevel = totalXp % MANAGER_XP_PER_LEVEL;
  const xpPct = Math.min(100, Math.round((xpInCurrentLevel / MANAGER_XP_PER_LEVEL) * 100));
  const primarySpent = archMeta
    ? archMeta.perks.reduce((sum, p) => sum + (managerProfile.perks?.[p.id] ?? 0), 0)
    : 0;
  const secondaryPerks = archMeta
    ? Object.values(MANAGER_ARCHETYPES)
        .filter((a) => a.id !== archMeta.id)
        .flatMap((a) => a.perks)
    : [];

  const chartData = useMemo(() => {
    if (!boardState || boardState.history.length === 0) return [];
    return boardState.history.map((h) => ({
      md: `P${h.matchday}`,
      confidence: h.confidence,
      note: isEn ? h.noteEn : h.noteId,
    }));
  }, [boardState, isEn]);

  const statusTone = (tier?: string) => {
    switch (tier) {
      case 'UNTOUCHABLE':
        return 'bg-emerald-600 text-white';
      case 'SECURE':
        return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200';
      case 'STABLE':
        return 'bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-200';
      case 'UNDER_PRESSURE':
        return 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200';
      case 'CRITICAL':
        return 'bg-red-600 text-white';
      default:
        return 'bg-slate-200 text-slate-800';
    }
  };

  const handleAccept = async (offerId: string) => {
    setBusyOfferId(offerId);
    try {
      const res = await onAcceptJobOffer(offerId);
      onFeedback(res.message);
    } finally {
      setBusyOfferId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. BOARD CONFIDENCE & 4 PILLARS */}
      {boardState && statusMeta && (
        <section className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#0F172A] dark:text-white" />
              <div>
                <h3 className="text-sm font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
                  {isEn ? 'Board Confidence & Job Security' : 'Kepercayaan Direksi & Keamanan Jabatan'}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-zinc-400">
                  {isEn ? 'Season Target:' : 'Target Musim:'}{' '}
                  <strong className="text-[#0F172A] dark:text-white">
                    {getBoardTargetLabel(boardState.activeTarget, language)}
                  </strong>{' '}
                  {boardState.negotiationChoice === 'AMBITIOUS' && (
                    <span className="ml-1 inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      {isEn ? 'Ambitious' : 'Ambisius'}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase ${statusTone(
                  statusMeta.tier
                )}`}
              >
                {isEn ? statusMeta.labelEn : statusMeta.labelId}
              </span>
              <div className="text-right">
                <div className="text-2xl font-black font-mono tabular-nums text-[#0F172A] dark:text-white leading-none">
                  {boardState.confidence}
                  <span className="text-xs font-normal text-[#64748B]">/100</span>
                </div>
                {boardState.graceMatchesRemaining > 0 && (
                  <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                    {isEn
                      ? `Grace: ${boardState.graceMatchesRemaining} matches`
                      : `Masa tenggang: ${boardState.graceMatchesRemaining} laga`}
                  </div>
                )}
              </div>
            </div>
          </div>

          {boardState.ultimatum?.active && (
            <div className="bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 border-l-4 border-l-red-600 p-3 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-black uppercase font-mono text-red-900 dark:text-red-200">
                    {isEn ? 'BOARD ULTIMATUM ACTIVE' : 'ULTIMATUM DIREKSI AKTIF'}
                  </div>
                  <p className="text-xs text-red-950 dark:text-red-100 mt-0.5">
                    {isEn
                      ? `Earn at least ${boardState.ultimatum.pointsRequired} pts (${boardState.ultimatum.pointsEarned} earned so far) in ${boardState.ultimatum.matchesRemaining} remaining league match(es) or face dismissal.`
                      : `Raih minimal ${boardState.ultimatum.pointsRequired} poin (saat ini ${boardState.ultimatum.pointsEarned} poin) dalam ${boardState.ultimatum.matchesRemaining} laga liga tersisa atau Anda akan dipecat.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            {/* 4 Pillars Breakdown */}
            <div className="lg:col-span-5 space-y-2.5">
              {(
                [
                  {
                    key: 'league',
                    label: isEn ? 'League Position (50%)' : 'Posisi Liga (50%)',
                    val: boardState.pillars.league,
                  },
                  {
                    key: 'finance',
                    label: isEn ? 'Financial Health & FFP (20%)' : 'Kesehatan Finansial & FFP (20%)',
                    val: boardState.pillars.finance,
                  },
                  {
                    key: 'fans',
                    label: isEn ? 'Fan Mood (15%)' : 'Suasana Hati Suporter (15%)',
                    val: boardState.pillars.fans,
                  },
                  {
                    key: 'cups',
                    label: isEn ? 'Cups & Continental (15%)' : 'Piala & Kontinental (15%)',
                    val: boardState.pillars.cups,
                  },
                ] as const
              ).map((p) => (
                <div key={p.key}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#334155] dark:text-zinc-300">{p.label}</span>
                    <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                      {p.val}/100
                    </span>
                  </div>
                  <div className="h-2 bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        p.val >= 65
                          ? 'bg-emerald-600'
                          : p.val >= 40
                          ? 'bg-amber-500'
                          : 'bg-red-600'
                      }`}
                      style={{ width: `${p.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Confidence Trend Chart */}
            <div className="lg:col-span-7 h-44 bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-zinc-800 p-2">
              {chartData.length >= 2 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                    <XAxis dataKey="md" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        fontSize: '11px',
                        borderRadius: '0px',
                        border: '1px solid #cbd5e1',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="confidence"
                      stroke="#0f766e"
                      strokeWidth={2.5}
                      dot={{ r: 2.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-[#64748B] dark:text-zinc-400 font-mono">
                  {isEn
                    ? 'Confidence trend chart updates after each matchday.'
                    : 'Grafik tren kepercayaan direksi akan tampil setelah laga pekan berikutnya.'}
                </div>
              )}
            </div>
          </div>

          {/* Active Club Rivalries */}
          <div className="pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase text-[#64748B] dark:text-zinc-400 mb-2">
              <Flame className="w-3.5 h-3.5 text-orange-600" />
              <span>{isEn ? 'Active Club Rivalries & Derbies' : 'Rivalitas & Derbi Aktif Klub'}</span>
            </div>
            {activeRivals.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {activeRivals.map((r) => (
                  <div
                    key={r.clubId}
                    className="px-2.5 py-1.5 border border-orange-200 dark:border-orange-900/60 bg-orange-50/80 dark:bg-orange-950/30 text-xs flex items-center gap-2"
                  >
                    <span className="font-bold text-[#0F172A] dark:text-white">{r.clubName}</span>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-orange-600 text-white">
                      {isEn ? r.nameEn : r.nameId}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#64748B] dark:text-zinc-400">
                {isEn
                  ? 'No fierce rivals yet. Tight title races or cup final clashes will forge dynamic rivalries.'
                  : 'Belum ada rival aktif. Persaingan gelar ketat atau duel final piala akan melahirkan rivalitas dinamis.'}
              </p>
            )}
          </div>
        </section>
      )}

      {/* 2. MANAGER ARCHETYPE & SKILL PERKS */}
      <section className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-5 h-5 text-[#0F172A] dark:text-white" />
            <div>
              <h3 className="text-sm font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
                {managerProfile.name} ·{' '}
                <span className="text-emerald-700 dark:text-emerald-400">
                  Lv.{managerProfile.level}
                </span>
              </h3>
              <p className="text-xs text-[#64748B] dark:text-zinc-400">
                {isEn ? 'Reputation' : 'Reputasi'}:{' '}
                <strong className="font-mono text-[#0F172A] dark:text-white">
                  {managerProfile.reputation}/100
                </strong>{' '}
                · {managerProfile.wins}W-{managerProfile.draws}D-{managerProfile.losses}L
                {archMeta && (
                  <>
                    {' '}
                    ·{' '}
                    <span
                      className="font-bold"
                      style={{ color: archMeta.accentColor }}
                    >
                      {isEn ? archMeta.nameEn : archMeta.nameId}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-36">
              <div className="flex justify-between text-[10px] font-mono text-[#64748B] dark:text-zinc-400 mb-0.5">
                <span>XP Lv.{managerProfile.level}</span>
                <span>
                  {xpInCurrentLevel}/{MANAGER_XP_PER_LEVEL}
                </span>
              </div>
              <div className="h-1.5 bg-slate-200 dark:bg-zinc-800">
                <div className="h-full bg-[#0F172A] dark:bg-emerald-500" style={{ width: `${xpPct}%` }} />
              </div>
              <div className="text-[9px] font-mono text-[#64748B] dark:text-zinc-500 mt-0.5 text-right">
                Total {totalXp.toLocaleString()} XP
              </div>
            </div>
            <div className="px-2.5 py-1 bg-amber-100 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 text-xs font-mono font-bold text-amber-900 dark:text-amber-200">
              <Sparkles className="w-3.5 h-3.5 inline mr-1" />
              {managerProfile.skillPoints ?? 0} {isEn ? 'Skill Pts' : 'Poin Skill'}
            </div>
          </div>
        </div>

        {!archMeta ? (
          <div className="space-y-3">
            <div className="text-xs bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 px-3 py-2 text-amber-950 dark:text-amber-100">
              {isEn
                ? 'Choose your Coaching Archetype below to unlock your passive bonus and spend your Skill Points on upgradeable Perks!'
                : 'Pilih Gaya Kepelatihan di bawah ini untuk membuka bonus pasif dan membelanjakan Poin Skill Anda ke 3 Skill Perk!'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {Object.values(MANAGER_ARCHETYPES).map((arch) => (
                <button
                  key={arch.id}
                  type="button"
                  onClick={() => onChooseArchetype(arch.id)}
                  className="text-left border border-[#CBD5E1] dark:border-zinc-700 hover:border-[#0F172A] dark:hover:border-white p-3 space-y-1.5 bg-white dark:bg-[#171B22] cursor-pointer transition-colors"
                >
                  <div className="text-xs font-black uppercase" style={{ color: arch.accentColor }}>
                    {isEn ? arch.nameEn : arch.nameId}
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-zinc-300 leading-snug">
                    {isEn ? arch.passiveEn : arch.passiveId}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="text-xs bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-zinc-800 px-3 py-2">
              <span className="font-mono font-bold uppercase text-[10px] text-[#64748B] dark:text-zinc-400 mr-2">
                {isEn ? 'Archetype Passive:' : 'Pasif Gaya:'}
              </span>
              <span className="font-semibold text-[#0F172A] dark:text-white">
                {isEn ? archMeta.passiveEn : archMeta.passiveId}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {archMeta.perks.map((perk) => {
                const curTier = managerProfile.perks?.[perk.id] ?? 0;
                const canUpgrade =
                  (managerProfile.skillPoints ?? 0) > 0 && curTier < perk.maxTier;
                return (
                  <div
                    key={perk.id}
                    className="border border-[#CBD5E1] dark:border-zinc-800 p-3 flex flex-col justify-between gap-2.5 bg-white dark:bg-[#161A20]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-[#0F172A] dark:text-white">
                          {isEn ? perk.nameEn : perk.nameId}
                        </span>
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-200">
                          T{curTier}/{perk.maxTier}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-1 leading-relaxed">
                        {isEn ? perk.descEn : perk.descId}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
                      <div className="flex gap-1">
                        {[1, 2, 3].map((pip) => (
                          <span
                            key={pip}
                            className={`w-4 h-1.5 ${
                              pip <= curTier
                                ? 'bg-emerald-600'
                                : 'bg-slate-200 dark:bg-zinc-700'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={!canUpgrade}
                        onClick={() => {
                          const res = onUpgradePerk(perk.id);
                          onFeedback(res.message);
                        }}
                        className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase transition-colors ${
                          canUpgrade
                            ? 'bg-[#0F172A] text-white hover:bg-emerald-700 dark:bg-white dark:text-[#0F172A] cursor-pointer'
                            : 'bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-zinc-600 cursor-not-allowed'
                        }`}
                      >
                        {curTier >= perk.maxTier ? 'MAX' : 'Upgrade (1 pt)'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {primarySpent >= 9 && (
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-zinc-800 space-y-2.5">
                <div className="text-[11px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400">
                  {isEn
                    ? 'Cross-Discipline Mastery Unlocked (Spend Extra Skill Points)'
                    : 'Penguasaan Lintas Disiplin Terbuka (Belanjakan Sisa Poin Skill)'}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {secondaryPerks.map((perk) => {
                    const curTier = managerProfile.perks?.[perk.id] ?? 0;
                    const canUpgrade =
                      (managerProfile.skillPoints ?? 0) > 0 && curTier < perk.maxTier;
                    const pArch = MANAGER_ARCHETYPES[perk.archetype];
                    return (
                      <div
                        key={perk.id}
                        className="border border-[#E2E8F0] dark:border-zinc-800 p-2.5 flex flex-col justify-between gap-2 bg-slate-50/70 dark:bg-zinc-900/40"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                              {isEn ? perk.nameEn : perk.nameId}
                            </span>
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-slate-200 dark:bg-zinc-800">
                              T{curTier}/{perk.maxTier}
                            </span>
                          </div>
                          <div
                            className="text-[9px] font-mono uppercase font-bold"
                            style={{ color: pArch.accentColor }}
                          >
                            {isEn ? pArch.nameEn : pArch.nameId}
                          </div>
                          <p className="text-[10px] text-[#475569] dark:text-zinc-400 mt-1">
                            {isEn ? perk.descEn : perk.descId}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!canUpgrade}
                          onClick={() => {
                            const res = onUpgradePerk(perk.id);
                            onFeedback(res.message);
                          }}
                          className={`w-full py-1 text-[10px] font-mono font-bold uppercase ${
                            canUpgrade
                              ? 'bg-[#0F172A] text-white hover:bg-emerald-700 dark:bg-white dark:text-[#0F172A] cursor-pointer'
                              : 'bg-slate-200 text-slate-400 dark:bg-zinc-800 dark:text-zinc-600 cursor-not-allowed'
                          }`}
                        >
                          {curTier >= perk.maxTier ? 'MAX' : 'Upgrade (1 pt)'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. TROPHY CABINET & CAREER TIMELINE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-zinc-800 pb-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h4 className="text-xs font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
                {isEn ? 'Trophy Cabinet' : 'Lemari Trofi'}
              </h4>
            </div>
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
              {managerProfile.trophyCabinet?.length ?? managerProfile.trophies.length}
            </span>
          </div>

          {(managerProfile.trophyCabinet?.length ?? 0) > 0 ? (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {managerProfile.trophyCabinet!.map((tr) => (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-2 p-2 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Award className="w-4 h-4 text-amber-600 shrink-0" />
                    <div className="truncate">
                      <div className="font-bold text-[#0F172A] dark:text-white truncate">
                        {tr.competitionName}
                      </div>
                      <div className="text-[10px] text-[#64748B] dark:text-zinc-400">
                        {tr.clubName} · {tr.season}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 bg-amber-200/80 dark:bg-amber-900/50 text-amber-950 dark:text-amber-200 shrink-0">
                    {tr.type}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#64748B] dark:text-zinc-400 py-4 text-center">
              {isEn
                ? 'No trophies yet. Win leagues, cups, or continental titles to fill your cabinet.'
                : 'Belum ada trofi. Juara liga, piala domestik, atau kontinental untuk mengisi lemari trofi.'}
            </p>
          )}
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-2">
            <TrendingUp className="w-4 h-4 text-[#0F172A] dark:text-white" />
            <h4 className="text-xs font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
              {isEn ? 'Manager Career Timeline' : 'Jejak Karier Manajer'}
            </h4>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400">
                  <th className="text-left py-1.5">{isEn ? 'Club' : 'Klub'}</th>
                  <th className="text-left py-1.5">{isEn ? 'Period' : 'Periode'}</th>
                  <th className="text-right py-1.5">W-D-L</th>
                  <th className="text-right py-1.5">{isEn ? 'Trophies' : 'Trofi'}</th>
                  <th className="text-right py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-zinc-800">
                {(managerProfile.careerHistory ?? []).map((stint, idx) => (
                  <tr key={`${stint.clubId}-${idx}`}>
                    <td className="py-2 font-bold text-[#0F172A] dark:text-white">
                      {stint.clubName}
                      <div className="text-[10px] font-normal text-[#64748B] dark:text-zinc-400">
                        {stint.leagueName}
                      </div>
                    </td>
                    <td className="py-2 font-mono text-[11px] text-[#475569] dark:text-zinc-300">
                      {stint.startSeason} – {stint.endSeason ?? (isEn ? 'Now' : 'Kini')}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {stint.wins}-{stint.draws}-{stint.losses}
                    </td>
                    <td className="py-2 text-right font-mono font-bold text-amber-600">
                      {stint.trophies}
                    </td>
                    <td className="py-2 text-right">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase ${
                          stint.exitReason === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : stint.exitReason === 'SACKED'
                            ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {stint.exitReason}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 4. JOB MARKET (INCOMING OFFERS + APPLY FOR VACANCIES) */}
      <section className="bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#0F172A] dark:text-white" />
            <h4 className="text-sm font-black uppercase tracking-wide text-[#0F172A] dark:text-white">
              {isEn ? 'Manager Job Market (Journeyman)' : 'Bursa Pelatih & Tawaran Kontrak'}
            </h4>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setJobTab('offers')}
              className={`px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                jobTab === 'offers'
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                  : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
              }`}
            >
              {isEn ? `Incoming Offers (${jobOffers.length})` : `Tawaran Masuk (${jobOffers.length})`}
            </button>
            <button
              type="button"
              onClick={() => setJobTab('vacancies')}
              className={`px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                jobTab === 'vacancies'
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                  : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
              }`}
            >
              {isEn
                ? `Clubs Under Pressure (${jobVacancies.length})`
                : `Lowongan Klub Krisis (${jobVacancies.length})`}
            </button>
          </div>
        </div>

        {jobTab === 'offers' ? (
          jobOffers.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {jobOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="border border-[#CBD5E1] dark:border-zinc-800 p-3.5 flex flex-col justify-between gap-3 bg-slate-50/60 dark:bg-zinc-900/40"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-black text-[#0F172A] dark:text-white">
                          {offer.clubName}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-zinc-400">
                          {offer.leagueName} · Rep {offer.reputation}
                        </div>
                      </div>
                      {offer.styleMatchScore && (
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                          DNA {offer.styleMatchScore}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#334155] dark:text-zinc-300 mt-2 leading-relaxed">
                      {offer.reason}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
                    <div className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(offer.budgetEur, currency)}
                    </div>
                    <button
                      type="button"
                      disabled={busyOfferId === offer.id}
                      onClick={() => handleAccept(offer.id)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase cursor-pointer disabled:opacity-50"
                    >
                      {busyOfferId === offer.id
                        ? '...'
                        : isEn
                        ? 'Accept & Join'
                        : 'Terima Kontrak'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#64748B] dark:text-zinc-400 py-4 text-center">
              {isEn
                ? 'No direct offers right now. Build reputation or apply to clubs under pressure!'
                : 'Belum ada tawaran masuk saat ini. Tingkatkan reputasi atau lamar langsung ke klub krisis di tab sebelah!'}
            </p>
          )
        ) : jobVacancies.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {jobVacancies.map((vac) => {
              const alreadyApplied = appliedJobClubIds.includes(vac.clubId);
              const prefArch = MANAGER_ARCHETYPES[vac.preferredArchetype];
              return (
                <div
                  key={vac.id}
                  className="border border-[#CBD5E1] dark:border-zinc-800 p-3.5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-black text-[#0F172A] dark:text-white">
                          {vac.clubName}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-zinc-400">
                          {vac.leagueName} · #{vac.currentRank}/{vac.totalTeams} · Rep {vac.reputation}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200">
                        {isEn ? 'Chance' : 'Peluang'} {vac.acceptanceChancePct}%
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] dark:text-zinc-300 mt-1.5">
                      {isEn ? vac.reasonEn : vac.reasonId}
                    </p>
                    <div className="text-[10px] font-mono text-[#64748B] dark:text-zinc-400 mt-1">
                      {isEn ? 'Preferred DNA:' : 'DNA Dicari:'}{' '}
                      <strong>{isEn ? prefArch.nameEn : prefArch.nameId}</strong> ({vac.styleMatchScore}%)
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
                    <div className="text-xs font-mono font-bold text-[#0F172A] dark:text-zinc-200">
                      {formatMoney(vac.budgetEur, currency)}
                    </div>
                    <button
                      type="button"
                      disabled={alreadyApplied}
                      onClick={() => {
                        const res = onApplyForJob(vac.id);
                        onFeedback(res.message);
                        if (res.accepted) setJobTab('offers');
                      }}
                      className={`px-3 py-1.5 text-xs font-bold uppercase flex items-center gap-1 ${
                        alreadyApplied
                          ? 'bg-slate-200 text-slate-500 dark:bg-zinc-800 dark:text-zinc-500 cursor-not-allowed'
                          : 'bg-[#0F172A] hover:bg-emerald-700 text-white dark:bg-white dark:text-[#0F172A] cursor-pointer'
                      }`}
                    >
                      {alreadyApplied ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Applied' : 'Sudah Melamar'}</span>
                        </>
                      ) : (
                        <span>{isEn ? 'Apply for Job' : 'Lamar Pekerjaan'}</span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#64748B] dark:text-zinc-400 py-4 text-center">
            {isEn
              ? 'Job market vacancies open from Matchday 4 onward as clubs evaluate their managers.'
              : 'Lowongan klub krisis mulai terbuka sejak Pekan 4 seiring evaluasi direksi liga.'}
          </p>
        )}
      </section>
    </div>
  );
}
