import { useMemo } from 'react';
import { useTournamentLive } from '../hooks/useTournamentData';
import { useCountdown } from '../hooks/useCountdown';
import { formatMoney, formatMoneyCompact } from '../lib/money';
import { PlayerImage } from '../components/PlayerImage';
import { PORTRAIT_ASSETS } from '../types/auction';

/**
 * Full-screen 16:9 LED Wall / Projector / Livestream Display Route
 * Route: /auction/:auctionId/display
 * Built for readability from distance at 1080p and 4K.
 */
export function DisplayScreenPage({ auctionId }: { auctionId: string }) {
  const { tournament, teams, players, auction, sales } = useTournamentLive(auctionId, {
    includeAllBids: false,
    bidLimit: 20,
  });
  const countdown = useCountdown(auction);

  const sym = tournament?.currencySymbol || '₹';
  const accent = tournament?.accentColor || '#2563EB';
  const showPurse = tournament?.publicShowPurse ?? true;

  const activePlayer = useMemo(() => {
    if (!auction?.currentPlayerId) return null;
    return players.find((p) => p.id === auction.currentPlayerId) || null;
  }, [auction?.currentPlayerId, players]);

  const recentSales = useMemo(
    () => sales.filter((s) => s.status === 'active').slice(0, 6),
    [sales]
  );

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - countdown.progress);

  return (
    <div className="min-h-screen w-full bg-[#060C18] text-white flex flex-col justify-between overflow-hidden select-none relative">
      {/* Subtle stadium atmosphere */}
      <div className="absolute inset-0 opacity-20 pointer-events-none">
        <img
          src={PORTRAIT_ASSETS.StadiumHero}
          alt=""
          className="w-full h-full object-cover"
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-br from-[#060C18]/92 via-[#091224]/88 to-[#060C18]/96 pointer-events-none" />

      {/* Top Broadcast Header */}
      <header className="relative z-10 px-8 xl:px-14 py-5 border-b border-slate-800/70 flex items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          <PlayerImage
            src={tournament?.logoUrl || PORTRAIT_ASSETS.Trophy}
            alt={tournament?.name || 'Tournament'}
            className="w-14 h-14 rounded-xl shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-display text-2xl xl:text-4xl font-extrabold tracking-tight text-white truncate">
              {tournament?.name || 'Live Cricket Auction'}
            </h1>
            <p className="text-sm xl:text-base text-slate-300">
              Season {tournament?.season || '2027'} · Round {auction?.round || 1}
              {tournament?.venue ? ` · ${tournament.venue}` : ''}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-xs xl:text-sm text-slate-400">Sold / Remaining</div>
          <div className="font-mono text-2xl xl:text-3xl font-bold tabular-nums text-white">
            {players.filter((p) => p.auctionStatus === 'Sold').length} /{' '}
            {players.filter((p) => !['Sold', 'Unsold', 'Withdrawn'].includes(p.auctionStatus)).length}
          </div>
        </div>
      </header>

      {/* Main Broadcast Stage */}
      <main className="relative z-10 flex-1 px-8 xl:px-14 py-6 grid lg:grid-cols-12 gap-8 items-center">
        {!activePlayer || !auction ? (
          <div className="lg:col-span-12 text-center py-20 space-y-4">
            <h2 className="font-display text-5xl xl:text-7xl font-extrabold text-white">
              {tournament?.name || 'CrestBid Live Auction'}
            </h2>
            <p className="text-xl xl:text-2xl text-slate-300">
              Next player coming up on stage shortly.
            </p>
          </div>
        ) : (
          <>
            {/* Player Portrait */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative aspect-[3/4] w-full max-w-[440px] xl:max-w-[500px] rounded-3xl overflow-hidden border-2 border-slate-700/70 bg-[#0D172B] shadow-2xl">
                <PlayerImage
                  src={activePlayer.photoUrl}
                  alt={activePlayer.name}
                  fallbackLabel={activePlayer.name}
                  className="w-full h-full"
                />
                <div className="absolute top-5 left-5 font-mono text-xl xl:text-2xl font-bold bg-black/70 px-4 py-1.5 rounded-xl text-white">
                  #{activePlayer.jerseyNumber}
                </div>

                {/* Dramatic SOLD / UNSOLD Stamp */}
                {auction.status === 'sold' && (
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                    <div className="animate-sold-stamp border-8 border-[#22C55E] bg-[#060C18]/92 text-[#22C55E] font-display text-6xl xl:text-7xl font-extrabold tracking-widest px-10 py-4 rounded-2xl shadow-2xl">
                      SOLD
                    </div>
                  </div>
                )}
                {auction.status === 'unsold' && (
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                    <div className="animate-sold-stamp border-8 border-[#EF4444] bg-[#060C18]/92 text-[#EF4444] font-display text-6xl xl:text-7xl font-extrabold tracking-widest px-10 py-4 rounded-2xl shadow-2xl">
                      UNSOLD
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Player Info + Live Bid + Timer Ring */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-7">
              <div>
                <div className="text-lg xl:text-2xl font-semibold mb-2" style={{ color: accent }}>
                  {activePlayer.role} · {activePlayer.category} · {activePlayer.country}
                </div>
                <h2 className="font-display text-5xl xl:text-7xl font-extrabold leading-[1.04] text-white mb-5">
                  {activePlayer.name}
                </h2>
                <div className="flex flex-wrap gap-6 text-base xl:text-xl text-slate-300 font-mono tabular-nums">
                  <span>MAT <strong className="text-white">{activePlayer.matches || 0}</strong></span>
                  <span>RUNS <strong className="text-white">{activePlayer.runs || 0}</strong></span>
                  <span>AVG <strong className="text-white">{activePlayer.battingAverage || 0}</strong></span>
                  <span>SR <strong className="text-white">{activePlayer.strikeRate || 0}</strong></span>
                  <span>WKTS <strong className="text-white">{activePlayer.wickets || 0}</strong></span>
                  <span>ECON <strong className="text-white">{activePlayer.economyRate || 0}</strong></span>
                </div>
              </div>

              {/* Bid & Countdown Hero Box */}
              <div className="bg-[#0F1B33]/90 border border-slate-700/70 rounded-3xl p-7 xl:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="min-w-0">
                  <div className="text-sm xl:text-base text-slate-400 mb-1">
                    {auction.status === 'sold'
                      ? 'Final Winning Bid'
                      : auction.bidCount > 0
                        ? 'Current Highest Bid'
                        : 'Base Price'}
                  </div>
                  <div
                    key={auction.currentBidPaise}
                    className={`font-mono text-5xl xl:text-7xl font-extrabold tabular-nums animate-bid-flash ${
                      auction.status === 'sold' ? 'text-[#22C55E]' : 'text-white'
                    }`}
                  >
                    {formatMoney(auction.currentBidPaise, sym)}
                  </div>
                  <div className="mt-3 text-xl xl:text-3xl font-display font-bold truncate">
                    {auction.highestTeamName ? (
                      <span className="text-[#EAB308]">
                        {auction.status === 'sold' ? 'Sold to ' : 'Leading: '}
                        {auction.highestTeamName} ({auction.highestTeamShortName})
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        Base price {formatMoney(activePlayer.basePricePaise, sym)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Circular Countdown Timer */}
                <div className="relative w-32 h-32 xl:w-36 xl:h-36 shrink-0 self-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 128 128">
                    <circle cx="64" cy="64" r={radius} stroke="#1E2F4D" strokeWidth="10" fill="none" />
                    <circle
                      cx="64"
                      cy="64"
                      r={radius}
                      stroke={countdown.isUrgent || countdown.isExpired ? '#EF4444' : accent}
                      strokeWidth="10"
                      fill="none"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-100"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-4xl xl:text-5xl font-extrabold tabular-nums text-white">
                      {String(countdown.seconds).padStart(2, '0')}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {auction.status === 'paused' ? 'Paused' : 'Sec'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Bottom Team Purse Strip + Recent Sales Ticker */}
      <footer className="relative z-10 border-t border-slate-800/80 bg-[#0A1324]/95">
        {showPurse && teams.length > 0 && (
          <div className="px-8 xl:px-14 py-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
            {teams.map((t) => {
              const leading = auction?.highestTeamId === t.id && (auction?.bidCount || 0) > 0;
              return (
                <div
                  key={t.id}
                  className={`rounded-xl px-4 py-2.5 border ${
                    leading
                      ? 'bg-[#EAB308]/15 border-[#EAB308]'
                      : 'bg-[#111D35]/90 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-white truncate">
                      {t.shortName}
                    </span>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {t.squadCount}/{t.maxSquadSize}
                    </span>
                  </div>
                  <div className="font-mono text-lg xl:text-xl font-bold text-[#60A5FA] tabular-nums mt-0.5">
                    {formatMoneyCompact(t.remainingPursePaise, sym)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {recentSales.length > 0 && (
          <div className="px-8 xl:px-14 py-2.5 bg-[#060C18] border-t border-slate-800/70 flex items-center gap-6 overflow-x-auto text-xs xl:text-sm whitespace-nowrap">
            <span className="font-semibold text-[#22C55E] shrink-0">Recently Sold</span>
            {recentSales.map((s) => (
              <span key={s.id} className="text-slate-300 shrink-0">
                <strong className="text-white">{s.playerName}</strong> → {s.teamShortName}{' '}
                <span className="font-mono text-[#22C55E] font-semibold">
                  {formatMoneyCompact(s.salePricePaise, sym)}
                </span>
              </span>
            ))}
          </div>
        )}
      </footer>
    </div>
  );
}
