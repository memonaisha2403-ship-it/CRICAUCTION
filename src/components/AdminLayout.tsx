import { useState } from 'react';
import {
  LayoutDashboard,
  Trophy,
  PlusSquare,
  Shield,
  ShieldPlus,
  Users,
  UserPlus,
  Upload,
  UserCheck,
  Tags,
  SlidersHorizontal,
  Gavel,
  BadgeCheck,
  RotateCcw,
  History,
  FileSpreadsheet,
  Tv,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { Tournament } from '../types/auction';

export type AdminSection =
  | 'dashboard'
  | 'tournaments'
  | 'create-tournament'
  | 'teams'
  | 'add-team'
  | 'players'
  | 'add-player'
  | 'bulk-upload'
  | 'owners'
  | 'categories'
  | 'auction-settings'
  | 'live-auction'
  | 'sold-players'
  | 'unsold-players'
  | 'history'
  | 'reports'
  | 'settings';

interface AdminLayoutProps {
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  tournaments: Tournament[];
  selectedTournamentId: string | null;
  onSelectTournament: (id: string) => void;
  userEmail: string;
  userName: string;
  onOpenPublic: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tournaments', label: 'Tournament Management', icon: Trophy },
  { id: 'create-tournament', label: 'Create Tournament', icon: PlusSquare },
  { id: 'teams', label: 'Team Management', icon: Shield },
  { id: 'add-team', label: 'Add New Team', icon: ShieldPlus },
  { id: 'players', label: 'Player Management', icon: Users },
  { id: 'add-player', label: 'Add New Player', icon: UserPlus },
  { id: 'bulk-upload', label: 'Bulk Player Upload', icon: Upload },
  { id: 'owners', label: 'Team Owner Management', icon: UserCheck },
  { id: 'categories', label: 'Player Categories', icon: Tags },
  { id: 'auction-settings', label: 'Auction Settings', icon: SlidersHorizontal },
  { id: 'live-auction', label: 'Live Auction', icon: Gavel },
  { id: 'sold-players', label: 'Sold Players', icon: BadgeCheck },
  { id: 'unsold-players', label: 'Unsold Players', icon: RotateCcw },
  { id: 'history', label: 'Auction History', icon: History },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminLayout({
  activeSection,
  onSelectSection,
  tournaments,
  selectedTournamentId,
  onSelectTournament,
  userEmail,
  userName,
  onOpenPublic,
  onSwitchAccount,
  onLogout,
  children,
}: AdminLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedTournament = tournaments.find((t) => t.id === selectedTournamentId) || null;
  const activeLabel = NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Dashboard';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0C1527] border-r border-slate-800/80 w-[264px]">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <BrandMark compact />
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white p-1 cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setDrawerOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#2563EB]/18 text-[#60A5FA]'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <div className="my-3 border-t border-slate-800/80" />

        <button
          type="button"
          onClick={() => {
            onOpenPublic();
            setDrawerOpen(false);
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800/60 hover:text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Tv className="w-4 h-4 shrink-0" />
          <span>Public Auction Page</span>
        </button>
      </nav>

      <div className="p-3 border-t border-slate-800/80 shrink-0">
        <div className="px-3 py-2 mb-1">
          <div className="text-sm font-semibold text-white truncate">{userName || 'Auctioneer'}</div>
          <div className="text-xs text-slate-400 truncate">{userEmail}</div>
        </div>
        <button
          type="button"
          onClick={onSwitchAccount}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800/60 hover:text-white rounded-lg transition-colors cursor-pointer mb-0.5"
        >
          <UserCheck className="w-4 h-4 shrink-0" />
          <span>Switch Panel / Account</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-red-300 hover:bg-red-950/40 hover:text-red-200 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#091020] text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/70" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/80 bg-[#0B1426]/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800/70 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {selectedTournament ? selectedTournament.name : 'Workspace'}
              </span>
              {selectedTournament && (
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">/</span>
              )}
              <span className="font-display font-semibold text-white truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {tournaments.length > 0 && (
              <select
                aria-label="Active tournament"
                value={selectedTournamentId || ''}
                onChange={(e) => onSelectTournament(e.target.value)}
                className="max-w-[210px] bg-[#132038] border border-slate-700/70 text-slate-100 text-xs sm:text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.season})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => onSelectSection('live-auction')}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gavel className="w-4 h-4" />
              <span>Control Room</span>
            </button>
            <button
              type="button"
              onClick={onOpenPublic}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Open Public Spectator View"
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Spectator View</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#2B1217] hover:bg-[#3F1A22] border border-[#DC2626]/40 text-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Logout and switch panel"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
