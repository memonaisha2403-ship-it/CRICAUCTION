import { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { formatMoney, rupeesToPaise } from '../lib/money';
import { reauctionPlayersAtomic } from '../lib/auctionEngine';
import { useToast } from '../components/Toast';
import type { AuctionEvent, Bid, Player, Team, Tournament } from '../types/auction';

interface AuctionHistoryPageProps {
  tournament: Tournament | null;
  players: Player[];
  teams: Team[];
  bids: Bid[];
  events: AuctionEvent[];
}

export function AuctionHistoryPage({
  tournament,
  players,
  teams,
  bids,
  events,
}: AuctionHistoryPageProps) {
  const { notify } = useToast();
  const sym = tournament?.currencySymbol || '₹';

  const [tab, setTab] = useState<'bids' | 'audit' | 'unsold'>('bids');
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Re-auction state
  const [selectedUnsold, setSelectedUnsold] = useState<string[]>([]);
  const [revisedBaseRupees, setRevisedBaseRupees] = useState('');
  const [busy, setBusy] = useState(false);

  const unsoldPlayers = useMemo(
    () => players.filter((p) => p.auctionStatus === 'Unsold'),
    [players]
  );

  const filteredBids = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bids.filter((b) => {
      if (q && !b.playerName.toLowerCase().includes(q) && !b.teamName.toLowerCase().includes(q)) {
        return false;
      }
      if (teamFilter !== 'All' && b.teamId !== teamFilter) return false;
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      return true;
    });
  }, [bids, search, teamFilter, statusFilter]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select a tournament first to inspect auction history.
      </div>
    );
  }

  const toggleUnsold = (id: string) => {
    setSelectedUnsold((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleReauction = async () => {
    if (selectedUnsold.length === 0) {
      notify('Select one or more unsold players first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const revisedPaise = revisedBaseRupees.trim()
        ? rupeesToPaise(revisedBaseRupees)
        : undefined;
      const res = await reauctionPlayersAtomic({
        tournamentId: tournament.id,
        playerIds: selectedUnsold,
        revisedBasePricePaise: revisedPaise,
        incrementRound: true,
      });
      if (res.ok) {
        notify(`Queued ${res.count} player(s) for re-auction in the next round.`, 'success');
        setSelectedUnsold([]);
        setRevisedBaseRupees('');
      } else {
        notify(res.error || 'Re-auction failed.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Auction History & Re-Auction
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Immutable audit trail of accepted bids, rejected attempts, auctioneer controls, and compensating undo events.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111D35] border border-slate-800 rounded-lg self-start">
          {[
            { id: 'bids' as const, label: `Bids (${bids.length})` },
            { id: 'audit' as const, label: `Audit Log (${events.length})` },
            { id: 'unsold' as const, label: `Unsold (${unsoldPlayers.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                tab === t.id ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'bids' && (
        <>
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by player or team…"
                className="w-full pl-9 pr-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
              />
            </div>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-xs text-slate-100"
            >
              <option value="All">All Teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-xs text-slate-100"
            >
              <option value="All">All Statuses</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
              <option value="reverted">Reverted</option>
            </select>
          </div>

          <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
                  <tr>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-4">Team</th>
                    <th className="py-3 px-4">Bidder</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredBids.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">No bid events found.</td>
                    </tr>
                  ) : (
                    filteredBids.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                          {b.createdAt?.toDate ? b.createdAt.toDate().toLocaleTimeString() : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-white font-medium">{b.playerName}</td>
                        <td className="py-2.5 px-4 text-slate-200">{b.teamName}</td>
                        <td className="py-2.5 px-4 text-slate-400 text-xs">{b.bidderName}</td>
                        <td className="py-2.5 px-4 font-mono text-right text-white tabular-nums">
                          {formatMoney(b.amountPaise, sym)}
                        </td>
                        <td className={`py-2.5 px-4 text-xs font-semibold ${
                          b.status === 'accepted'
                            ? 'text-[#22C55E]'
                            : b.status === 'rejected'
                              ? 'text-[#EF4444]'
                              : 'text-[#EAB308]'
                        }`}>
                          {b.status}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-400 max-w-xs truncate">
                          {b.reason || `Round ${b.round}`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'audit' && (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Summary</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {events.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">No audit events yet.</td>
                  </tr>
                ) : (
                  events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                        {ev.createdAt?.toDate ? ev.createdAt.toDate().toLocaleString() : '—'}
                      </td>
                      <td className={`py-2.5 px-4 text-xs font-semibold ${ev.isUndo ? 'text-[#EAB308]' : 'text-[#60A5FA]'}`}>
                        {ev.actionType}
                      </td>
                      <td className="py-2.5 px-4 text-slate-200">{ev.summary}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-400">{ev.actorRole}</td>
                      <td className="py-2.5 px-4 font-mono text-right text-slate-200 tabular-nums">
                        {ev.amountPaise ? formatMoney(ev.amountPaise, sym) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'unsold' && (
        <div className="space-y-4">
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex-1 max-w-xs">
              <label className="block text-xs text-slate-300 mb-1">
                Optional Revised Base Price ({tournament.currency})
              </label>
              <input
                type="number"
                min={0}
                value={revisedBaseRupees}
                onChange={(e) => setRevisedBaseRupees(e.target.value)}
                placeholder="Keep existing base price"
                className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
              />
            </div>
            <button
              type="button"
              disabled={busy || selectedUnsold.length === 0}
              onClick={handleReauction}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Re-Queue {selectedUnsold.length} Selected Player(s)</span>
            </button>
          </div>

          <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={unsoldPlayers.length > 0 && selectedUnsold.length === unsoldPlayers.length}
                        onChange={(e) =>
                          setSelectedUnsold(e.target.checked ? unsoldPlayers.map((p) => p.id) : [])
                        }
                        className="accent-[#2563EB]"
                      />
                    </th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Current Base</th>
                    <th className="py-3 px-4 text-right">Attempts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {unsoldPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        No unsold players right now.
                      </td>
                    </tr>
                  ) : (
                    unsoldPlayers.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={selectedUnsold.includes(p.id)}
                            onChange={() => toggleUnsold(p.id)}
                            className="accent-[#2563EB]"
                          />
                        </td>
                        <td className="py-3 px-4 font-semibold text-white">{p.name}</td>
                        <td className="py-3 px-4 text-slate-300">{p.role}</td>
                        <td className="py-3 px-4 text-slate-300">{p.category}</td>
                        <td className="py-3 px-4 text-right font-mono text-white tabular-nums">
                          {formatMoney(p.basePricePaise, sym)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                          {p.attemptCount || 1}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
