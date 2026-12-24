import * as XLSX from 'xlsx';
import { paiseToRupees, rupeesToPaise } from './money';
import type { Bid, Player, Sale, Team, Tournament } from '../types/auction';
import { DEFAULT_ROLES, PORTRAIT_ASSETS } from '../types/auction';

export type ReportType =
  | 'all_tournaments'
  | 'tournament_teams'
  | 'complete_players'
  | 'players_by_role'
  | 'players_by_category'
  | 'sold_players'
  | 'unsold_players'
  | 'remaining_players'
  | 'team_squads'
  | 'team_purse'
  | 'team_spending'
  | 'bid_history'
  | 'tournament_summary'
  | 'sale_details';

export interface ReportDataSet {
  title: string;
  filename: string;
  columns: string[];
  rows: Array<Record<string, string | number>>;
}

export const REPORT_CATALOG: Array<{ id: ReportType; title: string; description: string }> = [
  { id: 'all_tournaments', title: 'All Tournaments', description: 'Every tournament configured in CrestBid with status and dates.' },
  { id: 'tournament_teams', title: 'All Teams in Tournament', description: 'Complete team list, owners, purse caps, and squad sizes.' },
  { id: 'complete_players', title: 'All Registered Players', description: 'Every registered player with stats, base price, and status.' },
  { id: 'players_by_role', title: 'Players by Role', description: 'Role-wise breakdown across batsmen, bowlers, all-rounders, and keepers.' },
  { id: 'players_by_category', title: 'Players by Category', description: 'Category-wise player counts, sold counts, and total spend.' },
  { id: 'sold_players', title: 'Players Sold', description: 'All players acquired along with winning team and final bid.' },
  { id: 'unsold_players', title: 'Players Unsold', description: 'Players currently unsold with attempt counts for re-auction.' },
  { id: 'remaining_players', title: 'Yet-to-Auction Pool', description: 'Eligible players waiting to enter the live bidding room.' },
  { id: 'team_squads', title: 'Team-wise Purchased Players', description: 'Complete franchise rosters grouped by team.' },
  { id: 'team_purse', title: 'Team-wise Remaining Purse', description: 'Starting purse, spent, retentions, and live remaining balance.' },
  { id: 'team_spending', title: 'Team-wise Total Spending', description: 'Squad completion and average spend per acquired player.' },
  { id: 'bid_history', title: 'Complete Bid History', description: 'Chronological record of accepted, rejected, and reverted bids.' },
  { id: 'tournament_summary', title: 'Tournament Summary', description: 'Executive totals across players, teams, and auction volume.' },
  { id: 'sale_details', title: 'Player-wise Sale Details', description: 'Official sale records including round, base price, and bids.' },
];

