import { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { Gavel, Plus, Sparkles, Monitor, Radio } from 'lucide-react';
import { formatMoney, formatMoneyCompact } from '../lib/money';
import { seedDemoTournament } from '../lib/demoSeed';
import { useToast } from '../components/Toast';
import type { AdminSection } from '../components/AdminLayout';
import type { Player, Sale, Team, Tournament } from '../types/auction';

interface AdminDashboardProps {
  tournaments: Tournament[];
  tournament: Tournament | null;
  teams: Team[];
  players: Player[];
  sales: Sale[];
  onNavigate: (section: AdminSection) => void;
  onSelectTournament: (id: string) => void;
}

export function AdminDashboard({
  tournaments,
  tournament,
  teams,
  players,
  sales,
  onNavigate,
  onSelectTournament,
}: AdminDashboardProps) {
  const { notify } = useToast();
  const [seeding, setSeeding] = useState(false);

  const sym = tournament?.currencySymbol || '₹';
  const soldCount = players.filter((p) => p.auctionStatus === 'Sold').length;
  const unsoldCount = players.filter((p) => p.auctionStatus === 'Unsold').length;
  const remainingCount = players.filter(
    (p) => !['Sold', 'Unsold', 'Withdrawn'].includes(p.auctionStatus)
  ).length;
  const totalAuctionPaise = teams.reduce((sum, t) => sum + (t.spentPaise || 0) + (t.retentionCostPaise || 0), 0);
  const totalPursePaise = teams.reduce(
    (sum, t) => sum + (t.startingPursePaise || 0) + (t.adjustmentsPaise || 0),
    0
  );
  const remainingPursePaise = teams.reduce((sum, t) => sum + (t.remainingPursePaise || 0), 0);
  const totalBasePoolPaise = players.reduce((sum, p) => sum + (p.basePricePaise || 0), 0);
  const soldPlayers = players.filter((p) => p.auctionStatus === 'Sold');
  const avgSalePaise = soldPlayers.length > 0 ? Math.trunc(totalAuctionPaise / soldPlayers.length) : 0;
  const highestSalePaise = soldPlayers.reduce((m, p) => Math.max(m, p.soldPricePaise || 0), 0);
  const processedCount = soldCount + unsoldCount;
  const progressPct = players.length > 0 ? Math.round((processedCount / players.length) * 100) : 0;

  const chartData = teams.map((t) => ({
    name: t.shortName,
    spent: Math.round((t.spentPaise || 0) / 100),
    remaining: Math.round((t.remainingPursePaise || 0) / 100),
  }));

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      const res = await seedDemoTournament();
      onSelectTournament(res.tournamentId);
      notify(
        res.alreadySeeded
          ? 'Sample tournament Premier Cricket League 2027 is already loaded.'
          : 'Created Premier Cricket League 2027 (Demo Mode) with 4 teams and 20 players.',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not initialize demo tournament.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  if (tournaments.length === 0) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-white mb-2">
            Welcome to CrestBid
          </h1>
          <p className="text-slate-300 text-sm max-w-2xl">
            Create your first tournament to configure rules, register teams and players, and launch
            a synchronized live cricket auction.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 max-w-3xl">
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-white mb-2">
                Create a real tournament
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed mb-6">
                Start fresh with your own league branding, starting purse, squad rules, custom team
                logos, and player roster imported via CSV or Excel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Tournament</span>
            </button>
          </div>

          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-white mb-2">
                Premier Cricket League 2027 (Demo)
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed mb-6">
                Load a clearly labeled sample tournament with 4 teams (₹10,00,000 purse each) and 20
                players. Uses the exact same database and live bidding engine.
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDemo}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-[#EAB308]" />
              <span>{seeding ? 'Initializing…' : 'Load Demo Tournament'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400 mb-1">
            {tournament?.season} · {tournament?.venue || 'Venue pending'} · {tournament?.status}
            {tournament?.isDemo ? ' · Demo Mode' : ''}
          </p>
          <h1 className="font-display text-3xl font-bold text-white">
            {tournament?.name || 'Auction Overview'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {tournament && (
            <>
              <a
                href={`/auction/${tournament.id}/display`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#132038] hover:bg-[#1B2C4B] border border-slate-700/70 text-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>LED Display</span>
              </a>
              <a
                href={`/auction/${tournament.id}/obs`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#132038] hover:bg-[#1B2C4B] border border-slate-700/70 text-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>OBS Overlay</span>
              </a>
            </>
          )}
          <button
            type="button"
            onClick={() => onNavigate('live-auction')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>Open Control Room</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Purse Pool', value: formatMoneyCompact(totalPursePaise, sym), sub: `${teams.length} team(s)` },
          { label: 'Total Player Spend', value: formatMoneyCompact(totalAuctionPaise, sym), sub: `${soldCount} sold`, tone: 'text-[#22C55E]' },
          { label: 'Remaining Purse', value: formatMoneyCompact(remainingPursePaise, sym), sub: 'Available balance', tone: 'text-[#60A5FA]' },
          { label: 'Player Base Pool', value: formatMoneyCompact(totalBasePoolPaise, sym), sub: `${players.length} registered` },
          { label: 'Average Sale Price', value: formatMoneyCompact(avgSalePaise, sym), sub: 'Per sold player', tone: 'text-[#EAB308]' },
          { label: 'Highest Sale', value: formatMoneyCompact(highestSalePaise, sym), sub: 'Top bid won', tone: 'text-white' },
          { label: 'Players Unsold', value: String(unsoldCount), sub: `${remainingCount} remaining`, tone: 'text-[#EF4444]' },
          { label: 'Auction Progress', value: `${progressPct}%`, sub: `${processedCount}/${players.length} decided`, tone: 'text-[#EAB308]' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-[#111D35] border border-slate-800/90 rounded-xl p-5"
          >
            <div className="text-xs text-slate-400 mb-2">{stat.label}</div>
            <div className={`font-display text-2xl sm:text-3xl font-bold tabular-nums ${stat.tone || 'text-white'}`}>
              {stat.value}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">{stat.sub}</div>
          </div>
        ))}
      </div>

      {/* Progress Bar */}
      <div className="bg-[#111D35] border border-slate-800/90 rounded-xl p-5">
        <div className="flex items-center justify-between text-xs text-slate-300 mb-2.5">
          <span>
            Auction completion: {processedCount} of {players.length} players decided
          </span>
          <span className="font-mono tabular-nums">
            Purse utilized: {formatMoney(totalAuctionPaise, sym)} / {formatMoney(totalPursePaise, sym)}
          </span>
        </div>
        <div className="h-2.5 w-full bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#2563EB] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Chart + Recent Sales */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111D35] border border-slate-800/90 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-lg font-semibold text-white">
              Team Purse Distribution
            </h2>
            <span className="text-xs text-slate-400">Spent vs Remaining ({tournament?.currency || 'INR'})</span>
          </div>
          {teams.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-sm text-slate-400 gap-3">
              <p>No teams added to this tournament yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('teams')}
                className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Add Teams
              </button>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2F4D" vertical={false} />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} tickLine={false} />
                  <YAxis
                    stroke="#94A3B8"
                    fontSize={12}
                    tickLine={false}
                    tickFormatter={(v) => `${sym}${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C1527',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                    }}
                    formatter={(val) => [`${sym}${new Intl.NumberFormat('en-IN').format(Number(val))}`, '']}
                  />
                  <Bar dataKey="spent" stackId="a" fill="#2563EB" name="Spent" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="remaining" stackId="a" fill="#1E3A5F" name="Remaining" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#111D35] border border-slate-800/90 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">Recent Sales</h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#60A5FA] hover:text-white cursor-pointer"
            >
              View reports
            </button>
          </div>
          {sales.filter((s) => s.status === 'active').length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-400">
              No players have been sold yet. Open the Live Auction room to begin.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {sales
                .filter((s) => s.status === 'active')
                .slice(0, 6)
                .map((s) => (
                  <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{s.playerName}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {s.teamName} · {s.playerRole || 'Player'}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-semibold text-[#22C55E] tabular-nums shrink-0">
                      {formatMoney(s.salePricePaise, sym)}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
