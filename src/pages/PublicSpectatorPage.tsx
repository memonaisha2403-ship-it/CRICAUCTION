import { useMemo, useState } from 'react';
import { Monitor, Radio, Clock, ArrowLeft, LogOut, Search } from 'lucide-react';
import { useTournaments, useTournamentLive } from '../hooks/useTournamentData';
import { useCountdown } from '../hooks/useCountdown';
import { formatMoney } from '../lib/money';
import { BrandMark } from '../components/BrandMark';
import { PlayerImage } from '../components/PlayerImage';

interface PublicSpectatorPageProps {
  initialTournamentId?: string | null;
  onBackToLogin?: () => void;
  backLabel?: string;
  isSignedIn?: boolean;
  onLogout?: () => void;
}

export function PublicSpectatorPage({
  initialTournamentId = null,
  onBackToLogin,
  backLabel = 'Back',
  isSignedIn = false,
  onLogout,
}: PublicSpectatorPageProps) {
  const { tournaments, loading: tLoading } = useTournaments(false);
  const [pickedId, setPickedId] = useState<string | null>(initialTournamentId);
  const activeId = pickedId || tournaments[0]?.id || null;
  const [tab, setTab] = useState<'live' | 'players' | 'sold' | 'unsold' | 'teams'>('live');
  const [playerSearch, setPlayerSearch] = useState('');
  const [playerStatusFilter, setPlayerStatusFilter] = useState<'All' | 'Yet to Auction' | 'Sold' | 'Unsold'>('All');

  const { tournament, teams, players, auction, bids } = useTournamentLive(activeId, {
    includeAllBids: false,
    bidLimit: 40,
  });

  const countdown = useCountdown(auction);
  const sym = tournament?.currencySymbol || '₹';
  const showPurse = tournament?.publicShowPurse ?? true;

  const activePlayer = useMemo(() => {
    if (!auction?.currentPlayerId) return null;
    return players.find((p) => p.id === auction.currentPlayerId) || null;
  }, [auction?.currentPlayerId, players]);

  const soldPlayers = useMemo(() => players.filter((p) => p.auctionStatus === 'Sold'), [players]);
  const unsoldPlayers = useMemo(() => players.filter((p) => p.auctionStatus === 'Unsold'), [players]);
  const remainingPlayers = useMemo(
    () => players.filter((p) => !['Sold', 'Unsold', 'Withdrawn'].includes(p.auctionStatus)),
    [players]
  );
  const totalSpendPaise = useMemo(
    () => teams.reduce((s, t) => s + (t.spentPaise || 0) + (t.retentionCostPaise || 0), 0),
    [teams]
  );
  const filteredRoster = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return players.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.role.toLowerCase().includes(q)) return false;
      if (playerStatusFilter === 'Sold') return p.auctionStatus === 'Sold';
      if (playerStatusFilter === 'Unsold') return p.auctionStatus === 'Unsold';
      if (playerStatusFilter === 'Yet to Auction') {
        return !['Sold', 'Unsold', 'Withdrawn'].includes(p.auctionStatus);
      }
      return true;
    });
  }, [players, playerSearch, playerStatusFilter]);

  return (
    <div className="min-h-screen bg-[#091020] text-[#F8FAFC] flex flex-col">
      <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/80 bg-[#0B1426]/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToLogin && (
            <button
              type="button"
              onClick={onBackToLogin}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
          )}
          <BrandMark compact />
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          {[
            { id: 'live' as const, label: 'Live' },
            { id: 'players' as const, label: `Players (${players.length})` },
            { id: 'sold' as const, label: `Sold (${soldPlayers.length})` },
            { id: 'unsold' as const, label: `Unsold (${unsoldPlayers.length})` },
            { id: 'teams' as const, label: `Teams (${teams.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap cursor-pointer transition-colors ${
                tab === item.id ? 'text-white font-semibold' : 'hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {tournaments.length > 1 && (
            <select
              aria-label="Choose tournament"
              value={activeId || ''}
              onChange={(e) => setPickedId(e.target.value)}
              className="bg-[#132038] border border-slate-700 text-xs text-white rounded-lg px-2.5 py-2 max-w-[160px]"
            >
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          {activeId && (
            <a
              href={`/auction/${activeId}/display`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">LED View</span>
            </a>
          )}
          {isSignedIn && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#2B1217] hover:bg-[#3F1A22] border border-[#DC2626]/40 text-red-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {tLoading ? (
          <div className="py-24 text-center text-slate-400">Loading live tournaments…</div>
        ) : !tournament ? (
          <div className="bg-[#111D35] border border-slate-800 rounded-xl p-12 text-center">
            <h1 className="font-display text-2xl font-bold text-white mb-2">
              No Public Auctions Live Right Now
            </h1>
            <p className="text-sm text-slate-400">
              When an organizer publishes a tournament, live player cards and bids will stream here automatically.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">
                  Season {tournament.season} · {tournament.venue || 'Live Broadcast'} · Read-only Spectator View
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-white mt-0.5">
                  {tournament.name}
                </h1>
              </div>
              {activeId && (
                <a
                  href={`/auction/${activeId}/obs`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white self-start sm:self-auto"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>OBS Overlay Source</span>
                </a>
              )}
            </div>

            {/* Quick Spectator Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#111D35] border border-slate-800 rounded-xl px-4 py-3">
                <div className="text-[11px] text-slate-400">Players</div>
                <div className="font-mono text-lg font-bold text-white tabular-nums">
                  {players.length}{' '}
                  <span className="text-xs font-normal text-slate-400">({remainingPlayers.length} left)</span>
                </div>
              </div>
              <div className="bg-[#111D35] border border-slate-800 rounded-xl px-4 py-3">
                <div className="text-[11px] text-slate-400">Sold</div>
                <div className="font-mono text-lg font-bold text-[#22C55E] tabular-nums">{soldPlayers.length}</div>
              </div>
              <div className="bg-[#111D35] border border-slate-800 rounded-xl px-4 py-3">
                <div className="text-[11px] text-slate-400">Unsold</div>
                <div className="font-mono text-lg font-bold text-[#EF4444] tabular-nums">{unsoldPlayers.length}</div>
              </div>
              {showPurse ? (
                <div className="bg-[#111D35] border border-slate-800 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-slate-400">Total Spend</div>
                  <div className="font-mono text-lg font-bold text-[#EAB308] tabular-nums">
                    {formatMoney(totalSpendPaise, sym)}
                  </div>
                </div>
              ) : (
                <div className="bg-[#111D35] border border-slate-800 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-slate-400">Teams</div>
                  <div className="font-mono text-lg font-bold text-[#60A5FA] tabular-nums">{teams.length}</div>
                </div>
              )}
            </div>

            {/* Mobile tabs */}
            <div className="grid grid-cols-5 gap-1 p-1 bg-[#111D35] rounded-lg md:hidden">
              {[
                { id: 'live' as const, label: 'Live' },
                { id: 'players' as const, label: 'Players' },
                { id: 'sold' as const, label: 'Sold' },
                { id: 'unsold' as const, label: 'Unsold' },
                { id: 'teams' as const, label: 'Teams' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-2 text-[11px] font-semibold rounded cursor-pointer ${
                    tab === item.id ? 'bg-[#2563EB] text-white' : 'text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'live' && (
              <div className="grid lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 bg-[#111D35] border border-slate-800 rounded-2xl overflow-hidden grid sm:grid-cols-12">
                  {!activePlayer || !auction ? (
                    <div className="sm:col-span-12 p-16 text-center text-slate-400">
                      Waiting for the auctioneer to open the next player on stage.
                    </div>
                  ) : (
                    <>
                      <div className="sm:col-span-5 relative aspect-[3/4] sm:aspect-auto min-h-[300px] bg-[#0B1426]">
                        <PlayerImage
                          src={activePlayer.photoUrl}
                          alt={activePlayer.name}
                          fallbackLabel={activePlayer.name}
                          className="w-full h-full"
                        />
                        {auction.status === 'sold' && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <span className="animate-sold-stamp border-4 border-[#22C55E] text-[#22C55E] bg-[#091020]/90 font-display text-4xl font-extrabold px-6 py-2 rounded-xl">
                              SOLD
                            </span>
                          </div>
                        )}
                        {auction.status === 'unsold' && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <span className="animate-sold-stamp border-4 border-[#EF4444] text-[#EF4444] bg-[#091020]/90 font-display text-4xl font-extrabold px-6 py-2 rounded-xl">
                              UNSOLD
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-6">
                        <div>
                          <div className="text-xs text-slate-400 mb-1">
                            #{activePlayer.jerseyNumber} · {activePlayer.role} · {activePlayer.category} · {activePlayer.country}
                          </div>
                          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
                            {activePlayer.name}
                          </h2>
                          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                            <div className="bg-[#0B1426] rounded-lg py-2.5">
                              <div className="text-[10px] text-slate-400">Matches</div>
                              <div className="font-mono text-sm font-bold text-white tabular-nums">{activePlayer.matches || 0}</div>
                            </div>
                            <div className="bg-[#0B1426] rounded-lg py-2.5">
                              <div className="text-[10px] text-slate-400">Runs</div>
                              <div className="font-mono text-sm font-bold text-white tabular-nums">{activePlayer.runs || 0}</div>
                            </div>
                            <div className="bg-[#0B1426] rounded-lg py-2.5">
                              <div className="text-[10px] text-slate-400">Wickets</div>
                              <div className="font-mono text-sm font-bold text-white tabular-nums">{activePlayer.wickets || 0}</div>
                            </div>
                          </div>
                        </div>

                        <div className="pt-4 border-t border-slate-800/80 space-y-3">
                          <div className="flex items-end justify-between gap-3">
                            <div>
                              <div className="text-xs text-slate-400">
                                {auction.bidCount > 0 ? 'Current Highest Bid' : 'Base Price'}
                              </div>
                              <div
                                key={auction.currentBidPaise}
                                className="font-mono text-4xl font-bold text-white tabular-nums animate-bid-flash"
                              >
                                {formatMoney(auction.currentBidPaise, sym)}
                              </div>
                              <div className="text-sm font-semibold text-[#EAB308] mt-1">
                                {auction.highestTeamName || 'Awaiting opening bid'}
                              </div>
                            </div>
                            <div className={`inline-flex items-center gap-1.5 font-mono text-3xl font-bold tabular-nums ${countdown.isUrgent ? 'text-[#EF4444]' : 'text-[#60A5FA]'}`}>
                              <Clock className="w-5 h-5" />
                              <span>{String(countdown.seconds).padStart(2, '0')}s</span>
                            </div>
                          </div>
                          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-100 ${countdown.isUrgent ? 'bg-[#EF4444]' : 'bg-[#2563EB]'}`}
                              style={{ width: `${Math.round(countdown.progress * 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Live Bid Ticker */}
                <div className="lg:col-span-4 bg-[#111D35] border border-slate-800 rounded-2xl p-5">
                  <h3 className="font-display text-lg font-bold text-white mb-3">Recent Accepted Bids</h3>
                  {bids.length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">No bids recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-800/80 max-h-[340px] overflow-y-auto">
                      {bids.slice(0, 12).map((b, idx) => (
                        <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className={`font-semibold truncate ${idx === 0 ? 'text-[#EAB308]' : 'text-white'}`}>
                              {b.teamName}
                            </div>
                            <div className="text-slate-400 truncate">{b.playerName}</div>
                          </div>
                          <div className="font-mono font-bold text-white tabular-nums shrink-0">
                            {formatMoney(b.amountPaise, sym)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'players' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={playerSearch}
                      onChange={(e) => setPlayerSearch(e.target.value)}
                      placeholder="Search player name or role…"
                      className="w-full pl-9 pr-3 py-2 bg-[#111D35] border border-slate-700/80 rounded-lg text-sm text-white placeholder:text-slate-500"
                    />
                  </div>
                  <select
                    value={playerStatusFilter}
                    onChange={(e) =>
                      setPlayerStatusFilter(e.target.value as 'All' | 'Yet to Auction' | 'Sold' | 'Unsold')
                    }
                    className="px-3 py-2 bg-[#111D35] border border-slate-700/80 rounded-lg text-xs text-white"
                  >
                    <option value="All">All ({players.length})</option>
                    <option value="Yet to Auction">Upcoming ({remainingPlayers.length})</option>
                    <option value="Sold">Sold ({soldPlayers.length})</option>
                    <option value="Unsold">Unsold ({unsoldPlayers.length})</option>
                  </select>
                </div>

                {filteredRoster.length === 0 ? (
                  <p className="py-12 text-center text-slate-400 text-sm">No players match your search.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredRoster.map((p) => (
                      <div key={p.id} className="bg-[#111D35] border border-slate-800 rounded-xl p-3.5 flex items-center gap-3.5">
                        <PlayerImage
                          src={p.photoUrl}
                          alt={p.name}
                          fallbackLabel={p.name}
                          className="w-16 h-20 rounded-lg shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="font-semibold text-white truncate">{p.name}</div>
                          <div className="text-xs text-slate-400 truncate">
                            {p.role}{p.category ? ` · ${p.category}` : ''}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                            <span className="font-mono text-slate-300 tabular-nums">
                              Base {formatMoney(p.basePricePaise, sym)}
                            </span>
                            {p.auctionStatus === 'Sold' ? (
                              <span className="font-mono font-bold text-[#22C55E] tabular-nums">
                                Sold {showPurse ? formatMoney(p.soldPricePaise || 0, sym) : ''}
                              </span>
                            ) : p.auctionStatus === 'Unsold' ? (
                              <span className="font-semibold text-[#EF4444]">Unsold</span>
                            ) : (
                              <span className="font-medium text-[#60A5FA]">Upcoming</span>
                            )}
                          </div>
                          {p.auctionStatus === 'Sold' && p.soldToTeamName && (
                            <div className="text-[11px] text-[#EAB308] truncate">{p.soldToTeamName}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'sold' && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {soldPlayers.length === 0 ? (
                  <p className="col-span-full py-12 text-center text-slate-400">No players sold yet.</p>
                ) : (
                  soldPlayers.map((p) => (
                    <div key={p.id} className="bg-[#111D35] border border-slate-800 rounded-xl p-4 flex items-center gap-3.5">
                      <PlayerImage src={p.photoUrl} alt={p.name} className="w-14 h-16 rounded-lg shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-white truncate">{p.name}</div>
                        <div className="text-xs text-slate-400">{p.role} · {p.soldToTeamName}</div>
                        <div className="font-mono text-sm font-bold text-[#22C55E] tabular-nums mt-1">
                          {formatMoney(p.soldPricePaise || 0, sym)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'unsold' && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {unsoldPlayers.length === 0 ? (
                  <p className="col-span-full py-12 text-center text-slate-400">No unsold players.</p>
                ) : (
                  unsoldPlayers.map((p) => (
                    <div key={p.id} className="bg-[#111D35] border border-slate-800 rounded-xl p-4 flex items-center gap-3.5">
                      <PlayerImage src={p.photoUrl} alt={p.name} className="w-14 h-16 rounded-lg shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-white truncate">{p.name}</div>
                        <div className="text-xs text-slate-400">{p.role} · {p.category}</div>
                        <div className="font-mono text-xs text-[#EF4444] mt-1">
                          Unsold · Base {formatMoney(p.basePricePaise, sym)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'teams' && (
              <div className="grid md:grid-cols-2 gap-5">
                {teams.map((t) => {
                  const squad = players.filter((p) => p.auctionStatus === 'Sold' && p.soldToTeamId === t.id);
                  return (
                    <div key={t.id} className="bg-[#111D35] border border-slate-800 rounded-xl p-5 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {t.logoUrl ? (
                            <PlayerImage
                              src={t.logoUrl}
                              alt={t.name}
                              className="w-11 h-11 rounded-lg shrink-0 bg-[#0B1426]"
                            />
                          ) : (
                            <div
                              className="w-11 h-11 rounded-lg flex items-center justify-center font-display font-bold text-white shrink-0"
                              style={{ backgroundColor: t.primaryColor || '#2563EB' }}
                            >
                              {t.shortName}
                            </div>
                          )}
                          <div>
                            <h3 className="font-display text-lg font-bold text-white">{t.name}</h3>
                            <p className="text-xs text-slate-400">
                              Squad {t.squadCount}/{t.maxSquadSize}
                              {showPurse ? ` · Spent ${formatMoney((t.spentPaise || 0) + (t.retentionCostPaise || 0), sym)}` : ''}
                            </p>
                          </div>
                        </div>
                        {showPurse && (
                          <div className="text-right">
                            <div className="text-[10px] text-slate-400">Remaining Purse</div>
                            <div className="font-mono text-base font-bold text-[#60A5FA] tabular-nums">
                              {formatMoney(t.remainingPursePaise, sym)}
                            </div>
                          </div>
                        )}
                      </div>
                      {squad.length > 0 && (
                        <div className="divide-y divide-slate-800/80 pt-2 border-t border-slate-800/80">
                          {squad.map((p) => (
                            <div key={p.id} className="py-1.5 flex items-center justify-between text-xs">
                              <span className="text-slate-200">{p.name} ({p.role})</span>
                              {showPurse && (
                                <span className="font-mono text-[#22C55E] tabular-nums">
                                  {formatMoney(p.soldPricePaise || 0, sym)}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