export function buildReportData(
  type: ReportType,
  tournament: Tournament | null,
  players: Player[],
  teams: Team[],
  bids: Bid[],
  sales: Sale[],
  allTournaments: Tournament[] = []
): ReportDataSet {
  const cur = tournament?.currency || 'INR';
  const slug = (tournament?.name || 'crestbid').toLowerCase().replace(/[^a-z0-9]+/g, '_');

  switch (type) {
    case 'all_tournaments':
      return {
        title: 'All Tournaments',
        filename: 'crestbid_all_tournaments',
        columns: ['Name', 'Season', 'Status', 'Location', 'Start Date', 'End Date', 'Auction Date', 'Currency', 'Max Teams', 'Max Players', 'Starting Purse'],
        rows: (allTournaments.length > 0 ? allTournaments : tournament ? [tournament] : []).map((t) => ({
          Name: t.name,
          Season: t.season,
          Status: t.status,
          Location: t.location || t.venue || '-',
          'Start Date': t.startDate || '-',
          'End Date': t.endDate || '-',
          'Auction Date': t.auctionDate || '-',
          Currency: t.currency,
          'Max Teams': t.maxTeams ?? '-',
          'Max Players': t.maxPlayers ?? '-',
          'Starting Purse': t.startingPursePaise !== undefined ? paiseToRupees(t.startingPursePaise) : '-',
        })),
      };

    case 'tournament_teams':
      return {
        title: 'All Teams in Tournament',
        filename: `${slug}_teams`,
        columns: ['Team', 'Short', 'Owner', 'Status', `Starting Purse (${cur})`, `Total Spent (${cur})`, `Remaining Purse (${cur})`, 'Squad Count', 'Min Squad', 'Max Squad', 'Overseas'],
        rows: teams.map((t) => ({
          Team: t.name,
          Short: t.shortName,
          Owner: t.ownerName || 'Unassigned',
          Status: t.status || 'Active',
          [`Starting Purse (${cur})`]: paiseToRupees(t.startingPursePaise),
          [`Total Spent (${cur})`]: paiseToRupees(t.spentPaise),
          [`Remaining Purse (${cur})`]: paiseToRupees(t.remainingPursePaise),
          'Squad Count': t.squadCount,
          'Min Squad': t.minSquadSize,
          'Max Squad': t.maxSquadSize,
          Overseas: t.overseasCount || 0,
        })),
      };

    case 'complete_players':
      return {
        title: 'All Registered Players',
        filename: `${slug}_complete_players`,
        columns: ['Code', 'Name', 'Role', 'Secondary Role', 'Category', 'Group', 'Country', 'Overseas', 'Jersey', `Base (${cur})`, 'Status', 'Team', `Sold (${cur})`, 'Matches', 'Runs', 'Wickets'],
        rows: players.map((p) => ({
          Code: p.playerCode,
          Name: p.name,
          Role: p.role,
          'Secondary Role': p.secondaryRole || '-',
          Category: p.category,
          Group: p.auctionGroup || '-',
          Country: p.country,
          Overseas: p.isOverseas ? 'Yes' : 'No',
          Jersey: p.jerseyNumber,
          [`Base (${cur})`]: paiseToRupees(p.basePricePaise),
          Status: p.auctionStatus,
          Team: p.soldToTeamName || '-',
          [`Sold (${cur})`]: p.soldPricePaise ? paiseToRupees(p.soldPricePaise) : 0,
          Matches: p.matches || 0,
          Runs: p.runs || 0,
          Wickets: p.wickets || 0,
        })),
      };

    case 'players_by_role': {
      const grouped = new Map<string, Player[]>();
      for (const p of players) {
        const key = p.role || 'Unspecified';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key)!.push(p);
      }
      return {
        title: 'Players by Role',
        filename: `${slug}_players_by_role`,
        columns: ['Role', 'Total Players', 'Sold', 'Unsold', 'Remaining', `Total Sold Value (${cur})`, `Avg Sold Price (${cur})`],
        rows: Array.from(grouped.entries()).map(([role, list]) => {
          const sold = list.filter((p) => p.auctionStatus === 'Sold');
          const unsold = list.filter((p) => p.auctionStatus === 'Unsold');
          const totalPaise = sold.reduce((sum, p) => sum + (p.soldPricePaise || 0), 0);
          const avgPaise = sold.length > 0 ? Math.trunc(totalPaise / sold.length) : 0;
          return {
            Role: role,
            'Total Players': list.length,
            Sold: sold.length,
            Unsold: unsold.length,
            Remaining: list.length - sold.length - unsold.length,
            [`Total Sold Value (${cur})`]: paiseToRupees(totalPaise),
            [`Avg Sold Price (${cur})`]: paiseToRupees(avgPaise),
          };
        }),
      };
    }

    case 'players_by_category': {
      const grouped = new Map<string, Player[]>();
      for (const p of players) {
        const key = p.category || 'Uncategorized';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key)!.push(p);
      }
      return {
        title: 'Players by Category',
        filename: `${slug}_players_by_category`,
        columns: ['Category', 'Total Players', 'Sold', 'Unsold', 'Remaining', `Total Sold Value (${cur})`, `Avg Sold Price (${cur})`],
        rows: Array.from(grouped.entries()).map(([cat, list]) => {
          const sold = list.filter((p) => p.auctionStatus === 'Sold');
          const unsold = list.filter((p) => p.auctionStatus === 'Unsold');
          const totalPaise = sold.reduce((sum, p) => sum + (p.soldPricePaise || 0), 0);
          const avgPaise = sold.length > 0 ? Math.trunc(totalPaise / sold.length) : 0;
          return {
            Category: cat,
            'Total Players': list.length,
            Sold: sold.length,
            Unsold: unsold.length,
            Remaining: list.length - sold.length - unsold.length,
            [`Total Sold Value (${cur})`]: paiseToRupees(totalPaise),
            [`Avg Sold Price (${cur})`]: paiseToRupees(avgPaise),
          };
        }),
      };
    }

    case 'sold_players':
      return {
        title: 'Sold Players Report',
        filename: `${slug}_sold_players`,
        columns: ['Code', 'Player', 'Role', 'Category', 'Winning Team', `Base (${cur})`, `Final Price (${cur})`, 'Premium'],
        rows: players
          .filter((p) => p.auctionStatus === 'Sold')
          .map((p) => ({
            Code: p.playerCode,
            Player: p.name,
            Role: p.role,
            Category: p.category,
            'Winning Team': p.soldToTeamName || '-',
            [`Base (${cur})`]: paiseToRupees(p.basePricePaise),
            [`Final Price (${cur})`]: paiseToRupees(p.soldPricePaise || 0),
            Premium: paiseToRupees((p.soldPricePaise || 0) - p.basePricePaise),
          })),
      };

    case 'unsold_players':
      return {
        title: 'Unsold Players Report',
        filename: `${slug}_unsold_players`,
        columns: ['Code', 'Player', 'Role', 'Category', `Current Base (${cur})`, `Original Base (${cur})`, 'Attempts'],
        rows: players
          .filter((p) => p.auctionStatus === 'Unsold')
          .map((p) => ({
            Code: p.playerCode,
            Player: p.name,
            Role: p.role,
            Category: p.category,
            [`Current Base (${cur})`]: paiseToRupees(p.basePricePaise),
            [`Original Base (${cur})`]: paiseToRupees(p.originalBasePricePaise),
            Attempts: p.attemptCount || 0,
          })),
      };

    case 'remaining_players':
      return {
        title: 'Yet-to-be-Auctioned Players',
        filename: `${slug}_remaining_players`,
        columns: ['Code', 'Player', 'Role', 'Category', 'Country', `Base (${cur})`, 'Status'],
        rows: players
          .filter((p) => ['Registered', 'Approved', 'Yet to Auction'].includes(p.auctionStatus))
          .map((p) => ({
            Code: p.playerCode,
            Player: p.name,
            Role: p.role,
            Category: p.category,
            Country: p.country,
            [`Base (${cur})`]: paiseToRupees(p.basePricePaise),
            Status: p.auctionStatus,
          })),
      };

    case 'team_squads':
      return {
        title: 'Team-wise Purchased Players',
        filename: `${slug}_team_squads`,
        columns: ['Team', 'Short', 'Player', 'Code', 'Role', 'Category', 'Overseas', `Price (${cur})`],
        rows: teams.flatMap((t) =>
          players
            .filter((p) => p.auctionStatus === 'Sold' && p.soldToTeamId === t.id)
            .map((p) => ({
              Team: t.name,
              Short: t.shortName,
              Player: p.name,
              Code: p.playerCode,
              Role: p.role,
              Category: p.category,
              Overseas: p.isOverseas ? 'Yes' : 'No',
              [`Price (${cur})`]: paiseToRupees(p.soldPricePaise || 0),
            }))
        ),
      };

    case 'team_purse':
      return {
        title: 'Team-wise Remaining Purse',
        filename: `${slug}_team_purse`,
        columns: ['Team', 'Short', 'Owner', `Starting (${cur})`, `Spent (${cur})`, `Retention (${cur})`, `Remaining (${cur})`, 'Squad', 'Max Slots'],
        rows: teams.map((t) => ({
          Team: t.name,
          Short: t.shortName,
          Owner: t.ownerName,
          [`Starting (${cur})`]: paiseToRupees(t.startingPursePaise),
          [`Spent (${cur})`]: paiseToRupees(t.spentPaise),
          [`Retention (${cur})`]: paiseToRupees(t.retentionCostPaise || 0),
          [`Remaining (${cur})`]: paiseToRupees(t.remainingPursePaise),
          Squad: t.squadCount,
          'Max Slots': t.maxSquadSize,
        })),
      };

    case 'team_spending':
      return {
        title: 'Team-wise Total Spending',
        filename: `${slug}_team_spending`,
        columns: ['Team', 'Players Bought', `Total Spent (${cur})`, `Avg per Player (${cur})`, 'Budget Used (%)', 'Remaining Slots'],
        rows: teams.map((t) => {
          const avg = t.squadCount > 0 ? Math.trunc(t.spentPaise / t.squadCount) : 0;
          const pct = t.startingPursePaise > 0 ? ((t.spentPaise / t.startingPursePaise) * 100).toFixed(1) : '0.0';
          return {
            Team: t.name,
            'Players Bought': t.squadCount,
            [`Total Spent (${cur})`]: paiseToRupees(t.spentPaise),
            [`Avg per Player (${cur})`]: paiseToRupees(avg),
            'Budget Used (%)': `${pct}%`,
            'Remaining Slots': Math.max(0, t.maxSquadSize - t.squadCount),
          };
        }),
      };

    case 'bid_history':
      return {
        title: 'Complete Bid History',
        filename: `${slug}_bid_history`,
        columns: ['Time', 'Round', 'Player', 'Team', 'Bidder', `Amount (${cur})`, `Increment (${cur})`, 'Status', 'Reason'],
        rows: bids.map((b) => ({
          Time: b.createdAt?.toDate ? b.createdAt.toDate().toLocaleString() : '-',
          Round: b.round,
          Player: b.playerName,
          Team: b.teamName,
          Bidder: b.bidderName,
          [`Amount (${cur})`]: paiseToRupees(b.amountPaise),
          [`Increment (${cur})`]: paiseToRupees(b.incrementPaise),
          Status: b.status,
          Reason: b.reason || '-',
        })),
      };

    case 'tournament_summary': {
      const soldCount = players.filter((p) => p.auctionStatus === 'Sold').length;
      const unsoldCount = players.filter((p) => p.auctionStatus === 'Unsold').length;
      const remCount = players.filter((p) => !['Sold', 'Unsold', 'Withdrawn'].includes(p.auctionStatus)).length;
      const totalSpentPaise = teams.reduce((sum, t) => sum + (t.spentPaise || 0), 0);
      const totalPursePaise = teams.reduce((sum, t) => sum + (t.startingPursePaise || 0), 0);
      return {
        title: 'Tournament Summary',
        filename: `${slug}_summary`,
        columns: ['Metric', 'Value'],
        rows: [
          { Metric: 'Tournament', Value: tournament?.name || '-' },
          { Metric: 'Season', Value: tournament?.season || '-' },
          { Metric: 'Status', Value: tournament?.status || '-' },
          { Metric: 'Total Teams', Value: teams.length },
          { Metric: 'Total Registered Players', Value: players.length },
          { Metric: 'Players Sold', Value: soldCount },
          { Metric: 'Players Unsold', Value: unsoldCount },
          { Metric: 'Players Remaining', Value: remCount },
          { Metric: `Total Auction Spend (${cur})`, Value: paiseToRupees(totalSpentPaise) },
          { Metric: `Total Purse Pool (${cur})`, Value: paiseToRupees(totalPursePaise) },
          { Metric: 'Total Bids Recorded', Value: bids.length },
        ],
      };
    }

    case 'sale_details':
      return {
        title: 'Player-wise Sale Details',
        filename: `${slug}_sale_details`,
        columns: ['Sale Time', 'Player', 'Role', 'Category', 'Team', 'Round', 'Bids', `Base (${cur})`, `Final (${cur})`, 'Status'],
        rows: sales.map((s) => ({
          'Sale Time': s.createdAt?.toDate ? s.createdAt.toDate().toLocaleString() : '-',
          Player: s.playerName,
          Role: s.playerRole || '-',
          Category: s.playerCategory || '-',
          Team: s.teamName,
          Round: s.round,
          Bids: s.bidCount,
          [`Base (${cur})`]: paiseToRupees(s.basePricePaise),
          [`Final (${cur})`]: paiseToRupees(s.salePricePaise),
          Status: s.status,
        })),
      };
  }
}

