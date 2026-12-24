import { useState } from 'react';
import { ShieldCheck, Database, Sparkles, Monitor, Radio } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { seedDemoTournament } from '../lib/demoSeed';
import { firebaseConfig } from '../lib/firebase';
import { useToast } from '../components/Toast';
import type { Tournament } from '../types/auction';

interface SettingsPageProps {
  tournament: Tournament | null;
  onSelectTournament: (id: string) => void;
}

export function SettingsPage({ tournament, onSelectTournament }: SettingsPageProps) {
  const { user, profile, role, isOffline } = useAuth();
  const { notify } = useToast();
  const [seeding, setSeeding] = useState(false);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedDemoTournament();
      onSelectTournament(res.tournamentId);
      notify(
        res.alreadySeeded
          ? 'Sample tournament is already present.'
          : 'Loaded Premier Cricket League 2027 (Demo Mode).',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load demo data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Settings</h1>
        <p className="text-sm text-slate-400 mt-1">
          Account role, cloud database safeguards, broadcast display links, and demo data utilities.
        </p>
      </div>

      <section className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-white font-display text-lg font-semibold">
          <ShieldCheck className="w-5 h-5 text-[#22C55E]" />
          <h2>Account & Role Access</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs text-slate-400 block">Signed-in Email</span>
            <span className="text-white font-medium">{user?.email || 'Not signed in'}</span>
          </div>
          <div>
            <span className="text-xs text-slate-400 block">Active Role</span>
            <span className="text-[#60A5FA] font-semibold capitalize">{role}</span>
          </div>
          <div>
            <span className="text-xs text-slate-400 block">Display Name</span>
            <span className="text-slate-200">{profile?.displayName || '—'}</span>
          </div>
          <div>
            <span className="text-xs text-slate-400 block">Database Connectivity</span>
            <span className={isOffline ? 'text-[#EF4444]' : 'text-[#22C55E]'}>
              {isOffline ? 'Offline' : 'Connected to Cloud Firestore'}
            </span>
          </div>
        </div>
      </section>

      <section className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-white font-display text-lg font-semibold">
          <Database className="w-5 h-5 text-[#3B82F6]" />
          <h2>Integrity & Security Safeguards</h2>
        </div>
        <ul className="text-sm text-slate-300 space-y-2 leading-relaxed list-disc pl-5">
          <li>All monetary values are computed and persisted in integer paise to prevent rounding drift.</li>
          <li>Every live bid executes inside an atomic Firestore transaction validating status, ownership, purse, squad limit, overseas limit, and minimum increment.</li>
          <li>Private player contact fields (mobile, email) and owner email records are isolated in restricted collections unreadable by public spectators.</li>
          <li>Bid history and sale audit logs are append-only; undo operations revert balances safely while recording compensating audit entries.</li>
          <li>Firestore project: <span className="font-mono text-xs text-slate-200">{firebaseConfig.projectId}</span></li>
        </ul>
      </section>

      {tournament && (
        <section className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-white">
            Broadcast Display Links ({tournament.name})
          </h2>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <a
              href={`/auction/${tournament.id}/display`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 p-3.5 bg-[#0B1426] hover:bg-[#162542] border border-slate-800 rounded-lg transition-colors"
            >
              <Monitor className="w-4 h-4 text-[#60A5FA] shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-white">16:9 LED / Projector Screen</div>
                <div className="text-slate-400 font-mono truncate">/auction/{tournament.id}/display</div>
              </div>
            </a>
            <a
              href={`/auction/${tournament.id}/obs`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 p-3.5 bg-[#0B1426] hover:bg-[#162542] border border-slate-800 rounded-lg transition-colors"
            >
              <Radio className="w-4 h-4 text-[#EAB308] shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-white">Transparent OBS Overlay</div>
                <div className="text-slate-400 font-mono truncate">/auction/{tournament.id}/obs</div>
              </div>
            </a>
          </div>
        </section>
      )}

      <section className="bg-[#111D35] border border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Sample Demo Tournament</h2>
          <p className="text-xs text-slate-400 mt-1">
            Initializes Premier Cricket League 2027 (4 teams, ₹10,00,000 purse, 20 players) once in isolation.
          </p>
        </div>
        <button
          type="button"
          disabled={seeding}
          onClick={handleSeed}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4 text-[#EAB308]" />
          <span>{seeding ? 'Loading…' : 'Load Demo Data'}</span>
        </button>
      </section>
    </div>
  );
}
