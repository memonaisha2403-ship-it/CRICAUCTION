import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import {
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Image as ImageIcon,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { db, makeSafeId, uploadImageAsset } from '../lib/firebase';
import { formatMoney } from '../lib/money';
import {
  PLAYER_FIELD_MAP_TARGETS,
  autoGuessColumnMapping,
  downloadImportErrorReport,
  downloadPlayerImportTemplate,
  readSpreadsheetRaw,
  transformMappedRows,
  type ImportedPlayerRow,
} from '../lib/reports';
import { useToast } from '../components/Toast';
import type { Player, Tournament } from '../types/auction';

interface BulkUploadPageProps {
  tournament: Tournament | null;
  players: Player[];
  onDone?: () => void;
}

interface ExtractedZipPhoto {
  id: string;
  filename: string;
  stem: string;
  blob: Blob;
  previewUrl: string;
  matchedPlayerId: string;
  matchReason: string;
  uploadedUrl?: string;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
}

const STEP_LABELS = [
  '1. Upload File',
  '2. Preview Rows',
  '3. Map Columns',
  '4. Validate & Review',
  '5. Confirm & Save',
];

export function BulkUploadPage({ tournament, players, onDone }: BulkUploadPageProps) {
  const { notify } = useToast();
  const sym = tournament?.currencySymbol || '₹';

  // Wizard state (covering all 8 logical stages cleanly)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [processedRows, setProcessedRows] = useState<ImportedPlayerRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    total: number;
    success: number;
    failed: number;
    duplicates: number;
  } | null>(null);

  // ZIP Photo Upload state
  const [zipPhotos, setZipPhotos] = useState<ExtractedZipPhoto[]>([]);
  const [zipBusy, setZipBusy] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const stats = useMemo(() => {
    const valid = processedRows.filter((r) => !r.error && !r.duplicate);
    const duplicates = processedRows.filter((r) => !r.error && r.duplicate);
    const errors = processedRows.filter((r) => Boolean(r.error));
    const warnings = processedRows.filter((r) => !r.error && !r.duplicate && r.warnings.length > 0);
    return { valid, duplicates, errors, warnings };
  }, [processedRows]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select or create a tournament first to bulk upload players and photos.
      </div>
    );
  }

  const handleReset = () => {
    setStep(1);
    setFileName('');
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setProcessedRows([]);
    setImportSummary(null);
  };

  // Step 1: Upload spreadsheet -> Step 2: Read & display all rows
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { headers: hdrs, rows } = await readSpreadsheetRaw(file);
      if (rows.length === 0) {
        notify('The uploaded file contains no player rows.', 'error');
        return;
      }
      setFileName(file.name);
      setHeaders(hdrs);
      setRawRows(rows);
      setMapping(autoGuessColumnMapping(hdrs));
      setImportSummary(null);
      setStep(2);
      notify(`Read ${rows.length} row(s) from ${file.name}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not read Excel/CSV file.', 'error');
    }
    e.target.value = '';
  };

  // Steps 4–6: Validate mandatory fields, detect duplicates, show errors & warnings
  const handleRunValidation = () => {
    const rows = transformMappedRows(rawRows, mapping, players);
    setProcessedRows(rows);
    setStep(4);
  };

  // Steps 7–8: Confirm & save valid players in chunked batches
  const handleCommitImport = async () => {
    const valid = stats.valid;
    if (valid.length === 0) {
      notify('No valid unique players available to import.', 'error');
      return;
    }

    setImporting(true);
    let successCount = 0;
    let failCount = 0;
    try {
      const chunkSize = 100; // 100 players + up to 100 private docs = <= 200 writes per batch
      for (let i = 0; i < valid.length; i += chunkSize) {
        const chunk = valid.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const r of chunk) {
          const pid = makeSafeId('plr');
          batch.set(doc(db, 'players', pid), {
            tournamentId: tournament.id,
            playerCode: r.playerCode,
            name: r.name.slice(0, 120),
            photoUrl: r.photoUrl.slice(0, 1000),
            jerseyNumber: r.jerseyNumber,
            age: r.age,
            dateOfBirth: r.dateOfBirth,
            gender: r.gender,
            city: r.city,
            state: r.state,
            country: r.country,
            isOverseas: r.isOverseas,
            role: r.role,
            secondaryRole: r.secondaryRole,
            preferredRole: r.preferredRole,
            isWicketKeeper: r.isWicketKeeper,
            experienceLevel: r.experienceLevel,
            battingStyle: r.battingStyle,
            bowlingStyle: r.bowlingStyle,
            category: r.category,
            auctionGroup: r.auctionGroup,
            basePricePaise: r.basePricePaise,
            originalBasePricePaise: r.basePricePaise,
            previousTeam: r.previousTeam,
            matches: r.matches,
            runs: r.runs,
            highestScore: r.highestScore,
            battingAverage: r.battingAverage,
            strikeRate: r.strikeRate,
            wickets: r.wickets,
            bowlingAverage: r.bowlingAverage,
            bestBowling: r.bestBowling,
            economyRate: r.economyRate,
            description: r.description,
            registrationStatus: 'Approved',
            auctionStatus: 'Yet to Auction',
            soldToTeamId: '',
            soldToTeamName: '',
            soldToTeamShortName: '',
            soldPricePaise: 0,
            attemptCount: 0,
            isRetained: false,
            isDemo: tournament.isDemo,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (r.mobile || r.email) {
            batch.set(doc(db, 'playerPrivate', pid), {
              tournamentId: tournament.id,
              mobile: r.mobile,
              email: r.email,
              updatedAt: serverTimestamp(),
            });
          }
        }
        try {
          await batch.commit();
          successCount += chunk.length;
        } catch {
          failCount += chunk.length;
        }
      }

      setImportSummary({
        total: processedRows.length,
        success: successCount,
        failed: stats.errors.length + failCount,
        duplicates: stats.duplicates.length,
      });
      setStep(6);
      notify(`Imported ${successCount} player(s) to ${tournament.name}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  // ZIP Photo Upload & Automatic Matching
  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setZipBusy(true);
    try {
      const zip = await JSZip.loadAsync(file);
      const entries: ExtractedZipPhoto[] = [];

      const byCode = new Map<string, Player>();
      const byJersey = new Map<string, Player>();
      players.forEach((p) => {
        byCode.set(p.playerCode.trim().toLowerCase(), p);
        byJersey.set(String(p.jerseyNumber), p);
      });

      const fileKeys = Object.keys(zip.files);
      for (const path of fileKeys) {
        const entry = zip.files[path];
        if (entry.dir) continue;
        const cleanName = path.split('/').pop() || path;
        if (cleanName.startsWith('._') || cleanName.startsWith('.')) continue;
        const ext = cleanName.split('.').pop()?.toLowerCase() || '';
        if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext)) continue;

        const stem = cleanName.replace(/\.(jpg|jpeg|png|webp)$/i, '').trim();
        const stemLow = stem.toLowerCase();
        const stemDigits = stem.replace(/^#/, '');

        let matched: Player | undefined = byCode.get(stemLow);
        let reason = matched ? `Matched Player ID (${matched.playerCode})` : '';
        if (!matched && /^\d+$/.test(stemDigits)) {
          matched = byJersey.get(String(parseInt(stemDigits, 10)));
          if (matched) reason = `Matched Jersey #${matched.jerseyNumber}`;
        }

        const rawBlob = await entry.async('blob');
        const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
        const typedBlob = new Blob([rawBlob], { type: mime });
        const previewUrl = URL.createObjectURL(typedBlob);

        entries.push({
          id: `${cleanName}_${entries.length}`,
          filename: cleanName,
          stem,
          blob: typedBlob,
          previewUrl,
          matchedPlayerId: matched?.id || '',
          matchReason: reason || 'Unmatched — assign manually',
          status: 'pending',
        });
      }

      if (entries.length === 0) {
        notify('No JPG, PNG, or WebP images were found inside the ZIP archive.', 'error');
      } else {
        setZipPhotos(entries);
        const autoCount = entries.filter((x) => x.matchedPlayerId).length;
        notify(
          `Extracted ${entries.length} photo(s): ${autoCount} auto-matched, ${entries.length - autoCount} unmatched.`,
          'success'
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to extract ZIP file.', 'error');
    } finally {
      setZipBusy(false);
      e.target.value = '';
    }
  };

  const handleAssignZipPlayer = (photoId: string, playerId: string) => {
    setZipPhotos((prev) =>
      prev.map((p) =>
        p.id === photoId
          ? {
              ...p,
              matchedPlayerId: playerId,
              matchReason: playerId ? 'Manually assigned' : 'Unmatched — assign manually',
            }
          : p
      )
    );
  };

  const handleUploadMatchedPhotos = async () => {
    const targets = zipPhotos.filter((p) => p.matchedPlayerId && p.status !== 'done');
    if (targets.length === 0) {
      notify('Assign at least one photo to a player before uploading.', 'info');
      return;
    }

    setUploadingPhotos(true);
    let ok = 0;
    let fail = 0;
    for (const item of targets) {
      setZipPhotos((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, status: 'uploading' } : x))
      );
      try {
        const player = players.find((pl) => pl.id === item.matchedPlayerId);
        const url = await uploadImageAsset(item.blob, 'players', player?.playerCode || item.matchedPlayerId);
        await updateDoc(doc(db, 'players', item.matchedPlayerId), {
          photoUrl: url,
          updatedAt: serverTimestamp(),
        });
        setZipPhotos((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, status: 'done', uploadedUrl: url } : x))
        );
        ok++;
      } catch (err) {
        fail++;
        setZipPhotos((prev) =>
          prev.map((x) =>
            x.id === item.id
              ? { ...x, status: 'error', error: err instanceof Error ? err.message : 'Upload failed' }
              : x
          )
        );
      }
    }
    setUploadingPhotos(false);
    notify(`Uploaded ${ok} photo(s)${fail > 0 ? `, ${fail} failed` : ''}.`, ok > 0 ? 'success' : 'error');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Bulk Player Upload</h1>
          <p className="text-sm text-slate-400 mt-1">
            Import spreadsheets (.xlsx / .csv) with column mapping, duplicate detection, and batch ZIP player photo matching for {tournament.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadPlayerImportTemplate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#132038] hover:bg-[#1C2F50] border border-slate-700/70 text-slate-100 rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#22C55E]" />
            <span>Download Sample Template</span>
          </button>
          {step > 1 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Start Over</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress Steps */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {STEP_LABELS.map((label, idx) => {
          const active = (idx === 0 && step === 1) || (idx === 1 && step === 2) || (idx === 2 && step === 3) || (idx === 3 && step === 4) || (idx === 4 && (step === 5 || step === 6));
          const done = (idx === 0 && step > 1) || (idx === 1 && step > 2) || (idx === 2 && step > 3) || (idx === 3 && step > 4) || (idx === 4 && step === 6);
          return (
            <div
              key={label}
              className={`px-3 py-2.5 rounded-lg border text-xs font-medium ${
                active
                  ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                  : done
                    ? 'bg-[#132038] border-[#22C55E]/50 text-[#22C55E]'
                    : 'bg-[#111D35] border-slate-800 text-slate-400'
              }`}
            >
              {label}
            </div>
          );
        })}
      </div>

      {/* Step 1: Upload Spreadsheet */}
      {step === 1 && (
        <div className="bg-[#111D35] border border-dashed border-slate-700 rounded-xl p-12 text-center space-y-4">
          <Upload className="w-10 h-10 text-[#60A5FA] mx-auto" />
          <div>
            <h2 className="font-display text-xl font-bold text-white">Upload Excel or CSV Player Sheet</h2>
            <p className="text-sm text-slate-400 mt-1 max-w-lg mx-auto">
              Supported formats: <span className="text-slate-200">.xlsx, .xls, .csv</span>. You will preview rows, map columns, validate errors, and review duplicates before anything is saved.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-6 py-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Choose Spreadsheet File</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>
      )}

      {/* Step 2: Read & Display All Rows */}
      {step === 2 && (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden space-y-0">
          <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Raw Rows Preview — {fileName}</h2>
              <p className="text-xs text-slate-400">
                {rawRows.length} row(s) and {headers.length} column(s) detected.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <span>Next: Map Columns</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-auto max-h-96">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#0D172B] text-slate-300 sticky top-0">
                <tr>
                  <th className="py-2.5 px-3 font-medium">#</th>
                  {headers.map((h) => (
                    <th key={h} className="py-2.5 px-3 font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rawRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                    {headers.map((h) => (
                      <td key={h} className="py-2 px-3 text-slate-200 whitespace-nowrap max-w-[200px] truncate">
                        {String(row[h] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Step 3: Interactive Column Mapper */}
      {step === 3 && (
        <div className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Match Spreadsheet Columns to Player Fields</h2>
              <p className="text-xs text-slate-400">
                Columns marked with * are mandatory or defaulted during validation.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 text-xs bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleRunValidation}
                className="inline-flex items-center gap-2 px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <span>Validate & Check Duplicates</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {PLAYER_FIELD_MAP_TARGETS.map((field) => (
              <div key={field.key} className="bg-[#0B1426] border border-slate-800 rounded-lg p-3">
                <label className="block text-xs font-medium text-slate-200 mb-1.5">
                  {field.label} {field.required && <span className="text-[#60A5FA]">*</span>}
                </label>
                <select
                  value={mapping[field.key] || ''}
                  onChange={(e) =>
                    setMapping((prev) => ({
                      ...prev,
                      [field.key]: e.target.value,
                    }))
                  }
                  className="w-full px-2.5 py-1.5 bg-[#111D35] border border-slate-700 rounded text-xs text-white"
                >
                  <option value="">— Ignore / Not in file —</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Steps 4–5: Validation Summary, Errors, Warnings, Duplicates & Confirm */}
      {(step === 4 || step === 5) && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400">Total Rows</div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">{processedRows.length}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-[#22C55E]">Ready to Import</div>
              <div className="font-display text-2xl font-bold text-[#22C55E] tabular-nums">{stats.valid.length}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-[#EAB308]">Duplicates Skipped</div>
              <div className="font-display text-2xl font-bold text-[#EAB308] tabular-nums">{stats.duplicates.length}</div>
            </div>
            <div className="bg-[#111D35] border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-[#EF4444]">Errors / Invalid</div>
              <div className="font-display text-2xl font-bold text-[#EF4444] tabular-nums">{stats.errors.length}</div>
            </div>
          </div>

          <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Validation & Duplicate Report</h2>
                <p className="text-xs text-slate-400">
                  {stats.warnings.length} valid row(s) have non-blocking warnings. Invalid and duplicate rows will be skipped.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(stats.errors.length > 0 || stats.duplicates.length > 0 || stats.warnings.length > 0) && (
                  <button
                    type="button"
                    onClick={() => downloadImportErrorReport(processedRows)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Error Report</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-3.5 py-2 text-xs bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
                >
                  Edit Mapping
                </button>
                <button
                  type="button"
                  disabled={importing || stats.valid.length === 0}
                  onClick={handleCommitImport}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{importing ? 'Saving to Firestore…' : `Confirm & Import ${stats.valid.length} Players`}</span>
                </button>
              </div>
            </div>

            <div className="overflow-auto max-h-96">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0D172B] text-slate-400 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Row</th>
                    <th className="py-2.5 px-3">Player ID</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Base Price</th>
                    <th className="py-2.5 px-3">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {processedRows.map((r, i) => (
                    <tr key={`${r.playerCode}-${i}`}>
                      <td className="py-2 px-3 font-mono text-slate-400">{r.rowNum}</td>
                      <td className="py-2 px-3 font-mono text-slate-300">{r.playerCode}</td>
                      <td className="py-2 px-3 text-white font-medium">{r.name || '—'}</td>
                      <td className="py-2 px-3 text-slate-300">{r.role}</td>
                      <td className="py-2 px-3 text-slate-300">{r.category}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-200">{formatMoney(r.basePricePaise, sym)}</td>
                      <td className="py-2 px-3">
                        {r.error ? (
                          <span className="inline-flex items-center gap-1 text-[#EF4444]">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{r.error}</span>
                          </span>
                        ) : r.duplicate ? (
                          <span className="inline-flex items-center gap-1 text-[#EAB308]">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Duplicate skipped</span>
                          </span>
                        ) : r.warnings.length > 0 ? (
                          <span className="text-sky-300">{r.warnings.join('; ')}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#22C55E]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Valid</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Step 6: Completed Summary */}
      {step === 6 && importSummary && (
        <div className="bg-[#111D35] border border-[#22C55E]/40 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-8 h-8 text-[#22C55E]" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">Bulk Import Complete</h2>
              <p className="text-xs text-slate-300">All valid player profiles are saved permanently in Firestore.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-[#0B1426] p-4 rounded-lg">
              <div className="text-xs text-slate-400">Total Rows</div>
              <div className="font-mono text-2xl font-bold text-white">{importSummary.total}</div>
            </div>
            <div className="bg-[#0B1426] p-4 rounded-lg">
              <div className="text-xs text-[#22C55E]">Successful Imports</div>
              <div className="font-mono text-2xl font-bold text-[#22C55E]">{importSummary.success}</div>
            </div>
            <div className="bg-[#0B1426] p-4 rounded-lg">
              <div className="text-xs text-[#EF4444]">Failed Imports</div>
              <div className="font-mono text-2xl font-bold text-[#EF4444]">{importSummary.failed}</div>
            </div>
            <div className="bg-[#0B1426] p-4 rounded-lg">
              <div className="text-xs text-[#EAB308]">Duplicates Skipped</div>
              <div className="font-mono text-2xl font-bold text-[#EAB308]">{importSummary.duplicates}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => downloadImportErrorReport(processedRows)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#132038] hover:bg-[#1C2F50] border border-slate-700 text-slate-100 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Error Report</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
            >
              Upload Another File
            </button>
            {onDone && (
              <button
                type="button"
                onClick={onDone}
                className="px-5 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer"
              >
                View Player Management
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bulk ZIP Photo Upload */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#60A5FA]" />
              <span>Bulk Player Photo Upload (ZIP)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Upload a <span className="text-slate-200">.zip</span> archive containing images named by <span className="text-slate-200">Player ID</span> (e.g., <code className="font-mono text-slate-300">PCL-001.jpg</code>) or <span className="text-slate-200">Jersey Number</span> (e.g., <code className="font-mono text-slate-300">18.png</code>). Unmatched images can be assigned manually below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#132038] hover:bg-[#1C2F50] border border-slate-700 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>{zipBusy ? 'Extracting…' : 'Upload Photos ZIP'}</span>
              <input type="file" accept=".zip" className="hidden" onChange={handleZipUpload} />
            </label>
            {zipPhotos.length > 0 && (
              <button
                type="button"
                disabled={uploadingPhotos || zipPhotos.filter((p) => p.matchedPlayerId && p.status !== 'done').length === 0}
                onClick={handleUploadMatchedPhotos}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {uploadingPhotos
                    ? 'Uploading…'
                    : `Upload Matched (${zipPhotos.filter((p) => p.matchedPlayerId && p.status !== 'done').length})`}
                </span>
              </button>
            )}
          </div>
        </div>

        {zipPhotos.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {zipPhotos.map((item) => (
              <div
                key={item.id}
                className={`bg-[#0B1426] border rounded-lg p-3 flex flex-col gap-2.5 ${
                  item.status === 'done'
                    ? 'border-[#22C55E]/60'
                    : item.status === 'error'
                      ? 'border-[#EF4444]/60'
                      : item.matchedPlayerId
                        ? 'border-slate-700'
                        : 'border-[#EAB308]/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <img
                    src={item.previewUrl}
                    alt={item.filename}
                    className="w-12 h-14 object-cover rounded bg-slate-900 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{item.filename}</div>
                    <div
                      className={`text-[11px] truncate ${
                        item.status === 'done'
                          ? 'text-[#22C55E]'
                          : item.status === 'error'
                            ? 'text-[#EF4444]'
                            : item.matchedPlayerId
                              ? 'text-[#60A5FA]'
                              : 'text-[#EAB308]'
                      }`}
                    >
                      {item.status === 'done'
                        ? 'Uploaded & linked'
                        : item.status === 'uploading'
                          ? 'Uploading…'
                          : item.status === 'error'
                            ? item.error
                            : item.matchReason}
                    </div>
                  </div>
                </div>
                <select
                  value={item.matchedPlayerId}
                  disabled={item.status === 'done' || item.status === 'uploading'}
                  onChange={(e) => handleAssignZipPlayer(item.id, e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#111D35] border border-slate-700 rounded text-xs text-white disabled:opacity-60"
                >
                  <option value="">— Unmatched (select player) —</option>
                  {players.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.playerCode} — {pl.name} (#{pl.jerseyNumber})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
