import { useEffect, useState } from 'react';
import { doc, setDoc, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { Save, Wallet } from 'lucide-react';
import { db } from '../lib/firebase';
import { calculateRemainingPurse, formatMoney, paiseToRupees, rupeesToPaise } from '../lib/money';
import { useToast } from '../components/Toast';
import type { AuctionMode, AuctionSettings, Team, Tournament } from '../types/auction';

interface AuctionSettingsPageProps {
  tournament: Tournament | null;
  settings: AuctionSettings | null;
  teams?: Team[];
}

export function AuctionSettingsPage({ tournament, settings, teams = [] }: AuctionSettingsPageProps) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);

  const [startingPurse, setStartingPurse] = useState('1000000');
  const [minSquad, setMinSquad] = useState('4');
  const [maxSquad, setMaxSquad] = useState('12');
  const [minIncrement, setMinIncrement] = useState('5000');
  const [reservePerSlot, setReservePerSlot] = useState('30000');
  const [maxBid, setMaxBid] = useState('0');
  const [timerDuration, setTimerDuration] = useState('30');
  const [timerExtension, setTimerExtension] = useState('10');
  const [extensionThreshold, setExtensionThreshold] = useState('8');
  const [maxOverseas, setMaxOverseas] = useState('4');
  const [retentionEnabled, setRetentionEnabled] = useState(false);
  const [maxRetentions, setMaxRetentions] = useState('2');
  const [rtmEnabled, setRtmEnabled] = useState(false);
  const [maxRtm, setMaxRtm] = useState('1');
  const [reauctionEnabled, setReauctionEnabled] = useState(true);
  const [maxAttempts, setMaxAttempts] = useState('3');
  const [publicShowPurse, setPublicShowPurse] = useState(true);
  const [mode, setMode] = useState<AuctionMode>('live');
  const [tier1UpTo, setTier1UpTo] = useState('100000');
  const [tier1Inc, setTier1Inc] = useState('5000');
  const [tier2UpTo, setTier2UpTo] = useState('300000');
  const [tier2Inc, setTier2Inc] = useState('10000');
  const [tier3UpTo, setTier3UpTo] = useState('1000000');
  const [tier3Inc, setTier3Inc] = useState('25000');

  useEffect(() => {
    if (!settings) return;
    setStartingPurse(String(paiseToRupees(settings.startingPursePaise)));
    setMinSquad(String(settings.minSquadSize));
    setMaxSquad(String(settings.maxSquadSize));
    setMinIncrement(String(paiseToRupees(settings.minBidIncrementPaise)));
    setReservePerSlot(String(paiseToRupees(settings.reservePerSlotPaise)));
    setMaxBid(String(paiseToRupees(settings.maxBidPaise)));
    setTimerDuration(String(settings.timerDurationSec));
    setTimerExtension(String(settings.timerExtensionSec));
    setExtensionThreshold(String(settings.extensionThresholdSec));
    setMaxOverseas(String(settings.maxOverseasPlayers));
    setRetentionEnabled(settings.retentionEnabled);
    setMaxRetentions(String(settings.maxRetentions || 0));
    setRtmEnabled(settings.rtmEnabled);
    setMaxRtm(String(settings.maxRtmPerTeam || 0));
    setReauctionEnabled(settings.reauctionEnabled);
    setMaxAttempts(String(settings.maxReauctionAttempts || 3));
    setPublicShowPurse(settings.publicShowPurse);
    setMode(settings.mode || 'live');
    if (settings.customIncrements && settings.customIncrements[0]) {
      setTier1UpTo(String(paiseToRupees(settings.customIncrements[0].upToPaise)));
      setTier1Inc(String(paiseToRupees(settings.customIncrements[0].incrementPaise)));
    }
    if (settings.customIncrements && settings.customIncrements[1]) {
      setTier2UpTo(String(paiseToRupees(settings.customIncrements[1].upToPaise)));
      setTier2Inc(String(paiseToRupees(settings.customIncrements[1].incrementPaise)));
    }
    if (settings.customIncrements && settings.customIncrements[2]) {
      setTier3UpTo(String(paiseToRupees(settings.customIncrements[2].upToPaise)));
      setTier3Inc(String(paiseToRupees(settings.customIncrements[2].incrementPaise)));
    }
  }, [settings]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select a tournament first to configure auction rules.
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const minSq = Math.max(0, parseInt(minSquad, 10) || 0);
      const maxSq = Math.max(minSq, parseInt(maxSquad, 10) || minSq);
      const customIncrements = [
        { upToPaise: Math.max(0, rupeesToPaise(tier1UpTo)), incrementPaise: Math.max(100, rupeesToPaise(tier1Inc)) },
        { upToPaise: Math.max(0, rupeesToPaise(tier2UpTo)), incrementPaise: Math.max(100, rupeesToPaise(tier2Inc)) },
        { upToPaise: Math.max(0, rupeesToPaise(tier3UpTo)), incrementPaise: Math.max(100, rupeesToPaise(tier3Inc)) },
      ].filter((t) => t.upToPaise > 0);

      await setDoc(doc(db, 'auctionSettings', tournament.id), {
        tournamentId: tournament.id,
        startingPursePaise: Math.max(0, rupeesToPaise(startingPurse)),
        minSquadSize: minSq,
        maxSquadSize: maxSq,
        minBidIncrementPaise: Math.max(100, rupeesToPaise(minIncrement)),
        customIncrements,
        categoryIncrements: settings?.categoryIncrements || {},
        timerDurationSec: Math.max(5, Math.min(300, parseInt(timerDuration, 10) || 30)),
        timerExtensionSec: Math.max(0, Math.min(60, parseInt(timerExtension, 10) || 0)),
        extensionThresholdSec: Math.max(0, Math.min(60, parseInt(extensionThreshold, 10) || 0)),
        maxOverseasPlayers: Math.max(0, Math.min(30, parseInt(maxOverseas, 10) || 0)),
        roleLimits: settings?.roleLimits || {},
        categoryLimits: settings?.categoryLimits || {},
        maxBidPaise: Math.max(0, rupeesToPaise(maxBid)),
        reservePerSlotPaise: Math.max(0, rupeesToPaise(reservePerSlot)),
        retentionEnabled,
        maxRetentions: Math.max(0, parseInt(maxRetentions, 10) || 0),
        rtmEnabled,
        maxRtmPerTeam: Math.max(0, parseInt(maxRtm, 10) || 0),
        reauctionEnabled,
        maxReauctionAttempts: Math.max(1, parseInt(maxAttempts, 10) || 3),
        currencySymbol: tournament.currencySymbol || '₹',
        publicShowPurse,
        mode,
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'tournaments', tournament.id), {
        startingPursePaise: Math.max(0, rupeesToPaise(startingPurse)),
        publicShowPurse,
        updatedAt: serverTimestamp(),
      });

      notify('Auction rules saved for ' + tournament.name + '.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save rules.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncPurseToTeams = async () => {
    if (!tournament || teams.length === 0) return;
    const newStartPaise = Math.max(0, rupeesToPaise(startingPurse));
    const violating = teams.filter(
      (t) =>
        calculateRemainingPurse(
          newStartPaise,
          t.spentPaise || 0,
          t.retentionCostPaise || 0,
          t.adjustmentsPaise || 0
        ) < 0
    );
    if (violating.length > 0) {
      notify(`Starting purse is lower than spend for ${violating[0].name}.`, 'error');
      return;
    }

    setBusy(true);
    try {
      const batch = writeBatch(db);
      for (const t of teams) {
        const nextRem = calculateRemainingPurse(
          newStartPaise,
          t.spentPaise || 0,
          t.retentionCostPaise || 0,
          t.adjustmentsPaise || 0
        );
        batch.update(doc(db, 'teams', t.id), {
          startingPursePaise: newStartPaise,
          remainingPursePaise: nextRem,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'tournaments', tournament.id), {
        startingPursePaise: newStartPaise,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      notify(`Applied ${formatMoney(newStartPaise, tournament.currencySymbol || '₹')} starting purse to all ${teams.length} team(s).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to sync team purses.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Auction Settings</h1>
          <p className="text-sm text-slate-400 mt-1">
            Rules saved per tournament for {tournament.name}. Values entered in {tournament.currency} and stored in integer paise.
          </p>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{busy ? 'Saving…' : 'Save Rules'}</span>
        </button>
      </div>

      <section className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-white">Purse & Squad Constraints</h2>
          {teams.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSyncPurseToTeams}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/80 text-[#60A5FA] rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Sync Starting Purse to All {teams.length} Teams</span>
            </button>
          )}
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Starting Purse ({tournament.currency})</label>
            <input type="number" min={0} value={startingPurse} onChange={(e) => setStartingPurse(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Min Squad Size</label>
            <input type="number" min={0} max={50} value={minSquad} onChange={(e) => setMinSquad(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Max Squad Size</label>
            <input type="number" min={1} max={60} value={maxSquad} onChange={(e) => setMaxSquad(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Reserve Per Mandatory Slot ({tournament.currency})</label>
            <input type="number" min={0} value={reservePerSlot} onChange={(e) => setReservePerSlot(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Max Bid Cap (0 = no cap)</label>
            <input type="number" min={0} value={maxBid} onChange={(e) => setMaxBid(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Max Overseas Players</label>
            <input type="number" min={0} max={30} value={maxOverseas} onChange={(e) => setMaxOverseas(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
        </div>
      </section>

      <section className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">Bid Increments & Timer</h2>
        <div className="grid sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Base Min Increment</label>
            <input type="number" min={1} value={minIncrement} onChange={(e) => setMinIncrement(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Timer Duration (sec)</label>
            <input type="number" min={5} max={300} value={timerDuration} onChange={(e) => setTimerDuration(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Extension Threshold (sec)</label>
            <input type="number" min={0} max={60} value={extensionThreshold} onChange={(e) => setExtensionThreshold(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Extend Timer To (sec)</label>
            <input type="number" min={0} max={60} value={timerExtension} onChange={(e) => setTimerExtension(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800/80 grid sm:grid-cols-3 gap-4">
          {[
            { label: 'Tier 1', upTo: tier1UpTo, setUpTo: setTier1UpTo, inc: tier1Inc, setInc: setTier1Inc },
            { label: 'Tier 2', upTo: tier2UpTo, setUpTo: setTier2UpTo, inc: tier2Inc, setInc: setTier2Inc },
            { label: 'Tier 3', upTo: tier3UpTo, setUpTo: setTier3UpTo, inc: tier3Inc, setInc: setTier3Inc },
          ].map((tier) => (
            <div key={tier.label} className="space-y-2 p-3 bg-[#0B1426] rounded-lg border border-slate-800">
              <div className="text-xs font-semibold text-slate-200">{tier.label}</div>
              <div>
                <label className="block text-[10px] text-slate-400">Up to ({tournament.currency})</label>
                <input type="number" value={tier.upTo} onChange={(e) => tier.setUpTo(e.target.value)} className="w-full px-2.5 py-1.5 bg-[#111D35] border border-slate-700 rounded text-xs text-white font-mono" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400">Increment ({tournament.currency})</label>
                <input type="number" value={tier.inc} onChange={(e) => tier.setInc(e.target.value)} className="w-full px-2.5 py-1.5 bg-[#111D35] border border-slate-700 rounded text-xs text-white font-mono" />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">Mode, Retentions, Re-auction & Visibility</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Auction Mode</label>
            <select value={mode} onChange={(e) => setMode(e.target.value as AuctionMode)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white">
              <option value="live">Standard Live Auction</option>
              <option value="draft">Turn-based Player Draft</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Max Re-auction Attempts</label>
            <input type="number" min={1} max={10} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white font-mono" />
          </div>
        </div>
        <div className="flex flex-wrap gap-6 pt-2 text-sm text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={reauctionEnabled} onChange={(e) => setReauctionEnabled(e.target.checked)} className="accent-[#2563EB]" />
            <span>Allow unsold re-auction</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={retentionEnabled} onChange={(e) => setRetentionEnabled(e.target.checked)} className="accent-[#2563EB]" />
            <span>Enable player retentions</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={rtmEnabled} onChange={(e) => setRtmEnabled(e.target.checked)} className="accent-[#2563EB]" />
            <span>Enable Right to Match (RTM)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={publicShowPurse} onChange={(e) => setPublicShowPurse(e.target.checked)} className="accent-[#2563EB]" />
            <span>Show team purses publicly</span>
          </label>
        </div>
      </section>
    </form>
  );
}
