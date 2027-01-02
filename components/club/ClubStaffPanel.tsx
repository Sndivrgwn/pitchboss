'use client';

import { useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Lock,
  Search,
  Settings2,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { CountryFlag } from '@/components/CountryFlag';
import {
  ALL_STAFF_ROLES,
  canClubHireStaff,
  getClubStaffEffects,
  getMinClubRepForStaffOvr,
  STAFF_ROLE_META,
} from '@/lib/engine/managementEngine';
import type {
  Club,
  ClubStaffMember,
  CurrencyCode,
  LanguageCode,
  StaffAutomationConfig,
  StaffRole,
} from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface ClubStaffPanelProps {
  language: LanguageCode;
  currency: CurrencyCode;
  userClub: Club;
  clubStaff: Partial<Record<StaffRole, ClubStaffMember>>;
  availableStaff: ClubStaffMember[];
  staffAutomation: StaffAutomationConfig;
  onHireStaff: (staffId: string) => void;
  onFireStaff: (role: StaffRole) => void;
  onSetAutomation: (patch: Partial<StaffAutomationConfig>) => void;
}

export function ClubStaffPanel({
  language,
  currency,
  userClub,
  clubStaff,
  availableStaff,
  staffAutomation,
  onHireStaff,
  onFireStaff,
  onSetAutomation,
}: ClubStaffPanelProps) {
  const isEn = language === 'en';
  const [browsingRole, setBrowsingRole] = useState<StaffRole | null>(null);
  const effects = getClubStaffEffects(clubStaff);
  const hiredCount = Object.values(clubStaff).filter(Boolean).length;

  const candidatesForRole = browsingRole
    ? availableStaff
        .filter((c) => c.role === browsingRole)
        .sort((a, b) => b.ovr - a.ovr)
    : [];

  return (
    <div className="space-y-4">
      {/* Staff Summary Header */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100 flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {isEn ? 'Backroom & Coaching Staff' : 'Tim Staf & Manajemen Teknis'} ({hiredCount}/8)
            </span>
          </h2>
          <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
            {isEn
              ? 'Each specialist has an OVR rating (50–99) & OVR-scaled weekly wage. Hire Commercial Director & Director of Football to unlock automation.'
              : 'Setiap staf punya rating OVR (50–99) & gaji sesuai OVR. Rekrut Direktur Komersial & Direktur Bola untuk membuka opsi otomasi.'}
          </p>
        </div>

        <div className="text-xs font-mono bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-zinc-800 px-3 py-1.5 tabular-nums">
          <span className="text-[#64748B] dark:text-zinc-400">
            {isEn ? 'Staff Payroll:' : 'Total Gaji Staf:'}{' '}
          </span>
          <strong className="text-[#0F172A] dark:text-white">
            {formatMoney(effects.totalWeeklyStaffWagesEur, currency)} / {isEn ? 'wk' : 'mgg'}
          </strong>
        </div>
      </section>

      {/* 8 Staff Role Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {ALL_STAFF_ROLES.map((role) => {
          const meta = STAFF_ROLE_META[role];
          const member = clubStaff[role];
          return (
            <div
              key={role}
              className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2">
                  <span className="text-[11px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400">
                    {isEn ? meta.labelEn : meta.labelId}
                  </span>
                  {member ? (
                    <span className="px-2 py-0.5 bg-[#0F172A] dark:bg-emerald-600 text-white text-xs font-mono font-black tabular-nums shrink-0">
                      OVR {member.ovr}
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#64748B] dark:text-zinc-400 text-[10px] font-mono font-bold uppercase shrink-0">
                      {isEn ? 'Vacant' : 'Kosong'}
                    </span>
                  )}
                </div>

                {member ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <CountryFlag code={member.nationality} size="xs" />
                      <span className="font-bold text-sm text-[#0F172A] dark:text-white truncate">
                        {member.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                      <span className="flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: member.stars }).map((_, i) => (
                          <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-500" />
                        ))}
                      </span>
                      <span className="tabular-nums">
                        {formatMoney(member.weeklyWageEur, currency)}/{isEn ? 'wk' : 'mgg'}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-2 py-1">
                      {isEn ? meta.effectTextEn(member.ovr) : meta.effectTextId(member.ovr)}
                    </div>
                    <div className="text-[10px] text-[#64748B] dark:text-zinc-400">
                      {isEn ? member.specialtyEn : member.specialtyId}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#475569] dark:text-zinc-400 leading-relaxed">
                    {isEn ? meta.descEn : meta.descId}
                  </p>
                )}

                {/* Commercial Director Auto-Accept Sponsor Controls */}
                {role === 'COMMERCIAL_DIRECTOR' && member && (
                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1.5 text-[11px]">
                    <label className="flex items-center justify-between gap-2 cursor-pointer font-mono font-bold text-[#0F172A] dark:text-zinc-200">
                      <span className="flex items-center gap-1">
                        <Settings2 className="w-3 h-3 text-emerald-600" />
                        {isEn ? 'Auto-Accept Sponsors' : 'Otomatis Terima Sponsor'}
                      </span>
                      <input
                        type="checkbox"
                        checked={staffAutomation.commercialAutoAcceptSponsors}
                        onChange={(e) =>
                          onSetAutomation({ commercialAutoAcceptSponsors: e.target.checked })
                        }
                        className="accent-emerald-600 cursor-pointer"
                      />
                    </label>
                    {staffAutomation.commercialAutoAcceptSponsors && (
                      <div className="grid grid-cols-3 gap-1">
                        {(['SAFE', 'BALANCED', 'AMBITIOUS'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => onSetAutomation({ commercialSponsorStrategy: st })}
                            className={`py-1 text-[9px] font-mono font-bold border cursor-pointer ${
                              staffAutomation.commercialSponsorStrategy === st
                                ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                                : 'border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-400'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Director of Football Auto-Handle Transfer Controls */}
                {role === 'DIRECTOR_OF_FOOTBALL' && member && (
                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1.5 text-[11px]">
                    <label className="flex items-center justify-between gap-2 cursor-pointer font-mono font-bold text-[#0F172A] dark:text-zinc-200">
                      <span className="flex items-center gap-1">
                        <Settings2 className="w-3 h-3 text-emerald-600" />
                        {isEn ? 'Delegate Transfers' : 'Delegasi Transfer (DoF)'}
                      </span>
                      <input
                        type="checkbox"
                        checked={staffAutomation.dofAutoTransfer}
                        onChange={(e) => onSetAutomation({ dofAutoTransfer: e.target.checked })}
                        className="accent-emerald-600 cursor-pointer"
                      />
                    </label>
                    {staffAutomation.dofAutoTransfer && (
                      <div className="space-y-1.5 bg-slate-50 dark:bg-zinc-900/60 p-2 border border-[#E2E8F0] dark:border-zinc-800">
                        <div className="flex justify-between text-[10px] font-mono">
                          <span>{isEn ? 'Max Spend / Deal' : 'Batas Belanja'}</span>
                          <strong>{staffAutomation.dofMaxBudgetSharePct}% kas</strong>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={60}
                          step={5}
                          value={staffAutomation.dofMaxBudgetSharePct}
                          onChange={(e) =>
                            onSetAutomation({ dofMaxBudgetSharePct: Number(e.target.value) })
                          }
                          className="w-full accent-emerald-600 cursor-pointer"
                        />
                        <label className="flex items-center justify-between text-[10px] font-mono cursor-pointer">
                          <span>{isEn ? 'Auto-sell listed players' : 'Jual otomatis daftar jual'}</span>
                          <input
                            type="checkbox"
                            checked={staffAutomation.dofAutoSellListed}
                            onChange={(e) =>
                              onSetAutomation({ dofAutoSellListed: e.target.checked })
                            }
                            className="accent-emerald-600 cursor-pointer"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setBrowsingRole(role)}
                  className="flex-1 py-2 px-2.5 text-xs font-mono font-bold uppercase border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 hover:bg-[#0F172A] hover:text-white dark:hover:bg-emerald-600 dark:hover:border-emerald-600 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>
                    {member
                      ? isEn
                        ? 'Replace'
                        : 'Ganti'
                      : isEn
                      ? 'Hire Staff'
                      : 'Rekrut'}
                  </span>
                </button>
                {member && (
                  <button
                    type="button"
                    onClick={() => onFireStaff(role)}
                    title={isEn ? 'Release staff' : 'Lepas staf'}
                    className="p-2 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Staff Recruitment Modal */}
      {browsingRole && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setBrowsingRole(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 w-full max-w-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
              <div>
                <div className="text-[11px] font-mono uppercase text-emerald-700 dark:text-emerald-400 font-bold">
                  {isEn ? 'Staff Recruitment Market' : 'Bursa Perekrutan Staf'}
                </div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-white">
                  {isEn
                    ? STAFF_ROLE_META[browsingRole].labelEn
                    : STAFF_ROLE_META[browsingRole].labelId}
                </h3>
                <p className="text-xs text-[#475569] dark:text-zinc-400">
                  {isEn
                    ? `Club Cash: ${formatMoney(userClub.budget, currency)} • Club Reputation: ${userClub.reputation}`
                    : `Kas Klub: ${formatMoney(userClub.budget, currency)} • Reputasi Klub: ${userClub.reputation}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBrowsingRole(null)}
                className="p-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {candidatesForRole.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#475569] dark:text-zinc-400">
                {isEn
                  ? 'No candidates available for this role until next season.'
                  : 'Belum ada kandidat tersisa untuk posisi ini hingga musim depan.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {candidatesForRole.map((cand) => {
                  const check = canClubHireStaff(userClub, cand);
                  const minRep = getMinClubRepForStaffOvr(cand.ovr);
                  const meta = STAFF_ROLE_META[cand.role];
                  return (
                    <div
                      key={cand.id}
                      className="border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <CountryFlag code={cand.nationality} size="xs" />
                              <span className="font-bold text-sm text-[#0F172A] dark:text-white truncate">
                                {cand.name}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-[#64748B] dark:text-zinc-400 mt-0.5">
                              {cand.age} {isEn ? 'yrs' : 'thn'} • {isEn ? cand.specialtyEn : cand.specialtyId}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 bg-[#0F172A] dark:bg-emerald-600 text-white text-xs font-mono font-black tabular-nums shrink-0">
                            {cand.ovr}
                          </span>
                        </div>

                        <div className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-2">
                          {isEn ? meta.effectTextEn(cand.ovr) : meta.effectTextId(cand.ovr)}
                        </div>

                        <div className="text-xs font-mono space-y-1">
                          <div className="flex justify-between">
                            <span className="text-[#64748B] dark:text-zinc-400">
                              {isEn ? 'Signing Fee' : 'Biaya Rekrut'}
                            </span>
                            <strong className="text-[#0F172A] dark:text-white tabular-nums">
                              {formatMoney(cand.hiringFeeEur, currency)}
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#64748B] dark:text-zinc-400">
                              {isEn ? 'Weekly Wage' : 'Gaji / Pekan'}
                            </span>
                            <strong className="text-[#0F172A] dark:text-white tabular-nums">
                              {formatMoney(cand.weeklyWageEur, currency)}
                            </strong>
                          </div>
                          {minRep > 0 && (
                            <div className="flex justify-between text-[11px]">
                              <span className="text-[#64748B] dark:text-zinc-400">
                                {isEn ? 'Min Reputation' : 'Min Reputasi'}
                              </span>
                              <span
                                className={`font-bold tabular-nums ${
                                  userClub.reputation >= minRep
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {minRep}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!check.ok}
                        onClick={() => {
                          onHireStaff(cand.id);
                          setBrowsingRole(null);
                        }}
                        className="w-full py-2 px-3 bg-[#059669] hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-zinc-800 disabled:text-slate-400 text-white text-xs font-mono font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {check.ok ? (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Hire' : 'Rekrut'}</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>
                              {userClub.reputation < minRep
                                ? isEn
                                  ? `Need Rep ${minRep}`
                                  : `Butuh Rep ${minRep}`
                                : isEn
                                ? 'Low Budget'
                                : 'Kas Kurang'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-zinc-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {isEn
                  ? 'Staff market refreshes automatically every new season.'
                  : 'Bursa kandidat staf diperbarui otomatis setiap awal musim baru.'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
