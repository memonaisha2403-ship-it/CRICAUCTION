import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdminLayout, type AdminSection } from './components/AdminLayout';
import { useTournaments, useTournamentLive } from './hooks/useTournamentData';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { TournamentsPage } from './pages/TournamentsPage';
import { PlayersPage } from './pages/PlayersPage';
import { TeamsPage } from './pages/TeamsPage';
import { OwnersPage } from './pages/OwnersPage';
import { PlayerCategoriesPage } from './pages/PlayerCategoriesPage';
import { BulkUploadPage } from './pages/BulkUploadPage';
import { SoldPlayersPage } from './pages/SoldPlayersPage';
import { UnsoldPlayersPage } from './pages/UnsoldPlayersPage';
import { AuctionSettingsPage } from './pages/AuctionSettingsPage';
import { LiveAuctioneerPage } from './pages/LiveAuctioneerPage';
import { AuctionHistoryPage } from './pages/AuctionHistoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TeamOwnerPortal } from './pages/TeamOwnerPortal';
import { PublicSpectatorPage } from './pages/PublicSpectatorPage';
import { DisplayScreenPage } from './pages/DisplayScreenPage';
import { ObsOverlayPage } from './pages/ObsOverlayPage';

function matchSpecialRoute(pathname: string):
  | { type: 'display'; auctionId: string }
  | { type: 'obs'; auctionId: string }
  | { type: 'public'; auctionId: string | null }
  | null {
  const displayMatch = pathname.match(/^\/auction\/([^/]+)\/display\/?$/);
  if (displayMatch) return { type: 'display', auctionId: decodeURIComponent(displayMatch[1]) };
  const obsMatch = pathname.match(/^\/auction\/([^/]+)\/obs\/?$/);
  if (obsMatch) return { type: 'obs', auctionId: decodeURIComponent(obsMatch[1]) };
  const pubMatch = pathname.match(/^\/auction\/([^/]+)\/?$/);
  if (pubMatch) return { type: 'public', auctionId: decodeURIComponent(pubMatch[1]) };
  if (pathname === '/public') return { type: 'public', auctionId: null };
  return null;
}

function AdminWorkspace({ onOpenPublic }: { onOpenPublic: (tournamentId: string | null) => void }) {
  const { user, profile, logout } = useAuth();
  const { tournaments } = useTournaments(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [section, setSection] = useState<AdminSection>('dashboard');

  useEffect(() => {
    if (!selectedId && tournaments.length > 0) {
      setSelectedId(tournaments[0].id);
    } else if (selectedId && tournaments.length > 0 && !tournaments.some((t) => t.id === selectedId)) {
      setSelectedId(tournaments[0].id);
    }
  }, [tournaments, selectedId]);

  const handleSelectSection = (next: AdminSection) => {
    if (next !== 'teams') setSelectedTeamId(null);
    setSection(next);
  };

  const { tournament, settings, teams, players, categories, auction, bids, sales, events } =
    useTournamentLive(selectedId, {
      includeEvents: section === 'history',
      includeAllBids: section === 'history' || section === 'reports' || section === 'teams',
      bidLimit: section === 'history' || section === 'reports' || section === 'teams' ? 250 : 60,
    });

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={handleSelectSection}
      tournaments={tournaments}
      selectedTournamentId={selectedId}
      onSelectTournament={(id) => {
        setSelectedId(id);
        setSelectedTeamId(null);
      }}
      userEmail={user?.email || ''}
      userName={profile?.displayName || user?.displayName || 'Auctioneer'}
      onOpenPublic={() => onOpenPublic(selectedId)}
      onSwitchAccount={async () => {
        await logout();
        window.history.pushState({}, '', '/');
      }}
      onLogout={async () => {
        await logout();
        window.history.pushState({}, '', '/');
      }}
    >
      {section === 'dashboard' && (
        <AdminDashboard
          tournaments={tournaments}
          tournament={tournament}
          teams={teams}
          players={players}
          sales={sales}
          onNavigate={handleSelectSection}
          onSelectTournament={setSelectedId}
        />
      )}
      {(section === 'tournaments' || section === 'create-tournament') && (
        <TournamentsPage
          tournaments={tournaments}
          selectedTournamentId={selectedId}
          onSelectTournament={setSelectedId}
          mode={section === 'create-tournament' ? 'create' : 'list'}
          onModeChange={(m) => setSection(m === 'create' ? 'create-tournament' : 'tournaments')}
          onOpenTournament={(id) => {
            setSelectedId(id);
            setSection('dashboard');
          }}
        />
      )}
      {(section === 'teams' || section === 'add-team') && (
        <TeamsPage
          tournament={tournament}
          settings={settings}
          teams={teams}
          players={players}
          bids={bids}
          sales={sales}
          mode={section === 'add-team' ? 'create' : 'list'}
          onModeChange={(m) => setSection(m === 'create' ? 'add-team' : 'teams')}
          selectedTeamId={selectedTeamId}
          onSelectTeam={setSelectedTeamId}
          onManageOwner={() => handleSelectSection('owners')}
        />
      )}
      {(section === 'players' || section === 'add-player') && (
        <PlayersPage
          tournament={tournament}
          players={players}
          categories={categories}
          mode={section === 'add-player' ? 'create' : 'list'}
          onModeChange={(m) => setSection(m === 'create' ? 'add-player' : 'players')}
          onOpenBulkUpload={() => handleSelectSection('bulk-upload')}
        />
      )}
      {section === 'bulk-upload' && (
        <BulkUploadPage
          tournament={tournament}
          players={players}
          onDone={() => handleSelectSection('players')}
        />
      )}
      {section === 'owners' && (
        <OwnersPage tournament={tournament} teams={teams} />
      )}
      {section === 'categories' && (
        <PlayerCategoriesPage
          tournament={tournament}
          settings={settings}
          categories={categories}
          players={players}
        />
      )}
      {section === 'auction-settings' && (
        <AuctionSettingsPage tournament={tournament} settings={settings} teams={teams} />
      )}
      {section === 'live-auction' && (
        <LiveAuctioneerPage
          tournament={tournament}
          settings={settings}
          auction={auction}
          teams={teams}
          players={players}
          bids={bids}
        />
      )}
      {section === 'sold-players' && (
        <SoldPlayersPage
          tournament={tournament}
          players={players}
          teams={teams}
          sales={sales}
        />
      )}
      {section === 'unsold-players' && (
        <UnsoldPlayersPage
          tournament={tournament}
          players={players}
          onOpenLiveAuction={() => handleSelectSection('live-auction')}
        />
      )}
      {section === 'history' && (
        <AuctionHistoryPage
          tournament={tournament}
          players={players}
          teams={teams}
          bids={bids}
          events={events}
        />
      )}
      {section === 'reports' && (
        <ReportsPage
          tournaments={tournaments}
          tournament={tournament}
          players={players}
          teams={teams}
          bids={bids}
          sales={sales}
        />
      )}
      {section === 'settings' && (
        <SettingsPage tournament={tournament} onSelectTournament={setSelectedId} />
      )}
    </AdminLayout>
  );
}

