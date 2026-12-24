import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'owner' | 'spectator';

export type TournamentStatus =
  | 'Draft'
  | 'Registration Open'
  | 'Ready'
  | 'Ready for Auction'
  | 'Live'
  | 'Auction Live'
  | 'Completed';

export type PlayerAuctionStatus =
  | 'Registered'
  | 'Approved'
  | 'Yet to Auction'
  | 'Live'
  | 'Sold'
  | 'Unsold'
  | 'Withdrawn';

export type AuctionLiveStatus =
  | 'idle'
  | 'ready'
  | 'bidding'
  | 'paused'
  | 'sold'
  | 'unsold'
  | 'completed';

export type AuctionMode = 'live' | 'draft';

export type BidStatus = 'accepted' | 'rejected' | 'reverted';

export const BOOTSTRAP_ADMIN_EMAIL = 'aynulwebsite@gmail.com';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const FIELD_LIMITS = {
  NAME_MAX: 120,
  TOURNAMENT_NAME_MAX: 140,
  SHORT_NAME_MAX: 10,
  EMAIL_MAX: 200,
  PHONE_MAX: 40,
  DESCRIPTION_MAX: 800,
  TOURNAMENT_DESC_MAX: 1000,
  URL_MAX: 1000,
  ROLE_MAX: 60,
  CATEGORY_MAX: 60,
  COUNTRY_MAX: 80,
  CITY_MAX: 80,
  SUMMARY_MAX: 400,
  REASON_MAX: 300,
  CUSTOM_INCREMENTS_MAX: 10,
} as const;

export const DEFAULT_ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicket Keeper'] as const;

export const DEFAULT_CATEGORIES = [
  'Platinum',
  'Gold',
  'Silver',
  'Bronze',
  'Emerging Players',
  'Local Players',
  'Overseas Players',
] as const;

export const DEFAULT_PLAYER_CATEGORY_PRESETS = [
  { name: 'Platinum', description: 'Marquee tier-1 players with highest base value', defaultBasePriceRupees: 150000, bidIncrementRupees: 10000, maxPerTeam: 2, color: '#60A5FA', sortOrder: 1 },
  { name: 'Gold', description: 'Proven core performers and key match winners', defaultBasePriceRupees: 100000, bidIncrementRupees: 5000, maxPerTeam: 4, color: '#EAB308', sortOrder: 2 },
  { name: 'Silver', description: 'Balanced squad regulars and specialists', defaultBasePriceRupees: 50000, bidIncrementRupees: 5000, maxPerTeam: 6, color: '#94A3B8', sortOrder: 3 },
  { name: 'Bronze', description: 'Value depth picks and backup specialists', defaultBasePriceRupees: 30000, bidIncrementRupees: 2500, maxPerTeam: 8, color: '#D97706', sortOrder: 4 },
  { name: 'Emerging Players', description: 'Rising youth talent and uncapped prospects', defaultBasePriceRupees: 20000, bidIncrementRupees: 2000, maxPerTeam: 4, color: '#22C55E', sortOrder: 5 },
  { name: 'Local Players', description: 'Domestic regional talent pool', defaultBasePriceRupees: 25000, bidIncrementRupees: 2500, maxPerTeam: 10, color: '#38BDF8', sortOrder: 6 },
  { name: 'Overseas Players', description: 'International signings subject to overseas cap', defaultBasePriceRupees: 120000, bidIncrementRupees: 10000, maxPerTeam: 4, color: '#A78BFA', sortOrder: 7 },
] as const;

