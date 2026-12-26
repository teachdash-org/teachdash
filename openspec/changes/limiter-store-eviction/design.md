# Design

## Context

Issue #1205. See proposal.md for the motivation and the decisions. The change edits spec text only: 4 MODIFIED requirements, no code.

The code is the reference. `makeRoom` in `LoginEmailLimiter` (once per store), `PasswordChangeLimiter`, `TeacherMailLimiter` and `TeacherLookupLimiter` has the same shape and runs only when a new key arrives and the store is full: it drops the expired entries (kept in window-start order, so they stand first); if the store is still full, it evicts the first entry below its limit, which is the one whose window ends soonest among those; if none is below, the soonest-ending one. The evicted count is forgotten and the new key is always recorded.

## Decisions

1. **Accept and specify, all four limiters.** Alternatives B, C, D, E and F: proposal.md, "Clarifications". The one gain for an attacker that matters is at login: about 1 extra guess per 1,000 requests at 111 or more requests per second (arithmetic, not measured).
2. **Terms in the statements.** "To fit a new key" (user, teacher) means no key is refused because the store is full. "Forgets" means the count is lost, so the cap can be exceeded. "One live count: under-limit if any, soonest-ending" means: of the live counts below their limit, the one whose window ends soonest goes; only if none is below, the soonest-ending of all, so an entry at its limit (locked) goes only when all are at it.
3. **No WARN on eviction.** An eviction attack leaves no log line of its own.
4. **Copy safety.** Each delta block is the whole requirement from `main`, built by a script; a line comparison per block shows that only the statement line differs.
5. **Tests: none.** The behaviour exists, so a new test would be green at once (constitution §2 Red needs missing behaviour). No scenario is added or changed. No scenario covers the forgotten count; one unit test, `TeacherLookupLimiterTest.aFullStoreEvictsTheEntryBelowTheLimitFirst`, does, for that limiter only (corrected after spec-critic round 1; the decision is unchanged). Other parts of the rule are covered: accounts/R15-S14 and R31-S15 assert that a locked entry survives new keys, and unit tests assert that expired entries go first (`PasswordChangeLimiterTest`, `TeacherLookupLimiterTest`). No tests gate request; existing tests are not touched.
6. **Flow.** Spec gate, code phase (no production code), code gate, archive (the deltas are synced into `openspec/specs/`).
7. **Proof in the code phase.** `openspec validate limiter-store-eviction --strict` and `scripts/check-scenario-coverage.sh` pass; `git diff --stat origin/main...HEAD` shows nothing outside `openspec/`; `scripts/full-build` before the first code gate request; the `code-gate-reviewer` reviews the PR. That build ran once, on 46efbb01b: all parts were ok but Vitest (2 failed tests in untouched files), and the green Vitest jobs of the PR CI on that head stand in for it by the main agent's decision (proposal.md, "Clarifications", 5).

## Shortened wording

Each statement had to take the eviction rule and stay under 500 characters. `scripts/flow/spec-dropped` lists every old sentence because each was reworded; no rule is deleted. R15's old eviction sentence is replaced by the fuller one. "Before" is the text of `main`.

### accounts R15 (498 to 496 characters)

| Before | After |
|---|---|
| (R14) and per email from any IP (defaults: 10 and 100 per 15 minutes) | (R14) and per email from any IP (defaults: 10 and 100/15 min) |
| A login at either limit MUST get 429 `RATE_LIMITED` | At a limit a login MUST get 429 `RATE_LIMITED` |
| (the IP limit's, else the longer), with no password check or count. | (the IP limit's, else the longer), no password check or count. |
| A request rejected by the IP limit, CSRF or validation counts nothing. Only `INVALID_CREDENTIALS` counts; success resets both. | Only `INVALID_CREDENTIALS` counts, not IP-limit, CSRF or validation rejections; success resets both. |
| A full store evicts the soonest-ending entry, one below its limit first. | To fit a new key, each full store forgets expired counts, else one live count: under-limit if any, soonest-ending. |

