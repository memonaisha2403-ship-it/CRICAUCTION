import { useState } from 'react';
import { Shield, Users, Tv, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from '../components/BrandMark';
import { PORTRAIT_ASSETS } from '../types/auction';

interface LoginPageProps {
  onEnterPublic: () => void;
}

type LoginTab = 'admin' | 'owner' | 'public';

export function LoginPage({ onEnterPublic }: LoginPageProps) {
  const { signInWithGoogle, signInWithEmail, authError, clearAuthError } = useAuth();
  const [tab, setTab] = useState<LoginTab>('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch {
      // Displayed via authError
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch {
      // Displayed via authError
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#091020] text-[#F8FAFC] flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="h-16 px-6 lg:px-10 border-b border-slate-800/80 flex items-center justify-between gap-8">
        <BrandMark />
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={() => {
              setTab('admin');
              clearAuthError();
            }}
            className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Auctioneer
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('owner');
              clearAuthError();
            }}
            className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Team Owners
          </button>
          <button
            type="button"
            onClick={onEnterPublic}
            className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Live Feed
          </button>
        </nav>
        <button
          type="button"
          onClick={onEnterPublic}
          className="px-4 py-2 text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Watch Live
        </button>
      </header>

      <main className="flex-1 grid lg:grid-cols-12 items-stretch">
        {/* Hero Column */}
        <section className="lg:col-span-7 relative overflow-hidden flex items-end min-h-[340px] lg:min-h-[calc(100vh-4rem)]">
          <img
            src={PORTRAIT_ASSETS.StadiumHero}
            alt="Illuminated cricket stadium at night"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#091020] via-[#091020]/70 to-[#091020]/35" />
          <div className="relative z-10 p-8 sm:p-12 lg:p-16 max-w-2xl">
            <p className="text-xs font-medium tracking-wider text-[#60A5FA] mb-3">
              Live cricket auction platform
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.08] text-white text-balance mb-5">
              Every bid synchronized. Every purse verified.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl mb-8">
              Run professional cricket player auctions across auctioneer desks, mobile team owner
              paddles, spectator pages, and 16:9 LED broadcast screens in real time.
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300">
              <span>Atomic concurrent bidding</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Integer paise purse math</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Audited sale history</span>
            </div>
          </div>
        </section>

        {/* Auth Column */}
        <section className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#0B1426] border-t lg:border-t-0 lg:border-l border-slate-800/80">
          <div className="w-full max-w-md">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mb-2">
              Sign in to CrestBid
            </h2>
            <p className="text-sm text-slate-400 mb-6">
              Select your portal to access live bidding, auction management, or spectator view.
            </p>

            {/* Segmented portal switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#132038] rounded-lg mb-6">
              {[
                { id: 'admin' as LoginTab, label: 'Admin', icon: Shield },
                { id: 'owner' as LoginTab, label: 'Team Owner', icon: Users },
                { id: 'public' as LoginTab, label: 'Spectator', icon: Tv },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      clearAuthError();
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {tab === 'public' ? (
              <div className="bg-[#111D35] border border-slate-800 rounded-xl p-6">
                <h3 className="font-display text-lg font-semibold text-white mb-2">
                  Public spectator access
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed mb-6">
                  Watch the live auction player card, current highest bid, countdown timer, sold
                  lists, and team squads without creating an account. Bidding is strictly read-only.
                </p>
                <button
                  type="button"
                  onClick={onEnterPublic}
                  className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <span>Open Live Auction Page</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {authError && (
                  <div className="p-3.5 rounded-lg bg-[#2B1217] border border-[#DC2626]/60 text-sm text-red-100 leading-snug">
                    {authError}
                  </div>
                )}

                <div className="text-xs text-slate-400 leading-relaxed">
                  {tab === 'admin'
                    ? 'Sign in with your verified administrator Google account to manage tournaments, teams, players, and run the live auctioneer room.'
                    : 'Sign in with the verified email assigned to your team by the tournament administrator. Your dashboard links automatically to your franchise.'}
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span>{busy ? 'Connecting…' : 'Continue with Google'}</span>
                </button>

                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <div className="flex-1 border-t border-slate-800" />
                  <span>or email & password</span>
                  <div className="flex-1 border-t border-slate-800" />
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@franchise.com"
                      className="w-full px-3.5 py-2.5 bg-[#111D35] border border-slate-700/70 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPass ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full px-3.5 py-2.5 pr-10 bg-[#111D35] border border-slate-700/70 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'Signing in…' : 'Sign in'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