export function exportReportToExcel(report: ReportDataSet): void {
  const worksheet = XLSX.utils.json_to_sheet(report.rows, { header: report.columns });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, report.title.slice(0, 31));
  XLSX.writeFile(workbook, `${report.filename}.xlsx`);
}

export function exportReportToCsv(report: ReportDataSet): void {
  const worksheet = XLSX.utils.json_to_sheet(report.rows, { header: report.columns });
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${report.filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface ImportedPlayerRow {
  rowNum: number;
  name: string;
  playerCode: string;
  jerseyNumber: number;
  age: number;
  dateOfBirth: string;
  gender: string;
  city: string;
  state: string;
  country: string;
  isOverseas: boolean;
  role: string;
  secondaryRole: string;
  preferredRole: string;
  isWicketKeeper: boolean;
  experienceLevel: string;
  battingStyle: string;
  bowlingStyle: string;
  category: string;
  auctionGroup: string;
  basePricePaise: number;
  previousTeam: string;
  matches: number;
  runs: number;
  highestScore: string;
  battingAverage: number;
  strikeRate: number;
  wickets: number;
  bowlingAverage: number;
  bestBowling: string;
  economyRate: number;
  description: string;
  mobile: string;
  email: string;
  photoUrl: string;
  duplicate?: boolean;
  warnings: string[];
  error?: string;
}

export const PLAYER_FIELD_MAP_TARGETS: Array<{
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}> = [
  { key: 'playerCode', label: 'Player ID', required: true, aliases: ['player id', 'playercode', 'code', 'id'] },
  { key: 'name', label: 'Player Name', required: true, aliases: ['name', 'player name', 'full name', 'player'] },
  { key: 'role', label: 'Primary Role', required: true, aliases: ['role', 'primary role', 'playing role'] },
  { key: 'category', label: 'Category', required: true, aliases: ['category', 'tier'] },
  { key: 'basePrice', label: 'Base Price', required: true, aliases: ['base price', 'baseprice', 'base', 'base (inr)'] },
  { key: 'jerseyNumber', label: 'Jersey #', aliases: ['jersey', 'jersey number', 'jersey #'] },
  { key: 'age', label: 'Age', aliases: ['age'] },
  { key: 'dateOfBirth', label: 'Date of Birth', aliases: ['date of birth', 'dob', 'birthdate'] },
  { key: 'gender', label: 'Gender', aliases: ['gender', 'sex'] },
  { key: 'city', label: 'City', aliases: ['city'] },
  { key: 'state', label: 'State', aliases: ['state', 'province'] },
  { key: 'country', label: 'Country', aliases: ['country', 'nationality'] },
  { key: 'isOverseas', label: 'Overseas (Yes/No)', aliases: ['overseas', 'isoverseas'] },
  { key: 'secondaryRole', label: 'Secondary Role', aliases: ['secondary role', 'secondaryrole'] },
  { key: 'preferredRole', label: 'Preferred Role', aliases: ['preferred role', 'preferredrole', 'position'] },
  { key: 'isWicketKeeper', label: 'Wicketkeeper (Yes/No)', aliases: ['wicketkeeper', 'iswicketkeeper', 'wk'] },
  { key: 'experienceLevel', label: 'Experience Level', aliases: ['experience level', 'experience'] },
  { key: 'battingStyle', label: 'Batting Style', aliases: ['batting style', 'battingstyle'] },
  { key: 'bowlingStyle', label: 'Bowling Style', aliases: ['bowling style', 'bowlingstyle'] },
  { key: 'auctionGroup', label: 'Auction Group / Set', aliases: ['auction group', 'set', 'group'] },
  { key: 'previousTeam', label: 'Previous Team', aliases: ['previous team', 'club'] },
  { key: 'matches', label: 'Matches', aliases: ['matches', 'mat'] },
  { key: 'runs', label: 'Runs', aliases: ['runs'] },
  { key: 'highestScore', label: 'Highest Score', aliases: ['highest score', 'hs', 'high score'] },
  { key: 'battingAverage', label: 'Batting Average', aliases: ['average', 'batting average', 'bat avg', 'battingaverage'] },
  { key: 'strikeRate', label: 'Strike Rate', aliases: ['strike rate', 'strikerate', 'sr'] },
  { key: 'wickets', label: 'Wickets', aliases: ['wickets', 'wkts'] },
  { key: 'bowlingAverage', label: 'Bowling Average', aliases: ['bowling average', 'bowl avg', 'bowlingaverage'] },
  { key: 'bestBowling', label: 'Best Bowling', aliases: ['best bowling', 'bb', 'best'] },
  { key: 'economyRate', label: 'Economy Rate', aliases: ['economy', 'economy rate', 'econ', 'economyrate'] },
  { key: 'description', label: 'Description / Bio', aliases: ['description', 'bio', 'notes'] },
  { key: 'mobile', label: 'Private Mobile', aliases: ['mobile', 'phone', 'contact'] },
  { key: 'email', label: 'Private Email', aliases: ['email', 'email address'] },
  { key: 'photoUrl', label: 'Photo URL', aliases: ['photourl', 'photo url', 'photo', 'image'] },
];

export async function readSpreadsheetRaw(file: File): Promise<{
  headers: string[];
  rows: Array<Record<string, unknown>>;
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
  const headerSet = new Set<string>();
  rows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
  return { headers: Array.from(headerSet), rows };
}

export function autoGuessColumnMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const field of PLAYER_FIELD_MAP_TARGETS) {
    const match = headers.find((h) => {
      const low = h.trim().toLowerCase();
      return field.aliases.includes(low) || low === field.label.toLowerCase() || low === field.key.toLowerCase();
    });
    if (match) mapping[field.key] = match;
  }
  return mapping;
}

