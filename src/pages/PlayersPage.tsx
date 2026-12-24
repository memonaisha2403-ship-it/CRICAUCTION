import { useEffect, useMemo, useState } from 'react';
import {
  doc,
  updateDoc,
  writeBatch,
  serverTimestamp,
  deleteDoc,
  getDoc,
} from 'firebase/firestore';
import {
  Plus,
  Search,
  Upload,
  Download,
  Pencil,
  Trash2,
  LayoutGrid,
  List,
  FileSpreadsheet,
  ZoomIn,
  Eye,
  ArrowLeft,
  X,
  Check,
  CheckSquare,
} from 'lucide-react';
import {
  db,
  makeSafeId,
  uploadImageAsset,
  cropAndResizeImage,
} from '../lib/firebase';
import { formatMoney, paiseToRupees, rupeesToPaise } from '../lib/money';
import {
  buildReportData,
  exportReportToCsv,
  exportReportToExcel,
  downloadPlayerImportTemplate,
} from '../lib/reports';
import { PlayerImage } from '../components/PlayerImage';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_ROLES,
  PORTRAIT_ASSETS,
  type Player,
  type PlayerAuctionStatus,
  type PlayerCategory,
  type Tournament,
} from '../types/auction';

interface PlayersPageProps {
  tournament: Tournament | null;
  players: Player[];
  categories?: PlayerCategory[];
  mode?: 'list' | 'create';
  onModeChange?: (mode: 'list' | 'create') => void;
  onOpenBulkUpload?: () => void;
}

const STATUS_OPTIONS: PlayerAuctionStatus[] = [
  'Registered',
  'Approved',
  'Yet to Auction',
  'Live',
  'Sold',
  'Unsold',
  'Withdrawn',
];

const EXPERIENCE_LEVELS = ['Club', 'District', 'State', 'Domestic', 'First-Class', 'International', 'Youth'];

