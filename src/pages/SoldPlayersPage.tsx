import { useMemo, useState } from 'react';
import { Search, FileSpreadsheet, Download } from 'lucide-react';
import { formatMoney } from '../lib/money';
import { buildReportData, exportReportToCsv, exportReportToExcel } from '../lib/reports';
import { PlayerImage } from '../components/PlayerImage';
import type { Player, Sale, Team, Tournament } from '../types/auction';

interface SoldPlayersPageProps {
  tournament: Tournament | null;
  players: Player[];
  teams: Team[];
  sales: Sale[];
}

export function SoldPlayersPage({ tournament, players, teams, sales }: SoldPlayersPageProps) {
  const sym = tournament?.currencySymbol || '₹';
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const soldPlayers = useMemo(() => players.filter((p) => p.auctionStatus === 'Sold'), [players]);

  const saleByPlayer = useMemo(() => {
    const map = new Map<string, Sale>();
    for (const s of sales) {
      if (s.status === 'active' && !map.has(s.playerId)) {
        map.set(s.playerId, s);
      }
    }
    return map;
  }, [sales]);

  const categories = useMemo(() => {
    const s = new Set<string>();
    soldPlayers.forEach((p) => s.add(p.category));
    return ['All', ...Array.from(s)];
  }, [soldPlayers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return soldPlayers
      .filter((p) => {
        if (q && !p.name.toLowerCase().includes(q) && !p.playerCode.toLowerCase().includes(q)) return false;
        if (teamFilter !== 'All' && p.soldToTeamId !== teamFilter) return false;
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        return true;
      })
      .sort((a, b) => (b.soldPricePaise || 0) - (a.soldPricePaise || 0));
  }, [soldPlayers, search, teamFilter, categoryFilter]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select a tournament first to view sold players.
      </div>
    );
  }

  const totalSpendPaise = soldPlayers.reduce((sum, p) => sum + (p.soldPricePaise || 0), 0);
  const highestPaise = soldPlayers.reduce((max, p) => Math.max(max, p.soldPricePaise || 0), 0);
  const avgPaise = soldPlayers.length > 0 ? Math.trunc(totalSpendPaise / soldPlayers.length) : 0;

  const handleExport = (fmt: 'xlsx' | 'csv') => {
    const report = buildReportData('sold_players', tournament, players, teams, [], sales);
    if (fmt === 'xlsx') exportReportToExcel(report);
    else exportReportToCsv(report);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Sold Players</h1>
          <p className="text-sm text-slate-400 mt-1">
            Official acquired player roster for {tournament.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Sold', value: String(soldPlayers.length), cls: 'text-[#22C55E]' },
          { label: 'Total Value', value: formatMoney(totalSpendPaise, sym), cls: 'text-white' },
          { label: 'Highest Sale', value: formatMoney(highestPaise, sym), cls: 'text-[#EAB308]' },
          { label: 'Average Price', value: formatMoney(avgPaise, sym), cls: 'text-[#60A5FA]' },
        ].map((k) => (
          <div key={k.label} className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">{k.label}</div>
            <div className={`font-mono text-xl font-bold tabular-nums ${k.cls}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sold player name or ID…"
            className="w-full pl-9 pr-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-sm text-white"
          />
        </div>
        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="px-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-xs text-white"
        >
          <option value="All">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-xs text-white"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Player</th>
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Role / Category</th>
                <th className="py-3 px-4 font-medium">Winning Team</th>
                <th className="py-3 px-4 font-medium text-right">Base</th>
                <th className="py-3 px-4 font-medium text-right">Sold Price</th>
                <th className="py-3 px-4 font-medium text-right">Premium</th>
                <th className="py-3 px-4 font-medium">Round / Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 text-xs">
                    No sold players match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const sale = saleByPlayer.get(p.id);
                  const soldPaise = p.soldPricePaise || 0;
                  const diff = soldPaise - p.basePricePaise;
                  return (
                    <tr key={p.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 flex items-center gap-3">
                        <PlayerImage src={p.photoUrl} alt={p.name} className="w-9 h-9 rounded-md shrink-0" />
                        <div>
                          <div className="font-semibold text-white whitespace-nowrap">{p.name}</div>
                          <div className="text-[11px] text-slate-400">#{p.jerseyNumber} · {p.country}</div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-300 whitespace-nowrap">{p.playerCode}</td>
                      <td className="py-2.5 px-4 text-xs">
                        <div className="text-slate-200">{p.role}</div>
                        <div className="text-slate-400">{p.category}</div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-white whitespace-nowrap">
                        {p.soldToTeamName || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                        {formatMoney(p.basePricePaise, sym)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#22C55E] tabular-nums whitespace-nowrap">
                        {formatMoney(soldPaise, sym)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-[#60A5FA] tabular-nums whitespace-nowrap">
                        {diff >= 0 ? '+' : ''}{formatMoney(diff, sym)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                        {sale
                          ? `R${sale.round} · ${sale.createdAt?.toDate ? sale.createdAt.toDate().toLocaleTimeString() : '—'}`
                          : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