function AppRouter() {
  const { user, role, authReady, logout } = useAuth();
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [viewingPublic, setViewingPublic] = useState(false);
  const [publicTournamentId, setPublicTournamentId] = useState<string | null>(null);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleFullLogout = async () => {
    setViewingPublic(false);
    setPublicTournamentId(null);
    await logout();
    window.history.pushState({}, '', '/');
    setPathname('/');
  };

  const special = matchSpecialRoute(pathname);
  if (special?.type === 'display') {
    return <DisplayScreenPage auctionId={special.auctionId} />;
  }
  if (special?.type === 'obs') {
    return <ObsOverlayPage auctionId={special.auctionId} />;
  }
  if (special?.type === 'public') {
    return (
      <PublicSpectatorPage
        initialTournamentId={special.auctionId}
        isSignedIn={Boolean(user)}
        onLogout={handleFullLogout}
        backLabel={user ? (role === 'admin' ? 'Back to Admin' : role === 'owner' ? 'Back to Team Desk' : 'Switch Account') : 'Sign In'}
        onBackToLogin={() => {
          window.history.pushState({}, '', '/');
          setPathname('/');
          setViewingPublic(false);
        }}
      />
    );
  }

  if (viewingPublic) {
    return (
      <PublicSpectatorPage
        initialTournamentId={publicTournamentId}
        isSignedIn={Boolean(user)}
        onLogout={handleFullLogout}
        backLabel={user ? (role === 'admin' ? 'Back to Admin' : 'Back to Team Desk') : 'Back to Sign In'}
        onBackToLogin={() => setViewingPublic(false)}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#091020] text-slate-300 flex items-center justify-center text-sm">
        Initializing CrestBid…
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onEnterPublic={() => {
          setPublicTournamentId(null);
          setViewingPublic(true);
        }}
      />
    );
  }

  if (role === 'admin') {
    return (
      <AdminWorkspace
        onOpenPublic={(tid) => {
          setPublicTournamentId(tid);
          setViewingPublic(true);
        }}
      />
    );
  }

  if (role === 'owner') {
    return (
      <TeamOwnerPortal
        onOpenPublic={(tid) => {
          setPublicTournamentId(tid);
          setViewingPublic(true);
        }}
        onLogout={handleFullLogout}
      />
    );
  }

  // Signed-in spectator without admin or owner assignment sees public live auction view
  return (
    <PublicSpectatorPage
      initialTournamentId={publicTournamentId}
      isSignedIn
      onLogout={handleFullLogout}
      backLabel="Switch Panel / Login"
      onBackToLogin={handleFullLogout}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
