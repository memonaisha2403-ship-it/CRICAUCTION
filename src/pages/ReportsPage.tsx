import { useMemo, useState } from 'react';
import { FileSpreadsheet, Download, Printer } from 'lucide-react';
import {
  REPORT_CATALOG,
  buildReportData,
  exportReportToCsv,
  exportReportToExcel,
  type ReportType,
} from '../lib/reports';
import type { Bid, Player, Sale, Team, Tournament } from '../types/auction';

interface ReportsPageProps {
  tournaments?: Tournament[];
  tournament: Tournament | null;
  players: Player[];
  teams: Team[];
  bids: Bid[];
  sales: Sale[];
}

export function ReportsPage({ tournaments = [], tournament, players, teams, bids, sales }: ReportsPageProps) {
  const [selected, setSelected] = useState<ReportType>('sold_players');

  const report = useMemo(
    () => buildReportData(selected, tournament, players, teams, bids, sales, tournaments),
    [selected, tournament, players, teams, bids, sales, tournaments]
  );

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select a tournament first to generate reports and exports.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Reports and Exports</h1>
          <p className="text-sm text-slate-400 mt-1">
            Download verified auction sheets in Excel, CSV, or print-friendly PDF for {tournament.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportReportToExcel(report)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => exportReportToCsv(report)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Report picker */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 no-print">
        {REPORT_CATALOG.map((item) => {
          const active = selected === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item.id)}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#2563EB]/18 border-[#3B82F6] text-white'
                  : 'bg-[#111D35] border-slate-800 hover:border-slate-700 text-slate-300'
              }`}
            >
              <div className="text-xs font-semibold text-white leading-snug mb-1">{item.title}</div>
              <div className="text-[11px] text-slate-400 line-clamp-2">{item.description}</div>
            </button>
          );
        })}
      </div>

      {/* Print-ready Report Sheet */}
      <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden print:bg-white print:border-slate-300 print:text-slate-900">
        <div className="p-5 border-b border-slate-800 flex items-end justify-between print:border-slate-300">
          <div>
            <p className="text-xs text-slate-400 print:text-slate-600">
              {tournament.name} · Season {tournament.season}
            </p>
            <h2 className="font-display text-xl font-bold text-white print:text-slate-900">
              {report.title}
            </h2>
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums print:text-slate-600">
            {report.rows.length} row(s)
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#0D172B] text-slate-300 border-b border-slate-800 print:bg-slate-100 print:text-slate-800 print:border-slate-300">
              <tr>
                {report.columns.map((col) => (
                  <th key={col} className="py-3 px-4 font-semibold whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 print:divide-slate-200">
              {report.rows.length === 0 ? (
                <tr>
                  <td colSpan={report.columns.length} className="py-12 text-center text-slate-400">
                    No records available for this report yet.
                  </td>
                </tr>
              ) : (
                report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/30">
                    {report.columns.map((col) => (
                      <td
                        key={col}
                        className="py-2.5 px-4 whitespace-nowrap tabular-nums text-slate-200 print:text-slate-900"
                      >
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
