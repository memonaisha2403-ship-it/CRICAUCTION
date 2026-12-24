import { useMemo, useState } from 'react';
import { Gavel, LogOut, Clock, Users, History, Tv } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTournamentLive } from '../hooks/useTournamentData';
import { useCountdown } from '../hooks/useCountdown';
import { placeBidAtomic } from '../lib/auctionEngine';
import { formatMoney, calculateMaxSafeBid, getNextValidBidPaise } from '../lib/money';
import { BrandMark } from '../components/BrandMark';
import { PlayerImage } from '../components/PlayerImage';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';

interface TeamOwnerPortalProps {
  onOpenPublic?: (tournamentId: string | null) => void;
  onLogout?: () => void;
}

export function TeamOwnerPortal({ onOpenPublic, onLogout }: TeamOwnerPortalProps) {
  const { user, profile, logout } = useAuth();
  const handleLogout = onLogout || logout;
  const { notify } = useToast();
  const [tab, setTab] = useState<'live' | 'squad' | 'history'>('live');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [bidding, setBidding] = useState(false);
  const [lastRejection, setLastRejection] = useState<string | null>(null);

  const tournamentId = profile?.assignedTournamentId || null;
  const teamId = profile?.assignedTeamId || null;

  const { tournament, settings, teams, players, auction, bids, loading } =
    useTournamentLive(tournamentId, { includeAllBids: false, bidLimit: 80 });

  const countdown = useCountdown(auction);

  const myTeam = useMemo(
    () => teams.find((t) => t.id === teamId) || null,
    [teams, teamId]
  );

  const activePlayer = useMemo(() => {
    if (!auction?.currentPlayerId) return null;
    return players.find((p) => p.id === auction.currentPlayerId) || null;
  }, [auction?.currentPlayerId, players]);

  const mySquad = useMemo(
    () => players.filter((p) => p.auctionStatus === 'Sold' && p.soldToTeamId === teamId),
    [players, teamId]
  );

  const myBids = useMemo(
    () => bids.filter((b) => b.teamId === teamId),
    [bids, teamId]
  );

  const sym = tournament?.currencySymbol || '₹';

  if (!tournamentId || !teamId) {
    return (
      <div className="min-h-screen bg-[#091020] text-white flex flex-col items-center justify-center p-6 text-center">
        <BrandMark />
        <h1 className="font-display text-2xl font-bold mt-6 mb-2">No Team Assigned Yet</h1>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          Your account ({user?.email}) is not yet linked to a franchise. Ask the tournament
          administrator to assign your verified email in Owner Accounts.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onOpenPublic && (
            <button
              type="button"
              onClick={() => onOpenPublic(tournamentId)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#132038] hover:bg-[#1C2F50] border border-slate-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Tv className="w-4 h-4" />
              <span>View Public Auction</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2B1217] hover:bg-[#3F1A22] border border-[#DC2626]/40 text-red-200 text-sm font-semibold rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout & Switch Panel</span>
          </button>
        </div>
      </div>
    );
  }

  if (loading || !myTeam || !settings) {
    return (
      <div className="min-h-screen bg-[#091020] text-slate-300 flex items-center justify-center">
        Loading your franchise bidding desk…
      </div>
    );
  }

  const safe = calculateMaxSafeBid(myTeam, settings);
  const nextBid =
    auction && activePlayer
      ? getNextValidBidPaise(
          auction.bidCount || 0,
          auction.currentBasePricePaise || activePlayer.basePricePaise || 0,
          auction.currentBidPaise || 0,
          activePlayer.category,
          settings
        )
      : { nextBidPaise: 0, incrementPaise: 0 };

  const isLeading = Boolean(auction && auction.bidCount > 0 && auction.highestTeamId === myTeam.id);
  const slotsLeft = Math.max(0, myTeam.maxSquadSize - myTeam.squadCount);

  let disableReason: string | null = null;
  if (!activePlayer || !auction) disableReason = 'No player is live right now';
  else if (auction.status === 'paused') disableReason = 'Auction is paused';
  else if (auction.status !== 'bidding') disableReason = 'Bidding is not open';
  else if (countdown.isExpired) disableReason = 'Timer expired';
  else if (isLeading) disableReason = 'Your team holds the highest bid';
  else if (myTeam.squadCount >= myTeam.maxSquadSize) disableReason = 'Squad limit reached';
  else if (
    activePlayer.isOverseas &&
    settings.maxOverseasPlayers > 0 &&
    (myTeam.overseasCount || 0) >= settings.maxOverseasPlayers
  ) {
    disableReason = `Overseas limit (${settings.maxOverseasPlayers}) reached`;
  } else if (nextBid.nextBidPaise > safe.maxSafeBidPaise) {
    disableReason = `Exceeds max safe bid (${formatMoney(safe.maxSafeBidPaise, sym)})`;
  }

  const handleConfirmBid = async () => {
    setBidding(true);
    setLastRejection(null);
    try {
      const res = await placeBidAtomic({
        tournamentId,
        teamId: myTeam.id,
        proposedAmountPaise: nextBid.nextBidPaise,
        actorRole: 'owner',
      });
      if (res.ok) {
        notify(`Bid accepted at ${formatMoney(res.amountPaise || 0, sym)}!`, 'success');
        setConfirmOpen(false);
      } else {
        setLastRejection(res.error || 'Bid rejected.');
        notify(res.error || 'Bid rejected.', 'error');
        setConfirmOpen(false);
      }
    } finally {
      setBidding(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#091020] text-[#F8FAFC] flex flex-col">
      {/* Top Team Header */}
      <header className="sticky top-0 z-30 bg-[#0C1527]/95 backdrop-blur-sm border-b border-slate-800 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {myTeam.logoUrl ? (
              <PlayerImage src={myTeam.logoUrl} alt={myTeam.name} className="w-10 h-10 rounded-lg shrink-0" />
            ) : (
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center font-display font-bold text-sm text-white shrink-0"
                style={{ backgroundColor: myTeam.primaryColor || '#2563EB' }}
              >
                {myTeam.shortName}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-display text-base font-bold text-white truncate">{myTeam.name}</div>
              <div className="text-[11px] text-slate-400 truncate">{tournament?.name}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenPublic && (
              <button
                type="button"
                onClick={() => onOpenPublic(tournamentId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Tv className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Public View</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#2B1217] hover:bg-[#3F1A22] border border-[#DC2626]/40 text-red-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto p-4 space-y-4 pb-10">
        {/* Purse Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Remaining Purse</div>
            <div className="font-mono text-lg font-bold text-[#60A5FA] tabular-nums">
              {formatMoney(myTeam.remainingPursePaise, sym)}
            </div>
          </div>
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Max Safe Bid</div>
            <div className="font-mono text-lg font-bold text-[#EAB308] tabular-nums">
              {formatMoney(safe.maxSafeBidPaise, sym)}
            </div>
          </div>
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Total Spent</div>
            <div className="font-mono text-lg font-bold text-white tabular-nums">
              {formatMoney(myTeam.spentPaise, sym)}
            </div>
          </div>
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Squad / Open</div>
            <div className="font-mono text-lg font-bold text-white tabular-nums">
              {myTeam.squadCount}/{myTeam.maxSquadSize} ({slotsLeft})
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#111D35] border border-slate-800 rounded-lg">
          {[
            { id: 'live' as const, label: 'Live Bid', icon: Gavel },
            { id: 'squad' as const, label: `My Squad (${mySquad.length})`, icon: Users },
            { id: 'history' as const, label: 'Bid History', icon: History },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'live' && (
          <div className="space-y-4">
            {!activePlayer || !auction ? (
              <div className="bg-[#111D35] border border-slate-800 rounded-xl p-12 text-center">
                <h2 className="font-display text-xl font-bold text-white mb-2">
                  Waiting for next player
                </h2>
                <p className="text-sm text-slate-400">
                  The auctioneer has not opened the next lot yet. Stay ready — updates appear automatically.
                </p>
              </div>
            ) : (
              <>
                <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden grid sm:grid-cols-12">
                  <div className="sm:col-span-5 relative aspect-[3/4] sm:aspect-auto min-h-[260px] bg-[#0B1426]">
                    <PlayerImage
                      src={activePlayer.photoUrl}
                      alt={activePlayer.name}
                      fallbackLabel={activePlayer.name}
                      className="w-full h-full"
                    />
                    {auction.status === 'sold' && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <span className="animate-sold-stamp border-4 border-[#22C55E] text-[#22C55E] bg-[#091020]/90 font-display text-3xl font-extrabold px-5 py-2 rounded-lg">
                          SOLD
                        </span>
                      </div>
                    )}
                    {auction.status === 'unsold' && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <span className="animate-sold-stamp border-4 border-[#EF4444] text-[#EF4444] bg-[#091020]/90 font-display text-3xl font-extrabold px-5 py-2 rounded-lg">
                          UNSOLD
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-400 mb-1">
                        #{activePlayer.jerseyNumber} · {activePlayer.role} · {activePlayer.category}
                      </div>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                        {activePlayer.name}
                      </h1>
                      <p className="text-xs text-slate-400 mt-1">
                        {activePlayer.country} · Base price{' '}
                        <span className="font-mono text-slate-200">{formatMoney(activePlayer.basePricePaise, sym)}</span>
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      {[
                        { l: 'MAT', v: activePlayer.matches || 0 },
                        { l: 'RUNS', v: activePlayer.runs || 0 },
                        { l: 'WKTS', v: activePlayer.wickets || 0 },
                      ].map((s) => (
                        <div key={s.l} className="bg-[#0B1426] rounded-lg py-2">
                          <div className="text-[10px] text-slate-400">{s.l}</div>
                          <div className="font-mono text-sm font-bold text-white tabular-nums">{s.v}</div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 flex items-end justify-between">
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {auction.bidCount > 0 ? 'Highest Bid' : 'Opening Bid'}
                        </div>
                        <div
                          key={auction.currentBidPaise}
                          className="font-mono text-3xl font-bold text-white tabular-nums animate-bid-flash"
                        >
                          {formatMoney(auction.currentBidPaise, sym)}
                        </div>
                        <div className={`text-xs font-semibold mt-0.5 ${isLeading ? 'text-[#22C55E]' : 'text-[#EAB308]'}`}>
                          {auction.highestTeamName
                            ? isLeading
                              ? 'Your team is leading'
                              : `Leading: ${auction.highestTeamName}`
                            : 'Awaiting opening bid'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`inline-flex items-center gap-1 font-mono text-3xl font-bold tabular-nums ${countdown.isUrgent || countdown.isExpired ? 'text-[#EF4444]' : 'text-white'}`}>
                          <Clock className="w-5 h-5" />
                          <span>{String(countdown.seconds).padStart(2, '0')}s</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {lastRejection && (
                  <div className="p-3.5 rounded-lg bg-[#2B1217] border border-[#DC2626]/60 text-sm text-red-100">
                    {lastRejection}
                  </div>
                )}

                <div className="bg-[#111D35] border border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Next valid bid</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      Increment +{formatMoney(nextBid.incrementPaise, sym)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(disableReason) || bidding}
                    onClick={() => setConfirmOpen(true)}
                    className={`w-full py-5 px-6 rounded-xl font-display text-2xl font-bold tracking-wide transition-transform active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed ${
                      disableReason
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-lg'
                    }`}
                  >
                    {disableReason
                      ? disableReason
                      : `BID NOW — ${formatMoney(nextBid.nextBidPaise, sym)}`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'squad' && (
          <div className="bg-[#111D35] border border-slate-800 rounded-xl divide-y divide-slate-800/80">
            {mySquad.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-400">
                No players purchased yet.
              </p>
            ) : (
              mySquad.map((p) => (
                <div key={p.id} className="p-4 flex items-center gap-3.5">
                  <PlayerImage src={p.photoUrl} alt={p.name} className="w-12 h-12 rounded-lg shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-white truncate">{p.name}</div>
                    <div className="text-xs text-slate-400">
                      {p.role} · {p.category} · #{p.jerseyNumber}
                    </div>
                  </div>
                  <div className="font-mono text-sm font-bold text-[#22C55E] tabular-nums">
                    {formatMoney(p.soldPricePaise || 0, sym)}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className="bg-[#111D35] border border-slate-800 rounded-xl divide-y divide-slate-800/80">
            {myBids.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-400">
                Your team has not placed any accepted bids yet.
              </p>
            ) : (
              myBids.map((b) => (
                <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">{b.playerName}</div>
                    <div className="text-xs text-slate-400">
                      Round {b.round} · {b.createdAt?.toDate ? b.createdAt.toDate().toLocaleTimeString() : '—'}
                    </div>
                  </div>
                  <div className="font-mono text-sm font-bold text-white tabular-nums">
                    {formatMoney(b.amountPaise, sym)}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Your Bid"
        message={`Submit an official bid of ${formatMoney(nextBid.nextBidPaise, sym)} for ${activePlayer?.name || 'player'} on behalf of ${myTeam.name}?`}
        confirmLabel={`Place Bid ${formatMoney(nextBid.nextBidPaise, sym)}`}
        variant="primary"
        busy={bidding}
        onConfirm={handleConfirmBid}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
