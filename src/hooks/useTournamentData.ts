import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Auction,
  AuctionEvent,
  AuctionSettings,
  Bid,
  Player,
  PlayerCategory,
  Sale,
  Team,
  Tournament,
} from '../types/auction';

export function useTournaments(isAdmin: boolean) {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const colRef = collection(db, 'tournaments');
    const q = isAdmin
      ? query(colRef, limit(50))
      : query(colRef, where('isPublic', '==', true), limit(50));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Tournament[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Tournament, 'id'>),
        }));
        list.sort((a, b) => (b.season || '').localeCompare(a.season || '') || a.name.localeCompare(b.name));
        setTournaments(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'tournaments');
        } catch {
          // Handled safely for unauthenticated spectator view
        }
      }
    );
    return unsub;
  }, [isAdmin]);

  return { tournaments, loading };
}

export function useTournamentLive(
  tournamentId: string | null,
  options?: { includeEvents?: boolean; includeAllBids?: boolean; bidLimit?: number }
) {
  const includeEvents = options?.includeEvents ?? false;
  const includeAllBids = options?.includeAllBids ?? false;
  const bidLimit = options?.bidLimit ?? 60;

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [settings, setSettings] = useState<AuctionSettings | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [categories, setCategories] = useState<PlayerCategory[]>([]);
  const [auction, setAuction] = useState<Auction | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [events, setEvents] = useState<AuctionEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tournamentId) {
      setTournament(null);
      setSettings(null);
      setTeams([]);
      setPlayers([]);
      setCategories([]);
      setAuction(null);
      setBids([]);
      setSales([]);
      setEvents([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'tournaments', tournamentId),
        (snap) => {
          setTournament(snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<Tournament, 'id'>) }) : null);
          setLoading(false);
        },
        (err) => {
          setLoading(false);
          console.warn('Tournament read warning:', err.message);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'auctionSettings', tournamentId),
        (snap) => {
          setSettings(snap.exists() ? (snap.data() as AuctionSettings) : null);
        },
        (err) => console.warn('Settings read warning:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'teams'), where('tournamentId', '==', tournamentId), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Team, 'id'>) }));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setTeams(list);
        },
        (err) => console.warn('Teams read warning:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'players'), where('tournamentId', '==', tournamentId), limit(400)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Player, 'id'>) }));
          list.sort((a, b) => a.playerCode.localeCompare(b.playerCode) || a.name.localeCompare(b.name));
          setPlayers(list);
        },
        (err) => console.warn('Players read warning:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'playerCategories'), where('tournamentId', '==', tournamentId), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerCategory, 'id'>) }));
          list.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.name.localeCompare(b.name));
          setCategories(list);
        },
        (err) => console.warn('Categories read warning:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'auctions', tournamentId),
        (snap) => {
          setAuction(snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<Auction, 'id'>) }) : null);
        },
        (err) => console.warn('Auction read warning:', err.message)
      )
    );

    const bidsQuery = includeAllBids
      ? query(
          collection(db, 'bids'),
          where('tournamentId', '==', tournamentId),
          orderBy('createdAt', 'desc'),
          limit(bidLimit)
        )
      : query(
          collection(db, 'bids'),
          where('tournamentId', '==', tournamentId),
          where('status', '==', 'accepted'),
          orderBy('createdAt', 'desc'),
          limit(bidLimit)
        );

    unsubs.push(
      onSnapshot(
        bidsQuery,
        (snap) => {
          setBids(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bid, 'id'>) })));
        },
        (err) => {
          // If composite index is still warming up, fall back gracefully without orderBy
          console.warn('Bids listener fallback:', err.message);
          const fallbackQ = includeAllBids
            ? query(collection(db, 'bids'), where('tournamentId', '==', tournamentId), limit(bidLimit))
            : query(
                collection(db, 'bids'),
                where('tournamentId', '==', tournamentId),
                where('status', '==', 'accepted'),
                limit(bidLimit)
              );
          const fallbackUnsub = onSnapshot(
            fallbackQ,
            (fsnap) => {
              const rows = fsnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bid, 'id'>) }));
              rows.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
              setBids(rows);
            },
            () => {}
          );
          unsubs.push(fallbackUnsub);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'sales'), where('tournamentId', '==', tournamentId), limit(300)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }));
          list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
          setSales(list);
        },
        (err) => console.warn('Sales read warning:', err.message)
      )
    );

    if (includeEvents) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'auctionEvents'), where('tournamentId', '==', tournamentId), limit(200)),
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuctionEvent, 'id'>) }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
            setEvents(list);
          },
          (err) => console.warn('Events read warning:', err.message)
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [tournamentId, includeEvents, includeAllBids, bidLimit]);

  return { tournament, settings, teams, players, categories, auction, bids, sales, events, loading };
}