### accounts R31 (494 to 496 characters)

| Before | After |
|---|---|
| SHALL be limited per user to failed current-password checks (10 per 15 minutes by default) and per client IP key (R14) to every attempt (30 per 10 minutes by default). | SHALL limit per user failed current-password checks, and per IP key (R14) all attempts (defaults 10/15 min, 30/10 min). |
| An attempt over a limit MUST get 429 `RATE_LIMITED` with `Retry-After` in whole seconds, before any password check, and change nothing. | Over a limit a try MUST get 429 `RATE_LIMITED`, whole-second `Retry-After` before any password check, no change. |
| The IP limit runs before CSRF, authentication and validation. | The IP limit precedes CSRF/auth/validation. |
| Only 400 `WRONG_PASSWORD` counts for the user, success resets it, and other outcomes give the slot back. | For a user only 400 `WRONG_PASSWORD` counts; success resets, others free the slot. |
| (nothing about a full store) | To fit a new user, a full store forgets expired counts, else one live count: under-limit if any, soonest-ending. |

### student-enrolment R16 (499 to 489 characters)

| Before | After |
|---|---|
| a teacher's call mailing a link (R1 register or assign, R17 bulk line, R12 reset link, accounts R23) SHALL spend one slot of a budget per teacher, shared, not per student or address. | a teacher's link-mailing call (R1, R17 line, R12, accounts R23) SHALL spend a slot of one shared per-teacher budget, (one shared budget per teacher already excludes a budget per student or address, so no rule is lost) |
| Default: 30 per hour (`teachdash.rate-limit.teacher-mail.max`, `.window`). | default 30/h (`teachdash.rate-limit.teacher-mail.max`, `.window`). |
| Over it a call MUST answer 429 `RATE_LIMITED` (a bulk line fails with it) with `Retry-After` and change nothing. | Excess MUST get 429 `RATE_LIMITED`, `Retry-After` (a bulk line fails so), no change. |
| A 404 or 409 spends no slot, except accounts R23's 409 `EMAIL_TAKEN`. | 404/409 spend none but accounts R23's `EMAIL_TAKEN`. |
| `response` mode and other callers are free. | `response` mode/other callers: free. |
| (nothing about a full store) | To fit a new teacher, a full store forgets expired counts, else one live count: under-limit if any, soonest-ending. |

### student-enrolment R19 (462 to 499 characters)

| Before | After |
|---|---|
| (R1 register, R17 bulk line) that ends in `EMAIL_TAKEN`, `STUDENT_EXISTS` or `ALREADY_ENROLLED` | (R1, R17 line) ending in `EMAIL_TAKEN`, `STUDENT_EXISTS`, `ALREADY_ENROLLED` |
| SHALL spend one slot of a per-teacher budget, shared by both endpoints and both mail modes, 30 per hour by default. | SHALL spend a per-teacher budget slot (shared by both endpoints and mail modes, default 30/h). |
| Once used, any add (a new email too) MUST answer 429 `RATE_LIMITED` with `Retry-After` (a bulk line fails with it) before the email is looked up, and change nothing. | Once spent, any add (new email too) MUST get 429 `RATE_LIMITED`, `Retry-After` (a bulk line fails so) before email lookup, no change. |
| No other outcome spends one, nor does a limited add a mail slot (R16). | Nothing else spends one; limited adds spend no mail slot (R16). |
| (nothing about a full store) | To fit a new teacher, a full store forgets expired counts, else one live count: under-limit if any, soonest-ending. |

## Risks / Trade-offs

- The statements are terse after the shortening. Mitigation: the table above and the scenarios, which are unchanged.
- A MODIFIED requirement replaces the whole one at archive. A concurrent change to the same four requirements would conflict; none of the open PRs on 2026-12-26 touches them.
- `max-keys` is shared with the IP and reset email limiters: lowering it makes every attack here proportionally cheaper.
- No migrations, no new dependency, no new stub.
