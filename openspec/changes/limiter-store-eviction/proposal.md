# Proposal

## Why

Issue #1205: four in-memory limiters evict live entries when their store reaches `teachdash.rate-limit.max-keys` (100000), so a count is forgotten. They are `LoginEmailLimiter` (accounts R15, two stores), `PasswordChangeLimiter` (accounts R31), `TeacherMailLimiter` (student-enrolment R16) and `TeacherLookupLimiter` (student-enrolment R19). R15 states the eviction order but not that a count is forgotten; R31, R16 and R19 say nothing about a full store. The stated caps can therefore be exceeded without any requirement saying so.

## What Changes

Spec text only, backend layer, no behaviour change, no code change. The present behaviour of all four limiters is accepted and written into the statements of 4 MODIFIED requirements: when a store is full, expired counts go first; then a new key evicts the soonest-ending entry below its limit, whose count is forgotten; an entry at its limit goes only when all are at it; no key is refused because the store is full. In R15 this applies to both stores.

Each statement stays under 500 characters, so the rest of its wording is shortened with no change of meaning (design.md, "Shortened wording"). Every scenario is kept byte for byte with its ID and title.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

`accounts` (R15, R31), `student-enrolment` (R16, R19).

Requirement count: 0 ADDED, 4 MODIFIED.

## Impact

`openspec/` only. No backend, frontend, API, migration or dependency change. No test is added or changed.

## Out of scope

Any change of eviction behaviour, limits or `max-keys`; a WARN on eviction; the per-IP stores (R14, R31-S12) and the reset email store (#810); `LiveDraftRateLimiter`.

## Research angles

One angle, agreed on the engineer's delegation, report `.agents/reports/limiter-store-eviction/researcher-1.md`: what each limiter does with a full store, what an attack costs, and the options. The costs are arithmetic; nothing was measured or run.

- All four have the same code shape: expired entries first, then the oldest entry below its limit (count forgotten), a locked one only when all are locked. No real user is refused because a store is full.
- Login email store: about 1 extra password guess on one email per 1,000 requests (99 per about 100,099), at 111 or more requests per second sustained and about 1,700 IPs or /64s. A locked entry goes only at about 10 million requests per 15 minutes.
- Login email plus IP store: eviction gains nothing by itself (new IPs already get new pairs, up to the email limit).
- Password change: 100,000 distinct accounts, each with one wrong password within 15 minutes, for 9 more guesses on a stolen session.
- Teacher stores: they hold far more keys than there can be teachers (about 1000, constitution §8).

Recommendation: accept and specify for all four.

## Clarifications

Engineer's delegation: unattended run, questions and gates delegated to the main agent. Every answer below is decided by the main agent on the engineer's delegation and belongs to "Decisions to check" under "Engineer must look".

Decisions that already hold:

- No new dependency. Stores stay in memory, not database-backed (the engineer's 2026-12-24 answer for #810).
- Failing closed as in #810 is not a free choice for `LoginEmailLimiter` (issue #1205): a full store would refuse the login of real users.

Questions and answers (2026-12-26):

1. **What about the login limiter (R15, both stores)?** Accept today's behaviour and write it in the spec. If the engineer wants a strict cap, the way is F (a floor per salted hash bucket on the email store); the cheaper hardening is D (a larger store for login only). Cost figures as in "Research angles" (arithmetic, not measured). Undo: revert the text.
2. **What about the other three (R31, student-enrolment R16, R19)?** Accept and specify. Undo: revert the text.
3. **A WARN when a live entry is evicted?** No. Consequence: such an attack leaves no log line of its own.
4. **The form of the change?** Text only in the 4 MODIFIED requirements: no new scenario, no tests phase, no tests gate; spec gate, code gate, archive. No scenario covers the forgotten count; one unit test, `TeacherLookupLimiterTest.aFullStoreEvictsTheEntryBelowTheLimitFirst`, does, for that limiter only (a correction found by the critic, spec-critic round 1; the decision is unchanged). Precedent: PR #782.
5. **Does the failed Vitest half of `scripts/full-build` block the code gate?** (code phase, decided by the main agent on the engineer's delegation) No. The build ran once, on 46efbb01b: backend, checks, coverage and bridge ok; Vitest failed with 2 tests, `src/pages/AdminTeachersPage.test.tsx` [web-admin-teachers/R6-S2] and `src/pages/TeacherVocabularyPage.test.tsx` [web-vocabulary/R11-S4]. The machine load was 14-33 from other sessions. The PR CI on the same head is green, its three Vitest jobs included, and those jobs stand in for the Vitest half, because the PR changes nothing outside `openspec/` and does not touch the two test files. The cause of the 2 failures was not investigated. Undo: run `scripts/full-build` again on a quiet machine.

Options not taken, and why. No stop-list option was chosen (B, C, E and possibly F are stop-list items).

| Option | Reason not taken |
|---|---|
| B, the global remembered floor of #810 | Lets an attacker lock out real users (about 100,100 requests raise the floor); in the pair store it gains nothing; unreachable for the teacher limiters. |
| C, evict the lowest count first | Makes an attack far cheaper. |
| D, a larger store for login only | Not needed now; kept as the cheaper hardening. |
| E, refuse new keys when full | A full store refuses real logins; excluded by the issue. |
| F, a floor per salted hash bucket (email store) | More code and a small collision effect on real users; kept as the way to a strict cap. |
