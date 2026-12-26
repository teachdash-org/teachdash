# Design

## Context

`PasswordResetEmailLimiter` keeps one entry (window start, count) per normalised address in a `LinkedHashMap`, at most `teachdash.rate-limit.max-keys` entries, in the order the windows started. All access is `synchronized`. When the map is full it drops expired entries, then the oldest entry below the limit, then the oldest entry at all. The last step is the bug. See proposal.md "Why" and "Clarifications".

## Goals / Non-Goals

Goal: no address gets more counted requests than the limit within its window, whatever other addresses do. Non-goals: proposal.md "Out of scope".

## Decisions

### D-1 Refusal is a return value, not an exception

`acquire` returns `false` when the address has no entry and none can be made, `true` when the request was counted; over the limit it still throws the coded 429. `PasswordResetController` submits the mail task only on `true` (and `smtp` mode) and answers 202 either way. A refused request is not stored anywhere: no entry, no lookup, no link, no job. `response` mode passes the same limiter first and answers the same.

### D-2 The floor

Two more fields: `floor` (a count) and `floorEnd` (an instant). The floor is live while `now < floorEnd`.

- Evicting a live entry below the limit: if the floor is live, `floor = max(floor, entry.count)` and `floorEnd = max(floorEnd, entry.end)`; if it has ended, both are replaced by the entry's values.
- Removing an expired entry never touches the floor.
- A new entry starts with `count = floor` when the floor is live, else 0, with a window starting now; the request is then counted on top. An address with an entry is unaffected.
- The floor is at most limit - 1, because only entries below the limit are evicted, so an address that gets a slot gets at least one counted request (one mail). Restart clears it.

Why the cap holds: take an entry of address A with window `[s, s+W)` and count `c`, evicted at time `t`. From `t` on the floor is at least `c` and `floorEnd` at least `s+W`: a live floor only grows, and it is replaced only once it has ended, which is at `s+W` or later. So if A comes back before `s+W` it starts at `c` or more. Its count never goes down within the window, including over several evictions (the new window ends later than `s+W`, so the same argument applies to it).

The new address's count is read after the eviction that made its room, so it includes the entry just evicted.

### D-3 Making room without scanning a locked store

`makeRoom(now)` returns whether there is a free slot:

1. size below `max-keys`: yes.
2. `now < lockedUntil`: no, without looking at any entry.
3. Remove expired entries from the head of the map and stop at the first live one (entries are in window-start order and have one window length, so ends are in the same order). If a slot is free: yes.
4. Evict the first (oldest) entry below the limit, update the floor, yes.
5. Else set `lockedUntil` to the end of the first entry's window and answer no.

Why step 2 is right: when step 5 runs, every entry is at its limit and counts never go down. A slot or a below-limit entry can only appear after an entry is removed, and in a full map that happens only by expiry, at or after the first entry's end. An address whose own expired entry is removed in `acquire` is such an expiry, so by then `lockedUntil` has passed. `lockedUntil` therefore never needs a reset. The order by window end assumes the clock does not step back, as the current order already does.

### D-4 The warning

When `acquire` is about to return `false`, log `log.warn("Password reset address store is full, new addresses get no reset mail")` if at least 1 minute of the injected `Clock` has passed since the last such line. No argument, so no address or hash can reach the log. No metric (Clarification 5).

### D-5 Tests

API-level tests where a scenario is about responses, links or mail (S13-S17), in new classes with `max=3`, `max-keys=2` (S16 in `response` mode). The limiter is one object per Spring context and the test clock is reset to real time before each test, so entries of one test would leak into the next: such a class uses `@DirtiesContext(classMode = BEFORE_EACH_TEST_METHOD)`. S18-S23 are about counting and the log only and are unit tests of the limiter with `MutableClock`, like `PasswordChangeLimiterTest`, a fresh limiter per test. They use `acquire(email)` and the coded 429, which exist today, so they compile in pass 1 without a stub.

## Proof of the tests

Red in pass 1 on today's code, each at its THEN: S13 (today the third request is accepted), S14 (C's second request is accepted), S15 (C gets mail by evicting A), S16 (C's fourth request is 429), S17 (C gets mail at minute 20), S18 (E gets four requests), S19 (D gets three), S21 (D gets three), S23 (nothing is logged).

Green on today's code, so proven in pass 2 by breaking the new code and restoring it:

| Scenario | Break |
| --- | --- |
| S20 | make `floorEnd` inclusive (live while `now <= floorEnd`): D's third request is rejected |
| S22 | apply the floor to an existing entry too (`count = max(count, floor)`): B's second request is rejected |

Breaks that prove the red ones guard their rule, not only today's gap:

| Scenario | Break |
| --- | --- |
| S17 | never let `lockedUntil` pass: C is still refused at minute 60 |
| S18 | keep the last evicted count instead of the highest (E gets three), and separately do not move `floorEnd` while live (E gets four) |
| S19 | let the expiry sweep raise the floor count: D's first request is rejected |
| S21 | keep the maximum with an ended floor: D's second request is rejected |

S11 stays green: the third address evicts the second and starts at 1.

## Risks / Trade-offs

- [New addresses get fewer mails under pressure] With a floor of 1 or 2 a new address gets 2 or 1 mails in its hour and then 429. It applies to every address without an entry until the floor ends, also when slots have come free. While evictions go on, the floor stays live and can grow to limit - 1; then every new entry is at its limit after one request and cannot be evicted. Accepted (Clarification 4).
- [Blocking new addresses] A locked store takes about 200k requests at the defaults (100k to fill, then one per slot with the floor at 2), against about 300k without the floor. An estimate, not measured; the per-IP limit (10 per 10 minutes) still needs many IPv6 /64s. It lasts until entries expire, at most 1 hour after their first request.
- [Admin has no other reset path] While the store is locked the admin's own account cannot get a reset mail; teachers (R8) and students have another path. Accepted consequence of engineer decision 1 (Clarification 8). The WARN tells the operator; a restart clears the store.
- [Scan cost when only some entries are locked] Step 4 passes over the locked entries before the first evictable one, so with a nearly locked store each new address walks most of the map under the lock. Today's code does the same, plus a full expiry scan that step 3 removes. Not changed.
- [A prober learns that the store is under pressure] From a 429 on an early request. Account existence does not leak: the answer does not depend on the account.

## Migration Plan

No Flyway migration, no new dependency, no property change. The store is in memory, so a deploy starts it empty. Rollback is the previous image.