export function PlayersPage({
  tournament,
  players,
  categories = [],
  mode = 'list',
  onModeChange,
  onOpenBulkUpload,
}: PlayersPageProps) {
  const { notify } = useToast();
  const sym = tournament?.currencySymbol || '₹';

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortOrder, setSortOrder] = useState<'name' | 'code' | 'baseDesc' | 'baseAsc'>('code');

  const [formOpen, setFormOpen] = useState(mode === 'create');
  const [editing, setEditing] = useState<Player | null>(null);
  const [viewing, setViewing] = useState<Player | null>(null);
  const [viewPrivate, setViewPrivate] = useState<{ mobile: string; email: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Player | null>(null);
  const [busy, setBusy] = useState(false);

  // Bulk selection & editing state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState('');
  const [bulkRole, setBulkRole] = useState('');
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkBaseRupees, setBulkBaseRupees] = useState('');
  const [inlinePriceId, setInlinePriceId] = useState<string | null>(null);
  const [inlinePriceVal, setInlinePriceVal] = useState('');

  // Form fields
  const [playerCode, setPlayerCode] = useState('');
  const [name, setName] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string>(PORTRAIT_ASSETS.Batsman);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const [cropPreview, setCropPreview] = useState<string | null>(null);
  const [jerseyNumber, setJerseyNumber] = useState('1');
  const [age, setAge] = useState('24');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('Male');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [country, setCountry] = useState('India');
  const [isOverseas, setIsOverseas] = useState(false);
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<string>('Batsman');
  const [secondaryRole, setSecondaryRole] = useState('');
  const [preferredRole, setPreferredRole] = useState('');
  const [isWicketKeeper, setIsWicketKeeper] = useState(false);
  const [experienceLevel, setExperienceLevel] = useState('Domestic');
  const [battingStyle, setBattingStyle] = useState('Right-hand bat');
  const [bowlingStyle, setBowlingStyle] = useState('None');
  const [category, setCategory] = useState<string>('Gold');
  const [auctionGroup, setAuctionGroup] = useState('Set 1');
  const [basePriceRupees, setBasePriceRupees] = useState('50000');
  const [previousTeam, setPreviousTeam] = useState('');
  const [matches, setMatches] = useState('0');
  const [runs, setRuns] = useState('0');
  const [highestScore, setHighestScore] = useState('');
  const [battingAverage, setBattingAverage] = useState('0');
  const [strikeRate, setStrikeRate] = useState('0');
  const [wickets, setWickets] = useState('0');
  const [bowlingAverage, setBowlingAverage] = useState('0');
  const [bestBowling, setBestBowling] = useState('');
  const [economyRate, setEconomyRate] = useState('0');
  const [description, setDescription] = useState('');
  const [auctionStatus, setAuctionStatus] = useState<PlayerAuctionStatus>('Yet to Auction');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const resetForm = () => {
    setEditing(null);
    setPlayerCode(`PLR-${String(players.length + 1).padStart(3, '0')}`);
    setName('');
    setPhotoUrl(PORTRAIT_ASSETS.Batsman);
    setCropFile(null);
    setCropZoom(1);
    setCropOffsetX(0);
    setCropOffsetY(0);
    setCropPreview(null);
    setJerseyNumber(String(players.length + 1));
    setAge('24');
    setDateOfBirth('');
    setGender('Male');
    setCity('');
    setStateName('');
    setCountry('India');
    setIsOverseas(false);
    setMobile('');
    setEmail('');
    setRole('Batsman');
    setSecondaryRole('');
    setPreferredRole('');
    setIsWicketKeeper(false);
    setExperienceLevel('Domestic');
    setBattingStyle('Right-hand bat');
    setBowlingStyle('None');
    setCategory(categories[0]?.name || 'Gold');
    setAuctionGroup('Set 1');
    setBasePriceRupees(
      categories[0] ? String(paiseToRupees(categories[0].defaultBasePricePaise)) : '50000'
    );
    setPreviousTeam('');
    setMatches('0');
    setRuns('0');
    setHighestScore('');
    setBattingAverage('0');
    setStrikeRate('0');
    setWickets('0');
    setBowlingAverage('0');
    setBestBowling('');
    setEconomyRate('0');
    setDescription('');
    setAuctionStatus('Yet to Auction');
  };

  useEffect(() => {
    if (mode === 'create') {
      resetForm();
      setFormOpen(true);
    } else {
      setFormOpen(false);
      setEditing(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    let active = true;
    if (!viewing) {
      setViewPrivate(null);
      return;
    }
    void getDoc(doc(db, 'playerPrivate', viewing.id))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setViewPrivate({
            mobile: snap.data().mobile || '',
            email: snap.data().email || '',
          });
        } else {
          setViewPrivate({ mobile: '', email: '' });
        }
      })
      .catch(() => {
        if (active) setViewPrivate(null);
      });
    return () => {
      active = false;
    };
  }, [viewing?.id]);

  const categoryNames = useMemo(() => {
    const s = new Set<string>();
    categories.forEach((c) => s.add(c.name));
    DEFAULT_CATEGORIES.forEach((c) => s.add(c));
    players.forEach((p) => s.add(p.category));
    return Array.from(s);
  }, [categories, players]);

  const uniqueRoles = useMemo(() => {
    const s = new Set<string>([...DEFAULT_ROLES]);
    players.forEach((p) => s.add(p.role));
    return ['All', ...Array.from(s)];
  }, [players]);

  const uniqueCategories = useMemo(() => ['All', ...categoryNames], [categoryNames]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.playerCode.toLowerCase().includes(q) &&
        !String(p.jerseyNumber).includes(q)
      ) {
        return false;
      }
      if (roleFilter !== 'All' && p.role !== roleFilter) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && p.auctionStatus !== statusFilter) return false;
      return true;
    });
    list.sort((a, b) => {
      if (sortOrder === 'name') return a.name.localeCompare(b.name);
      if (sortOrder === 'baseDesc') return b.basePricePaise - a.basePricePaise;
      if (sortOrder === 'baseAsc') return a.basePricePaise - b.basePricePaise;
      return a.playerCode.localeCompare(b.playerCode);
    });
    return list;
  }, [players, search, roleFilter, categoryFilter, statusFilter, sortOrder]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select or create a tournament first to manage players.
      </div>
    );
  }

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
    onModeChange?.('create');
  };

  const openEdit = async (p: Player) => {
    setEditing(p);
    setPlayerCode(p.playerCode);
    setName(p.name);
    setPhotoUrl(p.photoUrl || PORTRAIT_ASSETS.Batsman);
    setCropFile(null);
    setCropZoom(1);
    setCropOffsetX(0);
    setCropOffsetY(0);
    setCropPreview(null);
    setJerseyNumber(String(p.jerseyNumber));
    setAge(String(p.age));
    setDateOfBirth(p.dateOfBirth || '');
    setGender(p.gender || 'Male');
    setCity(p.city || '');
    setStateName(p.state || '');
    setCountry(p.country || 'India');
    setIsOverseas(p.isOverseas);
    setRole(p.role);
    setSecondaryRole(p.secondaryRole || '');
    setPreferredRole(p.preferredRole || '');
    setIsWicketKeeper(Boolean(p.isWicketKeeper || p.role === 'Wicket Keeper'));
    setExperienceLevel(p.experienceLevel || 'Domestic');
    setBattingStyle(p.battingStyle || '');
    setBowlingStyle(p.bowlingStyle || '');
    setCategory(p.category);
    setAuctionGroup(p.auctionGroup || '');
    setBasePriceRupees(String(paiseToRupees(p.basePricePaise)));
    setPreviousTeam(p.previousTeam || '');
    setMatches(String(p.matches || 0));
    setRuns(String(p.runs || 0));
    setHighestScore(p.highestScore || '');
    setBattingAverage(String(p.battingAverage || 0));
    setStrikeRate(String(p.strikeRate || 0));
    setWickets(String(p.wickets || 0));
    setBowlingAverage(String(p.bowlingAverage || 0));
    setBestBowling(p.bestBowling || '');
    setEconomyRate(String(p.economyRate || 0));
    setDescription(p.description || '');
    setAuctionStatus(p.auctionStatus);
    setMobile('');
    setEmail('');
    setFormOpen(true);

    try {
      const privSnap = await getDoc(doc(db, 'playerPrivate', p.id));
      if (privSnap.exists()) {
        setMobile(privSnap.data().mobile || '');
        setEmail(privSnap.data().email || '');
      }
    } catch {
      // Admin-only private doc
    }
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    onModeChange?.('list');
  };

  const refreshCropPreview = async (file: File, z: number, ox: number, oy: number) => {
    try {
      const { previewUrl } = await cropAndResizeImage(file, 600, 800, z, ox, oy);
      setCropPreview(previewUrl);
    } catch {
      // ignore transient canvas errors
    }
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropFile(file);
    setCropZoom(1);
    setCropOffsetX(0);
    setCropOffsetY(0);
    try {
      const { previewUrl } = await cropAndResizeImage(file, 600, 800, 1, 0, 0);
      setCropPreview(previewUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid image file.', 'error');
      setCropFile(null);
    }
    e.target.value = '';
  };

  const handleUploadCropped = async () => {
    if (!cropFile) return;
    setUploadingPhoto(true);
    try {
      const { blob } = await cropAndResizeImage(cropFile, 600, 800, cropZoom, cropOffsetX, cropOffsetY);
      const url = await uploadImageAsset(blob, 'players', editing?.id || playerCode || 'player');
      setPhotoUrl(url);
      setCropFile(null);
      setCropPreview(null);
      notify('Player portrait uploaded to cloud storage.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setCropFile(null);
    setCropPreview(null);
    setPhotoUrl('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      notify('Player name must be at least 2 characters.', 'error');
      return;
    }

    const lowerCode = playerCode.trim().toLowerCase();
    const dup = players.find(
      (p) => p.id !== editing?.id && p.playerCode.trim().toLowerCase() === lowerCode
    );
    if (dup) {
      notify(`Duplicate player ID "${playerCode}". Choose a unique player ID.`, 'error');
      return;
    }

    setBusy(true);
    try {
      let finalPhotoUrl = photoUrl;
      if (cropFile) {
        try {
          const { blob } = await cropAndResizeImage(
            cropFile,
            600,
            800,
            cropZoom,
            cropOffsetX,
            cropOffsetY
          );
          finalPhotoUrl = await uploadImageAsset(blob, 'players', editing?.id || playerCode || 'player');
        } catch (uploadErr) {
          notify(
            `Photo upload skipped (${uploadErr instanceof Error ? uploadErr.message : 'storage unavailable'}). Saving profile with current portrait.`,
            'info'
          );
        }
      }

      const pid = editing ? editing.id : makeSafeId('plr');
      const basePaise = Math.max(0, rupeesToPaise(basePriceRupees));
      const batch = writeBatch(db);

      const playerPayload = {
        tournamentId: tournament.id,
        playerCode: playerCode.trim().slice(0, 40),
        name: name.trim().slice(0, 120),
        photoUrl: finalPhotoUrl.trim().slice(0, 1000),
        jerseyNumber: Math.max(0, Math.min(999, parseInt(jerseyNumber, 10) || 0)),
        age: Math.max(10, Math.min(75, parseInt(age, 10) || 24)),
        dateOfBirth: dateOfBirth.trim().slice(0, 40),
        gender: gender.trim().slice(0, 24),
        city: city.trim().slice(0, 80),
        state: stateName.trim().slice(0, 80),
        country: country.trim().slice(0, 80) || 'India',
        isOverseas,
        role: role.trim().slice(0, 60) || 'Batsman',
        secondaryRole: secondaryRole.trim().slice(0, 60),
        preferredRole: preferredRole.trim().slice(0, 60),
        isWicketKeeper,
        experienceLevel: experienceLevel.trim().slice(0, 60),
        battingStyle: battingStyle.trim().slice(0, 60),
        bowlingStyle: bowlingStyle.trim().slice(0, 60),
        category: category.trim().slice(0, 60) || 'Gold',
        auctionGroup: auctionGroup.trim().slice(0, 60),
        basePricePaise: basePaise,
        originalBasePricePaise: editing ? editing.originalBasePricePaise : basePaise,
        previousTeam: previousTeam.trim().slice(0, 120),
        matches: Math.max(0, parseInt(matches, 10) || 0),
        runs: Math.max(0, parseInt(runs, 10) || 0),
        highestScore: highestScore.trim().slice(0, 40),
        battingAverage: Math.max(0, parseFloat(battingAverage) || 0),
        strikeRate: Math.max(0, parseFloat(strikeRate) || 0),
        wickets: Math.max(0, parseInt(wickets, 10) || 0),
        bowlingAverage: Math.max(0, parseFloat(bowlingAverage) || 0),
        bestBowling: bestBowling.trim().slice(0, 40),
        economyRate: Math.max(0, parseFloat(economyRate) || 0),
        description: description.trim().slice(0, 800),
        registrationStatus: 'Approved',
        auctionStatus,
        soldToTeamId: editing ? editing.soldToTeamId || '' : '',
        soldToTeamName: editing ? editing.soldToTeamName || '' : '',
        soldToTeamShortName: editing ? editing.soldToTeamShortName || '' : '',
        soldPricePaise: editing ? editing.soldPricePaise || 0 : 0,
        attemptCount: editing ? editing.attemptCount || 0 : 0,
        isRetained: editing ? editing.isRetained || false : false,
        isDemo: editing ? editing.isDemo : tournament.isDemo,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        batch.update(doc(db, 'players', pid), playerPayload);
      } else {
        batch.set(doc(db, 'players', pid), { ...playerPayload, createdAt: serverTimestamp() });
      }

      batch.set(doc(db, 'playerPrivate', pid), {
        tournamentId: tournament.id,
        mobile: mobile.trim().slice(0, 40),
        email: email.trim().slice(0, 200),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      notify(editing ? 'Player updated.' : 'Player added to roster.', 'success');
      closeForm();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save player.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'players', deleteTarget.id));
      await deleteDoc(doc(db, 'playerPrivate', deleteTarget.id)).catch(() => {});
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      notify(`Deleted ${deleteTarget.name}.`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleApplyBulkEdit = async () => {
    if (selectedIds.length === 0) return;
    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (bulkCategory) updates.category = bulkCategory;
    if (bulkRole) updates.role = bulkRole;
    if (bulkStatus) updates.auctionStatus = bulkStatus;
    if (bulkBaseRupees.trim() !== '') {
      updates.basePricePaise = Math.max(0, rupeesToPaise(bulkBaseRupees));
    }
    if (Object.keys(updates).length <= 1) {
      notify('Choose at least one field to bulk update.', 'info');
      return;
    }

    setBusy(true);
    try {
      const batch = writeBatch(db);
      for (const pid of selectedIds) {
        batch.update(doc(db, 'players', pid), updates);
      }
      await batch.commit();
      notify(`Updated ${selectedIds.length} player(s).`, 'success');
      setSelectedIds([]);
      setBulkCategory('');
      setBulkRole('');
      setBulkStatus('');
      setBulkBaseRupees('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk edit failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveInlineBasePrice = async (player: Player) => {
    const nextPaise = Math.max(0, rupeesToPaise(inlinePriceVal));
    if (nextPaise === player.basePricePaise) {
      setInlinePriceId(null);
      return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'players', player.id), {
        basePricePaise: nextPaise,
        updatedAt: serverTimestamp(),
      });
      notify(`Updated base price for ${player.name} to ${formatMoney(nextPaise, sym)}.`, 'success');
      setInlinePriceId(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update base price.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportList = (fmt: 'xlsx' | 'csv') => {
    const report = buildReportData('complete_players', tournament, players, [], [], []);
    if (fmt === 'xlsx') exportReportToExcel(report);
    else exportReportToCsv(report);
  };

  const statusTextColor = (s: PlayerAuctionStatus) => {
    if (s === 'Sold') return 'text-[#22C55E]';
    if (s === 'Unsold') return 'text-[#EF4444]';
    if (s === 'Live') return 'text-[#EAB308]';
    return 'text-slate-400';
  };

  // Dedicated Add / Edit Player Form View
  if (formOpen) {
    return (
      <div className="space-y-6 max-w-5xl">
        <div>
          <button
            type="button"
            onClick={closeForm}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Player Management</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {editing ? `Edit Player — ${editing.name}` : 'Add New Player'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Register personal, cricket, statistics, and auction metadata for {tournament.name}. Private phone/email are isolated in admin-only storage.
          </p>
        </div>

        <form onSubmit={handleSave} className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-6">
          <div className="grid md:grid-cols-12 gap-6">
            {/* Large Photo Upload / Crop / Replace / Remove */}
            <div className="md:col-span-4 space-y-3">
              <div className="aspect-[3/4] rounded-xl overflow-hidden bg-[#0B1426] border border-slate-700 relative">
                <PlayerImage
                  src={cropPreview || photoUrl}
                  alt="Player portrait preview"
                  fallbackLabel={name || 'Player'}
                  className="w-full h-full"
                />
              </div>

              <div className="flex gap-2">
                <label className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{photoUrl || cropPreview ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePhotoFileChange} />
                </label>
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="px-3 py-2.5 bg-[#2B1217] hover:bg-[#3F1A22] border border-[#DC2626]/40 text-red-200 text-xs rounded-lg cursor-pointer"
                  title="Remove photo"
                >
                  Remove
                </button>
              </div>

              {cropFile && (
                <div className="space-y-2.5 p-3 bg-[#0B1426] rounded-lg border border-slate-700/70">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1"><ZoomIn className="w-3 h-3" /> Zoom</span>
                    <span className="font-mono">{cropZoom.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2.4}
                    step={0.1}
                    value={cropZoom}
                    onChange={(e) => {
                      const z = parseFloat(e.target.value);
                      setCropZoom(z);
                      void refreshCropPreview(cropFile, z, cropOffsetX, cropOffsetY);
                    }}
                    className="w-full accent-[#2563EB]"
                  />
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                    <label>
                      Pan X ({cropOffsetX}px)
                      <input
                        type="range"
                        min={-150}
                        max={150}
                        step={5}
                        value={cropOffsetX}
                        onChange={(e) => {
                          const ox = parseInt(e.target.value, 10);
                          setCropOffsetX(ox);
                          void refreshCropPreview(cropFile, cropZoom, ox, cropOffsetY);
                        }}
                        className="w-full accent-[#2563EB]"
                      />
                    </label>
                    <label>
                      Pan Y ({cropOffsetY}px)
                      <input
                        type="range"
                        min={-150}
                        max={150}
                        step={5}
                        value={cropOffsetY}
                        onChange={(e) => {
                          const oy = parseInt(e.target.value, 10);
                          setCropOffsetY(oy);
                          void refreshCropPreview(cropFile, cropZoom, cropOffsetX, oy);
                        }}
                        className="w-full accent-[#2563EB]"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={handleUploadCropped}
                    className="w-full py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-semibold text-white rounded cursor-pointer disabled:opacity-50"
                  >
                    {uploadingPhoto ? 'Uploading…' : 'Upload Cropped Photo'}
                  </button>
                </div>
              )}

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">Or pick studio portrait:</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {Object.entries(PORTRAIT_ASSETS)
                    .filter(([k]) => ['Batsman', 'Bowler', 'All-rounder', 'Wicket Keeper'].includes(k))
                    .map(([label, src]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setPhotoUrl(src);
                          setCropFile(null);
                          setCropPreview(null);
                        }}
                        className={`aspect-[3/4] rounded overflow-hidden border cursor-pointer ${photoUrl === src ? 'border-[#3B82F6]' : 'border-slate-700'}`}
                        title={`Use ${label} portrait`}
                      >
                        <img src={src} alt={label} className="w-full h-full object-cover object-top" />
                      </button>
                    ))}
                </div>
              </div>
            </div>

            {/* Structured Sections */}
            <div className="md:col-span-8 space-y-6">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  1. Personal Information
                </h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Unique Player ID *</label>
                    <input required value={playerCode} onChange={(e) => setPlayerCode(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-300 mb-1">Full Name *</label>
                    <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Jersey Number</label>
                    <input type="number" min={0} max={999} value={jerseyNumber} onChange={(e) => setJerseyNumber(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Age</label>
                    <input type="number" min={10} max={75} value={age} onChange={(e) => setAge(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Date of Birth</label>
                    <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Gender</label>
                    <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white">
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">City</label>
                    <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">State</label>
                    <input value={stateName} onChange={(e) => setStateName(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Country</label>
                    <input value={country} onChange={(e) => setCountry(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Private Mobile (admin only)</label>
                    <input value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Private Email (admin only)</label>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  2. Cricket Profile & Auction Settings
                </h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Primary Role</label>
                    <input list="crestbid-roles" value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                    <datalist id="crestbid-roles">
                      {DEFAULT_ROLES.map((r) => <option key={r} value={r} />)}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Secondary Role</label>
                    <input value={secondaryRole} onChange={(e) => setSecondaryRole(e.target.value)} placeholder="Part-time Spin" className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Preferred Role / Spot</label>
                    <input value={preferredRole} onChange={(e) => setPreferredRole(e.target.value)} placeholder="Opener / Finisher" className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Batting Style</label>
                    <input value={battingStyle} onChange={(e) => setBattingStyle(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Bowling Style</label>
                    <input value={bowlingStyle} onChange={(e) => setBowlingStyle(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Experience Level</label>
                    <select value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white">
                      {EXPERIENCE_LEVELS.map((lvl) => <option key={lvl} value={lvl}>{lvl}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Category</label>
                    <input list="crestbid-categories" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                    <datalist id="crestbid-categories">
                      {categoryNames.map((c) => <option key={c} value={c} />)}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Auction Set / Group</label>
                    <input value={auctionGroup} onChange={(e) => setAuctionGroup(e.target.value)} placeholder="Set 1" className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Base Price ({tournament.currency})</label>
                    <input type="number" min={0} required value={basePriceRupees} onChange={(e) => setBasePriceRupees(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Auction Status</label>
                    <select value={auctionStatus} onChange={(e) => setAuctionStatus(e.target.value as PlayerAuctionStatus)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white">
                      {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-300 mb-1">Previous Team / Club</label>
                    <input value={previousTeam} onChange={(e) => setPreviousTeam(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                  </div>
                  <div className="sm:col-span-3 flex flex-wrap items-center gap-6 text-xs text-slate-300">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={isOverseas} onChange={(e) => setIsOverseas(e.target.checked)} className="accent-[#2563EB]" />
                      <span>Overseas player</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={isWicketKeeper} onChange={(e) => setIsWicketKeeper(e.target.checked)} className="accent-[#2563EB]" />
                      <span>Wicketkeeper</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  3. Career Statistics & Bio
                </h2>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                  {[
                    { label: 'Matches', val: matches, set: setMatches, type: 'number' },
                    { label: 'Runs', val: runs, set: setRuns, type: 'number' },
                    { label: 'High Score', val: highestScore, set: setHighestScore, type: 'text' },
                    { label: 'Bat Avg', val: battingAverage, set: setBattingAverage, type: 'number' },
                    { label: 'Strike Rate', val: strikeRate, set: setStrikeRate, type: 'number' },
                    { label: 'Wickets', val: wickets, set: setWickets, type: 'number' },
                    { label: 'Bowl Avg', val: bowlingAverage, set: setBowlingAverage, type: 'number' },
                    { label: 'Best Bowling', val: bestBowling, set: setBestBowling, type: 'text' },
                    { label: 'Economy', val: economyRate, set: setEconomyRate, type: 'number' },
                  ].map((st) => (
                    <div key={st.label}>
                      <label className="block text-[11px] text-slate-400 mb-1">{st.label}</label>
                      <input
                        type={st.type}
                        step="any"
                        min={st.type === 'number' ? 0 : undefined}
                        value={st.val}
                        onChange={(e) => st.set(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[#0B1426] border border-slate-700 rounded text-xs text-white font-mono"
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-3.5">
                  <label className="block text-xs text-slate-300 mb-1">Player Description / Bio</label>
                  <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white" />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
            <button type="button" onClick={closeForm} className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="px-6 py-2 text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer disabled:opacity-50">
              {busy ? 'Saving…' : editing ? 'Save Player Changes' : 'Save Player'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Player Management</h1>
          <p className="text-sm text-slate-400 mt-1">
            {players.length} registered player(s) · Private contact details are isolated in admin-only storage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadPlayerImportTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Template</span>
          </button>
          {onOpenBulkUpload && (
            <button
              type="button"
              onClick={onOpenBulkUpload}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Bulk Upload</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleExportList('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Player</span>
          </button>
        </div>
      </div>

      {/* Base Price & Player Spend Summary */}
      {players.length > 0 && (() => {
        const totalBasePaise = players.reduce((s, p) => s + (p.basePricePaise || 0), 0);
        const soldList = players.filter((p) => p.auctionStatus === 'Sold');
        const totalSpendPaise = soldList.reduce((s, p) => s + (p.soldPricePaise || 0), 0);
        const soldBasePaise = soldList.reduce((s, p) => s + (p.basePricePaise || 0), 0);
        const premiumPaise = totalSpendPaise - soldBasePaise;
        const remainingBasePaise = players
          .filter((p) => !['Sold', 'Unsold', 'Withdrawn'].includes(p.auctionStatus))
          .reduce((s, p) => s + (p.basePricePaise || 0), 0);
        const avgBasePaise = Math.trunc(totalBasePaise / players.length);
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Total Base Pool</div>
              <div className="font-mono text-lg font-bold text-white tabular-nums">{formatMoney(totalBasePaise, sym)}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono">Avg {formatMoney(avgBasePaise, sym)}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Total Player Spend</div>
              <div className="font-mono text-lg font-bold text-[#22C55E] tabular-nums">{formatMoney(totalSpendPaise, sym)}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono">{soldList.length} sold</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Spend vs Base Premium</div>
              <div className={`font-mono text-lg font-bold tabular-nums ${premiumPaise >= 0 ? 'text-[#60A5FA]' : 'text-[#EF4444]'}`}>
                {premiumPaise >= 0 ? '+' : ''}{formatMoney(premiumPaise, sym)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono">Sold base {formatMoney(soldBasePaise, sym)}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Remaining Base Value</div>
              <div className="font-mono text-lg font-bold text-[#EAB308] tabular-nums">{formatMoney(remainingBasePaise, sym)}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Click any base price to quick edit</div>
            </div>
          </div>
        );
      })()}

      {/* Filters toolbar */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by player name, ID, or jersey #…"
            className="w-full pl-9 pr-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-sm text-white placeholder:text-slate-500"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-xs text-slate-100"
        >
          {uniqueRoles.map((r) => (
            <option key={r} value={r}>{r === 'All' ? 'All Roles' : r}</option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-xs text-slate-100"
        >
          {uniqueCategories.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-xs text-slate-100"
        >
          <option value="All">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'name' | 'code' | 'baseDesc' | 'baseAsc')}
          className="px-3 py-2 bg-[#0B1426] border border-slate-700/80 rounded-lg text-xs text-slate-100"
        >
          <option value="code">Sort: Player ID</option>
          <option value="name">Sort: A–Z</option>
          <option value="baseDesc">Sort: Base High→Low</option>
          <option value="baseAsc">Sort: Base Low→High</option>
        </select>
        <div className="flex items-center gap-1 p-1 bg-[#0B1426] rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`p-1.5 rounded cursor-pointer ${viewMode === 'table' ? 'bg-[#2563EB] text-white' : 'text-slate-400'}`}
            aria-label="Table view"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`p-1.5 rounded cursor-pointer ${viewMode === 'cards' ? 'bg-[#2563EB] text-white' : 'text-slate-400'}`}
            aria-label="Card view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bulk Edit Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#132038] border border-[#3B82F6]/60 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <CheckSquare className="w-4 h-4 text-[#60A5FA]" />
            <span>{selectedIds.length} player(s) selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkRole}
              onChange={(e) => setBulkRole(e.target.value)}
              className="px-2.5 py-1.5 bg-[#0B1426] border border-slate-700 rounded text-xs text-white"
            >
              <option value="">Role (no change)</option>
              {DEFAULT_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <select
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              className="px-2.5 py-1.5 bg-[#0B1426] border border-slate-700 rounded text-xs text-white"
            >
              <option value="">Category (no change)</option>
              {categoryNames.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="px-2.5 py-1.5 bg-[#0B1426] border border-slate-700 rounded text-xs text-white"
            >
              <option value="">Status (no change)</option>
              {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input
              type="number"
              min={0}
              value={bulkBaseRupees}
              onChange={(e) => setBulkBaseRupees(e.target.value)}
              placeholder={`Base (${tournament.currency})`}
              className="w-28 px-2.5 py-1.5 bg-[#0B1426] border border-slate-700 rounded text-xs text-white font-mono"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleApplyBulkEdit}
              className="px-3.5 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded cursor-pointer disabled:opacity-50"
            >
              Apply Bulk Edit
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl p-12 text-center text-slate-400">
          No players match the current filters.
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((p) => {
            const isSel = selectedIds.includes(p.id);
            return (
              <div
                key={p.id}
                className={`bg-[#111D35] border rounded-xl overflow-hidden flex flex-col transition-colors ${
                  isSel ? 'border-[#3B82F6]' : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="relative aspect-[3/4] bg-[#0B1426] overflow-hidden">
                  <PlayerImage
                    src={p.photoUrl}
                    alt={p.name}
                    fallbackLabel={p.name}
                    className="w-full h-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111D35] via-transparent to-black/25" />
                  <label className="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-black/60 backdrop-blur-xs px-2 py-0.5 rounded text-xs font-mono font-semibold text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSel}
                      onChange={() => toggleSelectOne(p.id)}
                      className="accent-[#2563EB]"
                    />
                    <span>#{p.jerseyNumber}</span>
                  </label>
                  <div className="absolute bottom-3 left-4 right-4">
                    <div className="text-[11px] text-slate-300">
                      {p.playerCode} · {p.category} · {p.country}
                    </div>
                    <h2 className="font-display text-lg font-bold text-white leading-tight truncate">
                      {p.name}
                    </h2>
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">{p.role}</span>
                    <span className={`font-semibold ${statusTextColor(p.auctionStatus)}`}>
                      {p.auctionStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-800/80 text-center">
                    <div>
                      <div className="text-[10px] text-slate-400">MAT</div>
                      <div className="font-mono text-xs font-semibold text-white tabular-nums">{p.matches || 0}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">RUNS</div>
                      <div className="font-mono text-xs font-semibold text-white tabular-nums">{p.runs || 0}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">WKTS</div>
                      <div className="font-mono text-xs font-semibold text-white tabular-nums">{p.wickets || 0}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-auto">
                    <div>
                      <div className="text-[10px] text-slate-400">
                        {p.auctionStatus === 'Sold' ? `Sold · ${p.soldToTeamShortName}` : 'Base Price'}
                      </div>
                      <div className={`font-mono text-sm font-bold tabular-nums ${p.auctionStatus === 'Sold' ? 'text-[#22C55E]' : 'text-[#60A5FA]'}`}>
                        {formatMoney(p.auctionStatus === 'Sold' ? p.soldPricePaise || 0 : p.basePricePaise, sym)}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setViewing(p)}
                        className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
                        aria-label={`View ${p.name}`}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="p-2 text-slate-400 hover:text-red-400 rounded-md hover:bg-slate-800 cursor-pointer"
                        aria-label={`Delete ${p.name}`}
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
      ) : (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={filtered.length > 0 && selectedIds.length === filtered.length}
                      onChange={toggleSelectAll}
                      className="accent-[#2563EB]"
                      aria-label="Select all players"
                    />
                  </th>
                  <th className="py-3 px-3 font-medium">Photo</th>
                  <th className="py-3 px-3 font-medium">Player ID</th>
                  <th className="py-3 px-3 font-medium">Player Name</th>
                  <th className="py-3 px-3 font-medium">Jersey</th>
                  <th className="py-3 px-3 font-medium">Role</th>
                  <th className="py-3 px-3 font-medium">Category</th>
                  <th className="py-3 px-3 font-medium text-right">Base Price</th>
                  <th className="py-3 px-3 font-medium text-right">Sold Price</th>
                  <th className="py-3 px-3 font-medium">Auction Status</th>
                  <th className="py-3 px-3 font-medium">Assigned Team</th>
                  <th className="py-3 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.map((p) => {
                  const isSel = selectedIds.includes(p.id);
                  return (
                    <tr key={p.id} className={isSel ? 'bg-[#2563EB]/10' : 'hover:bg-slate-800/30'}>
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={isSel}
                          onChange={() => toggleSelectOne(p.id)}
                          className="accent-[#2563EB]"
                          aria-label={`Select ${p.name}`}
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <PlayerImage src={p.photoUrl} alt={p.name} className="w-9 h-9 rounded-md shrink-0" />
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-300 whitespace-nowrap">{p.playerCode}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-white whitespace-nowrap">{p.name}</div>
                        <div className="text-[11px] text-slate-400">{p.country}{p.isOverseas ? ' · Overseas' : ''}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-300">#{p.jerseyNumber}</td>
                      <td className="py-2.5 px-3 text-slate-200 whitespace-nowrap">{p.role}</td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{p.category}</td>
                      <td className="py-2.5 px-3 font-mono text-right text-slate-200 tabular-nums whitespace-nowrap">
                        {inlinePriceId === p.id ? (
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              min={0}
                              autoFocus
                              value={inlinePriceVal}
                              onChange={(e) => setInlinePriceVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSaveInlineBasePrice(p);
                                if (e.key === 'Escape') setInlinePriceId(null);
                              }}
                              className="w-24 px-2 py-1 bg-[#0B1426] border border-[#3B82F6] rounded text-xs text-white text-right font-mono"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSaveInlineBasePrice(p)}
                              className="p-1 text-[#22C55E] hover:bg-slate-800 rounded cursor-pointer"
                              aria-label="Save base price"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlinePriceId(null)}
                              className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
                              aria-label="Cancel base price edit"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : p.auctionStatus !== 'Sold' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setInlinePriceId(p.id);
                              setInlinePriceVal(String(paiseToRupees(p.basePricePaise)));
                            }}
                            className="inline-flex items-center gap-1 text-slate-200 hover:text-[#60A5FA] underline decoration-slate-600 decoration-dotted underline-offset-4 cursor-pointer"
                            title="Click to edit base price"
                          >
                            <span>{formatMoney(p.basePricePaise, sym)}</span>
                          </button>
                        ) : (
                          formatMoney(p.basePricePaise, sym)
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-right tabular-nums whitespace-nowrap">
                        {p.auctionStatus === 'Sold' ? (
                          <span className="font-semibold text-[#22C55E]">
                            {formatMoney(p.soldPricePaise || 0, sym)}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className={`py-2.5 px-3 text-xs font-semibold whitespace-nowrap ${statusTextColor(p.auctionStatus)}`}>
                        {p.auctionStatus}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-300 whitespace-nowrap">
                        {p.auctionStatus === 'Sold' ? p.soldToTeamName || '—' : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewing(p)}
                          className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                          aria-label={`View ${p.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="p-1.5 text-slate-400 hover:text-red-400 cursor-pointer"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Player Detail Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#111D35] border border-slate-700 rounded-xl overflow-hidden my-8">
            <div className="flex flex-col sm:flex-row">
              <div className="sm:w-56 bg-[#0B1426] shrink-0">
                <PlayerImage src={viewing.photoUrl} alt={viewing.name} className="w-full h-72 sm:h-full object-cover" />
              </div>
              <div className="flex-1 p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-400">
                      {viewing.playerCode} · #{viewing.jerseyNumber} · {viewing.category}
                    </div>
                    <h2 className="font-display text-2xl font-bold text-white">{viewing.name}</h2>
                    <div className="text-xs text-slate-300 mt-0.5">
                      {viewing.role}
                      {viewing.secondaryRole ? ` / ${viewing.secondaryRole}` : ''}
                      {viewing.isWicketKeeper ? ' · Wicketkeeper' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewing(null)}
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs border-y border-slate-800 py-3">
                  <div>
                    <span className="text-slate-400 block">Status</span>
                    <span className={`font-semibold ${statusTextColor(viewing.auctionStatus)}`}>
                      {viewing.auctionStatus}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Base Price</span>
                    <span className="font-mono font-semibold text-[#60A5FA]">{formatMoney(viewing.basePricePaise, sym)}</span>
                  </div>
                  {viewing.auctionStatus === 'Sold' && (
                    <>
                      <div>
                        <span className="text-slate-400 block">Assigned Team</span>
                        <span className="font-semibold text-white">{viewing.soldToTeamName}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Sold Price</span>
                        <span className="font-mono font-semibold text-[#22C55E]">{formatMoney(viewing.soldPricePaise || 0, sym)}</span>
                      </div>
                    </>
                  )}
                  <div>
                    <span className="text-slate-400 block">Origin</span>
                    <span className="text-slate-200">{[viewing.city, viewing.state, viewing.country].filter(Boolean).join(', ')}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Age / Experience</span>
                    <span className="text-slate-200">{viewing.age} yrs · {viewing.experienceLevel || '—'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="bg-[#0B1426] p-2 rounded">
                    <div className="text-[10px] text-slate-400">MAT</div>
                    <div className="font-mono font-semibold text-white">{viewing.matches || 0}</div>
                  </div>
                  <div className="bg-[#0B1426] p-2 rounded">
                    <div className="text-[10px] text-slate-400">RUNS</div>
                    <div className="font-mono font-semibold text-white">{viewing.runs || 0}</div>
                  </div>
                  <div className="bg-[#0B1426] p-2 rounded">
                    <div className="text-[10px] text-slate-400">WKTS</div>
                    <div className="font-mono font-semibold text-white">{viewing.wickets || 0}</div>
                  </div>
                  <div className="bg-[#0B1426] p-2 rounded">
                    <div className="text-[10px] text-slate-400">SR / ECON</div>
                    <div className="font-mono font-semibold text-white">{viewing.strikeRate || 0} / {viewing.economyRate || 0}</div>
                  </div>
                </div>

                {(viewPrivate?.mobile || viewPrivate?.email) && (
                  <div className="text-xs text-slate-400 bg-[#0B1426] p-3 rounded-lg">
                    <strong className="text-slate-200">Private Contact (Admin):</strong>{' '}
                    {[viewPrivate.mobile, viewPrivate.email].filter(Boolean).join(' · ')}
                  </div>
                )}

                {viewing.description && (
                  <p className="text-xs text-slate-300 leading-relaxed">{viewing.description}</p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const p = viewing;
                      setViewing(null);
                      void openEdit(p);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete player?"
        message={`Permanently remove "${deleteTarget?.name || ''}" from this tournament?`}
        confirmLabel="Delete Player"
        variant="danger"
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
