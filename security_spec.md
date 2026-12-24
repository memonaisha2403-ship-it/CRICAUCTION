# CrestBid Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants

1. **Identity Isolation**: Only the bootstrapped super-admin (`aynulwebsite@gmail.com` with `email_verified == true`) or a document in `/admins/{uid}` has administrative privileges.
2. **No Self-Assigned Admin or Team**: A user creating `/users/{uid}` cannot set `role: "admin"` or bind themselves to an arbitrary team unless a matching `/ownerInvites/{emailKey}` exists (and admins can manage all assignments).
3. **PII Isolation**: Player `mobile` and `email` live strictly in `/playerPrivate/{playerId}` (admin-only read/write). Team owner email/phone live strictly in `/teamPrivate/{teamId}` (admin or assigned `ownerUid` only).
4. **Integer Money & Non-Negative Purse**: All currency values are stored as integer paise (`int >= 0`). Teams cannot have negative remaining purse (`remainingPursePaise >= 0`).
5. **Single Authoritative Bid Progression**: Team owners may update `/auctions/{auctionId}` strictly when `existing().status == 'bidding'`, only on the exact bid-field allowlist, with `incoming().currentBidPaise > existing().currentBidPaise`, and only when `incoming().highestTeamId` belongs to `request.auth.uid` with sufficient remaining purse and open squad slots.
6. **Immutable Audit Trail**: `/bids/{bidId}` and `/auctionEvents/{eventId}` are append-only. No client (not even owners) can delete or rewrite historical bids/events. Undos append compensating events.
7. **Terminal Sale Integrity**: `/sales/{saleId}`, `/teams/{teamId}` balances, `/players/{playerId}` auction status, and `/auctionSettings/{tournamentId}` are writable exclusively by verified admins.
8. **Public Read Scope**: Unauthenticated spectators can read only published tournaments (`isPublic == true`), public players (no PII), teams (no private owner email/phone), settings, live auction state, accepted bids, and sales.

## 2. The "Dirty Dozen" Attack Payloads

1. **Self-Admin Escalation**: `SET /users/attacker { uid: "attacker", role: "admin", ... }` -> DENIED.
2. **Unverified Admin Email Spoof**: Request with `email: "aynulwebsite@gmail.com", email_verified: false` writing `/tournaments/t1` -> DENIED.
3. **Cross-Team Bid Hijack**: Owner of `teamA` updating `/auctions/a1` with `highestTeamId: "teamB"` -> DENIED.
4. **Lower/Equal Bid Replay**: Owner bidding `currentBidPaise <= existing().currentBidPaise` -> DENIED.
5. **Paused Auction Bid**: Owner updating `/auctions/a1` while `existing().status == 'paused'` -> DENIED.
6. **Purse Tampering**: Owner updating `/teams/teamA { remainingPursePaise: 999999999 }` -> DENIED.
7. **Direct SOLD Override**: Owner updating `/auctions/a1 { status: "sold" }` or `/players/p1 { auctionStatus: "Sold" }` -> DENIED.
8. **Shadow Field Injection**: Writing `/players/p1` with extra ghost field `{ isHack: true }` -> DENIED.
9. **ID Poisoning**: Creating `/players/<1500 char string>` -> DENIED.
10. **PII Scraping**: Non-admin reading `/playerPrivate/p1` or `/teamPrivate/teamB` -> DENIED.
11. **History Deletion**: Deleting `/bids/b1` or `/auctionEvents/e1` -> DENIED.
12. **Client Timestamp Forgery**: Creating `/bids/b1` with backdated `createdAt` instead of `request.time` -> DENIED.
