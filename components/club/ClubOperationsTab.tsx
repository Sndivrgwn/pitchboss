'use client';

import { useState } from 'react';
import {
  Briefcase,
  Dumbbell,
  GraduationCap,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { CountryFlag } from '@/components/CountryFlag';
import { ClubStaffPanel } from '@/components/club/ClubStaffPanel';
import { PositionRetrainingPanel } from '@/components/club/PositionRetrainingPanel';
import { YouthLeaguePanel } from '@/components/club/YouthLeaguePanel';
import {
  MAX_ACADEMY_SIZE,
  type TrainingFocus,
  type YouthProspect,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type {
  Club,
  ClubStaffMember,
  CurrencyCode,
  LanguageCode,
  Player,
  Position,
  PositionTrainingProgram,
  StaffAutomationConfig,
  StaffRole,
  YouthLeagueState,
} from '@/lib/types/game';

interface ClubOperationsTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  userClub: Club;
  clubs: Club[];
  squad: Player[];
  trainingFocus: TrainingFocus;
  youthProspects: YouthProspect[];
  youthLeague: YouthLeagueState | null;
  u21AssignedPlayerIds: string[];
  positionTrainingPrograms: PositionTrainingProgram[];
  clubStaff: Partial<Record<StaffRole, ClubStaffMember>>;
  availableStaff: ClubStaffMember[];
  staffAutomation: StaffAutomationConfig;
  onSetTrainingFocus: (focus: TrainingFocus) => void;
  onStartPositionTraining: (playerId: string, targetPos: Position) => void;
  onCancelPositionTraining: (programId: string) => void;
  onPromoteYouth: (prospectId: string) => void;
  onReleaseYouth: (prospectId: string) => void;
  onToggleU21Assign: (playerId: string) => void;
  onHireStaff: (staffId: string) => void;
  onFireStaff: (role: StaffRole) => void;
  onSetStaffAutomation: (patch: Partial<StaffAutomationConfig>) => void;
}

export function ClubOperationsTab({
  language,
  currency,
  userClub,
  clubs,
  squad,
  trainingFocus,
  youthProspects,
  youthLeague,
  u21AssignedPlayerIds,
  positionTrainingPrograms,
  clubStaff,
  availableStaff,
  staffAutomation,
  onSetTrainingFocus,
  onStartPositionTraining,
  onCancelPositionTraining,
  onPromoteYouth,
  onReleaseYouth,
  onToggleU21Assign,
  onHireStaff,
  onFireStaff,
  onSetStaffAutomation,
}: ClubOperationsTabProps) {
  const t = getT(language);
  const cl = t.club;
  const sq = t.squad;
  const isEn = language === 'en';
  const [subView, setSubView] = useState<'training' | 'academy' | 'staff'>('training');
  const hiredStaffCount = Object.values(clubStaff).filter(Boolean).length;

  const trainingOptions: { id: TrainingFocus; title: string; desc: string }[] = [
    { id: 'BALANCED', title: cl.trainingBalanced, desc: cl.trainingBalancedDesc },
    { id: 'PHYSICAL', title: cl.trainingPhysical, desc: cl.trainingPhysicalDesc },
    { id: 'ATTACK', title: cl.trainingAttack, desc: cl.trainingAttackDesc },
    { id: 'DEFENSE', title: cl.trainingDefense, desc: cl.trainingDefenseDesc },
    { id: 'TACTICS', title: cl.trainingTactics, desc: cl.trainingTacticsDesc },
  ];

  const sortedProspects = [...youthProspects].sort(
    (a, b) => b.potential - a.potential || b.overall - a.overall
  );

  return (
    <div className="space-y-4">
      {/* 3 Sub-View Pills: Training & Retraining | Academy & U-21 League | Club Staff */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            {
              id: 'training',
              label: isEn ? 'Training & Retraining' : 'Latihan & Posisi',
              icon: Dumbbell,
            },
            {
              id: 'academy',
              label: isEn
                ? `Academy & U-21 League (${youthProspects.length})`
                : `Akademi & Liga U-21 (${youthProspects.length})`,
              icon: GraduationCap,
            },
            {
              id: 'staff',
              label: isEn
                ? `Club Staff (${hiredStaffCount}/8)`
                : `Staf Klub (${hiredStaffCount}/8)`,
              icon: Briefcase,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubView(item.id)}
              className={`px-3 py-1.5 text-xs font-mono font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                  : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {subView === 'staff' && (
        <ClubStaffPanel
          language={language}
          currency={currency}
          userClub={userClub}
          clubStaff={clubStaff}
          availableStaff={availableStaff}
          staffAutomation={staffAutomation}
          onHireStaff={onHireStaff}
          onFireStaff={onFireStaff}
          onSetAutomation={onSetStaffAutomation}
        />
      )}

      {subView === 'training' && (
        <>
          {/* Weekly Training Focus */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
          {cl.trainingTitle} ({cl.facTraining} Lv.{userClub.facilities.training})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {trainingOptions.map((opt) => {
            const active = trainingFocus === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSetTrainingFocus(opt.id)}
                className={`text-left p-3.5 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                    : 'border-[#CBD5E1] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
                }`}
              >
                <div className="text-xs font-bold">{opt.title}</div>
                <p
                  className={`text-[11px] mt-1.5 leading-snug ${
                    active ? 'text-slate-200 dark:text-emerald-50' : 'text-[#475569] dark:text-zinc-400'
                  }`}
                >
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Position Retraining Program (Tactical & Video Analysis Hub) */}
      <PositionRetrainingPanel
        language={language}
        userClub={userClub}
        squad={squad}
        programs={positionTrainingPrograms}
        onStartRetrain={onStartPositionTraining}
        onCancelRetrain={onCancelPositionTraining}
      />
        </>
      )}

      {subView === 'academy' && (
        <>
          <YouthLeaguePanel
            language={language}
            userClub={userClub}
            clubs={clubs}
            squad={squad}
            youthProspects={youthProspects}
            youthLeague={youthLeague}
            u21AssignedPlayerIds={u21AssignedPlayerIds}
            headOfYouth={clubStaff.HEAD_OF_YOUTH}
            onToggleU21Assign={onToggleU21Assign}
          />

          {/* Youth Academy (with Country Flags & U-21 League Stats!) */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
            {cl.academyTitle} ({youthProspects.length} / {MAX_ACADEMY_SIZE})
          </h2>
          <span className="text-xs font-mono text-[#475569] dark:text-zinc-400">
            {cl.academyIntakeHint}
          </span>
        </div>

        {sortedProspects.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <GraduationCap className="w-7 h-7 mx-auto text-slate-300 dark:text-zinc-700" />
            <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-100">
              {cl.academyEmptyTitle}
            </div>
            <p className="text-xs text-[#475569] dark:text-zinc-400">{cl.academyEmptySub}</p>
          </div>
        ) : (
          <>
            {/* Mobile Academy List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-zinc-800/80">
              {sortedProspects.map((y) => (
                <div key={y.id} className="p-3.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-10 h-10 bg-[#0F172A] dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                      <span className="text-sm font-mono font-black leading-none tabular-nums">
                        {y.overall}
                      </span>
                      <span className="text-[9px] font-mono uppercase text-zinc-300 mt-0.5">
                        {y.position}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <CountryFlag code={y.nationality} size="xs" />
                        <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                          {y.name}
                        </span>
                        {y.age >= 21 && (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 shrink-0">
                            {cl.autoPromoteShort}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                        <span>
                          {y.age}
                          {cl.yrShort}
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          POT {y.potential}
                        </span>
                        <span>
                          {sq.adpShort} {y.adaptability}
                        </span>
                        {y.youthStats && y.youthStats.appearances > 0 && (
                          <span className="text-sky-700 dark:text-sky-400 font-bold">
                            U21: {y.youthStats.appearances}M {y.youthStats.goals}G {y.youthStats.assists}A ({y.youthStats.avgRating.toFixed(1)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPromoteYouth(y.id)}
                      className="min-h-[36px] px-2.5 py-1.5 bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{cl.promoteBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onReleaseYouth(y.id)}
                      title={cl.releaseTooltip}
                      aria-label={cl.releaseTooltip}
                      className="min-h-[36px] p-2 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Academy Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                    <th className="py-2.5 pl-4 pr-1.5 text-left">{sq.player}</th>
                    <th className="py-2.5 px-1.5 text-left">{sq.pos}</th>
                    <th className="py-2.5 px-1.5 text-right">{sq.age}</th>
                    <th className="py-2.5 px-1.5 text-right">{sq.ovr}</th>
                    <th className="py-2.5 px-1.5 text-right">POT</th>
                    <th className="py-2.5 px-1.5 text-right">{sq.adpShort}</th>
                    <th className="py-2.5 pl-1.5 pr-4 text-right">{t.transfers.colAction}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedProspects.map((y) => (
                    <tr
                      key={y.id}
                      className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-1.5">
                        <div className="flex items-center gap-2">
                          <CountryFlag code={y.nationality} size="sm" />
                          <span className="font-bold text-[#0F172A] dark:text-white">{y.name}</span>
                          {y.age >= 21 && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300">
                              {cl.autoPromoteBadge}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 font-mono font-bold text-[#0F172A] dark:text-zinc-100">
                        {y.position}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                        {y.age} {cl.yrShort}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                        {y.overall}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                        {y.potential}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                        {y.adaptability}
                      </td>
                      <td className="py-2.5 pl-1.5 pr-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPromoteYouth(y.id)}
                            className="px-2.5 py-1 bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>{cl.promoteBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onReleaseYouth(y.id)}
                            title={cl.releaseTooltip}
                            className="px-2.5 py-1 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{cl.releaseBtn}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
        </>
      )}
    </div>
  );
}