export function transformMappedRows(
  rawRows: Array<Record<string, unknown>>,
  mapping: Record<string, string>,
  existingPlayers: Player[]
): ImportedPlayerRow[] {
  const existingNames = new Set(existingPlayers.map((p) => p.name.trim().toLowerCase()));
  const existingCodes = new Set(existingPlayers.map((p) => p.playerCode.trim().toLowerCase()));
  const seenNames = new Set<string>();
  const seenCodes = new Set<string>();

  const get = (row: Record<string, unknown>, fieldKey: string): string => {
    const col = mapping[fieldKey];
    if (!col) return '';
    return String(row[col] ?? '').trim();
  };

  return rawRows.map((row, idx) => {
    const warnings: string[] = [];
    const name = get(row, 'name');
    const rawCode = get(row, 'playerCode');
    const code = rawCode || `IMP-${String(idx + 1).padStart(3, '0')}`;
    if (!rawCode) warnings.push('Auto-generated Player ID');

    const roleRaw = get(row, 'role');
    const matchedRole =
      DEFAULT_ROLES.find((r) => r.toLowerCase() === roleRaw.toLowerCase()) || roleRaw || 'Batsman';
    if (!roleRaw) warnings.push('Defaulted role to Batsman');

    const country = get(row, 'country') || 'India';
    const overseasRaw = get(row, 'isOverseas').toLowerCase();
    const isOverseas =
      overseasRaw === 'yes' ||
      overseasRaw === 'true' ||
      overseasRaw === '1' ||
      (!overseasRaw && country.toLowerCase() !== 'india');

    const wkRaw = get(row, 'isWicketKeeper').toLowerCase();
    const isWicketKeeper =
      wkRaw === 'yes' || wkRaw === 'true' || wkRaw === '1' || matchedRole === 'Wicket Keeper';

    const baseStr = get(row, 'basePrice');
    if (!baseStr) warnings.push('Defaulted base price to 30000');
    const basePricePaise = Math.max(0, rupeesToPaise(baseStr || '30000'));

    const categoryRaw = get(row, 'category');
    if (!categoryRaw) warnings.push('Defaulted category to Gold');

    const jerseyNumber = Math.max(
      0,
      Math.min(999, parseInt(get(row, 'jerseyNumber') || String(idx + 1), 10) || idx + 1)
    );
    const age = Math.max(10, Math.min(75, parseInt(get(row, 'age') || '24', 10) || 24));

    const lowerName = name.toLowerCase();
    const lowerCode = code.toLowerCase();
    const isDup =
      (lowerName && existingNames.has(lowerName)) ||
      existingCodes.has(lowerCode) ||
      (lowerName && seenNames.has(lowerName)) ||
      seenCodes.has(lowerCode);

    if (lowerName) seenNames.add(lowerName);
    seenCodes.add(lowerCode);

    const photoUrlRaw = get(row, 'photoUrl');
    const fallbackPortrait =
      PORTRAIT_ASSETS[matchedRole as keyof typeof PORTRAIT_ASSETS] || PORTRAIT_ASSETS.Batsman;

    let error: string | undefined;
    if (name.length < 2) error = 'Missing or too short player name';
    else if (Number.isNaN(parseFloat(baseStr || '30000'))) error = 'Invalid base price';

    return {
      rowNum: idx + 2,
      name,
      playerCode: code.slice(0, 40),
      jerseyNumber,
      age,
      dateOfBirth: get(row, 'dateOfBirth').slice(0, 40),
      gender: get(row, 'gender').slice(0, 24) || 'Male',
      city: get(row, 'city').slice(0, 80),
      state: get(row, 'state').slice(0, 80),
      country: country.slice(0, 80),
      isOverseas,
      role: matchedRole.slice(0, 60),
      secondaryRole: get(row, 'secondaryRole').slice(0, 60),
      preferredRole: get(row, 'preferredRole').slice(0, 60),
      isWicketKeeper,
      experienceLevel: get(row, 'experienceLevel').slice(0, 60),
      battingStyle: get(row, 'battingStyle').slice(0, 60),
      bowlingStyle: get(row, 'bowlingStyle').slice(0, 60),
      category: (categoryRaw || 'Gold').slice(0, 60),
      auctionGroup: get(row, 'auctionGroup').slice(0, 60),
      basePricePaise,
      previousTeam: get(row, 'previousTeam').slice(0, 120),
      matches: Math.max(0, parseInt(get(row, 'matches') || '0', 10) || 0),
      runs: Math.max(0, parseInt(get(row, 'runs') || '0', 10) || 0),
      highestScore: get(row, 'highestScore').slice(0, 40),
      battingAverage: Math.max(0, parseFloat(get(row, 'battingAverage') || '0') || 0),
      strikeRate: Math.max(0, parseFloat(get(row, 'strikeRate') || '0') || 0),
      wickets: Math.max(0, parseInt(get(row, 'wickets') || '0', 10) || 0),
      bowlingAverage: Math.max(0, parseFloat(get(row, 'bowlingAverage') || '0') || 0),
      bestBowling: get(row, 'bestBowling').slice(0, 40),
      economyRate: Math.max(0, parseFloat(get(row, 'economyRate') || '0') || 0),
      description: get(row, 'description').slice(0, 800),
      mobile: get(row, 'mobile').slice(0, 40),
      email: get(row, 'email').slice(0, 200),
      photoUrl: photoUrlRaw.startsWith('http') ? photoUrlRaw : fallbackPortrait,
      duplicate: Boolean(isDup),
      warnings,
      error,
    };
  });
}

