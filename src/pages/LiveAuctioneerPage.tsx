import { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Gavel,
  XCircle,
  RotateCcw,
  Shuffle,
  SkipForward,
  Undo2,
  Monitor,
  Radio,
  Plus,
  Search,
  Clock,
  Lock,
} from 'lucide-react';
import {
  openPlayerForAuction,
  startBidding,
  pauseBidding,
  resumeBidding,
  extendAuctionTimer,
  placeBidAtomic,
  markPlayerSoldAtomic,
  markPlayerUnsoldAtomic,
  undoLastSaleAtomic,
  reauctionPlayersAtomic,
  closeAuction,
} from '../lib/auctionEngine';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  formatMoney,
  getNextValidBidPaise,
  getRequiredIncrementPaise,
  calculateMaxSafeBid,
  paiseToRupees,
} from '../lib/money';
import { useCountdown } from '../hooks/useCountdown';
import { PlayerImage } from '../components/PlayerImage';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import type { Auction, AuctionSettings, Bid, Player, Team, Tournament } from '../types/auction';

interface LiveAuctioneerPageProps {
  tournament: Tournament | null;
  settings: AuctionSettings | null;
  auction: Auction | null;
  teams: Team[];
  players: Player[];
  bids: Bid[];
}

export function LiveAuctioneerPage({
  tournament,
  settings,
  auction,
  teams,
  players,
  bids,
}: LiveAuctioneerPageProps) {
  const { notify } = useToast();
  const countdown = useCountdown(auction);
  const sym = tournament?.currencySymbol || '₹';

  const [busy, setBusy] = useState(false);
  const [poolSearch, setPoolSearch] = useState('');
  const [poolOpen, setPoolOpen] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [soldConfirmOpen, setSoldConfirmOpen] = useState(false);
  const [undoConfirmOpen, setUndoConfirmOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [overrideTeamId, setOverrideTeamId] = useState('');

  const eligiblePool = useMemo(
    () =>
      players.filter((p) =>
        ['Registered', 'Approved', 'Yet to Auction'].includes(p.auctionStatus)
      ),
    [players]
  );

  const unsoldPool = useMemo(
    () => players.filter((p) => p.auctionStatus === 'Unsold'),
    [players]
  );

  const activePlayer = useMemo(() => {
    if (auction?.currentPlayerId) {
      return players.find((p) => p.id === auction.currentPlayerId) || null;
    }
    return null;
  }, [auction?.currentPlayerId, players]);

  const selectedCandidate = useMemo(() => {
    if (selectedCandidateId) {
      return players.find((p) => p.id === selectedCandidateId) || null;
    }
    return null;
  }, [selectedCandidateId, players]);

  const displayPlayer = activePlayer || selectedCandidate || eligiblePool[0] || null;

  const activePlayerBids = useMemo(() => {
    if (!auction?.currentPlayerId) return [];
    return bids.filter(
      (b) => b.playerId === auction.currentPlayerId && b.status === 'accepted'
    );
  }, [bids, auction?.currentPlayerId]);

  const nextBidInfo = useMemo(() => {
    if (!auction || !settings || !activePlayer) {
      return { nextBidPaise: 0, incrementPaise: 0 };
    }
    return getNextValidBidPaise(
      auction.bidCount || 0,
      auction.currentBasePricePaise || activePlayer.basePricePaise || 0,
      auction.currentBidPaise || 0,
      activePlayer.category,
      settings
    );
  }, [auction, settings, activePlayer]);

  if (!tournament || !settings) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select a tournament with configured settings to enter the Live Auctioneer Control Room.
      </div>
    );
  }

  const pickRandomPlayer = () => {
    if (eligiblePool.length === 0) {
      notify('No remaining eligible players in the pool.', 'info');
      return;
    }
    const idx = Math.floor(Math.random() * eligiblePool.length);
    const chosen = eligiblePool[idx];
    setSelectedCandidateId(chosen.id);
    notify(`Selected ${chosen.name} (${chosen.role}). Click Open Player to broadcast.`, 'info');
  };

  const handleOpenPlayer = async (target: Player | null, startNow = false) => {
    if (!target) {
      notify('Select a player from the eligible pool first.', 'error');
      return;
    }
    setBusy(true);
    try {
      await openPlayerForAuction({
        tournamentId: tournament.id,
        player: target,
        settings,
        startImmediately: startNow,
      });
      setSelectedCandidateId(null);
      setPoolOpen(false);
      notify(
        startNow
          ? `${target.name} is now LIVE for bidding.`
          : `${target.name} opened on all screens.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to open player.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleNextPlayer = async () => {
    const next = eligiblePool.find((p) => p.id !== auction?.currentPlayerId);
    if (!next) {
      notify('No more eligible players waiting in this round.', 'info');
      return;
    }
    await handleOpenPlayer(next, false);
  };

  const handleStart = async () => {
    setBusy(true);
    try {
      if (!auction?.currentPlayerId && displayPlayer) {
        await handleOpenPlayer(displayPlayer, true);
        return;
      }
      await startBidding(tournament.id);
      notify('Bidding timer started.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not start bidding.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePause = async () => {
    setBusy(true);
    try {
      await pauseBidding(tournament.id);
      notify('Bidding paused across all screens.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Pause failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async () => {
    setBusy(true);
    try {
      await resumeBidding(tournament.id);
      notify('Bidding resumed.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Resume failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExtend = async () => {
    try {
      await extendAuctionTimer(tournament.id, 15);
      notify('Added 15 seconds to countdown.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not extend timer.', 'error');
    }
  };

  const handleProxyBid = async (teamId: string) => {
    setBusy(true);
    try {
      const res = await placeBidAtomic({
        tournamentId: tournament.id,
        teamId,
        actorRole: 'admin',
      });
      if (res.ok) {
        const team = teams.find((t) => t.id === teamId);
        notify(`Bid accepted: ${team?.shortName || 'Team'} at ${formatMoney(res.amountPaise || 0, sym)}`, 'success');
      } else {
        notify(res.error || 'Bid rejected.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSetFlatIncrement = async (rupees: number) => {
    setBusy(true);
    try {
      const incPaise = Math.max(100, Math.trunc(rupees * 100));
      await updateDoc(doc(db, 'auctionSettings', tournament.id), {
        minBidIncrementPaise: incPaise,
        customIncrements: [],
        categoryIncrements: {},
        updatedAt: serverTimestamp(),
      });
      notify(`Bid increment set to +${formatMoney(incPaise, sym)} after every bid.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update bid increment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleClearReserve = async () => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'auctionSettings', tournament.id), {
        reservePerSlotPaise: 0,
        maxBidPaise: 0,
        updatedAt: serverTimestamp(),
      });
      notify('Removed slot reserve & max bid cap — all teams can now bid their full remaining purse.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update reserve rule.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSold = async () => {
    setBusy(true);
    try {
      const res = await markPlayerSoldAtomic({
        tournamentId: tournament.id,
        overrideTeamId: overrideTeamId || undefined,
      });
      if (res.ok) {
        notify('Player declared SOLD. Team purse updated atomically.', 'success');
        setSoldConfirmOpen(false);
        setOverrideTeamId('');
      } else {
        notify(res.error || 'Sale failed.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUnsold = async () => {
    setBusy(true);
    try {
      const res = await markPlayerUnsoldAtomic(tournament.id);
      if (res.ok) {
        notify('Player marked UNSOLD. Zero purse deducted.', 'info');
      } else {
        notify(res.error || 'Failed to mark unsold.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReauctionUnsold = async () => {
    if (unsoldPool.length === 0) {
      notify('No unsold players available to re-auction.', 'info');
      return;
    }
    setBusy(true);
    try {
      const res = await reauctionPlayersAtomic({
        tournamentId: tournament.id,
        playerIds: [unsoldPool[0].id],
        incrementRound: false,
      });
      if (res.ok) {
        await handleOpenPlayer(unsoldPool[0], false);
      } else {
        notify(res.error || 'Re-auction failed.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUndoSale = async () => {
    setBusy(true);
    try {
      const res = await undoLastSaleAtomic(tournament.id);
      if (res.ok) {
        notify(res.message || 'Last sale reverted with compensating audit record.', 'success');
        setUndoConfirmOpen(false);
      } else {
        notify(res.error || 'Undo failed.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCloseAuction = async () => {
    setBusy(true);
    try {
      await closeAuction(tournament.id);
      notify('Auction closed.', 'info');
      setCloseConfirmOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Close failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const auctionStatus = auction?.status || 'idle';
  const isBidding = auctionStatus === 'bidding';
  const isPaused = auctionStatus === 'paused';

  const statusLabelMap: Record<string, { label: string; cls: string }> = {
    idle: { label: 'Waiting for Player', cls: 'text-slate-400' },
    ready: { label: 'Player Ready', cls: 'text-[#60A5FA]' },
    bidding: { label: 'Live Bidding Open', cls: 'text-[#EAB308]' },
    paused: { label: 'Auction Paused', cls: 'text-amber-400' },
    sold: { label: 'SOLD', cls: 'text-[#22C55E]' },
    unsold: { label: 'UNSOLD', cls: 'text-[#EF4444]' },
    completed: { label: 'Auction Completed', cls: 'text-slate-300' },
  };
  const statusMeta = statusLabelMap[auctionStatus] || statusLabelMap.idle;

  const filteredPool = eligiblePool.filter((p) => {
    const q = poolSearch.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      {/* Top Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-400">
            Round {auction?.round || 1} · {eligiblePool.length} remaining · {unsoldPool.length} unsold
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Live Auctioneer Control Room
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/auction/${tournament.id}/display`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-xs font-semibold text-white rounded-lg"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>LED Screen</span>
          </a>
          <a
            href={`/auction/${tournament.id}/obs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-xs font-semibold text-white rounded-lg"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>OBS Overlay</span>
          </a>
          <button
            type="button"
            onClick={() => setUndoConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-xs font-semibold text-[#EAB308] rounded-lg cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo Last Sale</span>
          </button>
          <button
            type="button"
            onClick={() => setCloseConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-lg cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Stage */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Active / Selected Player */}
        <section className="xl:col-span-5 bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
          {!displayPlayer ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-slate-300 font-medium">No players remaining in the eligible pool.</p>
              <p className="text-xs text-slate-400">Add players or re-queue unsold players from Auction History.</p>
            </div>
          ) : (
            <>
              <div className="relative aspect-[4/5] max-h-[460px] w-full bg-[#091020] overflow-hidden">
                <PlayerImage
                  src={displayPlayer.photoUrl}
                  alt={displayPlayer.name}
                  fallbackLabel={displayPlayer.name}
                  className="w-full h-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111D35] via-[#111D35]/15 to-black/30" />

                {/* SOLD / UNSOLD Stamp */}
                {auctionStatus === 'sold' && activePlayer && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none">
                    <div className="animate-sold-stamp border-4 border-[#22C55E] text-[#22C55E] bg-[#091020]/90 font-display text-5xl font-extrabold tracking-widest px-8 py-3 rounded-xl">
                      SOLD
                    </div>
                  </div>
                )}
                {auctionStatus === 'unsold' && activePlayer && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none">
                    <div className="animate-sold-stamp border-4 border-[#EF4444] text-[#EF4444] bg-[#091020]/90 font-display text-5xl font-extrabold tracking-widest px-8 py-3 rounded-xl">
                      UNSOLD
                    </div>
                  </div>
                )}

                <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-white bg-black/60 backdrop-blur-xs px-2.5 py-1 rounded">
                    #{displayPlayer.jerseyNumber} · {displayPlayer.playerCode}
                  </span>
                  <span className={`text-xs font-bold bg-black/65 backdrop-blur-xs px-2.5 py-1 rounded ${statusMeta.cls}`}>
                    {activePlayer ? statusMeta.label : 'Preview (Not Opened)'}
                  </span>
                </div>

                <div className="absolute bottom-4 left-5 right-5">
                  <p className="text-xs text-slate-300 mb-0.5">
                    {displayPlayer.role} · {displayPlayer.category} · {displayPlayer.country}
                    {displayPlayer.isOverseas ? ' (Overseas)' : ''}
                  </p>
                  <h2 className="font-display text-3xl font-bold text-white leading-tight">
                    {displayPlayer.name}
                  </h2>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
                  <div>
                    <div className="text-xs text-slate-400">Base Price</div>
                    <div className="font-mono text-xl font-bold text-[#60A5FA] tabular-nums">
                      {formatMoney(displayPlayer.basePricePaise, sym)}
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <div>{displayPlayer.battingStyle || '—'}</div>
                    <div>{displayPlayer.bowlingStyle || '—'}</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  {[
                    { l: 'MAT', v: displayPlayer.matches || 0 },
                    { l: 'RUNS', v: displayPlayer.runs || 0 },
                    { l: 'AVG', v: displayPlayer.battingAverage || 0 },
                    { l: 'SR', v: displayPlayer.strikeRate || 0 },
                    { l: 'WKTS', v: displayPlayer.wickets || 0 },
                    { l: 'ECON', v: displayPlayer.economyRate || 0 },
                  ].map((s) => (
                    <div key={s.l} className="bg-[#0B1426] rounded-lg py-2 px-1">
                      <div className="text-[10px] text-slate-400">{s.l}</div>
                      <div className="font-mono text-sm font-semibold text-white tabular-nums">{s.v}</div>
                    </div>
                  ))}
                </div>

                {displayPlayer.description && (
                  <p className="text-xs text-slate-300 leading-relaxed">{displayPlayer.description}</p>
                )}

                {/* Pool selector buttons */}
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setPoolOpen(true)}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white rounded-lg cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Select Next Player</span>
                  </button>
                  <button
                    type="button"
                    onClick={pickRandomPlayer}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white rounded-lg cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Random Pick</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* RIGHT COLUMN: Live Bid, Timer, Controls, Team Purses, History */}
        <section className="xl:col-span-7 space-y-5">
          {/* Bid & Timer Console */}
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-5">
            <div className="grid sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-7">
                <div className="text-xs text-slate-400 mb-1">
                  {auction && auction.bidCount > 0 ? 'Current Highest Bid' : 'Opening Base Price'}
                </div>
                <div
                  key={auction?.currentBidPaise || 0}
                  className="font-mono text-4xl sm:text-5xl font-bold text-white tabular-nums animate-bid-flash"
                >
                  {formatMoney(
                    activePlayer ? auction?.currentBidPaise || activePlayer.basePricePaise : displayPlayer?.basePricePaise || 0,
                    sym
                  )}
                </div>
                <div className="mt-2 text-sm">
                  {auction?.highestTeamName ? (
                    <span className="font-semibold text-[#EAB308]">
                      Leading: {auction.highestTeamName} ({auction.highestTeamShortName})
                    </span>
                  ) : (
                    <span className="text-slate-400">No bids placed yet</span>
                  )}
                </div>
              </div>

              <div className="sm:col-span-5 flex sm:flex-col items-center sm:items-end justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className={`w-5 h-5 ${countdown.isUrgent ? 'text-[#EF4444]' : 'text-[#60A5FA]'}`} />
                  <span className={`font-mono text-4xl font-bold tabular-nums ${
                    countdown.isExpired
                      ? 'text-[#EF4444]'
                      : countdown.isUrgent
                        ? 'text-[#EF4444]'
                        : 'text-white'
                  }`}>
                    {String(countdown.seconds).padStart(2, '0')}s
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleExtend}
                  disabled={!activePlayer}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3 h-3" />
                  <span>15s</span>
                </button>
              </div>
            </div>

            <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${countdown.isUrgent || countdown.isExpired ? 'bg-[#EF4444]' : 'bg-[#2563EB]'}`}
                style={{ width: `${Math.round(countdown.progress * 100)}%` }}
              />
            </div>

            {/* Auctioneer Control Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy || !displayPlayer || (activePlayer?.id === displayPlayer.id && auctionStatus === 'bidding')}
                onClick={() => handleOpenPlayer(displayPlayer, false)}
                className="py-2.5 px-3 bg-[#1E3A5F] hover:bg-[#25497A] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-40"
              >
                Open Player
              </button>

              {!isBidding && !isPaused && (
                <button
                  type="button"
                  disabled={busy || !displayPlayer}
                  onClick={handleStart}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Start Bidding</span>
                </button>
              )}

              {isBidding && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePause}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-40"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause Bidding</span>
                </button>
              )}

              {isPaused && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResume}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume Bidding</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy || !activePlayer || !auction?.highestTeamId || auctionStatus === 'sold'}
                onClick={() => {
                  setOverrideTeamId(auction?.highestTeamId || '');
                  setSoldConfirmOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-40"
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>SOLD</span>
              </button>

              <button
                type="button"
                disabled={busy || !activePlayer || auctionStatus === 'sold' || auctionStatus === 'unsold'}
                onClick={handleUnsold}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-40"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>UNSOLD</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={busy || eligiblePool.length === 0}
                onClick={handleNextPlayer}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-40"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Next Player</span>
              </button>
              <button
                type="button"
                disabled={busy || unsoldPool.length === 0}
                onClick={handleReauctionUnsold}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Re-Auction Unsold ({unsoldPool.length})</span>
              </button>
              <div className="col-span-2 sm:col-span-1 flex items-center justify-center text-xs text-slate-400 font-mono tabular-nums">
                {activePlayer ? `Next: ${formatMoney(nextBidInfo.nextBidPaise, sym)}` : 'Select player'}
              </div>
            </div>
          </div>

          {/* Team Purse & Floor Bid Paddle Grid */}
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Team Balances &amp; Floor Bid Paddles
                </h3>
                <p className="text-xs text-slate-400">
                  Every team can bid in turn · Current step: +{formatMoney(
                    getRequiredIncrementPaise(
                      auction?.currentBidPaise || 0,
                      activePlayer?.category,
                      settings
                    ),
                    sym
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[1000, 2000, 5000, 10000].map((amt) => {
                  const activeInc =
                    (!settings.customIncrements || settings.customIncrements.length === 0) &&
                    paiseToRupees(settings.minBidIncrementPaise) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetFlatIncrement(amt)}
                      className={`px-2 py-1 text-[11px] font-mono rounded border cursor-pointer disabled:opacity-50 ${
                        activeInc
                          ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                          : 'bg-[#0B1426] border-slate-700 text-slate-300 hover:text-white'
                      }`}
                      title={`Set flat +${sym}${amt} increment after every bid`}
                    >
                      +{sym}{amt.toLocaleString('en-IN')}
                    </button>
                  );
                })}
                {((settings.reservePerSlotPaise || 0) > 0 || (settings.maxBidPaise || 0) > 0) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleClearReserve}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/50 text-amber-300 rounded cursor-pointer disabled:opacity-50"
                  >
                    Unlock Full Purse
                  </button>
                )}
              </div>
            </div>

            {teams.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No teams added yet. Go to Team Management to add teams before bidding.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {teams.map((t) => {
                  const isLeading = auction?.highestTeamId === t.id && (auction?.bidCount || 0) > 0;
                  const safe = calculateMaxSafeBid(t, settings);
                  const overseasFull =
                    Boolean(activePlayer?.isOverseas) &&
                    settings.maxOverseasPlayers > 0 &&
                    (t.overseasCount || 0) >= settings.maxOverseasPlayers;
                  const squadFull = t.squadCount >= t.maxSquadSize;
                  const purseShort = nextBidInfo.nextBidPaise > t.remainingPursePaise;
                  const reserveBlocked = !purseShort && nextBidInfo.nextBidPaise > safe.maxSafeBidPaise;

                  let blockReason = '';
                  if (!activePlayer) blockReason = 'Open a player first';
                  else if (!isBidding) blockReason = isPaused ? 'Paused — click Resume' : 'Click Start Bidding';
                  else if (isLeading) blockReason = 'Leading — waiting for another team';
                  else if (squadFull) blockReason = `Squad full (${t.squadCount}/${t.maxSquadSize})`;
                  else if (overseasFull) blockReason = `Overseas limit (${settings.maxOverseasPlayers})`;
                  else if (purseShort) blockReason = `Low purse (${formatMoney(t.remainingPursePaise, sym)} left)`;
                  else if (reserveBlocked) blockReason = `Reserve lock (safe max ${formatMoney(safe.maxSafeBidPaise, sym)})`;

                  const canBid = blockReason === '';
                  return (
                    <div
                      key={t.id}
                      className={`p-3.5 rounded-lg border transition-colors ${
                        isLeading
                          ? 'bg-[#EAB308]/10 border-[#EAB308]/60'
                          : canBid
                            ? 'bg-[#0B1426] border-[#2563EB]/45'
                            : 'bg-[#0B1426] border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                            style={{ backgroundColor: t.primaryColor || '#2563EB' }}
                          >
                            {t.shortName}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">{t.name}</div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              Squad {t.squadCount}/{t.maxSquadSize} · Safe max {formatMoney(safe.maxSafeBidPaise, sym)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                        <div className="min-w-0">
                          <div className="font-mono text-sm font-bold text-[#60A5FA] tabular-nums">
                            {formatMoney(t.remainingPursePaise, sym)}
                          </div>
                          {blockReason && !isLeading && (
                            <div className="text-[10px] text-amber-400 truncate">{blockReason}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!canBid || busy}
                          onClick={() => handleProxyBid(t.id)}
                          className="px-3 py-1.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                        >
                          {isLeading ? 'Leading' : `Bid ${formatMoney(nextBidInfo.nextBidPaise, sym)}`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Bid History */}
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-5">
            <h3 className="font-display text-base font-semibold text-white mb-3">
              Current Player Bid History ({activePlayerBids.length})
            </h3>
            {activePlayerBids.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No accepted bids for the active player yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-56 overflow-y-auto">
                {activePlayerBids.map((b, i) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-slate-500 w-5">#{activePlayerBids.length - i}</span>
                      <span className={`font-semibold ${i === 0 ? 'text-[#EAB308]' : 'text-white'}`}>
                        {b.teamName}
                      </span>
                      <span className="text-slate-400">by {b.bidderName}</span>
                    </div>
                    <span className="font-mono font-bold text-white tabular-nums">
                      {formatMoney(b.amountPaise, sym)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Player Pool Picker Modal */}
      {poolOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#111D35] border border-slate-700 rounded-xl p-6 max-h-[85vh] flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">
                Eligible Player Pool ({eligiblePool.length})
              </h2>
              <button type="button" onClick={() => setPoolOpen(false)} className="text-slate-400 hover:text-white text-sm cursor-pointer">
                Close
              </button>
            </div>
            <input
              value={poolSearch}
              onChange={(e) => setPoolSearch(e.target.value)}
              placeholder="Search name, role, or category…"
              className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
            />
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
              {filteredPool.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerImage src={p.photoUrl} alt={p.name} className="w-10 h-10 rounded-md shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{p.name}</div>
                      <div className="text-xs text-slate-400">
                        {p.role} · {p.category} · Base {formatMoney(p.basePricePaise, sym)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(p, false)}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded cursor-pointer"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(p, true)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded cursor-pointer"
                    >
                      Open & Start
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SOLD Confirmation */}
      <ConfirmDialog
        open={soldConfirmOpen}
        title="Confirm Player Sale"
        message={`Declare ${activePlayer?.name || 'player'} SOLD at ${formatMoney(auction?.currentBidPaise || 0, sym)}? The winning team's purse will be deducted atomically.`}
        confirmLabel="Confirm SOLD"
        variant="success"
        busy={busy}
        onConfirm={handleConfirmSold}
        onCancel={() => setSoldConfirmOpen(false)}
      >
        <label className="block text-xs text-slate-300 mb-1">Winning Team</label>
        <select
          value={overrideTeamId || auction?.highestTeamId || ''}
          onChange={(e) => setOverrideTeamId(e.target.value)}
          className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({formatMoney(t.remainingPursePaise, sym)} left)
            </option>
          ))}
        </select>
      </ConfirmDialog>

      <ConfirmDialog
        open={undoConfirmOpen}
        title="Undo Last Sale?"
        message="This restores the winning team's purse, squad count, and returns the player to the eligible pool while recording an immutable compensating audit event."
        confirmLabel="Revert Last Sale"
        variant="danger"
        busy={busy}
        onConfirm={handleUndoSale}
        onCancel={() => setUndoConfirmOpen(false)}
      />

      <ConfirmDialog
        open={closeConfirmOpen}
        title="Close Auction?"
        message="Mark this auction and tournament as Completed. Live bidding will be locked across all team owner portals."
        confirmLabel="Close Auction"
        variant="danger"
        busy={busy}
        onConfirm={handleCloseAuction}
        onCancel={() => setCloseConfirmOpen(false)}
      />
    </div>
  );
}
