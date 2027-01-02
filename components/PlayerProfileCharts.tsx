'use client';

import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getT } from '@/lib/i18n/translations';
import type { CurrencyCode, LanguageCode } from '@/lib/types/game';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';

export interface PlayerChartPoint {
  season: string;
  ovr: number;
  mvDisplay: number;
  wageDisplay: number;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

export function PlayerProfileCharts({
  chartData,
  overall,
  marketValueEur,
  wageEur,
  currency,
  language = 'id',
}: {
  chartData: PlayerChartPoint[];
  overall: number;
  marketValueEur: number;
  wageEur: number;
  currency: CurrencyCode;
  language?: LanguageCode;
}) {
  const pp = getT(language).playerProfile;
  const [activeChart, setActiveChart] = useState<'ovr' | 'mv' | 'wage'>('ovr');

  const activeHeadline =
    activeChart === 'ovr'
      ? pp.chartOvrTitle
      : activeChart === 'mv'
      ? pp.chartMvTitle.replace('{currency}', currency)
      : pp.chartWageTitle.replace('{currency}', currency);

  const activeValueText =
    activeChart === 'ovr'
      ? `OVR ${overall}`
      : activeChart === 'mv'
      ? formatMoney(marketValueEur, currency)
      : `${formatMoney(wageEur, currency)}${pp.wageShortSuffix}`;

  const activeValueCls =
    activeChart === 'ovr'
      ? 'text-amber-700 dark:text-amber-400'
      : activeChart === 'mv'
      ? 'text-[#059669] dark:text-emerald-400'
      : 'text-sky-700 dark:text-sky-400';

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
      {/* Header + 3-Tab Switcher */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B]">
          {(
            [
              ['ovr', pp.chartTabOvr],
              ['mv', pp.chartTabMv],
              ['wage', pp.chartTabWage],
            ] as const
          ).map(([key, label], idx) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveChart(key)}
              className={`px-3 py-1.5 text-[11px] font-mono font-bold transition-colors cursor-pointer ${FOCUS_RING} ${
                idx > 0 ? 'border-l border-[#CBD5E1] dark:border-zinc-700' : ''
              } ${
                activeChart === key
                  ? 'bg-[#0F172A] text-white dark:bg-[#059669] dark:text-white'
                  : 'text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-right">
          <span className="hidden sm:inline text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
            {activeHeadline}
          </span>
          <span className={`text-sm font-mono font-black tabular-nums ${activeValueCls}`}>
            {activeValueText}
          </span>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="p-4">
        <div className="h-60 w-full">
          {activeChart === 'ovr' && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="ovrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b828" />
                <XAxis dataKey="season" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  width={36}
                  domain={[
                    (min: number) => Math.max(40, min - 3),
                    (max: number) => Math.min(99, max + 3),
                  ]}
                />
                <Tooltip
                  formatter={(value) => [`OVR ${value}`, 'Overall']}
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: 0,
                    borderColor: '#334155',
                    backgroundColor: '#0F172A',
                    color: '#F8FAFC',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="ovr"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  fill="url(#ovrGrad)"
                  dot={{ r: 4, fill: '#d97706', stroke: '#ffffff', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#d97706', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}

          {activeChart === 'mv' && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="mvGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b828" />
                <XAxis dataKey="season" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  width={64}
                  tickFormatter={(v) =>
                    formatMoney(Number(v) / (convertFromEur(1, currency) || 1), currency)
                  }
                />
                <Tooltip
                  formatter={(value) => [
                    formatMoney(
                      Number(value ?? 0) / (convertFromEur(1, currency) || 1),
                      currency
                    ),
                    pp.marketValue,
                  ]}
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: 0,
                    borderColor: '#334155',
                    backgroundColor: '#0F172A',
                    color: '#F8FAFC',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="mvDisplay"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#mvGrad)"
                  dot={{ r: 4, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}

          {activeChart === 'wage' && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b828" />
                <XAxis dataKey="season" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  width={64}
                  tickFormatter={(v) =>
                    formatMoney(Number(v) / (convertFromEur(1, currency) || 1), currency)
                  }
                />
                <Tooltip
                  formatter={(value) => [
                    formatMoney(
                      Number(value ?? 0) / (convertFromEur(1, currency) || 1),
                      currency
                    ),
                    pp.wagePerWk,
                  ]}
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: 0,
                    borderColor: '#334155',
                    backgroundColor: '#0F172A',
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="wageDisplay" fill="#0284c7" radius={[0, 0, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  );
}
