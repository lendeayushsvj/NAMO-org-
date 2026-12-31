import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Crown, Table2, Trophy } from 'lucide-react';
import { db } from '../lib/firebase';
import type { LeaderboardEntry, LeaderboardPeriod, PointTableDoc } from '../types';

interface LeaderboardPageProps {
  entries: LeaderboardEntry[];
  activeGame?: string;
  onOpenPremium: () => void;
}

export const LeaderboardPage: React.FC<LeaderboardPageProps> = ({
  entries,
  activeGame = 'All',
  onOpenPremium,
}) => {
  const [period, setPeriod] = useState<LeaderboardPeriod>('overall');
  const [viewMode, setViewMode] = useState<'standings' | 'sheets'>('standings');
  const [pointTables, setPointTables] = useState<PointTableDoc[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'pointTables'), where('published', '==', true), limit(25));
    return onSnapshot(
      q,
      (snap) => {
        setPointTables(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PointTableDoc, 'id'>) }))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
      },
      (err) => console.warn('Published point tables warning:', err.message)
    );
  }, []);

  const rows = entries
    .filter((e) => e.period === period)
    .filter((e) => activeGame === 'All' || !e.game || e.game.toLowerCase() === activeGame.toLowerCase())
    .sort((a, b) => b.officialTotal - a.officialTotal || b.kills - a.kills);

  const visibleTables = pointTables
    .filter((t) => activeGame === 'All' || t.game.toLowerCase() === activeGame.toLowerCase())
    .filter((t) => period === 'monthly' || t.standingScope === period || period === 'overall');

  const chartData = rows.slice(0, 8).map((r) => ({
    team: r.teamName.length > 10 ? `${r.teamName.slice(0, 10)}…` : r.teamName,
    official: r.officialTotal,
    bonus: r.premiumBonus,
  }));

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Leaderboard</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Official competitive scores are tracked separately from NAMO Premium bonus points (+3 per eligible match).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#100f17] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('standings')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === 'standings' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" /> Standings
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sheets')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === 'sheets' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" /> Point Tables ({visibleTables.length})
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#100f17] p-1 border border-white/10">
            {(['daily', 'weekly', 'monthly', 'overall'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPeriod(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  period === tab ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Premium Callout */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-purple-500/30 bg-purple-950/20 p-5">
        <div className="flex items-start gap-3">
          <Crown className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-white">NAMO Premium — ₹199 / month</div>
            <p className="text-xs text-zinc-300 mt-0.5">
              Earn +3 separate leaderboard bonus points per eligible match plus 1 free scrim slot next month. Official standings remain fair and untouched.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenPremium}
          className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          BUY NAMO PREMIUM
        </button>
      </div>

      {viewMode === 'sheets' ? (
        visibleTables.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-12 text-center">
            <Table2 className="w-8 h-8 text-zinc-600 mx-auto" />
            <h3 className="mt-3 text-base font-semibold text-white">No published score sheets yet</h3>
            <p className="mt-1 text-sm text-zinc-400">
              Published tournament and scrim point tables appear here in real time.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {visibleTables.map((tbl) => (
              <div key={tbl.id} className="rounded-xl border border-white/10 bg-[#100f17] overflow-hidden">
                <div className="border-b border-white/10 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white">{tbl.title}</h3>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      {tbl.game} · <span className="capitalize">{tbl.standingScope}</span> · Rule: {tbl.scoringRuleName}
                    </div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-zinc-400">
                        <th className="px-4 py-3 font-medium">#</th>
                        <th className="px-4 py-3 font-medium">Team</th>
                        {tbl.columns.map((c) => (
                          <th key={c.id} className="px-4 py-3 text-right font-medium">{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {tbl.rows.map((row, idx) => (
                        <tr key={row.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-mono text-zinc-400">#{idx + 1}</td>
                          <td className="px-4 py-3 font-medium text-white">
                            <div className="flex items-center gap-2">
                              {row.teamLogoUrl && (
                                <img src={row.teamLogoUrl} alt={row.teamName} className="h-5 w-5 rounded object-cover" />
                              )}
                              <span>{row.teamName}</span>
                            </div>
                          </td>
                          {tbl.columns.map((c) => (
                            <td
                              key={c.id}
                              className={`px-4 py-3 text-right font-mono tabular-nums ${
                                c.type === 'total' ? 'font-bold text-purple-300' : 'text-zinc-200'
                              }`}
                            >
                              {row.values[c.id] ?? 0}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#100f17] p-12 text-center">
          <Trophy className="w-8 h-8 text-zinc-600 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-white capitalize">
            No {period} rankings published yet
          </h3>
          <p className="mt-1 text-sm text-zinc-400">
            Scores update live as soon as the Founder Admin records match results.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#100f17]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-left text-xs text-zinc-400">
                  <th className="px-4 py-3 font-medium">Rank</th>
                  <th className="px-4 py-3 font-medium">Team</th>
                  <th className="px-4 py-3 text-right font-medium">Matches</th>
                  <th className="px-4 py-3 text-right font-medium">Wins</th>
                  <th className="px-4 py-3 text-right font-medium">Kills</th>
                  <th className="px-4 py-3 text-right font-medium">Kill Pts</th>
                  <th className="px-4 py-3 text-right font-medium">Place Pts</th>
                  <th className="px-4 py-3 text-right font-medium text-white">Official Total</th>
                  <th className="px-4 py-3 text-right font-medium text-purple-300">Premium Bonus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono tabular-nums font-semibold text-zinc-200">
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3 font-medium text-white">{row.teamName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">{row.matchesPlayed}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">{row.wins}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">{row.kills}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">{row.killPoints}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">{row.placementPoints}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-white">{row.officialTotal}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-purple-300">+{row.premiumBonus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {chartData.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#100f17] p-6">
              <h2 className="text-base font-semibold text-white mb-4">
                Official vs. Premium Bonus Comparison
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="team" stroke="#a1a1aa" fontSize={12} />
                    <YAxis stroke="#a1a1aa" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111019',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '8px',
                        color: '#fff',
                      }}
                    />
                    <Bar dataKey="official" name="Official Points" fill="#ffffff" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="bonus" name="Premium Bonus" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
