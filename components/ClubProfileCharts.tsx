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
}: {
  mvTrendData: ClubMvTrendPoint[];
  zoneFinanceData: ClubZoneFinancePoint[];
  currency: CurrencyCode;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div>
          <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
            Tren Total Market Value Skuad
          </h2>
          <p className="text-[11px] text-zinc-400">Valuasi skuad 5 musim terakhir ({currency})</p>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={mvTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="clubMvGrad" x1="0" y1="0" x2="0" y2="1">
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
                  'Total MV',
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
                fill="url(#clubMvGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <div>
          <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
            Alokasi Gaji Mingguan per Lini
          </h2>
          <p className="text-[11px] text-zinc-400">
            Pengeluaran gaji mingguan GK / DEF / MID / ATK ({currency})
          </p>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={zoneFinanceData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
              <XAxis dataKey="zone" tick={{ fontSize: 11 }} />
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
    </div>
  );
}

export function ClubOvrTrendChart({
  ovrChartData,
  clubName,
}: {
  ovrChartData: ClubOvrChartPoint[];
  clubName: string;
}) {
  return (
    <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
      <div>
        <h2 className="text-xs font-mono font-bold uppercase text-zinc-500">
          Grafik Perkembangan OVR Tim
        </h2>
        <p className="text-[11px] text-zinc-400">
          Tren rata-rata OVR Starting XI &amp; Skuad {clubName} lintas musim
        </p>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={ovrChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="clubXiOvrGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="clubSqOvrGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a25" />
            <XAxis dataKey="season" tick={{ fontSize: 11 }} />
            <YAxis domain={['dataMin - 4', 'dataMax + 3']} tick={{ fontSize: 10 }} width={36} />
            <Tooltip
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
              dataKey="xiOvr"
              name="OVR Starting XI"
              stroke="#10b981"
              strokeWidth={2.5}
              fill="url(#clubXiOvrGrad)"
            />
            <Area
              type="monotone"
              dataKey="squadOvr"
              name="OVR Rata-rata Skuad"
              stroke="#6366f1"
              strokeWidth={2}
              fill="url(#clubSqOvrGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
