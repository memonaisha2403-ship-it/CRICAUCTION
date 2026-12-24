import { useState } from 'react';
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { Plus, Pencil, Trash2, Sparkles, RefreshCw, Users } from 'lucide-react';
import { db, makeSafeId } from '../lib/firebase';
import { formatMoney, paiseToRupees, rupeesToPaise } from '../lib/money';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import {
  DEFAULT_PLAYER_CATEGORY_PRESETS,
  type AuctionSettings,
  type Player,
  type PlayerCategory,
  type Tournament,
} from '../types/auction';

interface PlayerCategoriesPageProps {
  tournament: Tournament | null;
  settings: AuctionSettings | null;
  categories: PlayerCategory[];
  players: Player[];
}

export function PlayerCategoriesPage({
  tournament,
  settings,
  categories,
  players,
}: PlayerCategoriesPageProps) {
  const { notify } = useToast();
  const sym = tournament?.currencySymbol || '₹';

  const [editing, setEditing] = useState<PlayerCategory | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultBaseRupees, setDefaultBaseRupees] = useState('50000');
  const [bidIncrementRupees, setBidIncrementRupees] = useState('5000');
  const [maxPerTeam, setMaxPerTeam] = useState('0');
  const [color, setColor] = useState('#2563EB');
  const [sortOrder, setSortOrder] = useState('1');
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PlayerCategory | null>(null);

  // Batch player assignment state
  const [assignCategory, setAssignCategory] = useState('');
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select or create a tournament first to configure player categories.
      </div>
    );
  }

  const resetForm = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setDefaultBaseRupees('50000');
    setBidIncrementRupees('5000');
    setMaxPerTeam('0');
    setColor('#2563EB');
    setSortOrder(String(categories.length + 1));
  };

  const syncCategoriesToSettings = async (nextCats: Array<{ name: string; bidIncrementPaise: number; maxPerTeam?: number }>) => {
    if (!settings) return;
    const categoryIncrements: Record<string, number> = {};
    const categoryLimits: Record<string, number> = {};
    for (const c of nextCats) {
      if (c.bidIncrementPaise > 0) categoryIncrements[c.name] = c.bidIncrementPaise;
      if (c.maxPerTeam && c.maxPerTeam > 0) categoryLimits[c.name] = c.maxPerTeam;
    }
    await updateDoc(doc(db, 'auctionSettings', tournament.id), {
      categoryIncrements,
      categoryLimits,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const handleSeedDefaults = async () => {
    setBusy(true);
    try {
      const existingNames = new Set(categories.map((c) => c.name.trim().toLowerCase()));
      const batch = writeBatch(db);
      const created: Array<{ name: string; bidIncrementPaise: number; maxPerTeam?: number }> = [];
      let added = 0;

      for (const preset of DEFAULT_PLAYER_CATEGORY_PRESETS) {
        if (existingNames.has(preset.name.toLowerCase())) continue;
        const id = makeSafeId('cat');
        const basePaise = rupeesToPaise(String(preset.defaultBasePriceRupees));
        const incPaise = rupeesToPaise(String(preset.bidIncrementRupees));
        batch.set(doc(db, 'playerCategories', id), {
          tournamentId: tournament.id,
          name: preset.name,
          description: preset.description,
          defaultBasePricePaise: basePaise,
          bidIncrementPaise: incPaise,
          maxPerTeam: preset.maxPerTeam,
          color: preset.color,
          sortOrder: preset.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created.push({ name: preset.name, bidIncrementPaise: incPaise, maxPerTeam: preset.maxPerTeam });
        added++;
      }

      if (added === 0) {
        notify('All default categories already exist for this tournament.', 'info');
      } else {
        await batch.commit();
        await syncCategoriesToSettings([
          ...categories.map((c) => ({ name: c.name, bidIncrementPaise: c.bidIncrementPaise, maxPerTeam: c.maxPerTeam })),
          ...created,
        ]);
        notify(`Added ${added} default player categories and synced auction rules.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to seed categories.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = (c: PlayerCategory) => {
    setEditing(c);
    setName(c.name);
    setDescription(c.description || '');
    setDefaultBaseRupees(String(paiseToRupees(c.defaultBasePricePaise)));
    setBidIncrementRupees(String(paiseToRupees(c.bidIncrementPaise)));
    setMaxPerTeam(String(c.maxPerTeam || 0));
    setColor(c.color || '#2563EB');
    setSortOrder(String(c.sortOrder ?? 1));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 60);
    if (!cleanName) {
      notify('Category name is required.', 'error');
      return;
    }

    const basePaise = Math.max(0, rupeesToPaise(defaultBaseRupees));
    const incPaise = Math.max(0, rupeesToPaise(bidIncrementRupees));
    const maxTeamVal = Math.max(0, parseInt(maxPerTeam, 10) || 0);
    const sortVal = Math.max(0, parseInt(sortOrder, 10) || 0);

    setBusy(true);
    try {
      const id = editing ? editing.id : makeSafeId('cat');
      if (editing) {
        await updateDoc(doc(db, 'playerCategories', id), {
          name: cleanName,
          description: description.trim().slice(0, 400),
          defaultBasePricePaise: basePaise,
          bidIncrementPaise: incPaise,
          maxPerTeam: maxTeamVal,
          color,
          sortOrder: sortVal,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'playerCategories', id), {
          tournamentId: tournament.id,
          name: cleanName,
          description: description.trim().slice(0, 400),
          defaultBasePricePaise: basePaise,
          bidIncrementPaise: incPaise,
          maxPerTeam: maxTeamVal,
          color,
          sortOrder: sortVal,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const nextList = editing
        ? categories.map((c) =>
            c.id === editing.id
              ? { name: cleanName, bidIncrementPaise: incPaise, maxPerTeam: maxTeamVal }
              : { name: c.name, bidIncrementPaise: c.bidIncrementPaise, maxPerTeam: c.maxPerTeam }
          )
        : [
            ...categories.map((c) => ({
              name: c.name,
              bidIncrementPaise: c.bidIncrementPaise,
              maxPerTeam: c.maxPerTeam,
            })),
            { name: cleanName, bidIncrementPaise: incPaise, maxPerTeam: maxTeamVal },
          ];
      await syncCategoriesToSettings(nextList);

      notify(editing ? 'Category updated.' : 'Category created.', 'success');
      resetForm();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save category.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'playerCategories', deleteTarget.id));
      await syncCategoriesToSettings(
        categories
          .filter((c) => c.id !== deleteTarget.id)
          .map((c) => ({ name: c.name, bidIncrementPaise: c.bidIncrementPaise, maxPerTeam: c.maxPerTeam }))
      );
      notify(`Deleted category "${deleteTarget.name}".`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete category.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncAuctionRules = async () => {
    setBusy(true);
    try {
      await syncCategoriesToSettings(
        categories.map((c) => ({
          name: c.name,
          bidIncrementPaise: c.bidIncrementPaise,
          maxPerTeam: c.maxPerTeam,
        }))
      );
      notify('Synced category bid increments and limits to Live Auction Settings.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sync failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBatchAssign = async () => {
    if (!assignCategory || selectedPlayerIds.length === 0) {
      notify('Choose a category and select at least one player.', 'error');
      return;
    }
    const targetCat = categories.find((c) => c.name === assignCategory);
    setBusy(true);
    try {
      const batch = writeBatch(db);
      for (const pid of selectedPlayerIds) {
        batch.update(doc(db, 'players', pid), {
          category: assignCategory,
          ...(targetCat ? { basePricePaise: targetCat.defaultBasePricePaise } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      notify(`Assigned ${selectedPlayerIds.length} player(s) to ${assignCategory}.`, 'success');
      setSelectedPlayerIds([]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Batch assign failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const togglePlayer = (pid: string) => {
    setSelectedPlayerIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Player Categories</h1>
          <p className="text-sm text-slate-400 mt-1">
            Configure category tiers, default base prices, bid increments, and per-team limits for {tournament.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSyncAuctionRules}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync to Live Rules</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSeedDefaults}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Load Default Categories</span>
          </button>
        </div>
      </div>

      {/* Create / Edit Category Form */}
      <form onSubmit={handleSave} className="bg-[#111D35] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            {editing ? `Edit Category — ${editing.name}` : 'Create Category'}
          </h2>
          {editing && (
            <button type="button" onClick={resetForm} className="text-xs text-slate-400 hover:text-white cursor-pointer">
              Cancel Edit
            </button>
          )}
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Category Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Platinum"
              className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Default Base Price ({tournament.currency})</label>
            <input
              type="number"
              min={0}
              required
              value={defaultBaseRupees}
              onChange={(e) => setDefaultBaseRupees(e.target.value)}
              className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Bid Increment ({tournament.currency})</label>
            <input
              type="number"
              min={0}
              required
              value={bidIncrementRupees}
              onChange={(e) => setBidIncrementRupees(e.target.value)}
              className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Max Per Team (0 = unlimited)</label>
            <input
              type="number"
              min={0}
              value={maxPerTeam}
              onChange={(e) => setMaxPerTeam(e.target.value)}
              className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-300 mb-1">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Marquee international & domestic stars"
              className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Display Order</label>
            <input
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Color</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-full h-10 px-1 py-1 bg-[#0B1426] border border-slate-700 rounded-lg cursor-pointer"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{editing ? 'Update Category' : 'Add Category'}</span>
          </button>
        </div>
      </form>

      {/* Category Table */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Order</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium text-right">Default Base</th>
                <th className="py-3 px-4 font-medium text-right">Bid Increment</th>
                <th className="py-3 px-4 font-medium text-center">Max / Team</th>
                <th className="py-3 px-4 font-medium text-center">Players</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-xs">
                    No custom categories configured yet. Click &quot;Load Default Categories&quot; to add Platinum, Gold, Silver, Bronze, Emerging Players, Local Players, and Overseas Players.
                  </td>
                </tr>
              ) : (
                categories.map((c) => {
                  const playerCount = players.filter((p) => p.category === c.name).length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-mono text-xs text-slate-400">{c.sortOrder}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: c.color || '#2563EB' }} />
                          <div>
                            <div className="font-semibold text-white">{c.name}</div>
                            {c.description && <div className="text-xs text-slate-400">{c.description}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-200 tabular-nums">
                        {formatMoney(c.defaultBasePricePaise, sym)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#60A5FA] tabular-nums">
                        {formatMoney(c.bidIncrementPaise, sym)}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs text-slate-300">
                        {c.maxPerTeam && c.maxPerTeam > 0 ? c.maxPerTeam : '∞'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs text-white">
                        {playerCount}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEdit(c)}
                          className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                          aria-label={`Edit ${c.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="p-1.5 text-slate-400 hover:text-red-400 cursor-pointer"
                          aria-label={`Delete ${c.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Assign Players to Category */}
      {categories.length > 0 && players.length > 0 && (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#60A5FA]" />
                <span>Quick Assign Players to Category</span>
              </h2>
              <p className="text-xs text-slate-400">
                Select players below to assign their category and update base price to the category default.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={assignCategory}
                onChange={(e) => setAssignCategory(e.target.value)}
                className="px-3 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-xs text-white"
              >
                <option value="">Target category…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !assignCategory || selectedPlayerIds.length === 0}
                onClick={handleBatchAssign}
                className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                Assign ({selectedPlayerIds.length})
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
            {players.map((p) => {
              const checked = selectedPlayerIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#2563EB]/15 border-[#3B82F6] text-white'
                      : 'bg-[#0B1426] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePlayer(p.id)}
                    className="accent-[#2563EB]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {p.playerCode} · {p.category}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete category?"
        message={`Remove category "${deleteTarget?.name || ''}"? Existing players keep their text category until reassigned.`}
        confirmLabel="Delete"
        variant="danger"
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