export interface PlayerCategory {
  id: string;
  tournamentId: string;
  name: string;
  description?: string;
  defaultBasePricePaise: number;
  bidIncrementPaise: number;
  maxPerTeam?: number;
  color?: string;
  sortOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const PORTRAIT_ASSETS = {
  Batsman: '/src/assets/images/player_portrait_batsman_1797747339674.jpg',
  Bowler: '/src/assets/images/player_portrait_bowler_1797747339019.jpg',
  'All-rounder': '/src/assets/images/player_portrait_allrounder_1797747337983.jpg',
  'Wicket Keeper': '/src/assets/images/player_portrait_keeper_1797747336831.jpg',
  StadiumHero: '/src/assets/images/stadium_hero_banner_1797747338971.jpg',
  Trophy: '/src/assets/images/tournament_trophy_emblem_1797747339139.jpg',
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  assignedTeamId?: string;
  assignedTournamentId?: string;
  photoUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OwnerInvite {
  id: string;
  emailKey: string;
  email: string;
  ownerName: string;
  teamId: string;
  teamName: string;
  tournamentId: string;
  linkedUid?: string;
  username?: string;
  mobile?: string;
  status?: 'active' | 'deactivated';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Tournament {
  id: string;
  name: string;
  season: string;
  venue?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  auctionDate?: string;
  maxTeams?: number;
  maxPlayers?: number;
  minSquadSize?: number;
  maxSquadSize?: number;
  startingPursePaise?: number;
  description?: string;
  currency: string;
  currencySymbol: string;
  status: TournamentStatus;
  logoUrl?: string;
  bannerUrl?: string;
  accentColor?: string;
  isPublic: boolean;
  publicShowPurse: boolean;
  isDemo: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface IncrementTier {
  upToPaise: number;
  incrementPaise: number;
}

export interface AuctionSettings {
  tournamentId: string;
  startingPursePaise: number;
  minSquadSize: number;
  maxSquadSize: number;
  minBidIncrementPaise: number;
  customIncrements?: IncrementTier[];
  categoryIncrements?: Record<string, number>;
  timerDurationSec: number;
  timerExtensionSec: number;
  extensionThresholdSec: number;
  maxOverseasPlayers: number;
  roleLimits?: Record<string, number>;
  categoryLimits?: Record<string, number>;
  maxBidPaise: number;
  reservePerSlotPaise: number;
  retentionEnabled: boolean;
  maxRetentions?: number;
  rtmEnabled: boolean;
  maxRtmPerTeam?: number;
  reauctionEnabled: boolean;
  maxReauctionAttempts?: number;
  currencySymbol: string;
  publicShowPurse: boolean;
  mode: AuctionMode;
  updatedAt?: Timestamp;
}

export interface Team {
  id: string;
  tournamentId: string;
  name: string;
  shortName: string;
  logoUrl?: string;
  bannerUrl?: string;
  primaryColor: string;
  secondaryColor?: string;
  status?: 'Active' | 'Inactive';
  ownerName: string;
  ownerUid: string;
  startingPursePaise: number;
  spentPaise: number;
  retentionCostPaise: number;
  adjustmentsPaise: number;
  remainingPursePaise: number;
  squadCount: number;
  overseasCount: number;
  minSquadSize: number;
  maxSquadSize: number;
  rtmRemaining?: number;
  description?: string;
  isDemo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeamPrivate {
  tournamentId: string;
  ownerUid: string;
  ownerEmail: string;
  ownerPhone?: string;
  updatedAt?: Timestamp;
}

export interface Player {
  id: string;
  tournamentId: string;
  playerCode: string;
  name: string;
  photoUrl?: string;
  jerseyNumber: number;
  age: number;
  dateOfBirth?: string;
  gender?: string;
  city?: string;
  state?: string;
  country: string;
  isOverseas: boolean;
  role: string;
  secondaryRole?: string;
  preferredRole?: string;
  isWicketKeeper?: boolean;
  experienceLevel?: string;
  battingStyle?: string;
  bowlingStyle?: string;
  category: string;
  auctionGroup?: string;
  basePricePaise: number;
  originalBasePricePaise: number;
  previousTeam?: string;
  matches?: number;
  runs?: number;
  highestScore?: string;
  battingAverage?: number;
  strikeRate?: number;
  wickets?: number;
  bowlingAverage?: number;
  bestBowling?: string;
  economyRate?: number;
  description?: string;
  registrationStatus?: string;
  auctionStatus: PlayerAuctionStatus;
  soldToTeamId?: string;
  soldToTeamName?: string;
  soldToTeamShortName?: string;
  soldPricePaise?: number;
  attemptCount: number;
  isRetained: boolean;
  isDemo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlayerPrivate {
  tournamentId: string;
  mobile?: string;
  email?: string;
  updatedAt?: Timestamp;
}

export interface Auction {
  id: string;
  tournamentId: string;
  status: AuctionLiveStatus;
  mode: AuctionMode;
  round: number;
  currentPlayerId?: string;
  currentPlayerName?: string;
  currentPlayerPhotoUrl?: string;
  currentPlayerRole?: string;
  currentPlayerCategory?: string;
  currentPlayerJersey?: number;
  currentBasePricePaise?: number;
  currentBidPaise: number;
  highestTeamId?: string;
  highestTeamName?: string;
  highestTeamShortName?: string;
  highestTeamColor?: string;
  highestBidderUid?: string;
  bidCount: number;
  timerDurationSec: number;
  timerEndsAtMs: number;
  timerRemainingMs: number;
  lastBidId?: string;
  lastBidAtMs?: number;
  lastActionType?: string;
  lastResultPlayerId?: string;
  lastResultPlayerName?: string;
  lastResultTeamName?: string;
  lastResultPricePaise?: number;
  lastResultStatus?: string;
  lastResultAtMs?: number;
  auctioneerUid: string;
  updatedAt?: Timestamp;
}

export interface Bid {
  id: string;
  auctionId: string;
  tournamentId: string;
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  bidderUid: string;
  bidderName: string;
  amountPaise: number;
  incrementPaise: number;
  status: BidStatus;
  reason?: string;
  round: number;
  idempotencyKey: string;
  createdAt?: Timestamp;
}

export interface Sale {
  id: string;
  tournamentId: string;
  auctionId: string;
  playerId: string;
  playerName: string;
  playerRole?: string;
  playerCategory?: string;
  playerPhotoUrl?: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  basePricePaise: number;
  salePricePaise: number;
  round: number;
  bidCount: number;
  status: 'active' | 'reverted';
  soldByUid: string;
  createdAt?: Timestamp;
}

export interface Retention {
  id: string;
  tournamentId: string;
  teamId: string;
  teamName: string;
  playerId: string;
  playerName: string;
  costPaise: number;
  type: 'retention' | 'rtm';
  createdAt?: Timestamp;
}

export interface AuctionEvent {
  id: string;
  tournamentId: string;
  auctionId: string;
  actionType: string;
  summary: string;
  actorUid: string;
  actorRole: 'admin' | 'owner';
  playerId?: string;
  playerName?: string;
  teamId?: string;
  teamName?: string;
  amountPaise?: number;
  isUndo: boolean;
  targetEventId?: string;
  createdAt?: Timestamp;
}
