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
import type { CurrencyCode } from '@/lib/types/game';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';

export interface PlayerChartPoint {
  season: string;
  ovr: number;
  mvDisplay: number;
  wageDisplay: number;
}

export function PlayerProfileCharts({
  chartData,
  overall,
  marketValueEur,
  wageEur,
  currency,
}: {
  chartData: PlayerChartPoint[];
  overall: number;
  marketValueEur: number;
  wageEur: number;
  currency: CurrencyCode;
}) {
  return (
    <>
      {/* OVR History Chart */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
              Riwayat Perkembangan OVR
            </h2>
            <p className="text-[11px] text-zinc-400">
              Tren Overall Rating pemain dari musim ke musim
            </p>
          </div>
          <span className="text-sm font-mono font-black text-amber-600 dark:text-amber-400">
            OVR {overall}
          </span>
        </div>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ovrGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d97706" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
              <XAxis dataKey="season" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 10 }}
                width={36}
                domain={[(min: number) => Math.max(40, min - 3), (max: number) => Math.min(99, max + 3)]}
              />
              <Tooltip
                formatter={(value) => [`OVR ${value}`, 'Overall']}
                contentStyle={{
                  fontSize: '12px',
                  borderRadius: 0,
                  borderColor: '#3f3f46',
                  backgroundColor: '#111418',
                  color: '#f4f4f5',
                }}
              />
              <Area
                type="monotone"
                dataKey="ovr"
                stroke="#d97706"
                strokeWidth={2.5}
                fill="url(#ovrGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Market Value History Chart */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
              Riwayat Market Value
            </h2>
            <p className="text-[11px] text-zinc-400">
              Perkembangan nilai pasar pemain dari musim ke musim ({currency})
            </p>
          </div>
          <span className="text-sm font-mono font-black text-emerald-600">
            {formatMoney(marketValueEur, currency)}
          </span>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="mvGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
              <XAxis dataKey="season" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 10 }}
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
                  'Market Value',
                ]}
                contentStyle={{
                  fontSize: '12px',
                  borderRadius: 0,
                  borderColor: '#3f3f46',
                  backgroundColor: '#111418',
                  color: '#f4f4f5',
                }}
              />
              <Area
                type="monotone"
                dataKey="mvDisplay"
                stroke="#059669"
                strokeWidth={2.5}
                fill="url(#mvGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Weekly Wage History Chart */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
              Riwayat Gaji Mingguan
            </h2>
            <p className="text-[11px] text-zinc-400">
              Tren gaji kontrak per minggu ({currency})
            </p>
          </div>
          <span className="text-sm font-mono font-black text-sky-600">
            {formatMoney(wageEur, currency)}/mgg
          </span>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
              <XAxis dataKey="season" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 10 }}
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
                  'Gaji/Minggu',
                ]}
                contentStyle={{
                  fontSize: '12px',
                  borderRadius: 0,
                  borderColor: '#3f3f46',
                  backgroundColor: '#111418',
                  color: '#f4f4f5',
                }}
              />
              <Bar dataKey="wageDisplay" fill="#0284c7" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </>
  );
}
