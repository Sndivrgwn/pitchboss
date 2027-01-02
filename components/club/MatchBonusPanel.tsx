'use client';

import { Flame, ShieldCheck, Wallet } from 'lucide-react';
import { ECONOMY_BALANCE } from '@/lib/constants/economyBalance';
import {
  computeMatchBonusMotivationWeight,
  computeMatchPlayerBonusEur,
} from '@/lib/engine/managementEngine';
import type { CurrencyCode, LanguageCode, MatchBonusConfig, MatchBonusPreset } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface MatchBonusPanelProps {
  language: LanguageCode;
  currency: CurrencyCode;
  weeklyWages: number;
  config: MatchBonusConfig;
  onChange: (config: MatchBonusConfig) => void;
}

export function MatchBonusPanel({
  language,
  currency,
  weeklyWages,
  config,
  onChange,
}: MatchBonusPanelProps) {
  const isEn = language === 'en';
  const weight = computeMatchBonusMotivationWeight(config);
  const maxWinCleanBonus = computeMatchPlayerBonusEur(weeklyWages, 'W', true, config);
  const drawBonus = computeMatchPlayerBonusEur(weeklyWages, 'D', false, config);

  const presets: { id: Exclude<MatchBonusPreset, 'CUSTOM'>; label: string; desc: string }[] = [
    {
      id: 'LOW',
      label: isEn ? 'Frugal' : 'Hemat',
      desc: isEn ? 'Save cash, lower boost' : 'Hemat kas, motivasi datar',
    },
    {
      id: 'NORMAL',
      label: isEn ? 'Standard' : 'Standar',
      desc: isEn ? 'Balanced wage bonus' : 'Seimbang (default)',
    },
    {
      id: 'HIGH',
      label: isEn ? 'All-In' : 'All-In',
      desc: isEn ? 'High cost, match boost!' : 'Mahal, boost performa!',
    },
  ];

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>{isEn ? 'Custom Matchday Bonuses' : 'Pengaturan Bonus Laga Custom'}</span>
          </h2>
          <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
            {isEn
              ? 'Higher win/draw/clean-sheet bonuses motivate players on the pitch but increase matchday expenses.'
              : 'Bonus menang/seri/clean sheet lebih tinggi memicu motivasi skuad di lapangan, namun membebani kas saat menang.'}
          </p>
        </div>

        <span
          className={`px-2.5 py-1 text-xs font-mono font-bold tabular-nums border ${
            weight > 0.1
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : weight < -0.1
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
              : 'bg-slate-100 dark:bg-zinc-800 border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
          }`}
        >
          {isEn ? 'Pitch Motivation:' : 'Efek Motivasi:'} {weight >= 0 ? `+${weight.toFixed(2)}` : weight.toFixed(2)}
        </span>
      </div>

      {/* 3 Quick Presets */}
      <div className="grid grid-cols-3 gap-2">
        {presets.map((p) => {
          const active = config.preset === p.id;
          const presetVals = ECONOMY_BALANCE.matchBonusPresets[p.id];
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ ...presetVals })}
              className={`p-2.5 text-left border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                  : 'border-[#CBD5E1] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
              }`}
            >
              <div className="text-xs font-mono font-bold uppercase">{p.label}</div>
              <div
                className={`text-[10px] mt-0.5 ${
                  active ? 'text-slate-200 dark:text-emerald-50' : 'text-[#64748B] dark:text-zinc-400'
                }`}
              >
                {p.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-1.5">
          <div className="flex justify-between text-xs font-mono">
            <span className="text-[#475569] dark:text-zinc-400 font-semibold">
              {isEn ? 'Win Bonus' : 'Bonus Menang'}
            </span>
            <span className="font-black text-[#0F172A] dark:text-white tabular-nums">
              {config.winBonusPct}% {isEn ? 'wage' : 'gaji'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={35}
            step={1}
            value={config.winBonusPct}
            onChange={(e) =>
              onChange({
                ...config,
                preset: 'CUSTOM',
                winBonusPct: Number(e.target.value),
              })
            }
            className="w-full accent-emerald-600 cursor-pointer"
          />
        </div>

        <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-1.5">
          <div className="flex justify-between text-xs font-mono">
            <span className="text-[#475569] dark:text-zinc-400 font-semibold">
              {isEn ? 'Draw Bonus' : 'Bonus Seri'}
            </span>
            <span className="font-black text-[#0F172A] dark:text-white tabular-nums">
              {config.drawBonusPct}% {isEn ? 'wage' : 'gaji'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={15}
            step={1}
            value={config.drawBonusPct}
            onChange={(e) =>
              onChange({
                ...config,
                preset: 'CUSTOM',
                drawBonusPct: Number(e.target.value),
              })
            }
            className="w-full accent-emerald-600 cursor-pointer"
          />
        </div>

        <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-1.5">
          <div className="flex justify-between text-xs font-mono">
            <span className="text-[#475569] dark:text-zinc-400 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Clean Sheet
            </span>
            <span className="font-black text-[#0F172A] dark:text-white tabular-nums">
              +{config.cleanSheetBonusPct}% {isEn ? 'wage' : 'gaji'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={config.cleanSheetBonusPct}
            onChange={(e) =>
              onChange({
                ...config,
                preset: 'CUSTOM',
                cleanSheetBonusPct: Number(e.target.value),
              })
            }
            className="w-full accent-emerald-600 cursor-pointer"
          />
        </div>
      </div>

      {/* Cost Preview Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono bg-slate-50 dark:bg-zinc-900/50 border border-[#E2E8F0] dark:border-zinc-800 px-3 py-2">
        <span className="text-[#475569] dark:text-zinc-400 flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5" />
          {isEn ? 'Max Win + Clean Sheet Payout:' : 'Estimasi Bayar Menang + Clean Sheet:'}
          <strong className="text-[#0F172A] dark:text-white tabular-nums">
            {formatMoney(maxWinCleanBonus, currency)}
          </strong>
        </span>
        <span className="text-[#475569] dark:text-zinc-400 tabular-nums">
          {isEn ? 'Draw Payout:' : 'Bayar Seri:'}{' '}
          <strong className="text-[#0F172A] dark:text-white">{formatMoney(drawBonus, currency)}</strong>
        </span>
      </div>
    </section>
  );
}
