import { useEffect, useMemo } from 'react';
import { useTournamentLive } from '../hooks/useTournamentData';
import { useCountdown } from '../hooks/useCountdown';
import { formatMoney } from '../lib/money';
import { PlayerImage } from '../components/PlayerImage';

/**
 * Transparent OBS Browser-Source Overlay
 * Route: /auction/:auctionId/obs
 * Renders cleanly over live video feeds with zero background fill.
 */
export function ObsOverlayPage({ auctionId }: { auctionId: string }) {
  const { tournament, players, auction } = useTournamentLive(auctionId, {
    includeAllBids: false,
    bidLimit: 5,
  });
  const countdown = useCountdown(auction);

  useEffect(() => {
    document.documentElement.classList.add('obs-mode');
    document.body.classList.add('obs-mode');
    return () => {
      document.documentElement.classList.remove('obs-mode');
      document.body.classList.remove('obs-mode');
    };
  }, []);

  const activePlayer = useMemo(() => {
    if (!auction?.currentPlayerId) return null;
    return players.find((p) => p.id === auction.currentPlayerId) || null;
  }, [auction?.currentPlayerId, players]);

  const sym = tournament?.currencySymbol || '₹';

  if (!activePlayer || !auction) return null;

  return (
    <div className="min-h-screen w-full flex items-end justify-center p-8 bg-transparent pointer-events-none select-none">
      <div className="relative w-full max-w-4xl bg-[#0A1324]/92 backdrop-blur-md border border-slate-600/60 rounded-2xl overflow-hidden shadow-2xl flex items-center gap-6 pr-7">
        <div className="relative w-32 h-36 bg-[#060C18] shrink-0">
          <PlayerImage
            src={activePlayer.photoUrl}
            alt={activePlayer.name}
            fallbackLabel={activePlayer.name}
            className="w-full h-full"
          />
          {auction.status === 'sold' && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <span className="animate-sold-stamp font-display text-lg font-extrabold text-[#22C55E] border-2 border-[#22C55E] px-2 py-0.5 rounded bg-[#060C18]/90">
                SOLD
              </span>
            </div>
          )}
          {auction.status === 'unsold' && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <span className="animate-sold-stamp font-display text-lg font-extrabold text-[#EF4444] border-2 border-[#EF4444] px-2 py-0.5 rounded bg-[#060C18]/90">
                UNSOLD
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 py-4">
          <div className="text-xs text-[#60A5FA] font-semibold">
            {activePlayer.role} · {activePlayer.category} · #{activePlayer.jerseyNumber}
          </div>
          <div className="font-display text-3xl font-extrabold text-white truncate">
            {activePlayer.name}
          </div>
          <div className="text-sm text-slate-300 mt-1 truncate">
            Base {formatMoney(activePlayer.basePricePaise, sym)}
            {auction.highestTeamName && (
              <>
                {' · '}
                <span className="text-[#EAB308] font-bold">
                  Leading: {auction.highestTeamName} ({auction.highestTeamShortName})
                </span>
              </>
            )}
          </div>
        </div>

        <div className="text-right shrink-0 py-4">
          <div className="text-xs text-slate-400">
            {auction.status === 'sold' ? 'Final Price' : 'Current Bid'}
          </div>
          <div
            key={auction.currentBidPaise}
            className={`font-mono text-4xl font-extrabold tabular-nums animate-bid-flash ${
              auction.status === 'sold' ? 'text-[#22C55E]' : 'text-white'
            }`}
          >
            {formatMoney(auction.currentBidPaise, sym)}
          </div>
          <div className="font-mono text-sm font-bold text-[#60A5FA] tabular-nums mt-0.5">
            {auction.status === 'bidding'
              ? `${String(countdown.seconds).padStart(2, '0')}s left`
              : auction.status === 'paused'
                ? 'Paused'
                : auction.status.toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
}
