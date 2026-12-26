# Proposal

## Why

The in-memory R19 per-address store is the only per-address cap on self-service reset mail. When it is full and no entry is below the limit, it evicts an entry that is at its limit, so a filler can reset a victim's 3-per-hour cap and mail that address again (#810).

## Clarifications

Engineer's decisions:

1. (2026-12-24) The R19 store stays in memory. Only entries below the limit are evicted; when none can be evicted, a new address gets no reset mail and the request fails closed with the usual 202. No database store.
2. (2026-12-23) No new dependency; a part that would need one is left out and logged.
3. (2026-12-26) At the code gate the backend half of `scripts/full-build` is taken from the green backend jobs of PR CI on the same head, and logged in the PR.

Decided by the main agent on the engineer's delegation (2026-12-26). The question: decision 1 alone lets an attacker evict a victim after 1 or 2 counted requests and so reset its count (2 mails per 3 requests without a 429). Options: A, as worded only; B, never evict a live entry; C, a hashed counter table; D, a remembered floor.

4. Option D. Reason: it closes the bypass the issue exists for, stays inside decision 1 and strengthens the limit. Cost: under store pressure a new address may get 1 or 2 reset mails instead of 3, and locking the store against new addresses is cheaper than without the floor (numbers in 11, which replace an earlier wrong estimate). Undo: drop the floor, which is option A with the bypass as a residual risk.
5. A new address refused because the store is fully locked logs one WARN at most once per minute, with fixed text and no address or hash; no metric (the convention of the `RateLimitFilter` "map is full" warning). The injected clock is used.
6. Entries below the limit are still evicted oldest first (by window start).
7. While all entries are locked, a new address does not cause a scan of every entry.
8. Accepted consequence of decision 1: the admin's own account has no other reset path while the store is locked (design.md "Risks").
9. In R19, a well-formed request that passes the CSRF check counts for its address; a refused new address (decision 1) is not counted. No behaviour change. R18's mailed-link sentence gets the full-store exception.
10. `LoginEmailLimiter`, `PasswordChangeLimiter`, `TeacherMailLimiter` and `TeacherLookupLimiter` are out of scope and unchanged (follow-up issue #1205).

Decided by the main agent on the engineer's delegation (2026-12-26), after spec critic round 1 (the lockout cost of the floor):

11. Keep option D with the corrected numbers. At the defaults, traced by hand, not measured:

    | Attacker's goal | D (floor) | A (no floor) | What a new address gets |
    | --- | --- | --- | --- |
    | Lock the store from empty | 200,001 requests | 300,000 | 202, no mail |
    | Keep it locked, per hour | about 100,002 (about 1,667 IPv6 /64s) | 300,000 (about 5,000 /64s) | 202, no mail; whoever takes a freed slot gets 1 mail (A: 3) |
    | Only raise the floor to 2, from empty | 100,002 | not applicable | 1 mail, then 429 |

    The first estimate (about 200k, applied to keeping the store locked too) was wrong: 200k holds only for the first lock. Reason: the cap holds strictly; the harm is a temporary loss of self-service reset mail that still needs a large distributed attack; the undo is small (drop the floor, which is option A, where a victim can again be mailed 2 times per 3 requests). Rejected: A, for that bypass; E, one floor per salted hash bucket of the address: more code and scenarios for a gain nobody has worked out. An operator sees the WARN line when new addresses are refused.

## Research

One researcher, unattended, main at 7d477b361: the store and its eviction, who shares the class, window semantics, consequences of failing closed and the operator signal, a cheap way to fill the store in tests.

- Store and sharers: `PasswordResetEmailLimiter` is used only by R19. The bug is its last fallback, which evicts the entry whose window ends soonest even at its limit. No other limiter shares the class; only the `max-keys` property is shared. Four other limiters have the same kind of fallback (decision 10).
- Gap in decision 1 as worded: eviction of a live entry forgets its count, and no eviction order prevents it (led to decision 4).
- Fail-closed consequences: the 202 body is the same and the lookup is asynchronous, so account existence does not leak; a prober can infer only store pressure. Teachers (R8) and students (teacher link) have another reset path, the admin has none (decision 8).
- Cost of a full scan per new address while everything is locked: to be avoided in the design (decision 7).
- Operator signal: one WARN per minute without address or IP is the convention; no metric.
- Tests: `PasswordResetEmailStoreFullTest` (S11) already runs with `max-keys=2`; S11 stays true.

## What Changes

- The R19 address store never evicts an entry at its limit. A new address that finds no evictable entry gets the usual 202, no link and no mail.
- After a live entry is evicted, addresses without an entry start at the highest evicted count until the last evicted window ends, so eviction cannot raise the cap.
- One WARN per minute while new addresses are refused.
- R19 wording: a well-formed request that passes the CSRF check counts for its address, except a refused new address.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `accounts`: R19 is MODIFIED (new scenarios S13-S24), R18 is MODIFIED (the full-store exception in its text; scenarios unchanged). No requirement is added.

## Impact

Backend only: `com.teachdash.accounts.domain.PasswordResetEmailLimiter`, `com.teachdash.accounts.api.PasswordResetController`, accounts tests. No API shape, database, dependency or configuration change.

## Out of scope

- The four other per-key limiters of decision 10.
- A database-backed or shared store, and keeping limiter state over a restart.
- The R19 per-IP limit and its fail-open behaviour when its store is full.
- A metric or alert for a locked store.
