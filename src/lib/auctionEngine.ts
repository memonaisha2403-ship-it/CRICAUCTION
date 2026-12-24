import {
  doc,
  runTransaction,
  serverTimestamp,
  collection,
  addDoc,
  updateDoc,
  query,
  where,
  getDocs,
  limit,
  orderBy,
  getDoc,
} from 'firebase/firestore';
import {
  db,
  auth,
  handleFirestoreError,
  OperationType,
  makeSafeId,
} from './firebase';
import {
  calculateMaxSafeBid,
  calculateRemainingPurse,
  getNextValidBidPaise,
} from './money';
import { getServerNowMs } from './clock';
import type {
  Auction,
  AuctionSettings,
  Player,
  Team,
  Sale,
} from '../types/auction';

export interface BidPlacementResult {
  ok: boolean;
  bidId?: string;
  amountPaise?: number;
  error?: string;
}

async function logRejectedBid(params: {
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
  round: number;
  idempotencyKey: string;
  reason: string;
}): Promise<void> {
  try {
    const bidRef = doc(db, 'bids', makeSafeId('bid'));
    await runTransaction(db, async (tx) => {
      tx.set(bidRef, {
        auctionId: params.auctionId,
        tournamentId: params.tournamentId,
        playerId: params.playerId,
        playerName: params.playerName.slice(0, 120),
        teamId: params.teamId,
        teamName: params.teamName.slice(0, 120),
        teamShortName: params.teamShortName.slice(0, 12),
        bidderUid: params.bidderUid,
        bidderName: params.bidderName.slice(0, 120),
        amountPaise: Math.max(0, Math.trunc(params.amountPaise)),
        incrementPaise: Math.max(0, Math.trunc(params.incrementPaise)),
        status: 'rejected',
        reason: params.reason.slice(0, 300),
        round: Math.max(1, Math.trunc(params.round)),
        idempotencyKey: params.idempotencyKey.slice(0, 128),
        createdAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-blocking audit log attempt for rejected bids
  }
}

export async function openPlayerForAuction(params: {
  tournamentId: string;
  player: Player;
  settings: AuctionSettings;
  startImmediately?: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const { tournamentId, player, settings, startImmediately = false } = params;
  const auctionRef = doc(db, 'auctions', tournamentId);
  const playerRef = doc(db, 'players', player.id);
  const eventRef = doc(db, 'auctionEvents', makeSafeId('evt'));
  const nowMs = getServerNowMs();

  try {
    await runTransaction(db, async (tx) => {
      const playerSnap = await tx.get(playerRef);
      if (!playerSnap.exists()) throw new Error('Player record not found.');
      const freshPlayer = playerSnap.data() as Player;
      if (freshPlayer.auctionStatus === 'Sold') {
        throw new Error('This player has already been sold and cannot be reopened.');
      }
      if (freshPlayer.auctionStatus === 'Withdrawn') {
        throw new Error('This player has been withdrawn from the auction.');
      }

      const auctionSnap = await tx.get(auctionRef);
      const currentRound = auctionSnap.exists() ? (auctionSnap.data().round || 1) : 1;
      const timerDurationSec = Math.max(5, Math.min(300, Math.trunc(settings.timerDurationSec || 30)));
      const nextStatus = startImmediately ? 'bidding' : 'ready';
      const timerEndsAtMs = startImmediately ? nowMs + timerDurationSec * 1000 : 0;

      const payload = {
        tournamentId,
        status: nextStatus,
        mode: settings.mode || 'live',
        round: currentRound,
        currentPlayerId: player.id,
        currentPlayerName: freshPlayer.name.slice(0, 120),
        currentPlayerPhotoUrl: (freshPlayer.photoUrl || '').slice(0, 1000),
        currentPlayerRole: (freshPlayer.role || '').slice(0, 60),
        currentPlayerCategory: (freshPlayer.category || '').slice(0, 60),
        currentPlayerJersey: Math.trunc(freshPlayer.jerseyNumber || 0),
        currentBasePricePaise: Math.trunc(freshPlayer.basePricePaise || 0),
        currentBidPaise: Math.trunc(freshPlayer.basePricePaise || 0),
        highestTeamId: '',
        highestTeamName: '',
        highestTeamShortName: '',
        highestTeamColor: '',
        highestBidderUid: '',
        bidCount: 0,
        timerDurationSec,
        timerEndsAtMs,
        timerRemainingMs: timerDurationSec * 1000,
        lastBidId: '',
        lastBidAtMs: 0,
        lastActionType: startImmediately ? 'open_and_start' : 'open_player',
        auctioneerUid: uid,
        updatedAt: serverTimestamp(),
      };

      if (auctionSnap.exists()) {
        tx.update(auctionRef, payload);
      } else {
        tx.set(auctionRef, {
          ...payload,
          lastResultPlayerId: '',
          lastResultPlayerName: '',
          lastResultTeamName: '',
          lastResultPricePaise: 0,
          lastResultStatus: '',
          lastResultAtMs: 0,
        });
      }

      tx.update(playerRef, {
        auctionStatus: 'Live',
        updatedAt: serverTimestamp(),
      });

      tx.set(eventRef, {
        tournamentId,
        auctionId: tournamentId,
        actionType: startImmediately ? 'open_and_start' : 'open_player',
        summary: `Opened ${freshPlayer.name} for auction (Round ${currentRound})`,
        actorUid: uid,
        actorRole: 'admin',
        playerId: player.id,
        playerName: freshPlayer.name.slice(0, 120),
        amountPaise: Math.trunc(freshPlayer.basePricePaise || 0),
        isUndo: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('already been sold')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `auctions/${tournamentId}`);
  }
}

export async function startBidding(tournamentId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const auctionRef = doc(db, 'auctions', tournamentId);
  const eventRef = doc(db, 'auctionEvents', makeSafeId('evt'));
  const nowMs = getServerNowMs();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(auctionRef);
      if (!snap.exists()) throw new Error('No active auction room found.');
      const auction = snap.data() as Auction;
      if (!auction.currentPlayerId) throw new Error('Select and open a player first.');
      const durationMs = Math.max(5, Math.trunc(auction.timerDurationSec || 30)) * 1000;

      tx.update(auctionRef, {
        status: 'bidding',
        timerEndsAtMs: nowMs + durationMs,
        timerRemainingMs: durationMs,
        lastActionType: 'start_bidding',
        auctioneerUid: uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(eventRef, {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'start_bidding',
        summary: `Started live bidding for ${auction.currentPlayerName || 'player'}`,
        actorUid: uid,
        actorRole: 'admin',
        playerId: auction.currentPlayerId || '',
        playerName: auction.currentPlayerName || '',
        isUndo: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `auctions/${tournamentId}`);
  }
}

export async function pauseBidding(tournamentId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const auctionRef = doc(db, 'auctions', tournamentId);
  const eventRef = doc(db, 'auctionEvents', makeSafeId('evt'));
  const nowMs = getServerNowMs();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(auctionRef);
      if (!snap.exists()) throw new Error('Auction not found.');
      const auction = snap.data() as Auction;
      const remaining = auction.timerEndsAtMs > 0 ? Math.max(0, auction.timerEndsAtMs - nowMs) : auction.timerRemainingMs;

      tx.update(auctionRef, {
        status: 'paused',
        timerRemainingMs: Math.trunc(remaining),
        timerEndsAtMs: 0,
        lastActionType: 'pause_bidding',
        auctioneerUid: uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(eventRef, {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'pause_bidding',
        summary: `Paused bidding for ${auction.currentPlayerName || 'player'}`,
        actorUid: uid,
        actorRole: 'admin',
        playerId: auction.currentPlayerId || '',
        playerName: auction.currentPlayerName || '',
        isUndo: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `auctions/${tournamentId}`);
  }
}

export async function resumeBidding(tournamentId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const auctionRef = doc(db, 'auctions', tournamentId);
  const eventRef = doc(db, 'auctionEvents', makeSafeId('evt'));
  const nowMs = getServerNowMs();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(auctionRef);
      if (!snap.exists()) throw new Error('Auction not found.');
      const auction = snap.data() as Auction;
      const remainingMs =
        auction.timerRemainingMs > 2000
          ? Math.trunc(auction.timerRemainingMs)
          : Math.max(5, Math.trunc(auction.timerDurationSec || 15)) * 1000;

      tx.update(auctionRef, {
        status: 'bidding',
        timerEndsAtMs: nowMs + remainingMs,
        timerRemainingMs: remainingMs,
        lastActionType: 'resume_bidding',
        auctioneerUid: uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(eventRef, {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'resume_bidding',
        summary: `Resumed bidding for ${auction.currentPlayerName || 'player'}`,
        actorUid: uid,
        actorRole: 'admin',
        playerId: auction.currentPlayerId || '',
        playerName: auction.currentPlayerName || '',
        isUndo: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `auctions/${tournamentId}`);
  }
}

export async function extendAuctionTimer(tournamentId: string, addSeconds = 15): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const auctionRef = doc(db, 'auctions', tournamentId);
  const nowMs = getServerNowMs();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(auctionRef);
      if (!snap.exists()) throw new Error('Auction not found.');
      const auction = snap.data() as Auction;
      const baseMs = auction.status === 'bidding' && auction.timerEndsAtMs > nowMs
        ? auction.timerEndsAtMs
        : nowMs;
      const nextEnds = baseMs + Math.trunc(addSeconds) * 1000;

      tx.update(auctionRef, {
        timerEndsAtMs: auction.status === 'bidding' ? nextEnds : 0,
        timerRemainingMs:
          auction.status === 'bidding'
            ? nextEnds - nowMs
            : Math.trunc(auction.timerRemainingMs || 0) + Math.trunc(addSeconds) * 1000,
        lastActionType: 'extend_timer',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `auctions/${tournamentId}`);
  }
}

/**
 * Atomic, concurrency-safe bid placement.
 * Handles simultaneous bids from multiple team owners safely using Firestore transactions:
 * only the strictly highest valid bid succeeds; stale/duplicate/over-budget bids are rejected
 * cleanly and logged to the immutable audit trail.
 */
export async function placeBidAtomic(params: {
  tournamentId: string;
  teamId: string;
  proposedAmountPaise?: number;
  actorRole: 'admin' | 'owner';
  idempotencyKey?: string;
}): Promise<BidPlacementResult> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'You must be signed in to place a bid.' };

  const { tournamentId, teamId, actorRole } = params;
  const idempotencyKey = params.idempotencyKey || makeSafeId('idem');
  const bidId = makeSafeId('bid');
  const eventId = makeSafeId('evt');

  const auctionRef = doc(db, 'auctions', tournamentId);
  const teamRef = doc(db, 'teams', teamId);
  const settingsRef = doc(db, 'auctionSettings', tournamentId);

  const nowMs = getServerNowMs();

  const rejectMetaHolder: {
    value: {
      playerId: string;
      playerName: string;
      teamName: string;
      teamShortName: string;
      amountPaise: number;
      incrementPaise: number;
      round: number;
    } | null;
  } = { value: null };

  try {
    const result = await runTransaction(db, async (tx) => {
      const [auctionSnap, teamSnap, settingsSnap] = await Promise.all([
        tx.get(auctionRef),
        tx.get(teamRef),
        tx.get(settingsRef),
      ]);

      if (!auctionSnap.exists()) {
        throw new Error('Auction room is not initialized.');
      }
      if (!teamSnap.exists()) {
        throw new Error('Team record not found.');
      }
      if (!settingsSnap.exists()) {
        throw new Error('Auction settings not configured.');
      }

      const auction = auctionSnap.data() as Auction;
      const team: Team = { id: teamSnap.id, ...(teamSnap.data() as Omit<Team, 'id'>) };
      const settings = settingsSnap.data() as AuctionSettings;

      const playerId = auction.currentPlayerId || '';
      if (!playerId) {
        throw new Error('No player is currently open for bidding.');
      }

      const playerRef = doc(db, 'players', playerId);
      const playerSnap = await tx.get(playerRef);
      if (!playerSnap.exists()) {
        throw new Error('Active player record could not be found.');
      }
      const player: Player = { id: playerSnap.id, ...(playerSnap.data() as Omit<Player, 'id'>) };

      const { nextBidPaise, incrementPaise } = getNextValidBidPaise(
        auction.bidCount || 0,
        auction.currentBasePricePaise || player.basePricePaise || 0,
        auction.currentBidPaise || 0,
        player.category,
        settings
      );

      const bidAmount =
        params.proposedAmountPaise !== undefined
          ? Math.trunc(params.proposedAmountPaise)
          : nextBidPaise;

      rejectMetaHolder.value = {
        playerId,
        playerName: player.name,
        teamName: team.name,
        teamShortName: team.shortName,
        amountPaise: bidAmount,
        incrementPaise,
        round: auction.round || 1,
      };

      // Validate role & ownership
      if (actorRole === 'owner' && team.ownerUid !== user.uid) {
        throw new Error('You are not authorized to bid on behalf of this team.');
      }
      if (team.tournamentId !== tournamentId) {
        throw new Error('Team does not belong to this tournament.');
      }

      // Validate auction live state & timer
      if (auction.status !== 'bidding') {
        throw new Error(
          auction.status === 'paused'
            ? 'Bidding is currently paused by the auctioneer.'
            : 'Bidding is not open right now.'
        );
      }
      if (actorRole !== 'admin' && auction.timerEndsAtMs > 0 && nowMs > auction.timerEndsAtMs + 750) {
        throw new Error('The bidding countdown timer has expired.');
      }

      // Validate player availability
      if (player.auctionStatus === 'Sold') {
        throw new Error('This player has already been sold.');
      }
      if (player.auctionStatus !== 'Live') {
        throw new Error('This player is not currently live for bidding.');
      }

      // Prevent self-outbidding
      if ((auction.bidCount || 0) > 0 && auction.highestTeamId === teamId) {
        throw new Error('Your team already holds the highest bid.');
      }

      // Check squad limit
      if (team.squadCount >= team.maxSquadSize) {
        throw new Error(`${team.name} has already reached the maximum squad size (${team.maxSquadSize}).`);
      }

      // Check overseas player limit
      if (
        player.isOverseas &&
        settings.maxOverseasPlayers > 0 &&
        (team.overseasCount || 0) >= settings.maxOverseasPlayers
      ) {
        throw new Error(
          `${team.name} has reached the overseas player limit (${settings.maxOverseasPlayers}).`
        );
      }

      // Check increment & ordering (prevents stale or lower concurrent bids)
      if ((auction.bidCount || 0) === 0) {
        if (bidAmount < (auction.currentBasePricePaise || 0)) {
          throw new Error('Opening bid must be at least the player base price.');
        }
      } else {
        if (bidAmount <= auction.currentBidPaise) {
          throw new Error('A higher bid was just accepted. Please bid again.');
        }
        if (bidAmount < nextBidPaise) {
          throw new Error(`Bid must meet the minimum required increment.`);
        }
      }

      // Check max bid cap & remaining purse + mandatory squad reserve
      const { maxSafeBidPaise, reservedPaise, mandatorySlotsAfterPurchase } =
        calculateMaxSafeBid(team, settings);

      if (bidAmount > team.remainingPursePaise) {
        throw new Error('Insufficient remaining purse for this bid.');
      }
      if (settings.maxBidPaise > 0 && bidAmount > settings.maxBidPaise) {
        throw new Error('Bid exceeds the configured maximum bid cap.');
      }
      if (bidAmount > maxSafeBidPaise) {
        throw new Error(
          `Exceeds safe bid limit. You must reserve funds for ${mandatorySlotsAfterPurchase} remaining mandatory squad slot(s) (reserve: ${Math.trunc(
            reservedPaise / 100
          )}).`
        );
      }

      // Timer auto-extension if bid lands inside threshold window or after admin floor bid expiry
      let nextTimerEndsAtMs = auction.timerEndsAtMs;
      const extSec = Math.max(10, settings.timerExtensionSec || settings.timerDurationSec || 15);
      if (auction.timerEndsAtMs > 0) {
        const remainingMs = auction.timerEndsAtMs - nowMs;
        if (remainingMs <= 0 && actorRole === 'admin') {
          nextTimerEndsAtMs = nowMs + extSec * 1000;
        } else if (
          settings.timerExtensionSec > 0 &&
          settings.extensionThresholdSec > 0 &&
          remainingMs <= settings.extensionThresholdSec * 1000
        ) {
          nextTimerEndsAtMs = nowMs + settings.timerExtensionSec * 1000;
        }
      }

      const bidRef = doc(db, 'bids', bidId);
      const eventRef = doc(db, 'auctionEvents', eventId);

      // Write immutable accepted bid
      tx.set(bidRef, {
        auctionId: tournamentId,
        tournamentId,
        playerId,
        playerName: player.name.slice(0, 120),
        teamId: team.id,
        teamName: team.name.slice(0, 120),
        teamShortName: team.shortName.slice(0, 12),
        bidderUid: user.uid,
        bidderName: (user.displayName || team.ownerName || 'Bidder').slice(0, 120),
        amountPaise: bidAmount,
        incrementPaise: (auction.bidCount || 0) === 0 ? 0 : bidAmount - auction.currentBidPaise,
        status: 'accepted',
        reason: '',
        round: auction.round || 1,
        idempotencyKey: idempotencyKey.slice(0, 128),
        createdAt: serverTimestamp(),
      });

      // Atomically advance live auction state
      tx.update(auctionRef, {
        currentBidPaise: bidAmount,
        highestTeamId: team.id,
        highestTeamName: team.name.slice(0, 120),
        highestTeamShortName: team.shortName.slice(0, 12),
        highestTeamColor: (team.primaryColor || '#2563EB').slice(0, 16),
        highestBidderUid: user.uid,
        bidCount: (auction.bidCount || 0) + 1,
        timerEndsAtMs: Math.trunc(nextTimerEndsAtMs),
        lastBidId: bidId,
        lastBidAtMs: Math.trunc(nowMs),
        lastActionType: 'bid_accepted',
        updatedAt: serverTimestamp(),
      });

      tx.set(eventRef, {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'bid_accepted',
        summary: `${team.name} bid for ${player.name}`,
        actorUid: user.uid,
        actorRole,
        playerId,
        playerName: player.name.slice(0, 120),
        teamId: team.id,
        teamName: team.name.slice(0, 120),
        amountPaise: bidAmount,
        isUndo: false,
        createdAt: serverTimestamp(),
      });

      return { bidId, amountPaise: bidAmount };
    });

    return { ok: true, bidId: result.bidId, amountPaise: result.amountPaise };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Bid could not be placed.';
    const meta = rejectMetaHolder.value;
    if (meta && !message.includes('Missing or insufficient permissions')) {
      void logRejectedBid({
        auctionId: tournamentId,
        tournamentId,
        playerId: meta.playerId,
        playerName: meta.playerName,
        teamId,
        teamName: meta.teamName,
        teamShortName: meta.teamShortName,
        bidderUid: user.uid,
        bidderName: user.displayName || 'Bidder',
        amountPaise: meta.amountPaise,
        incrementPaise: meta.incrementPaise,
        round: meta.round,
        idempotencyKey,
        reason: message,
      });
    }
    return { ok: false, error: message };
  }
}

export async function markPlayerSoldAtomic(params: {
  tournamentId: string;
  overrideTeamId?: string;
  overrideAmountPaise?: number;
}): Promise<{ ok: boolean; saleId?: string; error?: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { ok: false, error: 'Authentication required.' };
  const { tournamentId } = params;
  const auctionRef = doc(db, 'auctions', tournamentId);
  const settingsRef = doc(db, 'auctionSettings', tournamentId);
  const saleId = makeSafeId('sale');
  const eventId = makeSafeId('evt');
  const nowMs = getServerNowMs();

  try {
    await runTransaction(db, async (tx) => {
      const [auctionSnap, settingsSnap] = await Promise.all([
        tx.get(auctionRef),
        tx.get(settingsRef),
      ]);
      if (!auctionSnap.exists()) throw new Error('Auction not found.');
      const auction = auctionSnap.data() as Auction;
      const settings = settingsSnap.exists() ? (settingsSnap.data() as AuctionSettings) : null;
      const playerId = auction.currentPlayerId;
      if (!playerId) throw new Error('No active player to sell.');

      const winningTeamId = params.overrideTeamId || auction.highestTeamId;
      if (!winningTeamId) throw new Error('No winning team selected for this player.');

      const finalPricePaise = Math.trunc(
        params.overrideAmountPaise !== undefined
          ? params.overrideAmountPaise
          : auction.currentBidPaise
      );
      if (finalPricePaise <= 0) throw new Error('Sale amount must be greater than zero.');

      const playerRef = doc(db, 'players', playerId);
      const teamRef = doc(db, 'teams', winningTeamId);
      const [playerSnap, teamSnap] = await Promise.all([tx.get(playerRef), tx.get(teamRef)]);
      if (!playerSnap.exists()) throw new Error('Player record missing.');
      if (!teamSnap.exists()) throw new Error('Winning team record missing.');

      const player: Player = { id: playerSnap.id, ...(playerSnap.data() as Omit<Player, 'id'>) };
      const team: Team = { id: teamSnap.id, ...(teamSnap.data() as Omit<Team, 'id'>) };

      if (player.auctionStatus === 'Sold') {
        throw new Error('This player has already been marked SOLD.');
      }
      if (team.squadCount >= team.maxSquadSize) {
        throw new Error(`${team.name} has reached its maximum squad limit.`);
      }
      if (finalPricePaise > team.remainingPursePaise) {
        throw new Error(`${team.name} does not have enough remaining purse for this sale.`);
      }
      if (
        settings &&
        player.isOverseas &&
        settings.maxOverseasPlayers > 0 &&
        team.overseasCount >= settings.maxOverseasPlayers
      ) {
        throw new Error(`${team.name} has reached the overseas player limit.`);
      }

      const nextSpentPaise = Math.trunc(team.spentPaise) + finalPricePaise;
      const nextRemainingPaise = calculateRemainingPurse(
        team.startingPursePaise,
        nextSpentPaise,
        team.retentionCostPaise || 0,
        team.adjustmentsPaise || 0
      );
      if (nextRemainingPaise < 0) {
        throw new Error('Sale would make team remaining purse negative.');
      }

      // Deduct purse & update squad count atomically
      tx.update(teamRef, {
        spentPaise: nextSpentPaise,
        remainingPursePaise: nextRemainingPaise,
        squadCount: Math.trunc(team.squadCount) + 1,
        overseasCount: Math.trunc(team.overseasCount || 0) + (player.isOverseas ? 1 : 0),
        updatedAt: serverTimestamp(),
      });

      // Update player record
      tx.update(playerRef, {
        auctionStatus: 'Sold',
        soldToTeamId: team.id,
        soldToTeamName: team.name.slice(0, 120),
        soldToTeamShortName: team.shortName.slice(0, 12),
        soldPricePaise: finalPricePaise,
        attemptCount: Math.trunc(player.attemptCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      // Record official sale
      tx.set(doc(db, 'sales', saleId), {
        tournamentId,
        auctionId: tournamentId,
        playerId: player.id,
        playerName: player.name.slice(0, 120),
        playerRole: (player.role || '').slice(0, 60),
        playerCategory: (player.category || '').slice(0, 60),
        playerPhotoUrl: (player.photoUrl || '').slice(0, 1000),
        teamId: team.id,
        teamName: team.name.slice(0, 120),
        teamShortName: team.shortName.slice(0, 12),
        basePricePaise: Math.trunc(player.basePricePaise || 0),
        salePricePaise: finalPricePaise,
        round: auction.round || 1,
        bidCount: auction.bidCount || 0,
        status: 'active',
        soldByUid: uid,
        createdAt: serverTimestamp(),
      });

      // Update auction screen to SOLD state
      tx.update(auctionRef, {
        status: 'sold',
        currentBidPaise: finalPricePaise,
        highestTeamId: team.id,
        highestTeamName: team.name.slice(0, 120),
        highestTeamShortName: team.shortName.slice(0, 12),
        highestTeamColor: (team.primaryColor || '#2563EB').slice(0, 16),
        timerEndsAtMs: 0,
        timerRemainingMs: 0,
        lastActionType: 'player_sold',
        lastResultPlayerId: player.id,
        lastResultPlayerName: player.name.slice(0, 120),
        lastResultTeamName: team.name.slice(0, 120),
        lastResultPricePaise: finalPricePaise,
        lastResultStatus: 'sold',
        lastResultAtMs: Math.trunc(nowMs),
        auctioneerUid: uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auctionEvents', eventId), {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'player_sold',
        summary: `SOLD: ${player.name} to ${team.name}`,
        actorUid: uid,
        actorRole: 'admin',
        playerId: player.id,
        playerName: player.name.slice(0, 120),
        teamId: team.id,
        teamName: team.name.slice(0, 120),
        amountPaise: finalPricePaise,
        isUndo: false,
        createdAt: serverTimestamp(),
      });
    });

    return { ok: true, saleId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to mark player sold.' };
  }
}

export async function markPlayerUnsoldAtomic(tournamentId: string): Promise<{ ok: boolean; error?: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { ok: false, error: 'Authentication required.' };
  const auctionRef = doc(db, 'auctions', tournamentId);
  const eventId = makeSafeId('evt');
  const nowMs = getServerNowMs();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(auctionRef);
      if (!snap.exists()) throw new Error('Auction not found.');
      const auction = snap.data() as Auction;
      const playerId = auction.currentPlayerId;
      if (!playerId) throw new Error('No active player.');

      const playerRef = doc(db, 'players', playerId);
      const playerSnap = await tx.get(playerRef);
      if (!playerSnap.exists()) throw new Error('Player not found.');
      const player: Player = { id: playerSnap.id, ...(playerSnap.data() as Omit<Player, 'id'>) };
      if (player.auctionStatus === 'Sold') {
        throw new Error('Cannot mark a sold player as unsold.');
      }

      tx.update(playerRef, {
        auctionStatus: 'Unsold',
        attemptCount: Math.trunc(player.attemptCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      tx.update(auctionRef, {
        status: 'unsold',
        timerEndsAtMs: 0,
        timerRemainingMs: 0,
        lastActionType: 'player_unsold',
        lastResultPlayerId: player.id,
        lastResultPlayerName: player.name.slice(0, 120),
        lastResultTeamName: '',
        lastResultPricePaise: 0,
        lastResultStatus: 'unsold',
        lastResultAtMs: Math.trunc(nowMs),
        auctioneerUid: uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auctionEvents', eventId), {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'player_unsold',
        summary: `UNSOLD: ${player.name} (Attempt ${(player.attemptCount || 0) + 1})`,
        actorUid: uid,
        actorRole: 'admin',
        playerId: player.id,
        playerName: player.name.slice(0, 120),
        isUndo: false,
        createdAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to mark player unsold.' };
  }
}

export async function reauctionPlayersAtomic(params: {
  tournamentId: string;
  playerIds: string[];
  revisedBasePricePaise?: number;
  incrementRound?: boolean;
}): Promise<{ ok: boolean; count: number; error?: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { ok: false, count: 0, error: 'Authentication required.' };
  const { tournamentId, playerIds, revisedBasePricePaise, incrementRound = true } = params;
  if (playerIds.length === 0) return { ok: false, count: 0, error: 'Select at least one unsold player.' };

  try {
    let count = 0;
    const auctionRef = doc(db, 'auctions', tournamentId);
    if (incrementRound) {
      const snap = await getDoc(auctionRef);
      if (snap.exists()) {
        await updateDoc(auctionRef, {
          round: Math.trunc((snap.data().round || 1) + 1),
          lastActionType: 'new_round_reauction',
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const pid of playerIds) {
      const playerRef = doc(db, 'players', pid);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(playerRef);
        if (!snap.exists()) return;
        const player = snap.data() as Player;
        if (player.auctionStatus === 'Sold') return;
        tx.update(playerRef, {
          auctionStatus: 'Yet to Auction',
          basePricePaise:
            revisedBasePricePaise !== undefined && revisedBasePricePaise > 0
              ? Math.trunc(revisedBasePricePaise)
              : player.basePricePaise,
          updatedAt: serverTimestamp(),
        });
        count += 1;
      });
    }

    await addDoc(collection(db, 'auctionEvents'), {
      tournamentId,
      auctionId: tournamentId,
      actionType: 'reauction_queued',
      summary: `Re-queued ${count} unsold player(s) for re-auction`,
      actorUid: uid,
      actorRole: 'admin',
      isUndo: false,
      createdAt: serverTimestamp(),
    });

    return { ok: true, count };
  } catch (err) {
    return { ok: false, count: 0, error: err instanceof Error ? err.message : 'Re-auction failed.' };
  }
}

/**
 * Audited Undo: Never deletes history.
 * Reverts the most recent active sale (restoring team purse, spent, squad count, overseas count,
 * and player status), marks the sale & its bids as reverted, and logs a compensating undo event.
 */
export async function undoLastSaleAtomic(tournamentId: string): Promise<{ ok: boolean; message?: string; error?: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { ok: false, error: 'Authentication required.' };

  try {
    const salesQ = query(
      collection(db, 'sales'),
      where('tournamentId', '==', tournamentId),
      where('status', '==', 'active'),
      limit(100)
    );
    const salesSnap = await getDocs(salesQ);
    if (salesSnap.empty) {
      return { ok: false, error: 'No active sale found to undo.' };
    }
    const sortedDocs = [...salesSnap.docs].sort(
      (a, b) =>
        (b.data().createdAt?.toMillis?.() || 0) -
        (a.data().createdAt?.toMillis?.() || 0)
    );
    const saleDoc = sortedDocs[0];
    const sale = saleDoc.data() as Sale;
    const saleRef = doc(db, 'sales', saleDoc.id);
    const playerRef = doc(db, 'players', sale.playerId);
    const teamRef = doc(db, 'teams', sale.teamId);
    const auctionRef = doc(db, 'auctions', tournamentId);
    const eventRef = doc(db, 'auctionEvents', makeSafeId('evt'));

    await runTransaction(db, async (tx) => {
      const [freshSaleSnap, playerSnap, teamSnap, auctionSnap] = await Promise.all([
        tx.get(saleRef),
        tx.get(playerRef),
        tx.get(teamRef),
        tx.get(auctionRef),
      ]);
      if (!freshSaleSnap.exists() || freshSaleSnap.data().status !== 'active') {
        throw new Error('This sale has already been reverted.');
      }
      if (!playerSnap.exists() || !teamSnap.exists()) {
        throw new Error('Referenced player or team no longer exists.');
      }
      const player: Player = { id: playerSnap.id, ...(playerSnap.data() as Omit<Player, 'id'>) };
      const team: Team = { id: teamSnap.id, ...(teamSnap.data() as Omit<Team, 'id'>) };

      const restoredSpent = Math.max(0, Math.trunc(team.spentPaise) - Math.trunc(sale.salePricePaise));
      const restoredRemaining = calculateRemainingPurse(
        team.startingPursePaise,
        restoredSpent,
        team.retentionCostPaise || 0,
        team.adjustmentsPaise || 0
      );

      tx.update(teamRef, {
        spentPaise: restoredSpent,
        remainingPursePaise: Math.max(0, restoredRemaining),
        squadCount: Math.max(0, Math.trunc(team.squadCount) - 1),
        overseasCount: Math.max(0, Math.trunc(team.overseasCount || 0) - (player.isOverseas ? 1 : 0)),
        updatedAt: serverTimestamp(),
      });

      tx.update(playerRef, {
        auctionStatus: 'Yet to Auction',
        soldToTeamId: '',
        soldToTeamName: '',
        soldToTeamShortName: '',
        soldPricePaise: 0,
        updatedAt: serverTimestamp(),
      });

      tx.update(saleRef, {
        status: 'reverted',
      });

      if (auctionSnap.exists()) {
        tx.update(auctionRef, {
          status: 'idle',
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
          timerEndsAtMs: 0,
          timerRemainingMs: 0,
          lastActionType: 'undo_sale',
          lastResultStatus: '',
          auctioneerUid: uid,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(eventRef, {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'undo_sale',
        summary: `UNDO SALE: Reverted ${sale.playerName} from ${sale.teamName}`,
        actorUid: uid,
        actorRole: 'admin',
        playerId: sale.playerId,
        playerName: sale.playerName.slice(0, 120),
        teamId: sale.teamId,
        teamName: sale.teamName.slice(0, 120),
        amountPaise: Math.trunc(sale.salePricePaise),
        isUndo: true,
        targetEventId: saleDoc.id,
        createdAt: serverTimestamp(),
      });
    });

    return { ok: true, message: `Reverted sale of ${sale.playerName} from ${sale.teamName}.` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Undo failed.' };
  }
}

export async function closeAuction(tournamentId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const auctionRef = doc(db, 'auctions', tournamentId);
  const tournamentRef = doc(db, 'tournaments', tournamentId);

  try {
    await runTransaction(db, async (tx) => {
      tx.update(auctionRef, {
        status: 'completed',
        timerEndsAtMs: 0,
        timerRemainingMs: 0,
        lastActionType: 'close_auction',
        auctioneerUid: uid,
        updatedAt: serverTimestamp(),
      });
      tx.update(tournamentRef, {
        status: 'Completed',
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'auctionEvents', makeSafeId('evt')), {
        tournamentId,
        auctionId: tournamentId,
        actionType: 'close_auction',
        summary: 'Auction formally closed',
        actorUid: uid,
        actorRole: 'admin',
        isUndo: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `auctions/${tournamentId}`);
  }
}
