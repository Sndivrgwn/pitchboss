'use client';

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

export interface ClubMvTrendPoint {
  season: string;
  mvDisplay: number;
}

export interface ClubZoneFinancePoint {
  zone: string;
  wageDisplay: number;
}

export interface ClubOvrChartPoint {
  season: string;
  xiOvr: number;
  squadOvr: number;
}

export function ClubMvAndWageCharts({
  mvTrendData,
  zoneFinanceData,
  currency,
  language = 'id',
}: {
  mvTrendData: ClubMvTrendPoint[];
  zoneFinanceData: ClubZoneFinancePoint[];
  currency: CurrencyCode;
  language?: LanguageCode;
}) {
  const cp = getT(language).clubProfile;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
          {cp.chartMvTitle.replace('{currency}', currency)}
        </h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={mvTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="clubMvGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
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
                  cp.totalMv,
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
                fill="url(#clubMvGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
          {cp.chartWageTitle.replace('{currency}', currency)}
        </h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={zoneFinanceData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
              <XAxis dataKey="zone" tick={{ fontSize: 11, fill: '#64748b' }} />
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
                  cp.wagePerWk,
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
        </div>
      </section>
    </div>
  );
}

export function ClubOvrTrendChart({
  ovrChartData,
  language = 'id',
}: {
  ovrChartData: ClubOvrChartPoint[];
  clubName?: string;
  language?: LanguageCode;
}) {
  const cp = getT(language).clubProfile;

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
      <h2 className="text-xs font-mono font-bold uppercase text-[#475569] dark:text-zinc-400">
        {cp.chartOvrTitle}
      </h2>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={ovrChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="clubXiOvrGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="clubSqOvrGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0284c7" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
            <XAxis dataKey="season" tick={{ fontSize: 11, fill: '#64748b' }} />
            <YAxis
              domain={['dataMin - 4', 'dataMax + 3']}
              tick={{ fontSize: 10, fill: '#64748b' }}
              width={36}
            />
            <Tooltip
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
              dataKey="xiOvr"
              name={cp.chartXiOvr}
              stroke="#059669"
              strokeWidth={2.5}
              fill="url(#clubXiOvrGrad)"
            />
            <Area
              type="monotone"
              dataKey="squadOvr"
              name={cp.chartSquadOvr}
              stroke="#0284c7"
              strokeWidth={2}
              fill="url(#clubSqOvrGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
