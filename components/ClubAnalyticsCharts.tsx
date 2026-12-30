'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';

export function ClubAnalyticsCharts() {
  const { weeklySnapshots, season, currency, clubs, leagues, userClubId } = useGameStore(
    useShallow((s) => ({
      weeklySnapshots: s.weeklySnapshots,
      season: s.season,
      currency: s.currency,
      clubs: s.clubs,
      leagues: s.leagues,
      userClubId: s.userClubId,
    }))
  );
  const userClub = clubs.find((c) => c.id === userClubId);
  const userLeague = leagues.find((l) => l.id === userClub?.leagueId);
  const maxRank = (() => {
    if (!userClub || !userLeague) return 18;
    if (userLeague.format === 'REGIONAL_GROUPS_PLAYOFF' && userClub.groupId) {
      const grp = userLeague.groups?.find((g) => g.id === userClub.groupId);
      if (grp && grp.clubIds.length > 0) return grp.clubIds.length;
    }
    const count = clubs.filter((c) => c.leagueId === userLeague.id).length;
    return count > 0 ? count : 18;
  })();

  const seasonData = weeklySnapshots
    .filter((s) => s.season === season)
    .map((s) => ({
      md: `P${s.matchday}`,
      budgetDisplay: Math.round(convertFromEur(s.budgetEur, currency)),
      budgetEur: s.budgetEur,
      rank: s.rank,
    }));

  if (seasonData.length < 2) {
    return (
      <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-5 text-center text-xs text-zinc-400">
        Grafik pertumbuhan saldo dan tren posisi klasemen akan muncul setelah minimal 2 pekan dimainkan.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Cashflow / Balance Growth Chart */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
        <div className="text-xs font-mono font-bold uppercase text-zinc-500">
          Grafik Saldo Klub ({season})
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={seasonData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.2)" />
              <XAxis dataKey="md" tick={{ fontSize: 10 }} stroke="#71717a" />
              <YAxis
                tick={{ fontSize: 10 }}
                stroke="#71717a"
                width={58}
                tickFormatter={(v) => {
                  const abs = Math.abs(Number(v));
                  if (abs >= 1_000_000_000) return `${(Number(v) / 1_000_000_000).toFixed(1)}M`;
                  if (abs >= 1_000_000) return `${(Number(v) / 1_000_000).toFixed(0)}Jt`;
                  if (abs >= 1_000) return `${(Number(v) / 1_000).toFixed(0)}K`;
                  return String(v);
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111418',
                  border: '1px solid #27272a',
                  fontSize: '11px',
                  color: '#fff',
                }}
                formatter={(_val, _name, item) => [
                  formatMoney((item?.payload?.budgetEur as number) ?? 0, currency),
                  'Saldo Kas',
                ]}
              />
              <Area
                type="monotone"
                dataKey="budgetDisplay"
                stroke="#059669"
                strokeWidth={2}
                fill="#059669"
                fillOpacity={0.15}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* League Position Trend Chart */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
        <div className="text-xs font-mono font-bold uppercase text-zinc-500">
          Tren Posisi Klasemen ({season})
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={seasonData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.2)" />
              <XAxis dataKey="md" tick={{ fontSize: 10 }} stroke="#71717a" />
              <YAxis
                reversed
                domain={[1, maxRank]}
                allowDecimals={false}
                tick={{ fontSize: 10 }}
                stroke="#71717a"
                width={32}
                tickFormatter={(v) => `#${v}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111418',
                  border: '1px solid #27272a',
                  fontSize: '11px',
                  color: '#fff',
                }}
                formatter={(val) => [`Peringkat #${val}`, 'Klasemen']}
              />
              <Line
                type="monotone"
                dataKey="rank"
                stroke="#0284c7"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
