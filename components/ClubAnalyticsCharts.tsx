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
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import { convertFromEur, formatMoney } from '@/lib/utils/currency';

export function ClubAnalyticsCharts() {
  const { language, weeklySnapshots, season, currency, clubs, leagues, userClubId } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      weeklySnapshots: s.weeklySnapshots,
      season: s.season,
      currency: s.currency,
      clubs: s.clubs,
      leagues: s.leagues,
      userClubId: s.userClubId,
    }))
  );
  const t = getT(language);
  const cl = t.club;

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

  const mdPrefix = t.nav.matchdayShortPrefix;
  const seasonData = weeklySnapshots
    .filter((s) => s.season === season)
    .map((s) => ({
      md: `${mdPrefix}${s.matchday}`,
      budgetDisplay: Math.round(convertFromEur(s.budgetEur, currency)),
      budgetEur: s.budgetEur,
      rank: s.rank,
    }));

  if (seasonData.length < 2) {
    return (
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-5 text-center text-xs text-[#475569] dark:text-zinc-400">
        {cl.chartsEmpty}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Cashflow / Balance Growth Chart */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-2">
        <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
          {cl.chartBalanceTitle} ({season})
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={seasonData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
              <XAxis dataKey="md" tick={{ fontSize: 10, fill: '#475569' }} stroke="#94a3b8" />
              <YAxis
                tick={{ fontSize: 10, fill: '#475569' }}
                stroke="#94a3b8"
                width={58}
                tickFormatter={(v) => {
                  const num = Number(v);
                  const abs = Math.abs(num);
                  if (currency === 'IDR') {
                    if (abs >= 1_000_000_000_000) return `${(num / 1_000_000_000_000).toFixed(1)}T`;
                    if (abs >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}M`;
                    if (abs >= 1_000_000) return `${(num / 1_000_000).toFixed(0)}Jt`;
                    if (abs >= 1_000) return `${(num / 1_000).toFixed(0)}Rb`;
                    return String(num);
                  }
                  if (abs >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
                  if (abs >= 1_000_000) return `${(num / 1_000_000).toFixed(0)}M`;
                  if (abs >= 1_000) return `${(num / 1_000).toFixed(0)}K`;
                  return String(num);
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F172A',
                  border: '1px solid #334155',
                  fontSize: '11px',
                  color: '#fff',
                }}
                formatter={(_val, _name, item) => [
                  formatMoney((item?.payload?.budgetEur as number) ?? 0, currency),
                  cl.chartCashLabel,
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
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-2">
        <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
          {cl.chartRankTitle} ({season})
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={seasonData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
              <XAxis dataKey="md" tick={{ fontSize: 10, fill: '#475569' }} stroke="#94a3b8" />
              <YAxis
                reversed
                domain={[1, maxRank]}
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#475569' }}
                stroke="#94a3b8"
                width={32}
                tickFormatter={(v) => `#${v}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F172A',
                  border: '1px solid #334155',
                  fontSize: '11px',
                  color: '#fff',
                }}
                formatter={(val) => [`#${val}`, cl.chartRankLabel]}
              />
              <Line
                type="monotone"
                dataKey="rank"
                stroke="#0284c7"
                strokeWidth={2}
                dot={{ r: 3, fill: '#0284c7' }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
