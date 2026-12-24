import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getCountFromServer,
  query,
  where,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { Plus, Pencil, Trash2, Upload, Sparkles, ArrowLeft, Calendar, MapPin, Users, Shield } from 'lucide-react';
import {
  db,
  auth,
  makeSafeId,
  uploadImageAsset,
  cropAndResizeImage,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { paiseToRupees, rupeesToPaise, formatMoney } from '../lib/money';
import { seedDemoTournament } from '../lib/demoSeed';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlayerImage } from '../components/PlayerImage';
import { useToast } from '../components/Toast';
import { PORTRAIT_ASSETS, type Tournament, type TournamentStatus } from '../types/auction';

interface TournamentsPageProps {
  tournaments: Tournament[];
  selectedTournamentId: string | null;
  onSelectTournament: (id: string) => void;
  mode?: 'list' | 'create';
  onModeChange?: (mode: 'list' | 'create') => void;
  onOpenTournament?: (id: string) => void;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  GBP: '£',
  AUD: 'A$',
  EUR: '€',
};

const TOURNAMENT_STATUSES: TournamentStatus[] = [
  'Draft',
  'Registration Open',
  'Ready for Auction',
  'Auction Live',
  'Completed',
];

function statusTone(status: TournamentStatus): string {
  switch (status) {
    case 'Auction Live':
    case 'Live':
      return 'text-[#22C55E]';
    case 'Ready for Auction':
    case 'Ready':
      return 'text-[#60A5FA]';
    case 'Registration Open':
      return 'text-[#EAB308]';
    case 'Completed':
      return 'text-slate-300';
    default:
      return 'text-slate-400';
  }
}

