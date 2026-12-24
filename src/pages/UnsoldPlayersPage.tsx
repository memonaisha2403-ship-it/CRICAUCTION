import { useMemo, useState } from 'react';
import { RotateCcw, Gavel, FileSpreadsheet, Download, Search } from 'lucide-react';
import { formatMoney, rupeesToPaise } from '../lib/money';
import { reauctionPlayersAtomic } from '../lib/auctionEngine';
import { buildReportData, exportReportToCsv, exportReportToExcel } from '../lib/reports';
import { PlayerImage } from '../components/PlayerImage';
import { useToast } from '../components/Toast';
import type { Player, Tournament } from '../types/auction';

interface UnsoldPlayersPageProps {
  tournament: Tournament | null;
  players: Player[];
  onOpenLiveAuction?: () => void;
}

export function UnsoldPlayersPage({
  tournament,
  players,
  onOpenLiveAuction,
}: UnsoldPlayersPageProps) {
  const { notify } = useToast();
  const sym = tournament?.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [revisedBaseRupees, setRevisedBaseRupees] = useState('');
  const [incrementRound, setIncrementRound] = useState(true);
  const [busy, setBusy] = useState(false);

  const unsoldPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players
      .filter((p) => p.auctionStatus === 'Unsold')
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.playerCode.toLowerCase().includes(q));
  }, [players, search]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select a tournament first to manage unsold players.
      </div>
    );
  }

  const toggleAll = () => {
    if (selectedIds.length === unsoldPlayers.length && unsoldPlayers.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(unsoldPlayers.map((p) => p.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleRequeue = async () => {
    if (selectedIds.length === 0) {
      notify('Select one or more unsold players to re-queue.', 'error');
      return;
    }
    setBusy(true);
    try {
      const revisedPaise =
        revisedBaseRupees.trim() !== '' ? Math.max(0, rupeesToPaise(revisedBaseRupees)) : undefined;
      const res = await reauctionPlayersAtomic({
        tournamentId: tournament.id,
        playerIds: selectedIds,
        revisedBasePricePaise: revisedPaise,
        incrementRound,
      });
      if (res.ok) {
        notify(`Re-queued ${res.count} player(s) for auction.`, 'success');
        setSelectedIds([]);
        setRevisedBaseRupees('');
      } else {
        notify(res.error || 'Could not re-queue players.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExport = (fmt: 'xlsx' | 'csv') => {
    const report = buildReportData('unsold_players', tournament, players, [], [], []);
    if (fmt === 'xlsx') exportReportToExcel(report);
    else exportReportToCsv(report);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Unsold Players</h1>
          <p className="text-sm text-slate-400 mt-1">
            {unsoldPlayers.length} unsold player(s) in {tournament.name}. Re-queue players with optional revised base prices for the next round.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#132038] hover:bg-[#1C2F50] border border-slate-700 text-slate-100 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          {onOpenLiveAuction && (
            <button
              type="button"
              onClick={onOpenLiveAuction}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Gavel className="w-3.5 h-3.5" />
              <span>Live Room</span>
            </button>
          )}
        </div>
      </div>

      {/* Re-auction Controls */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search unsold player name or ID…"
            className="w-full pl-9 pr-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="number"
            min={0}
            value={revisedBaseRupees}
            onChange={(e) => setRevisedBaseRupees(e.target.value)}
            placeholder={`Revised base (${tournament.currency})`}
            className="w-44 px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-xs text-white font-mono"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={incrementRound}
              onChange={(e) => setIncrementRound(e.target.checked)}
              className="accent-[#2563EB]"
            />
            <span>Advance round</span>
          </label>
          <button
            type="button"
            disabled={busy || selectedIds.length === 0}
            onClick={handleRequeue}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Re-Auction Selected ({selectedIds.length})</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={unsoldPlayers.length > 0 && selectedIds.length === unsoldPlayers.length}
                    onChange={toggleAll}
                    className="accent-[#2563EB]"
                    aria-label="Select all unsold players"
                  />
                </th>
                <th className="py-3 px-4 font-medium">Player</th>
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Role / Category</th>
                <th className="py-3 px-4 font-medium text-right">Current Base</th>
                <th className="py-3 px-4 font-medium text-right">Original Base</th>
                <th className="py-3 px-4 font-medium text-center">Attempts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {unsoldPlayers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                    No unsold players at the moment.
                  </td>
                </tr>
              ) : (
                unsoldPlayers.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <tr key={p.id} className={checked ? 'bg-[#2563EB]/10' : 'hover:bg-slate-800/30'}>
                      <td className="py-2.5 px-4">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOne(p.id)}
                          className="accent-[#2563EB]"
                          aria-label={`Select ${p.name}`}
                        />
                      </td>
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
                      <td className="py-2.5 px-4 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                        {formatMoney(p.basePricePaise, sym)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                        {formatMoney(p.originalBasePricePaise, sym)}
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono text-xs text-[#EAB308]">
                        {p.attemptCount || 1}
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
