import type { AuctionSettings, Team } from '../types/auction';

/**
 * All currency math uses integer paise (1 INR = 100 paise).
 * Zero floating-point arithmetic is used in purse or bid calculations.
 */

export function rupeesToPaise(rupees: number | string): number {
  const cleaned = String(rupees).replace(/[^0-9.-]/g, '').trim();
  if (!cleaned) return 0;
  const negative = cleaned.startsWith('-');
  const abs = negative ? cleaned.slice(1) : cleaned;
  const [intPartRaw, fracPartRaw = ''] = abs.split('.');
  const intPart = parseInt(intPartRaw || '0', 10);
  const fracStr = (fracPartRaw + '00').slice(0, 2);
  const fracPart = parseInt(fracStr, 10);
  if (Number.isNaN(intPart) || Number.isNaN(fracPart)) return 0;
  const total = intPart * 100 + fracPart;
  return negative ? -total : total;
}

export function paiseToRupees(paise: number): number {
  return Math.trunc(paise) / 100;
}

export function formatMoney(paise: number, symbol = '₹'): string {
  const safePaise = Math.trunc(paise || 0);
  const negative = safePaise < 0;
  const absPaise = Math.abs(safePaise);
  const rupees = Math.trunc(absPaise / 100);
  const remPaise = absPaise % 100;
  const formatted = new Intl.NumberFormat('en-IN').format(rupees);
  const suffix = remPaise > 0 ? `.${String(remPaise).padStart(2, '0')}` : '';
  return `${negative ? '-' : ''}${symbol}${formatted}${suffix}`;
}

export function formatMoneyCompact(paise: number, symbol = '₹'): string {
  const safePaise = Math.trunc(paise || 0);
  const negative = safePaise < 0;
  const absRupees = Math.abs(safePaise) / 100;
  const sign = negative ? '-' : '';
  if (absRupees >= 10_000_000) {
    return `${sign}${symbol}${(absRupees / 10_000_000).toFixed(2).replace(/\.00$/, '')}Cr`;
  }
  if (absRupees >= 100_000) {
    return `${sign}${symbol}${(absRupees / 100_000).toFixed(2).replace(/\.00$/, '')}L`;
  }
  if (absRupees >= 1_000) {
    return `${sign}${symbol}${(absRupees / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return formatMoney(safePaise, symbol);
}

export function calculateRemainingPurse(
  startingPursePaise: number,
  spentPaise: number,
  retentionCostPaise = 0,
  adjustmentsPaise = 0
): number {
  return (
    Math.trunc(startingPursePaise) -
    Math.trunc(spentPaise) -
    Math.trunc(retentionCostPaise) +
    Math.trunc(adjustmentsPaise)
  );
}

/**
 * Maximum safe bid ensures a team always retains enough money to complete
 * its mandatory minimum squad size.
 * Example: Remaining ₹5,00,000, min remaining slots after this player = 4, reserve ₹30,000 -> Max safe bid = ₹3,80,000.
 * If remaining slots needed before purchase is 5, after winning this 1 player, 4 more must be filled.
 */
export function calculateMaxSafeBid(
  team: Pick<Team, 'remainingPursePaise' | 'squadCount' | 'minSquadSize' | 'maxSquadSize'>,
  settings: Pick<AuctionSettings, 'reservePerSlotPaise' | 'maxBidPaise'>
): {
  maxSafeBidPaise: number;
  reservedPaise: number;
  slotsRemainingMax: number;
  mandatorySlotsAfterPurchase: number;
} {
  const slotsRemainingMax = Math.max(0, team.maxSquadSize - team.squadCount);
  if (slotsRemainingMax <= 0) {
    return {
      maxSafeBidPaise: 0,
      reservedPaise: 0,
      slotsRemainingMax: 0,
      mandatorySlotsAfterPurchase: 0,
    };
  }
  const minNeededNow = Math.max(0, team.minSquadSize - team.squadCount);
  const mandatorySlotsAfterPurchase = Math.max(0, minNeededNow - 1);
  const reservedPaise = mandatorySlotsAfterPurchase * Math.trunc(settings.reservePerSlotPaise || 0);
  let maxSafe = Math.max(0, Math.trunc(team.remainingPursePaise) - reservedPaise);
  if (settings.maxBidPaise && settings.maxBidPaise > 0) {
    maxSafe = Math.min(maxSafe, Math.trunc(settings.maxBidPaise));
  }
  return {
    maxSafeBidPaise: maxSafe,
    reservedPaise,
    slotsRemainingMax,
    mandatorySlotsAfterPurchase,
  };
}

export function getRequiredIncrementPaise(
  currentBidPaise: number,
  playerCategory: string | undefined,
  settings: Pick<AuctionSettings, 'minBidIncrementPaise' | 'customIncrements' | 'categoryIncrements'>
): number {
  const defaultInc = Math.max(100, Math.trunc(settings.minBidIncrementPaise || 500000));
  if (playerCategory && settings.categoryIncrements && settings.categoryIncrements[playerCategory]) {
    const catInc = Math.trunc(settings.categoryIncrements[playerCategory]);
    if (catInc > 0) return catInc;
  }
  if (settings.customIncrements && settings.customIncrements.length > 0) {
    const sorted = [...settings.customIncrements].sort((a, b) => a.upToPaise - b.upToPaise);
    for (const tier of sorted) {
      if (currentBidPaise < tier.upToPaise && tier.incrementPaise > 0) {
        return Math.trunc(tier.incrementPaise);
      }
    }
    const last = sorted[sorted.length - 1];
    if (last && last.incrementPaise > 0) {
      return Math.trunc(last.incrementPaise);
    }
  }
  return defaultInc;
}

export function getNextValidBidPaise(
  bidCount: number,
  currentBasePricePaise: number,
  currentBidPaise: number,
  playerCategory: string | undefined,
  settings: Pick<AuctionSettings, 'minBidIncrementPaise' | 'customIncrements' | 'categoryIncrements'>
): { nextBidPaise: number; incrementPaise: number } {
  if (bidCount <= 0) {
    return {
      nextBidPaise: Math.trunc(currentBasePricePaise),
      incrementPaise: 0,
    };
  }
  const inc = getRequiredIncrementPaise(currentBidPaise, playerCategory, settings);
  return {
    nextBidPaise: Math.trunc(currentBidPaise) + inc,
    incrementPaise: inc,
  };
}