export function TournamentsPage({
  tournaments,
  selectedTournamentId,
  onSelectTournament,
  mode = 'list',
  onModeChange,
  onOpenTournament,
}: TournamentsPageProps) {
  const { notify } = useToast();
  const [formOpen, setFormOpen] = useState(mode === 'create');
  const [editing, setEditing] = useState<Tournament | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Tournament | null>(null);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Record<string, { teams: number; players: number }>>({});

  // Form fields
  const [name, setName] = useState('');
  const [season, setSeason] = useState(String(new Date().getFullYear() + 1));
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [auctionDate, setAuctionDate] = useState('');
  const [maxTeams, setMaxTeams] = useState('8');
  const [maxPlayers, setMaxPlayers] = useState('120');
  const [minSquadSize, setMinSquadSize] = useState('11');
  const [maxSquadSize, setMaxSquadSize] = useState('18');
  const [startingPurseRupees, setStartingPurseRupees] = useState('1000000');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [status, setStatus] = useState<TournamentStatus>('Draft');
  const [accentColor, setAccentColor] = useState('#2563EB');
  const [logoUrl, setLogoUrl] = useState<string>(PORTRAIT_ASSETS.Trophy);
  const [bannerUrl, setBannerUrl] = useState<string>('');
  const [isPublic, setIsPublic] = useState(true);
  const [publicShowPurse, setPublicShowPurse] = useState(true);
  const [logoUploading, setLogoUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setSeason('2027');
    setLocation('');
    setStartDate('');
    setEndDate('');
    setAuctionDate('');
    setMaxTeams('8');
    setMaxPlayers('120');
    setMinSquadSize('11');
    setMaxSquadSize('18');
    setStartingPurseRupees('1000000');
    setDescription('');
    setCurrency('INR');
    setStatus('Draft');
    setAccentColor('#2563EB');
    setLogoUrl(PORTRAIT_ASSETS.Trophy);
    setBannerUrl('');
    setIsPublic(true);
    setPublicShowPurse(true);
  };

  useEffect(() => {
    if (mode === 'create') {
      resetForm();
      setFormOpen(true);
    } else {
      setFormOpen(false);
      setEditing(null);
    }
  }, [mode]);

  useEffect(() => {
    let active = true;
    const loadCounts = async () => {
      const next: Record<string, { teams: number; players: number }> = {};
      await Promise.all(
        tournaments.map(async (t) => {
          try {
            const [teamCountSnap, playerCountSnap] = await Promise.all([
              getCountFromServer(query(collection(db, 'teams'), where('tournamentId', '==', t.id))),
              getCountFromServer(query(collection(db, 'players'), where('tournamentId', '==', t.id))),
            ]);
            next[t.id] = {
              teams: teamCountSnap.data().count,
              players: playerCountSnap.data().count,
            };
          } catch {
            next[t.id] = { teams: 0, players: 0 };
          }
        })
      );
      if (active) setCounts(next);
    };
    if (tournaments.length > 0 && !formOpen) {
      void loadCounts();
    }
    return () => {
      active = false;
    };
  }, [tournaments, formOpen]);

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
    onModeChange?.('create');
  };

  const openEdit = (t: Tournament) => {
    setEditing(t);
    setName(t.name);
    setSeason(t.season);
    setLocation(t.location || t.venue || '');
    setStartDate(t.startDate || '');
    setEndDate(t.endDate || '');
    setAuctionDate(t.auctionDate || '');
    setMaxTeams(String(t.maxTeams ?? 8));
    setMaxPlayers(String(t.maxPlayers ?? 120));
    setMinSquadSize(String(t.minSquadSize ?? 11));
    setMaxSquadSize(String(t.maxSquadSize ?? 18));
    setStartingPurseRupees(String(paiseToRupees(t.startingPursePaise ?? 100000000)));
    setDescription(t.description || '');
    setCurrency(t.currency || 'INR');
    setStatus(t.status);
    setAccentColor(t.accentColor || '#2563EB');
    setLogoUrl(t.logoUrl || '');
    setBannerUrl(t.bannerUrl || '');
    setIsPublic(t.isPublic);
    setPublicShowPurse(t.publicShowPurse);
    setFormOpen(true);
  };

  const handleCloseForm = () => {
    setFormOpen(false);
    setEditing(null);
    onModeChange?.('list');
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploading(true);
    try {
      const { blob } = await cropAndResizeImage(file, 400, 400);
      const url = await uploadImageAsset(blob, 'tournaments', editing?.id || 'logo');
      setLogoUrl(url);
      notify('Tournament logo uploaded to cloud storage.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    } finally {
      setLogoUploading(false);
      e.target.value = '';
    }
  };

  const handleBannerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBannerUploading(true);
    try {
      const { blob } = await cropAndResizeImage(file, 1200, 400);
      const url = await uploadImageAsset(blob, 'tournaments', `${editing?.id || 'banner'}_bg`);
      setBannerUrl(url);
      notify('Tournament banner uploaded to cloud storage.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Banner upload failed.', 'error');
    } finally {
      setBannerUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    if (name.trim().length < 2) {
      notify('Enter a tournament name (at least 2 characters).', 'error');
      return;
    }

    const minSq = Math.max(0, Math.min(50, parseInt(minSquadSize, 10) || 0));
    const maxSq = Math.max(minSq, Math.min(60, parseInt(maxSquadSize, 10) || minSq));
    const startPursePaise = Math.max(0, rupeesToPaise(startingPurseRupees));
    const maxTeamsVal = Math.max(0, parseInt(maxTeams, 10) || 0);
    const maxPlayersVal = Math.max(0, parseInt(maxPlayers, 10) || 0);
    const loc = location.trim().slice(0, 160);

    setBusy(true);
    try {
      const currencySymbol = CURRENCY_SYMBOLS[currency] || currency;
      if (editing) {
        await updateDoc(doc(db, 'tournaments', editing.id), {
          name: name.trim().slice(0, 140),
          season: season.trim().slice(0, 40),
          venue: loc,
          location: loc,
          startDate: startDate.trim().slice(0, 40),
          endDate: endDate.trim().slice(0, 40),
          auctionDate: auctionDate.trim().slice(0, 40),
          maxTeams: maxTeamsVal,
          maxPlayers: maxPlayersVal,
          minSquadSize: minSq,
          maxSquadSize: maxSq,
          startingPursePaise: startPursePaise,
          description: description.trim().slice(0, 1000),
          currency,
          currencySymbol,
          status,
          accentColor,
          logoUrl: logoUrl.trim().slice(0, 1000),
          bannerUrl: bannerUrl.trim().slice(0, 1000),
          isPublic,
          publicShowPurse,
          updatedAt: serverTimestamp(),
        });
        notify('Tournament updated successfully.', 'success');
      } else {
        const id = makeSafeId('trn');
        const batch = writeBatch(db);
        batch.set(doc(db, 'tournaments', id), {
          name: name.trim().slice(0, 140),
          season: season.trim().slice(0, 40),
          venue: loc,
          location: loc,
          startDate: startDate.trim().slice(0, 40),
          endDate: endDate.trim().slice(0, 40),
          auctionDate: auctionDate.trim().slice(0, 40),
          maxTeams: maxTeamsVal,
          maxPlayers: maxPlayersVal,
          minSquadSize: minSq,
          maxSquadSize: maxSq,
          startingPursePaise: startPursePaise,
          description: description.trim().slice(0, 1000),
          currency,
          currencySymbol,
          status,
          accentColor,
          logoUrl: logoUrl.trim().slice(0, 1000),
          bannerUrl: bannerUrl.trim().slice(0, 1000),
          isPublic,
          publicShowPurse,
          isDemo: false,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'auctionSettings', id), {
          tournamentId: id,
          startingPursePaise: startPursePaise,
          minSquadSize: minSq,
          maxSquadSize: maxSq,
          minBidIncrementPaise: 500000,
          customIncrements: [
            { upToPaise: 10000000, incrementPaise: 500000 },
            { upToPaise: 50000000, incrementPaise: 1000000 },
          ],
          categoryIncrements: {},
          timerDurationSec: 30,
          timerExtensionSec: 10,
          extensionThresholdSec: 8,
          maxOverseasPlayers: 4,
          roleLimits: {},
          categoryLimits: {},
          maxBidPaise: 0,
          reservePerSlotPaise: 3000000,
          retentionEnabled: false,
          maxRetentions: 0,
          rtmEnabled: false,
          maxRtmPerTeam: 0,
          reauctionEnabled: true,
          maxReauctionAttempts: 3,
          currencySymbol,
          publicShowPurse,
          mode: 'live',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'auctions', id), {
          tournamentId: id,
          status: 'idle',
          mode: 'live',
          round: 1,
          currentPlayerId: '',
          currentPlayerName: '',
          currentPlayerPhotoUrl: '',
          currentPlayerRole: '',
          currentPlayerCategory: '',
          currentPlayerJersey: 0,
          currentBasePricePaise: 0,
          currentBidPaise: 0,
          highestTeamId: '',
          highestTeamName: '',
          highestTeamShortName: '',
          highestTeamColor: '',
          highestBidderUid: '',
          bidCount: 0,
          timerDurationSec: 30,
          timerEndsAtMs: 0,
          timerRemainingMs: 30000,
          lastBidId: '',
          lastBidAtMs: 0,
          lastActionType: 'initialized',
          lastResultPlayerId: '',
          lastResultPlayerName: '',
          lastResultTeamName: '',
          lastResultPricePaise: 0,
          lastResultStatus: '',
          lastResultAtMs: 0,
          auctioneerUid: uid,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        onSelectTournament(id);
        notify('Tournament created with isolated database settings.', 'success');
      }
      handleCloseForm();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'tournaments');
      } catch (e) {
        notify(e instanceof Error ? e.message : 'Save failed.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'tournaments', deleteTarget.id));
      await setDoc(doc(db, 'meta', 'deletedNote'), {
        seeded: true,
        seededBy: auth.currentUser?.uid || 'admin',
        seededAt: serverTimestamp(),
      }).catch(() => {});
      notify(`Deleted tournament "${deleteTarget.name}".`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDemo = async () => {
    setBusy(true);
    try {
      const res = await seedDemoTournament();
      onSelectTournament(res.tournamentId);
      notify(
        res.alreadySeeded
          ? 'Demo tournament is already available.'
          : 'Sample tournament Premier Cricket League 2027 created.',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Demo initialization failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (formOpen) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={handleCloseForm}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Tournaments</span>
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {editing ? `Edit Tournament — ${editing.name}` : 'Create New Tournament'}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Configure branding, dates, team purse rules, and squad limits. Every tournament stays completely isolated.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden"
        >
          {/* Banner Preview */}
          <div className="relative h-40 bg-[#0B1426] border-b border-slate-800 overflow-hidden">
            {bannerUrl ? (
              <img
                src={bannerUrl}
                alt="Tournament banner"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div
                className="w-full h-full opacity-35"
                style={{
                  background: `linear-gradient(135deg, ${accentColor} 0%, #091020 75%)`,
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#111D35] via-[#111D35]/30 to-transparent" />
            <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-4">
              <div className="flex items-end gap-4 min-w-0">
                <div className="w-20 h-20 rounded-xl bg-[#0B1426] border border-slate-700 overflow-hidden shrink-0">
                  <PlayerImage src={logoUrl || PORTRAIT_ASSETS.Trophy} alt="Logo preview" className="w-full h-full" />
                </div>
                <div className="min-w-0 pb-1">
                  <div className="font-display text-lg font-bold text-white truncate">
                    {name || 'Tournament Name'}
                  </div>
                  <div className="text-xs text-slate-300">
                    Season {season || '2027'} · {currency} · {status}
                  </div>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-2 bg-black/65 hover:bg-black/80 border border-slate-600/80 text-xs font-medium text-white rounded-lg cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{bannerUploading ? 'Uploading…' : 'Upload Banner'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleBannerFile}
                />
              </label>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1">Tournament Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  placeholder="Premier Cricket League 2027"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Season / Year *</label>
                <input
                  required
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1">Tournament Location / Venue</label>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  placeholder="Wankhede Stadium, Mumbai"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Tournament Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TournamentStatus)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                >
                  {TOURNAMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  {editing && !TOURNAMENT_STATUSES.includes(editing.status) && (
                    <option value={editing.status}>{editing.status}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Auction Date</label>
                <input
                  type="date"
                  value={auctionDate}
                  onChange={(e) => setAuctionDate(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Number of Teams</label>
                <input
                  type="number"
                  min={2}
                  max={64}
                  value={maxTeams}
                  onChange={(e) => setMaxTeams(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Maximum Players</label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                >
                  {Object.entries(CURRENCY_SYMBOLS).map(([code, sym]) => (
                    <option key={code} value={code}>
                      {code} ({sym})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Minimum Squad Size</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={minSquadSize}
                  onChange={(e) => setMinSquadSize(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Maximum Squad Size</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={maxSquadSize}
                  onChange={(e) => setMaxSquadSize(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Starting Purse per Team ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={startingPurseRupees}
                  onChange={(e) => setStartingPurseRupees(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1">Tournament Logo URL or Upload</label>
                <div className="flex items-center gap-2">
                  <input
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://... or upload"
                    className="flex-1 px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  />
                  <label className="inline-flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{logoUploading ? 'Uploading…' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleLogoFile}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Accent Color</label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-full h-10 px-1 py-1 bg-[#0B1426] border border-slate-700 rounded-lg cursor-pointer"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-300 mb-1">Tournament Banner URL</label>
                <input
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://... or use Upload Banner above"
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-300 mb-1">Tournament Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Format details, eligibility rules, and prize notes…"
                  className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2 text-sm text-slate-300 border-t border-slate-800">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-[#2563EB]"
                />
                <span>Public spectator access</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicShowPurse}
                  onChange={(e) => setPublicShowPurse(e.target.checked)}
                  className="accent-[#2563EB]"
                />
                <span>Show team purse publicly</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={handleCloseForm}
                className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2 text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving…' : editing ? 'Save Changes' : 'Save Tournament'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Tournament Management
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {tournaments.length} tournament(s). Each tournament maintains isolated teams, players, owners, categories, and auction history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleSeedDemo}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-[#EAB308]" />
            <span>Load Demo PCL 2027</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Tournament</span>
          </button>
        </div>
      </div>

      {tournaments.length === 0 ? (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl p-12 text-center">
          <p className="text-slate-300 mb-4">No tournaments created yet.</p>
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Create First Tournament
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {tournaments.map((t) => {
            const active = t.id === selectedTournamentId;
            const c = counts[t.id] || { teams: 0, players: 0 };
            const loc = t.location || t.venue;
            return (
              <div
                key={t.id}
                className={`bg-[#111D35] border rounded-xl overflow-hidden flex flex-col transition-colors ${
                  active ? 'border-[#3B82F6]' : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="relative h-24 bg-[#0B1426] overflow-hidden">
                  {t.bannerUrl ? (
                    <img
                      src={t.bannerUrl}
                      alt={`${t.name} banner`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div
                      className="w-full h-full opacity-35"
                      style={{
                        background: `linear-gradient(135deg, ${t.accentColor || '#2563EB'} 0%, #091020 80%)`,
                      }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111D35] via-transparent to-transparent" />
                  <div className="absolute top-3 right-3 text-xs font-semibold px-2 py-0.5 rounded bg-black/60 backdrop-blur-xs">
                    <span className={statusTone(t.status)}>{t.status}</span>
                  </div>
                </div>

                <div className="p-5 pt-0 -mt-7 relative flex-1 flex flex-col gap-3">
                  <div className="flex items-end gap-3.5">
                    <PlayerImage
                      src={t.logoUrl || PORTRAIT_ASSETS.Trophy}
                      alt={t.name}
                      className="w-16 h-16 rounded-lg shrink-0 border-2 border-[#111D35] bg-[#0B1426]"
                    />
                    <div className="min-w-0 flex-1 pb-0.5">
                      <h2 className="font-display text-lg font-bold text-white truncate">{t.name}</h2>
                      <p className="text-xs text-slate-400">
                        Season {t.season} · {t.currency} ({t.currencySymbol}){t.isDemo ? ' · Demo' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800/80">
                    <div className="flex items-center gap-2 text-slate-300">
                      <Shield className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                      <span className="font-mono tabular-nums">
                        {c.teams} {t.maxTeams ? `/ ${t.maxTeams}` : ''} Teams
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-300">
                      <Users className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                      <span className="font-mono tabular-nums">
                        {c.players} {t.maxPlayers ? `/ ${t.maxPlayers}` : ''} Players
                      </span>
                    </div>
                    {loc && (
                      <div className="col-span-2 flex items-center gap-2 text-slate-400 truncate">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{loc}</span>
                      </div>
                    )}
                    {t.auctionDate && (
                      <div className="col-span-2 flex items-center gap-2 text-slate-400">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>Auction: {t.auctionDate}</span>
                      </div>
                    )}
                    {t.startingPursePaise !== undefined && (
                      <div className="col-span-2 text-slate-400">
                        Starting Purse:{' '}
                        <span className="font-mono text-slate-200 tabular-nums">
                          {formatMoney(t.startingPursePaise, t.currencySymbol)}
                        </span>
                      </div>
                    )}
                  </div>

                  {t.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">{t.description}</p>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800/80 mt-auto">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTournament(t.id);
                        onOpenTournament?.(t.id);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#2563EB]/20 text-[#60A5FA]'
                          : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                      }`}
                    >
                      {active ? 'Open / Active' : 'Open Tournament'}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white rounded-md bg-slate-800/80 hover:bg-slate-700 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded-md hover:bg-slate-800 cursor-pointer"
                        aria-label={`Delete ${t.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete tournament?"
        message={`This permanently removes "${deleteTarget?.name || ''}". Only delete draft or unused tournaments.`}
        confirmLabel="Delete Tournament"
        variant="danger"
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