export function downloadPlayerImportTemplate(): void {
  const sample = [
    {
      'Player ID': 'PCL-101',
      'Player Name': 'Aarav Kulkarni',
      'Primary Role': 'Batsman',
      'Secondary Role': 'Part-time Spin',
      'Preferred Role': 'Opener',
      'Wicketkeeper': 'No',
      Category: 'Gold',
      'Auction Group': 'Set 1',
      'Base Price': 50000,
      'Jersey Number': 18,
      Age: 25,
      'Date of Birth': '2001-04-12',
      Gender: 'Male',
      City: 'Mumbai',
      State: 'Maharashtra',
      Country: 'India',
      Overseas: 'No',
      'Experience Level': 'Domestic',
      'Batting Style': 'Right-hand bat',
      'Bowling Style': 'Right-arm offbreak',
      'Previous Team': 'Mumbai Strikers',
      Matches: 22,
      Runs: 640,
      'Highest Score': '88*',
      'Batting Average': 32.0,
      'Strike Rate': 138.5,
      Wickets: 4,
      'Bowling Average': 28.5,
      'Best Bowling': '2/19',
      'Economy Rate': 7.4,
      Description: 'Aggressive right-handed top order batter',
      Mobile: '',
      Email: '',
      'Photo URL': '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Players');
  XLSX.writeFile(wb, 'crestbid_player_import_template.xlsx');
}

export function downloadImportErrorReport(rows: ImportedPlayerRow[]): void {
  const flagged = rows.filter((r) => r.error || r.duplicate || r.warnings.length > 0);
  const data = flagged.map((r) => ({
    'Row #': r.rowNum,
    'Player ID': r.playerCode,
    'Player Name': r.name || '-',
    Status: r.error ? 'ERROR' : r.duplicate ? 'DUPLICATE' : 'WARNING',
    Details: r.error || (r.duplicate ? 'Duplicate player ID or name' : r.warnings.join('; ')),
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Import Errors');
  XLSX.writeFile(wb, 'crestbid_import_error_report.xlsx');
}
