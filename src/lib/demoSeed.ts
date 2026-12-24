import {
  doc,
  writeBatch,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { db, auth, emailToKey } from './firebase';
import { PORTRAIT_ASSETS } from '../types/auction';

/**
 * One-time explicit demo tournament seeder for "Premier Cricket League 2027".
 * Never runs automatically on mount. Guarded by /meta/demoSeeded sentinel.
 * Uses the exact same database schema and real auction engine as production tournaments.
 */
export async function seedDemoTournament(): Promise<{ tournamentId: string; alreadySeeded: boolean }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in as admin to initialize the sample tournament.');

  const tournamentId = 'demo_pcl_2027';
  const sentinelRef = doc(db, 'meta', 'demoSeeded');
  const sentinelSnap = await getDoc(sentinelRef);
  if (sentinelSnap.exists() && sentinelSnap.data()?.seeded === true) {
    return { tournamentId: sentinelSnap.data()?.tournamentId || tournamentId, alreadySeeded: true };
  }

  const batch = writeBatch(db);
  const startingPursePaise = 100000000; // ₹10,00,000 in paise

  batch.set(doc(db, 'tournaments', tournamentId), {
    name: 'Premier Cricket League 2027',
    season: '2027',
    venue: 'Wankhede Broadcast Arena, Mumbai',
    auctionDate: '2027-01-24',
    description: 'Official sample tournament (Demo Mode) with 4 franchises, ₹10,00,000 purse per team, and 20 registered players.',
    currency: 'INR',
    currencySymbol: '₹',
    status: 'Live',
    logoUrl: PORTRAIT_ASSETS.Trophy,
    accentColor: '#2563EB',
    isPublic: true,
    publicShowPurse: true,
    isDemo: true,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'auctionSettings', tournamentId), {
    tournamentId,
    startingPursePaise,
    minSquadSize: 4,
    maxSquadSize: 8,
    minBidIncrementPaise: 500000, // ₹5,000
    customIncrements: [
      { upToPaise: 10000000, incrementPaise: 500000 }, // up to ₹1L -> +₹5,000
      { upToPaise: 30000000, incrementPaise: 1000000 }, // up to ₹3L -> +₹10,000
      { upToPaise: 100000000, incrementPaise: 2500000 }, // up to ₹10L -> +₹25,000
    ],
    categoryIncrements: {
      Marquee: 2500000,
      Platinum: 1000000,
      Gold: 500000,
    },
    timerDurationSec: 30,
    timerExtensionSec: 10,
    extensionThresholdSec: 8,
    maxOverseasPlayers: 2,
    roleLimits: {
      Batsman: 4,
      Bowler: 4,
      'All-rounder': 3,
      'Wicket Keeper': 2,
    },
    categoryLimits: {},
    maxBidPaise: 0,
    reservePerSlotPaise: 3000000, // ₹30,000 reserve per mandatory slot
    retentionEnabled: false,
    maxRetentions: 0,
    rtmEnabled: false,
    maxRtmPerTeam: 0,
    reauctionEnabled: true,
    maxReauctionAttempts: 3,
    currencySymbol: '₹',
    publicShowPurse: true,
    mode: 'live',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'auctions', tournamentId), {
    tournamentId,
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

  const teams = [
    {
      id: 'demo_team_mavericks',
      name: 'Mumbai Mavericks',
      shortName: 'MUM',
      primaryColor: '#2563EB',
      ownerName: 'Rohan Mehta',
      ownerEmail: 'owner1.demo@crestbid.example',
      description: 'Aggressive coastal franchise targeting top-order power hitters.',
    },
    {
      id: 'demo_team_royals',
      name: 'Bengaluru Falcons',
      shortName: 'BLR',
      primaryColor: '#DC2626',
      ownerName: 'Kavya Nair',
      ownerEmail: 'owner2.demo@crestbid.example',
      description: 'Analytical squad built around multi-skill all-rounders.',
    },
    {
      id: 'demo_team_titans',
      name: 'Chennai Mariners',
      shortName: 'CHE',
      primaryColor: '#EAB308',
      ownerName: 'Suresh Iyer',
      ownerEmail: 'owner3.demo@crestbid.example',
      description: 'Balanced bowling unit favoring experienced finishers.',
    },
    {
      id: 'demo_team_knights',
      name: 'Delhi Strikers',
      shortName: 'DEL',
      primaryColor: '#16A34A',
      ownerName: 'Ananya Verma',
      ownerEmail: 'owner4.demo@crestbid.example',
      description: 'High-pace attack backed by dynamic emerging batters.',
    },
  ];

  for (const t of teams) {
    batch.set(doc(db, 'teams', t.id), {
      tournamentId,
      name: t.name,
      shortName: t.shortName,
      logoUrl: '',
      primaryColor: t.primaryColor,
      ownerName: t.ownerName,
      ownerUid: '',
      startingPursePaise,
      spentPaise: 0,
      retentionCostPaise: 0,
      adjustmentsPaise: 0,
      remainingPursePaise: startingPursePaise,
      squadCount: 0,
      overseasCount: 0,
      minSquadSize: 4,
      maxSquadSize: 8,
      rtmRemaining: 0,
      description: t.description,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'teamPrivate', t.id), {
      tournamentId,
      ownerUid: '',
      ownerEmail: t.ownerEmail,
      ownerPhone: '',
      updatedAt: serverTimestamp(),
    });

    const emailKey = emailToKey(t.ownerEmail);
    batch.set(doc(db, 'ownerInvites', emailKey), {
      emailKey,
      email: t.ownerEmail,
      ownerName: t.ownerName,
      teamId: t.id,
      teamName: t.name,
      tournamentId,
      linkedUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const players: Array<{
    code: string;
    name: string;
    jersey: number;
    age: number;
    city: string;
    state: string;
    country: string;
    overseas: boolean;
    role: 'Batsman' | 'Bowler' | 'All-rounder' | 'Wicket Keeper';
    bat: string;
    bowl: string;
    category: string;
    baseRupees: number;
    matches: number;
    runs: number;
    avg: number;
    sr: number;
    wkts: number;
    econ: number;
    desc: string;
  }> = [
    { code: 'PCL-001', name: 'Aarav Deshmukh', jersey: 18, age: 27, city: 'Mumbai', state: 'Maharashtra', country: 'India', overseas: false, role: 'Batsman', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', category: 'Marquee', baseRupees: 150000, matches: 68, runs: 2410, avg: 41.5, sr: 144.2, wkts: 4, econ: 7.4, desc: 'Explosive top-order anchor with consistent powerplay strike rate.' },
    { code: 'PCL-002', name: 'Vikramaditya Rao', jersey: 93, age: 28, city: 'Hyderabad', state: 'Telangana', country: 'India', overseas: false, role: 'Bowler', bat: 'Right-hand bat', bowl: 'Right-arm fast', category: 'Marquee', baseRupees: 150000, matches: 74, runs: 140, avg: 9.3, sr: 88.5, wkts: 108, econ: 6.9, desc: 'Pinpoint yorker specialist trusted in death overs.' },
    { code: 'PCL-003', name: 'Raghav Kulkarni', jersey: 33, age: 26, city: 'Pune', state: 'Maharashtra', country: 'India', overseas: false, role: 'All-rounder', bat: 'Left-hand bat', bowl: 'Right-arm medium-fast', category: 'Marquee', baseRupees: 120000, matches: 61, runs: 1380, avg: 31.4, sr: 151.0, wkts: 58, econ: 7.8, desc: 'High-impact finisher capable of swinging the new ball.' },
    { code: 'PCL-004', name: 'Liam Gallagher-Shaw', jersey: 22, age: 29, city: 'Melbourne', state: 'Victoria', country: 'Australia', overseas: true, role: 'Wicket Keeper', bat: 'Right-hand bat', bowl: 'None', category: 'Marquee', baseRupees: 150000, matches: 82, runs: 2190, avg: 36.2, sr: 149.7, wkts: 0, econ: 0, desc: 'Athletic gloveman and aggressive opener from the Big Bash circuit.' },
    { code: 'PCL-005', name: 'Siddharth Nair', jersey: 7, age: 25, city: 'Kochi', state: 'Kerala', country: 'India', overseas: false, role: 'Batsman', bat: 'Left-hand bat', bowl: 'None', category: 'Platinum', baseRupees: 100000, matches: 49, runs: 1520, avg: 34.5, sr: 139.6, wkts: 0, econ: 0, desc: 'Graceful stroke-maker against pace and spin alike.' },
    { code: 'PCL-006', name: 'Arjun Malhotra', jersey: 45, age: 24, city: 'Chandigarh', state: 'Punjab', country: 'India', overseas: false, role: 'All-rounder', bat: 'Right-hand bat', bowl: 'Slow left-arm orthodox', category: 'Platinum', baseRupees: 100000, matches: 52, runs: 960, avg: 28.1, sr: 136.4, wkts: 64, econ: 6.7, desc: 'Economical middle-overs spinner and dependable number six.' },
    { code: 'PCL-007', name: 'Kagiso Mokoena', jersey: 25, age: 27, city: 'Johannesburg', state: 'Gauteng', country: 'South Africa', overseas: true, role: 'Bowler', bat: 'Left-hand bat', bowl: 'Right-arm express fast', category: 'Platinum', baseRupees: 100000, matches: 65, runs: 215, avg: 12.1, sr: 112.0, wkts: 92, econ: 7.5, desc: 'Steep bounce bowler generating pace on flat surfaces.' },
    { code: 'PCL-008', name: 'Ishaan Chatterjee', jersey: 12, age: 23, city: 'Kolkata', state: 'West Bengal', country: 'India', overseas: false, role: 'Wicket Keeper', bat: 'Left-hand bat', bowl: 'None', category: 'Platinum', baseRupees: 80000, matches: 39, runs: 1110, avg: 32.6, sr: 142.8, wkts: 0, econ: 0, desc: 'Sharp behind the stumps with fearless reverse-sweep game.' },
    { code: 'PCL-009', name: 'Pranav Joshi', jersey: 10, age: 28, city: 'Indore', state: 'MP', country: 'India', overseas: false, role: 'Batsman', bat: 'Right-hand bat', bowl: 'Right-arm legbreak', category: 'Gold', baseRupees: 60000, matches: 44, runs: 1290, avg: 33.9, sr: 133.5, wkts: 8, econ: 7.9, desc: 'Reliable middle-order stabilizer during tricky chases.' },
    { code: 'PCL-010', name: 'Harshvardhan Gill', jersey: 77, age: 26, city: 'Amritsar', state: 'Punjab', country: 'India', overseas: false, role: 'Bowler', bat: 'Right-hand bat', bowl: 'Left-arm medium-fast', category: 'Gold', baseRupees: 60000, matches: 47, runs: 185, avg: 11.5, sr: 102.2, wkts: 61, econ: 7.3, desc: 'Swings the white ball early inside the powerplay.' },
    { code: 'PCL-011', name: 'Devendra Jadeja', jersey: 8, age: 30, city: 'Rajkot', state: 'Gujarat', country: 'India', overseas: false, role: 'All-rounder', bat: 'Left-hand bat', bowl: 'Left-arm orthodox', category: 'Gold', baseRupees: 60000, matches: 79, runs: 1120, avg: 29.4, sr: 131.8, wkts: 76, econ: 6.5, desc: 'Veteran campaigner known for electric boundary fielding.' },
    { code: 'PCL-012', name: 'Benny Cartwright', jersey: 54, age: 25, city: 'Birmingham', state: 'West Midlands', country: 'England', overseas: true, role: 'All-rounder', bat: 'Right-hand bat', bowl: 'Right-arm fast-medium', category: 'Gold', baseRupees: 75000, matches: 38, runs: 880, avg: 27.5, sr: 156.2, wkts: 34, econ: 8.2, desc: 'Dynamic boundary hitter with skiddy back-of-a-length pace.' },
    { code: 'PCL-013', name: 'Kabir Sharma', jersey: 19, age: 22, city: 'Jaipur', state: 'Rajasthan', country: 'India', overseas: false, role: 'Batsman', bat: 'Right-hand bat', bowl: 'None', category: 'Silver', baseRupees: 40000, matches: 24, runs: 690, avg: 31.3, sr: 141.0, wkts: 0, econ: 0, desc: 'U-23 domestic standout with crisp lofted drives.' },
    { code: 'PCL-014', name: 'Nikhil Subramanian', jersey: 99, age: 24, city: 'Chennai', state: 'Tamil Nadu', country: 'India', overseas: false, role: 'Bowler', bat: 'Right-hand bat', bowl: 'Right-arm legbreak', category: 'Silver', baseRupees: 40000, matches: 31, runs: 95, avg: 8.6, sr: 79.0, wkts: 46, econ: 6.8, desc: 'Deceptive googly bowler thriving on turning tracks.' },
    { code: 'PCL-015', name: 'Ritesh Choudhary', jersey: 27, age: 27, city: 'Lucknow', state: 'UP', country: 'India', overseas: false, role: 'Wicket Keeper', bat: 'Right-hand bat', bowl: 'None', category: 'Silver', baseRupees: 40000, matches: 33, runs: 780, avg: 26.8, sr: 138.4, wkts: 0, econ: 0, desc: 'Clean striker in the lower middle order.' },
    { code: 'PCL-016', name: 'Tarek Hassan', jersey: 66, age: 26, city: 'Dhaka', state: 'Dhaka', country: 'Bangladesh', overseas: true, role: 'Bowler', bat: 'Left-hand bat', bowl: 'Left-arm fast-medium', category: 'Silver', baseRupees: 50000, matches: 42, runs: 130, avg: 10.2, sr: 94.0, wkts: 59, econ: 7.1, desc: 'Clever cutter specialist who excels on slower decks.' },
    { code: 'PCL-017', name: 'Yashwant Patil', jersey: 31, age: 20, city: 'Nagpur', state: 'Maharashtra', country: 'India', overseas: false, role: 'Batsman', bat: 'Left-hand bat', bowl: 'Right-arm offbreak', category: 'Emerging', baseRupees: 30000, matches: 14, runs: 412, avg: 34.3, sr: 146.5, wkts: 3, econ: 7.2, desc: 'Fearless teenage prospect discovered in state T20 trials.' },
    { code: 'PCL-018', name: 'Samarth Bhatia', jersey: 5, age: 21, city: 'Noida', state: 'UP', country: 'India', overseas: false, role: 'All-rounder', bat: 'Right-hand bat', bowl: 'Right-arm medium', category: 'Emerging', baseRupees: 30000, matches: 17, runs: 325, avg: 25.0, sr: 139.2, wkts: 21, econ: 7.6, desc: 'Energetic utility player offering depth with bat and ball.' },
    { code: 'PCL-019', name: 'Tanmay Saxena', jersey: 88, age: 21, city: 'Bhopal', state: 'MP', country: 'India', overseas: false, role: 'Bowler', bat: 'Right-hand bat', bowl: 'Right-arm fast', category: 'Emerging', baseRupees: 30000, matches: 16, runs: 48, avg: 8.0, sr: 85.0, wkts: 24, econ: 7.9, desc: 'Young speedster consistently clocking high 140s.' },
    { code: 'PCL-020', name: 'Ayaan Mirza', jersey: 14, age: 20, city: 'Bengaluru', state: 'Karnataka', country: 'India', overseas: false, role: 'Wicket Keeper', bat: 'Left-hand bat', bowl: 'None', category: 'Emerging', baseRupees: 30000, matches: 12, runs: 295, avg: 29.5, sr: 135.8, wkts: 0, econ: 0, desc: 'Agile young wicketkeeper with calm finishing temperament.' },
  ];

  players.forEach((p, idx) => {
    const pid = `demo_player_${String(idx + 1).padStart(2, '0')}`;
    const basePricePaise = p.baseRupees * 100;
    batch.set(doc(db, 'players', pid), {
      tournamentId,
      playerCode: p.code,
      name: p.name,
      photoUrl: PORTRAIT_ASSETS[p.role],
      jerseyNumber: p.jersey,
      age: p.age,
      city: p.city,
      state: p.state,
      country: p.country,
      isOverseas: p.overseas,
      role: p.role,
      battingStyle: p.bat,
      bowlingStyle: p.bowl,
      category: p.category,
      basePricePaise,
      originalBasePricePaise: basePricePaise,
      previousTeam: '',
      matches: p.matches,
      runs: p.runs,
      battingAverage: p.avg,
      strikeRate: p.sr,
      wickets: p.wkts,
      economyRate: p.econ,
      description: p.desc,
      registrationStatus: 'Approved',
      auctionStatus: 'Yet to Auction',
      soldToTeamId: '',
      soldToTeamName: '',
      soldToTeamShortName: '',
      soldPricePaise: 0,
      attemptCount: 0,
      isRetained: false,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  batch.set(sentinelRef, {
    seeded: true,
    tournamentId,
    seededBy: uid,
    seededAt: serverTimestamp(),
  });

  await batch.commit();
  return { tournamentId, alreadySeeded: false };
}
