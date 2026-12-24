import { useEffect, useState } from 'react';
import { getServerNowMs } from '../lib/clock';
import type { Auction } from '../types/auction';

export function useCountdown(auction: Auction | null) {
  const [nowMs, setNowMs] = useState(() => getServerNowMs());

  useEffect(() => {
    if (!auction || auction.status !== 'bidding') return;
    const id = window.setInterval(() => {
      setNowMs(getServerNowMs());
    }, 100);
    return () => window.clearInterval(id);
  }, [auction?.status, auction?.timerEndsAtMs]);

  if (!auction) {
    return { remainingMs: 0, seconds: 0, progress: 0, isExpired: false, isUrgent: false };
  }

  const totalMs = Math.max(1000, (auction.timerDurationSec || 30) * 1000);
  let remainingMs = 0;

  if (auction.status === 'bidding' && auction.timerEndsAtMs > 0) {
    remainingMs = Math.max(0, auction.timerEndsAtMs - nowMs);
  } else if (auction.status === 'paused' || auction.status === 'ready') {
    remainingMs = Math.max(0, auction.timerRemainingMs || totalMs);
  }

  const seconds = Math.ceil(remainingMs / 1000);
  const progress = Math.min(1, Math.max(0, remainingMs / totalMs));
  const isExpired = auction.status === 'bidding' && auction.timerEndsAtMs > 0 && remainingMs <= 0;
  const isUrgent = auction.status === 'bidding' && remainingMs > 0 && remainingMs <= 5000;

  return { remainingMs, seconds, progress, isExpired, isUrgent };
}
