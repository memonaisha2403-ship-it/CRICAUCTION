import { useEffect, useState } from 'react';
import {
  doc,
  getDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
  deleteDoc,
} from 'firebase/firestore';
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  Users,
  Eye,
  UserCheck,
  ArrowLeft,
  X,
  Mail,
  Phone,
  Shield,
  Wallet,
} from 'lucide-react';
import { db, makeSafeId, emailToKey, uploadImageAsset, cropAndResizeImage } from '../lib/firebase';
import { formatMoney, paiseToRupees, rupeesToPaise, calculateRemainingPurse } from '../lib/money';
import { PlayerImage } from '../components/PlayerImage';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import type { AuctionSettings, Bid, Player, Sale, Team, Tournament } from '../types/auction';

interface TeamsPageProps {
  tournament: Tournament | null;
  settings: AuctionSettings | null;
  teams: Team[];
  players: Player[];
  bids?: Bid[];
  sales?: Sale[];
  mode?: 'list' | 'create';
  onModeChange?: (mode: 'list' | 'create') => void;
  selectedTeamId?: string | null;
  onSelectTeam?: (id: string | null) => void;
  onManageOwner?: () => void;
}

export function TeamsPage({
  tournament,
  settings,
  teams,
  players,
  bids = [],
  sales = [],
  mode = 'list',
  onModeChange,
  selectedTeamId = null,
  onSelectTeam,
  onManageOwner,
}: TeamsPageProps) {
  const { notify } = useToast();
  const sym = tournament?.currencySymbol || '₹';

  const [formOpen, setFormOpen] = useState(mode === 'create');
  const [editing, setEditing] = useState<Team | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);
  const [rosterTeam, setRosterTeam] = useState<Team | null>(null);
  const [detailPrivate, setDetailPrivate] = useState<{ ownerEmail: string; ownerPhone: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [purseTarget, setPurseTarget] = useState<Team | null>(null);
  const [purseMode, setPurseMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [purseAmountRupees, setPurseAmountRupees] = useState('');
  const [bulkPurseOpen, setBulkPurseOpen] = useState(false);
  const [bulkPurseRupees, setBulkPurseRupees] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#2563EB');
  const [secondaryColor, setSecondaryColor] = useState('#0F172A');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerUsername, setOwnerUsername] = useState('');
  const [startingPurseRupees, setStartingPurseRupees] = useState('1000000');
  const [minSquadSize, setMinSquadSize] = useState('4');
  const [maxSquadSize, setMaxSquadSize] = useState('12');
  const [description, setDescription] = useState('');

  const resetForm = () => {
    setEditing(null);
    setName('');
    setShortName('');
    setPrimaryColor('#2563EB');
    setSecondaryColor('#0F172A');
    setStatus('Active');
    setLogoUrl('');
    setBannerUrl('');
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPhone('');
    setOwnerUsername('');
    setStartingPurseRupees(
      String(paiseToRupees(settings?.startingPursePaise || tournament?.startingPursePaise || 100000000))
    );
    setMinSquadSize(String(settings?.minSquadSize ?? tournament?.minSquadSize ?? 4));
    setMaxSquadSize(String(settings?.maxSquadSize ?? tournament?.maxSquadSize ?? 12));
    setDescription('');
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

  const detailTeam = selectedTeamId ? teams.find((t) => t.id === selectedTeamId) || null : null;

  useEffect(() => {
    let active = true;
    if (!detailTeam) {
      setDetailPrivate(null);
      return;
    }
    void getDoc(doc(db, 'teamPrivate', detailTeam.id))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const d = snap.data();
          setDetailPrivate({
            ownerEmail: d.ownerEmail || '',
            ownerPhone: d.ownerPhone || '',
          });
        } else {
          setDetailPrivate({ ownerEmail: '', ownerPhone: '' });
        }
      })
      .catch(() => {
        if (active) setDetailPrivate(null);
      });
    return () => {
      active = false;
    };
  }, [detailTeam?.id]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select or create a tournament first to manage teams.
      </div>
    );
  }

  const openCreate = () => {
    resetForm();
    onSelectTeam?.(null);
    setFormOpen(true);
    onModeChange?.('create');
  };

  const openEdit = async (t: Team) => {
    setEditing(t);
    setName(t.name);
    setShortName(t.shortName);
    setPrimaryColor(t.primaryColor || '#2563EB');
    setSecondaryColor(t.secondaryColor || '#0F172A');
    setStatus(t.status || 'Active');
    setLogoUrl(t.logoUrl || '');
    setBannerUrl(t.bannerUrl || '');
    setOwnerName(t.ownerName);
    setOwnerEmail('');
    setOwnerPhone('');
    setOwnerUsername('');
    setStartingPurseRupees(String(paiseToRupees(t.startingPursePaise)));
    setMinSquadSize(String(t.minSquadSize));
    setMaxSquadSize(String(t.maxSquadSize));
    setDescription(t.description || '');
    onSelectTeam?.(null);
    setFormOpen(true);

    try {
      const privSnap = await getDoc(doc(db, 'teamPrivate', t.id));
      if (privSnap.exists()) {
        setOwnerEmail(privSnap.data().ownerEmail || '');
        setOwnerPhone(privSnap.data().ownerPhone || '');
      }
    } catch {
      // Admin-only doc
    }
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    onModeChange?.('list');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const { blob } = await cropAndResizeImage(file, 360, 360);
      const url = await uploadImageAsset(blob, 'teams', editing?.id || 'team');
      setLogoUrl(url);
      notify('Team logo uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const { blob } = await cropAndResizeImage(file, 1200, 360);
      const url = await uploadImageAsset(blob, 'teams', `${editing?.id || 'team'}_banner`);
      setBannerUrl(url);
      notify('Team banner uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Banner upload failed.', 'error');
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !shortName.trim()) {
      notify('Team name and short code are required.', 'error');
      return;
    }

    setBusy(true);
    try {
      const startPaise = Math.max(0, rupeesToPaise(startingPurseRupees));
      const minSq = Math.max(0, parseInt(minSquadSize, 10) || 0);
      const maxSq = Math.max(minSq, parseInt(maxSquadSize, 10) || minSq);
      const batch = writeBatch(db);
      const teamId = editing ? editing.id : makeSafeId('team');
      const spentPaise = editing ? editing.spentPaise : 0;
      const retentionPaise = editing ? editing.retentionCostPaise || 0 : 0;
      const adjPaise = editing ? editing.adjustmentsPaise || 0 : 0;
      const remainingPaise = Math.max(
        0,
        calculateRemainingPurse(startPaise, spentPaise, retentionPaise, adjPaise)
      );

      const teamPayload = {
        tournamentId: tournament.id,
        name: name.trim().slice(0, 120),
        shortName: shortName.trim().toUpperCase().slice(0, 10),
        logoUrl: logoUrl.trim().slice(0, 1000),
        bannerUrl: bannerUrl.trim().slice(0, 1000),
        primaryColor,
        secondaryColor,
        status,
        ownerName: ownerName.trim().slice(0, 120),
        ownerUid: editing ? editing.ownerUid : '',
        startingPursePaise: startPaise,
        spentPaise,
        retentionCostPaise: retentionPaise,
        adjustmentsPaise: adjPaise,
        remainingPursePaise: remainingPaise,
        squadCount: editing ? editing.squadCount : 0,
        overseasCount: editing ? editing.overseasCount || 0 : 0,
        minSquadSize: minSq,
        maxSquadSize: maxSq,
        rtmRemaining: editing ? editing.rtmRemaining || 0 : settings?.maxRtmPerTeam || 0,
        description: description.trim().slice(0, 600),
        isDemo: editing ? editing.isDemo : tournament.isDemo,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        batch.update(doc(db, 'teams', teamId), teamPayload);
      } else {
        batch.set(doc(db, 'teams', teamId), { ...teamPayload, createdAt: serverTimestamp() });
      }

      if (ownerEmail.trim() || ownerPhone.trim()) {
        const cleanEmail = ownerEmail.trim().toLowerCase();
        batch.set(doc(db, 'teamPrivate', teamId), {
          tournamentId: tournament.id,
          ownerUid: editing ? editing.ownerUid : '',
          ownerEmail: cleanEmail.slice(0, 200),
          ownerPhone: ownerPhone.trim().slice(0, 40),
          updatedAt: serverTimestamp(),
        });
        if (cleanEmail.includes('@')) {
          const key = emailToKey(cleanEmail);
          const invRef = doc(db, 'ownerInvites', key);
          const existingInv = await getDoc(invRef).catch(() => null);
          const invPayload = {
            emailKey: key,
            email: cleanEmail.slice(0, 200),
            ownerName: ownerName.trim().slice(0, 120) || 'Team Owner',
            teamId,
            teamName: name.trim().slice(0, 120),
            tournamentId: tournament.id,
            linkedUid: editing ? editing.ownerUid : existingInv?.exists() ? existingInv.data().linkedUid || '' : '',
            username: ownerUsername.trim().slice(0, 80),
            mobile: ownerPhone.trim().slice(0, 40),
            status: 'active',
            updatedAt: serverTimestamp(),
          };
          if (existingInv?.exists()) {
            batch.update(invRef, invPayload);
          } else {
            batch.set(invRef, { ...invPayload, createdAt: serverTimestamp() });
          }
        }
      }

      await batch.commit();
      notify(editing ? 'Team updated.' : 'Team created successfully.', 'success');
      closeForm();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save team.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'teams', deleteTarget.id));
      await deleteDoc(doc(db, 'teamPrivate', deleteTarget.id)).catch(() => {});
      notify(`Removed ${deleteTarget.name}.`, 'success');
      if (selectedTeamId === deleteTarget.id) onSelectTeam?.(null);
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete team.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openPurseModal = (team: Team) => {
    setPurseTarget(team);
    setPurseMode('add');
    setPurseAmountRupees('');
  };

  const handleSavePurseAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purseTarget) return;
    const amtPaise = Math.max(0, rupeesToPaise(purseAmountRupees));
    if (purseMode !== 'set' && amtPaise <= 0) {
      notify('Enter an amount greater than 0.', 'error');
      return;
    }

    let nextStarting = purseTarget.startingPursePaise;
    let nextAdj = purseTarget.adjustmentsPaise || 0;
    if (purseMode === 'add') {
      nextAdj += amtPaise;
    } else if (purseMode === 'deduct') {
      nextAdj -= amtPaise;
    } else {
      nextStarting = amtPaise;
    }

    const nextRemaining = calculateRemainingPurse(
      nextStarting,
      purseTarget.spentPaise || 0,
      purseTarget.retentionCostPaise || 0,
      nextAdj
    );
    if (nextRemaining < 0) {
      notify(
        `Remaining purse cannot be negative (already spent ${formatMoney((purseTarget.spentPaise || 0) + (purseTarget.retentionCostPaise || 0), sym)}).`,
        'error'
      );
      return;
    }

    setBusy(true);
    try {
      await updateDoc(doc(db, 'teams', purseTarget.id), {
        startingPursePaise: nextStarting,
        adjustmentsPaise: nextAdj,
        remainingPursePaise: nextRemaining,
        updatedAt: serverTimestamp(),
      });
      notify(`Updated purse for ${purseTarget.name}. New remaining: ${formatMoney(nextRemaining, sym)}.`, 'success');
      setPurseTarget(null);
      setPurseAmountRupees('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update purse.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyBulkPurse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament || teams.length === 0) return;
    const newStarting = Math.max(0, rupeesToPaise(bulkPurseRupees));
    const violating = teams.filter(
      (t) =>
        calculateRemainingPurse(
          newStarting,
          t.spentPaise || 0,
          t.retentionCostPaise || 0,
          t.adjustmentsPaise || 0
        ) < 0
    );
    if (violating.length > 0) {
      notify(
        `Purse too low for ${violating[0].name} (spent exceeds new purse).`,
        'error'
      );
      return;
    }

    setBusy(true);
    try {
      const batch = writeBatch(db);
      for (const t of teams) {
        const nextRem = calculateRemainingPurse(
          newStarting,
          t.spentPaise || 0,
          t.retentionCostPaise || 0,
          t.adjustmentsPaise || 0
        );
        batch.update(doc(db, 'teams', t.id), {
          startingPursePaise: newStarting,
          remainingPursePaise: nextRem,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'tournaments', tournament.id), {
        startingPursePaise: newStarting,
        updatedAt: serverTimestamp(),
      });
      if (settings) {
        batch.update(doc(db, 'auctionSettings', tournament.id), {
          startingPursePaise: newStarting,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      notify(`Updated starting purse to ${formatMoney(newStarting, sym)} for all ${teams.length} team(s).`, 'success');
      setBulkPurseOpen(false);
      setBulkPurseRupees('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk purse update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const purseModal = purseTarget ? (() => {
    const previewAmt = Math.max(0, rupeesToPaise(purseAmountRupees || '0'));
    const nextStarting = purseMode === 'set' ? previewAmt : purseTarget.startingPursePaise;
    const nextAdj =
      purseMode === 'add'
        ? (purseTarget.adjustmentsPaise || 0) + previewAmt
        : purseMode === 'deduct'
        ? (purseTarget.adjustmentsPaise || 0) - previewAmt
        : purseTarget.adjustmentsPaise || 0;
    const nextRemaining = calculateRemainingPurse(
      nextStarting,
      purseTarget.spentPaise || 0,
      purseTarget.retentionCostPaise || 0,
      nextAdj
    );
    return (
      <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
        <form
          onSubmit={handleSavePurseAdjustment}
          className="w-full max-w-md bg-[#111D35] border border-slate-700 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Adjust Team Purse</h2>
              <p className="text-xs text-slate-400 mt-0.5">{purseTarget.name} ({purseTarget.shortName})</p>
            </div>
            <button
              type="button"
              onClick={() => setPurseTarget(null)}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close purse modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs bg-[#0B1426] border border-slate-800 rounded-lg p-3">
            <div>
              <span className="text-slate-400 block">Starting</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {formatMoney(purseTarget.startingPursePaise, sym)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Spent</span>
              <span className="font-mono font-semibold text-[#EAB308] tabular-nums">
                {formatMoney((purseTarget.spentPaise || 0) + (purseTarget.retentionCostPaise || 0), sym)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Remaining</span>
              <span className="font-mono font-semibold text-[#60A5FA] tabular-nums">
                {formatMoney(purseTarget.remainingPursePaise, sym)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-[#0B1426] p-1 rounded-lg border border-slate-800">
            {([
              { id: 'add', label: 'Add Purse' },
              { id: 'deduct', label: 'Deduct' },
              { id: 'set', label: 'Set Starting' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPurseMode(opt.id);
                  if (opt.id === 'set') {
                    setPurseAmountRupees(String(paiseToRupees(purseTarget.startingPursePaise)));
                  } else {
                    setPurseAmountRupees('');
                  }
                }}
                className={`py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  purseMode === opt.id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {purseMode === 'add'
                ? `Amount to Add (${tournament.currency})`
                : purseMode === 'deduct'
                ? `Amount to Deduct (${tournament.currency})`
                : `New Starting Purse (${tournament.currency})`}
            </label>
            <input
              type="number"
              required
              min={0}
              step="any"
              value={purseAmountRupees}
              onChange={(e) => setPurseAmountRupees(e.target.value)}
              placeholder="e.g. 500000"
              className="w-full px-3.5 py-2.5 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
            />
          </div>

          <div className="flex items-center justify-between text-xs px-3 py-2.5 rounded-lg bg-[#0B1426] border border-slate-800">
            <span className="text-slate-400">New Remaining Purse</span>
            <span className={`font-mono font-bold tabular-nums ${nextRemaining < 0 ? 'text-[#EF4444]' : 'text-[#22C55E]'}`}>
              {formatMoney(nextRemaining, sym)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPurseTarget(null)}
              className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || nextRemaining < 0}
              className="px-5 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Save Purse'}
            </button>
          </div>
        </form>
      </div>
    );
  })() : null;

  // Dedicated Add / Edit Team Form View
  if (formOpen) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <button
            type="button"
            onClick={closeForm}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Teams</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {editing ? `Edit Team — ${editing.name}` : 'Add New Team'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Register franchise branding, starting purse, squad caps, and optional owner invitation in {tournament.name}.
          </p>
        </div>

        <form onSubmit={handleSave} className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
          {/* Banner Preview */}
          <div className="relative h-36 bg-[#0B1426] border-b border-slate-800 overflow-hidden">
            {bannerUrl ? (
              <img src={bannerUrl} alt="Team banner" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div
                className="w-full h-full opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 80%)`,
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#111D35] via-[#111D35]/20 to-transparent" />
            <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-4">
              <div className="flex items-end gap-3.5">
                {logoUrl ? (
                  <PlayerImage src={logoUrl} alt="Logo" className="w-16 h-16 rounded-lg border-2 border-[#111D35] bg-[#0B1426]" />
                ) : (
                  <div
                    className="w-16 h-16 rounded-lg border-2 border-[#111D35] flex items-center justify-center font-display font-bold text-lg text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {shortName.toUpperCase() || 'TM'}
                  </div>
                )}
                <div className="pb-1">
                  <div className="font-display font-bold text-white text-lg">{name || 'Team Full Name'}</div>
                  <div className="text-xs text-slate-300">{shortName.toUpperCase() || 'CODE'} · {status}</div>
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black/65 hover:bg-black/80 border border-slate-600 text-xs font-medium text-white rounded-lg cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingBanner ? 'Uploading…' : 'Upload Banner'}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleBannerUpload} />
              </label>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Franchise Details
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300 mb-1">Team Full Name *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Royal Challengers"
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Team Short Name *</label>
                  <input
                    required
                    maxLength={10}
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    placeholder="RCB"
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Primary Color</label>
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-full h-10 px-1 py-1 bg-[#0B1426] border border-slate-700 rounded-lg cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Secondary Color</label>
                  <input
                    type="color"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="w-full h-10 px-1 py-1 bg-[#0B1426] border border-slate-700 rounded-lg cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Team Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Starting Purse ({tournament.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={startingPurseRupees}
                    onChange={(e) => setStartingPurseRupees(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Min Squad Size</label>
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
                  <label className="block text-xs text-slate-300 mb-1">Max Squad Size</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={maxSquadSize}
                    onChange={(e) => setMaxSquadSize(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300 mb-1">Team Logo URL or Upload</label>
                  <div className="flex items-center gap-2">
                    <input
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://... or upload"
                      className="flex-1 px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                    />
                    <label className="inline-flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingLogo ? 'Uploading…' : 'Upload Logo'}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleLogoUpload} />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Banner URL</label>
                  <input
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs text-slate-300 mb-1">Team Description</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                    placeholder="Franchise motto, home city, or auction strategy note…"
                  />
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Team Owner & Secure Login Invitation
                </h2>
                <span className="text-[11px] text-slate-400">
                  Passwords are never stored in the database; owners sign in securely via verified email.
                </span>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Owner Name</label>
                  <input
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Rohan Mehta"
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Owner Mobile (private)</label>
                  <input
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Owner Login Email</label>
                  <input
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@domain.com"
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Username / Display Handle</label>
                  <input
                    value={ownerUsername}
                    onChange={(e) => setOwnerUsername(e.target.value)}
                    placeholder="rohan_owner"
                    className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={closeForm}
                className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2 text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save Team'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // Detailed View Team Page
  if (detailTeam) {
    const teamPlayers = players.filter(
      (p) => p.auctionStatus === 'Sold' && p.soldToTeamId === detailTeam.id
    );
    const teamSales = sales.filter((s) => s.teamId === detailTeam.id && s.status === 'active');
    const teamBids = bids.filter((b) => b.teamId === detailTeam.id);
    const pctSpent =
      detailTeam.startingPursePaise > 0
        ? Math.min(100, Math.round((detailTeam.spentPaise / detailTeam.startingPursePaise) * 100))
        : 0;

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectTeam?.(null)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to All Teams</span>
        </button>

        {/* Team Hero Banner */}
        <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
          <div className="relative h-40 bg-[#0B1426] overflow-hidden">
            {detailTeam.bannerUrl ? (
              <img src={detailTeam.bannerUrl} alt={detailTeam.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div
                className="w-full h-full opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${detailTeam.primaryColor || '#2563EB'} 0%, ${detailTeam.secondaryColor || '#091020'} 80%)`,
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#111D35] via-[#111D35]/30 to-transparent" />
          </div>

          <div className="px-6 pb-6 -mt-12 relative flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              {detailTeam.logoUrl ? (
                <PlayerImage
                  src={detailTeam.logoUrl}
                  alt={detailTeam.name}
                  className="w-24 h-24 rounded-xl border-4 border-[#111D35] bg-[#0B1426] shrink-0"
                />
              ) : (
                <div
                  className="w-24 h-24 rounded-xl border-4 border-[#111D35] flex items-center justify-center font-display font-bold text-2xl text-white shrink-0"
                  style={{ backgroundColor: detailTeam.primaryColor || '#2563EB' }}
                >
                  {detailTeam.shortName}
                </div>
              )}
              <div className="pb-1">
                <div className="text-xs text-slate-300 mb-0.5">
                  {detailTeam.shortName} · {detailTeam.status || 'Active'} · Owner: {detailTeam.ownerName || 'Unassigned'}
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  {detailTeam.name}
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openPurseModal(detailTeam)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#132038] hover:bg-[#1C2F50] border border-slate-700 text-white rounded-lg cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>Adjust Purse</span>
              </button>
              <button
                type="button"
                onClick={() => openEdit(detailTeam)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Team</span>
              </button>
              <button
                type="button"
                onClick={() => onManageOwner?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Manage Owner</span>
              </button>
            </div>
          </div>
          {purseModal}

          {(detailTeam.description || detailPrivate?.ownerEmail || detailPrivate?.ownerPhone) && (
            <div className="px-6 py-4 border-t border-slate-800/80 flex flex-wrap gap-x-8 gap-y-2 text-xs text-slate-300">
              {detailPrivate?.ownerEmail && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  {detailPrivate.ownerEmail}
                </span>
              )}
              {detailPrivate?.ownerPhone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {detailPrivate.ownerPhone}
                </span>
              )}
              {detailTeam.description && <span className="text-slate-400">{detailTeam.description}</span>}
            </div>
          )}
        </div>

        {/* Balance Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Starting Purse', value: formatMoney(detailTeam.startingPursePaise, sym), cls: 'text-white' },
            { label: 'Total Spent', value: formatMoney(detailTeam.spentPaise, sym), cls: 'text-slate-100' },
            { label: 'Remaining Purse', value: formatMoney(detailTeam.remainingPursePaise, sym), cls: 'text-[#60A5FA]' },
            { label: 'Players Purchased', value: `${teamPlayers.length} / ${detailTeam.maxSquadSize}`, cls: 'text-[#22C55E]' },
            { label: 'Budget Used', value: `${pctSpent}%`, cls: 'text-[#EAB308]' },
          ].map((m) => (
            <div key={m.label} className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">{m.label}</div>
              <div className={`font-mono text-lg font-bold tabular-nums ${m.cls}`}>{m.value}</div>
            </div>
          ))}
        </div>

        {/* Complete Player List */}
        <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Purchased Squad</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {teamPlayers.length} player(s) · {detailTeam.overseasCount || 0} overseas
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Player</th>
                  <th className="py-3 px-4 font-medium">ID</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Base</th>
                  <th className="py-3 px-4 font-medium text-right">Sold Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {teamPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                      No players purchased by {detailTeam.name} yet.
                    </td>
                  </tr>
                ) : (
                  teamPlayers.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 flex items-center gap-3">
                        <PlayerImage src={p.photoUrl} alt={p.name} className="w-9 h-9 rounded-md shrink-0" />
                        <div>
                          <div className="font-semibold text-white">{p.name}</div>
                          <div className="text-xs text-slate-400">#{p.jerseyNumber} · {p.country}</div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-300">{p.playerCode}</td>
                      <td className="py-2.5 px-4 text-slate-200">{p.role}</td>
                      <td className="py-2.5 px-4 text-slate-300">{p.category}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-300 tabular-nums">
                        {formatMoney(p.basePricePaise, sym)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#22C55E] tabular-nums">
                        {formatMoney(p.soldPricePaise || 0, sym)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Purchases & Bid History */}
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800">
              <h2 className="font-display text-base font-semibold text-white">Official Purchase Log</h2>
            </div>
            <div className="divide-y divide-slate-800/80 max-h-80 overflow-y-auto">
              {teamSales.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">No sale records yet.</p>
              ) : (
                teamSales.map((s) => (
                  <div key={s.id} className="px-5 py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-white">{s.playerName}</div>
                      <div className="text-slate-400">
                        Round {s.round} · {s.bidCount} bid(s) ·{' '}
                        {s.createdAt?.toDate ? s.createdAt.toDate().toLocaleString() : '—'}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#22C55E] tabular-nums">
                      {formatMoney(s.salePricePaise, sym)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800">
              <h2 className="font-display text-base font-semibold text-white">Team Bid History</h2>
            </div>
            <div className="divide-y divide-slate-800/80 max-h-80 overflow-y-auto">
              {teamBids.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">No bids placed yet.</p>
              ) : (
                teamBids.slice(0, 60).map((b) => (
                  <div key={b.id} className="px-5 py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-white">{b.playerName}</div>
                      <div className="text-slate-400">
                        {b.bidderName} · Round {b.round} ·{' '}
                        <span className={b.status === 'accepted' ? 'text-[#22C55E]' : b.status === 'rejected' ? 'text-[#EF4444]' : 'text-slate-400'}>
                          {b.status}
                        </span>
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#60A5FA] tabular-nums">
                      {formatMoney(b.amountPaise, sym)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const rosterPlayers = rosterTeam
    ? players.filter((p) => p.auctionStatus === 'Sold' && p.soldToTeamId === rosterTeam.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Team Management</h1>
          <p className="text-sm text-slate-400 mt-1">
            {teams.length} franchise(s) registered in {tournament.name}. Manage starting purses, top-ups, and player spend.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {teams.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBulkPurseRupees(
                  String(paiseToRupees(settings?.startingPursePaise || tournament.startingPursePaise || teams[0].startingPursePaise))
                );
                setBulkPurseOpen((v) => !v);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-100 rounded-lg cursor-pointer"
            >
              <Wallet className="w-4 h-4 text-[#60A5FA]" />
              <span>Set All Teams Purse</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Team</span>
          </button>
        </div>
      </div>

      {/* Tournament Purse & Spend Summary */}
      {teams.length > 0 && (() => {
        const poolPaise = teams.reduce(
          (sum, t) => sum + (t.startingPursePaise || 0) + (t.adjustmentsPaise || 0),
          0
        );
        const spentPaise = teams.reduce(
          (sum, t) => sum + (t.spentPaise || 0) + (t.retentionCostPaise || 0),
          0
        );
        const remPaise = teams.reduce((sum, t) => sum + (t.remainingPursePaise || 0), 0);
        const totalBought = teams.reduce((sum, t) => sum + (t.squadCount || 0), 0);
        const avgPerPlayer = totalBought > 0 ? Math.trunc(spentPaise / totalBought) : 0;
        const utilPct = poolPaise > 0 ? Math.round((spentPaise / poolPaise) * 100) : 0;
        return (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Total Purse Pool</div>
              <div className="font-mono text-lg font-bold text-white tabular-nums">{formatMoney(poolPaise, sym)}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Total Player Spend</div>
              <div className="font-mono text-lg font-bold text-[#EAB308] tabular-nums">{formatMoney(spentPaise, sym)}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Remaining Purse</div>
              <div className="font-mono text-lg font-bold text-[#60A5FA] tabular-nums">{formatMoney(remPaise, sym)}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Avg Spend / Player</div>
              <div className="font-mono text-lg font-bold text-[#22C55E] tabular-nums">{formatMoney(avgPerPlayer, sym)}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 mb-1">Budget Utilized</div>
              <div className="font-mono text-lg font-bold text-white tabular-nums">{utilPct}%</div>
            </div>
          </div>
        );
      })()}

      {/* Bulk Set Purse Bar */}
      {bulkPurseOpen && teams.length > 0 && (
        <form
          onSubmit={handleApplyBulkPurse}
          className="bg-[#132038] border border-[#3B82F6]/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-xs text-slate-200">
            <span className="font-semibold text-white block text-sm">Set Starting Purse for All {teams.length} Teams</span>
            Updates each team&apos;s starting purse and recalculates remaining purse safely without altering already-spent totals.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="number"
              min={0}
              required
              value={bulkPurseRupees}
              onChange={(e) => setBulkPurseRupees(e.target.value)}
              placeholder={`Amount (${tournament.currency})`}
              className="w-40 px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Applying…' : 'Apply to All'}
            </button>
            <button
              type="button"
              onClick={() => setBulkPurseOpen(false)}
              className="px-3 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {teams.length === 0 ? (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl p-12 text-center">
          <Shield className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-300 mb-4">No teams created for this tournament yet.</p>
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Create First Team
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {teams.map((t) => {
            const pctSpent =
              t.startingPursePaise > 0
                ? Math.min(100, Math.round((t.spentPaise / t.startingPursePaise) * 100))
                : 0;
            const remainingSlots = Math.max(0, t.maxSquadSize - t.squadCount);
            return (
              <div
                key={t.id}
                className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="relative h-16 bg-[#0B1426] overflow-hidden">
                  {t.bannerUrl ? (
                    <img src={t.bannerUrl} alt={`${t.name} banner`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div
                      className="w-full h-full opacity-55"
                      style={{
                        background: `linear-gradient(135deg, ${t.primaryColor || '#2563EB'} 0%, ${t.secondaryColor || '#091020'} 90%)`,
                      }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111D35] via-transparent to-transparent" />
                </div>

                <div className="p-5 pt-0 -mt-7 relative flex-1 flex flex-col gap-4">
                  <div className="flex items-end gap-3.5">
                    {t.logoUrl ? (
                      <PlayerImage
                        src={t.logoUrl}
                        alt={t.name}
                        className="w-14 h-14 rounded-lg shrink-0 border-2 border-[#111D35] bg-[#0B1426]"
                      />
                    ) : (
                      <div
                        className="w-14 h-14 rounded-lg shrink-0 border-2 border-[#111D35] flex items-center justify-center font-display font-bold text-lg text-white"
                        style={{ backgroundColor: t.primaryColor || '#2563EB' }}
                      >
                        {t.shortName}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 pb-0.5">
                      <h2 className="font-display text-lg font-bold text-white truncate">{t.name}</h2>
                      <p className="text-xs text-slate-400 truncate">
                        {t.shortName} · Owner: {t.ownerName || 'Unassigned'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800/80">
                    <div>
                      <span className="text-slate-400 block">Starting Purse</span>
                      <span className="font-mono text-sm font-semibold text-white tabular-nums">
                        {formatMoney(t.startingPursePaise, sym)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Total Spent</span>
                      <span className="font-mono text-sm font-semibold text-slate-200 tabular-nums">
                        {formatMoney(t.spentPaise, sym)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Remaining Purse</span>
                      <span className="font-mono text-sm font-semibold text-[#60A5FA] tabular-nums">
                        {formatMoney(t.remainingPursePaise, sym)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Squad Size</span>
                      <span className="font-mono text-sm font-semibold text-white tabular-nums">
                        {t.squadCount} / {t.maxSquadSize} ({remainingSlots} open)
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Budget used · {t.squadCount} purchased</span>
                      <span className="font-mono tabular-nums">{pctSpent}%</span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${pctSpent}%`,
                          backgroundColor: t.primaryColor || '#2563EB',
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-800/80 mt-auto">
                    <button
                      type="button"
                      onClick={() => onSelectTeam?.(t.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-md cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Team</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRosterTeam(t)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-md cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Purchased ({t.squadCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openPurseModal(t)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-[#60A5FA] rounded-md cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>Adjust Purse</span>
                    </button>
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onManageOwner?.()}
                        className="p-1.5 text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-md cursor-pointer"
                        title="Manage Owner"
                        aria-label={`Manage owner for ${t.name}`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="p-1.5 text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-md cursor-pointer"
                        title="Edit Team"
                        aria-label={`Edit ${t.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded-md hover:bg-slate-800 cursor-pointer"
                        aria-label={`Delete ${t.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Purchased Players Drawer */}
      {rosterTeam && (
        <div className="fixed inset-0 z-50 bg-black/75 flex justify-end">
          <div className="w-full max-w-md bg-[#0E182D] border-l border-slate-800 h-full flex flex-col">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-white">{rosterTeam.name}</h2>
                <p className="text-xs text-slate-400">
                  {rosterPlayers.length} acquired · {formatMoney(rosterTeam.remainingPursePaise, sym)} remaining
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRosterTeam(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close squad"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 divide-y divide-slate-800/80">
              {rosterPlayers.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-12">
                  No players acquired yet.
                </p>
              ) : (
                rosterPlayers.map((p) => (
                  <div key={p.id} className="py-3 flex items-center gap-3">
                    <PlayerImage src={p.photoUrl} alt={p.name} className="w-11 h-11 rounded-lg shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">{p.name}</div>
                      <div className="text-xs text-slate-400">
                        {p.role} · {p.category} · #{p.jerseyNumber}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-semibold text-[#22C55E] tabular-nums">
                      {formatMoney(p.soldPricePaise || 0, sym)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {purseModal}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete team?"
        message={`Remove "${deleteTarget?.name || ''}" from this tournament? Ensure no sold players rely on this team before deleting.`}
        confirmLabel="Delete Team"
        variant="danger"
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
