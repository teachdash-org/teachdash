# Count a repeated practice answer once

## Clarifications

Unattended run. "Issue" marks what #1085 asks; "main agent" marks a point decided by the main agent on the engineer's delegation. Sources: `.agents/reports/vocabulary-practice-repeat/clarify.md` and `researcher-1.md`.

- **D1** (issue). The client can mark a repeat of the same answer; the repeat gets the result of the first call and is not counted. A call without the mark works as today. The web client is out of scope.
- **D2** (main agent). The mark is an optional body field `requestId`, a UUID. A value that is no UUID is a 400 with the project's field code for a bad format.
- **D3** (main agent). A new table holds the kept results, key `(entry_id, request_id)`, deleted with its entry, the newest 10 per entry. No answer text: only a SHA-256 of mode and answer, and the four result fields. One migration, the next free number, checked again right before the merge.
- **D4** (main agent). One transaction, in order: lock the entry (404 as today), look the key up, CHOOSE check, comparison, state, kept result, pruning. The lookup is inside the lock, so two equal calls at the same moment count once and none ends in a 500; it is before the CHOOSE check, so a retry gets its first result also when the check would now answer 409.
- **D5** (main agent). A repeat returns all four fields as they were after the first call and writes nothing, `lastPractisedAt` included.
- **D6** (main agent). The same key with another mode or answer: 409 `REQUEST_ID_REUSED`, nothing counted. The same key on another entry is a new answer.
- **D7** (main agent). The rows of `vocabulary_practice` do not change; the migration only adds a table.
- **D8** (main agent). One new issue for the practice page, in milestone 06, because until then the student still sees the bug.
- **D9** (main agent). ADDED `vocabulary` R14 (R12 and R13 are reserved by the open issue #1290) and MODIFIED R6, wording only: the optional `requestId`, and the sentence on what is stored names the results of R14. R6-S1 to S10 stay; they prove a call without `requestId`.
- **D10** (main agent). `requestId` is a string of 8-4-4-4-12 hex digits, either letter case, any version; spellings that differ only in case are the same key. Absent or null: no mark. "", "abc" or another form: 400 `INVALID_FORMAT` on `requestId`; a number, boolean, array or object: `INVALID_TYPE`. The DTO field is a `String` with `@Pattern`, so "" cannot become null or a zero UUID. The body check stays before the 404 of a well-formed id, as in R6.
- **D11** (main agent). The fingerprint is SHA-256 over the mode, a separator and the answer exactly as sent (UTF-8), so the same answer with other padding is another answer. It serves comparison, not secrecy. The row also holds `expected`, a copy of the entry's word text: same access as the entry, gone with it, never logged.
- **D12** (main agent). The newest 10 per entry are chosen by an identity column, not a clock. No job, no expiry by time. After 10 newer marked answers to an entry a key is forgotten and its repeat is counted.
- **D13** (main agent). A rejected call (400, 404, 409) stores nothing, so its key is free.
- **D14** (main agent). After an edit of the entry a repeat still returns the first result with the old `expected`. After a delete it is 404.
- **D15** (main agent). Real concurrency tests through HTTP on the real database: the same key and answer twice on a never practised entry and on one with streak 1, deterministic with `answers/support/HeldRace`, so that a lookup before the lock fails them. Two different keys at the same moment both count.
- **D16** (main agent). Hidden parts (#1229): practice is not touched. `VocabularyPracticeRepository` reads `vocabulary_entries` without items or parts, so an entry stays practisable when its part is hidden.
- **D17** (main agent). The migration takes the next free number: `origin/main` is at V56 (the number is in D20). Compared again right before the merge. It is one `create table`, with no backfill; no test that only proves that it ran.
- **D18** (main agent). The follow-up of D8 is named below and filed later in this change, not at the spec stage.
- **D19** (main agent). A small change: no new class layer, no general idempotency mechanism, no header, no config property for the 10.
- **D20** (main agent, tests and code phase). The migration was V58 in the tests phase, because the open PR #1305 held V57. It is V57 since before the code gate: `origin/main` is at V56, #1305 is a draft without its code gate, and Flyway refuses a lower number that arrives after a higher one. Compared again right before the merge.
- **D21** (main agent, tests phase). Each condition of the design has a case that turns red without it; the breaks that tasks.md did not name yet are added to 3.2. The existing `@Transactional` has no case of its own; the code review reads it.
- **D28** (main agent, code phase). Conditions the finished code showed no test holds get more cases under the same THENs, with no change of the spec: the pruning counts per entry (S10), the group lengths, hex digits and hyphens of the key (S5), the redacted `toString` of the kept result (S13), the UTF-8 bytes in the hash, so that two Cyrillic answers of one length differ (S3). Two have no case, because no response can show them: `requestId != null` before the lookup (it saves a query) and the newline in the hash.

## Research

One angle, run with no engineer to agree it (unattended run). `researcher-1`, how to mark and remember a repeat: an optional body `requestId` and a table of results keyed `(entry_id, request_id)`, looked up after the entry lock and before the CHOOSE check. A header would be a new convention; columns on `vocabulary_practice` would forget an older key and count it again. No existing idempotency mechanism in the code.

## Why

`POST /api/student/vocabulary/{id}/practice` counts every call. When the answer was stored and the reply was lost, the client's retry counts it again, so a word can become "Learned" after two real answers instead of three (#1085).

## What Changes

- The practice answer takes an optional `requestId`. A repeat with the same key, mode and answer returns the first result and writes nothing.
- The same key with another mode or answer is 409 `REQUEST_ID_REUSED`.
- A call without `requestId` works as today.
- The newest 10 results per entry are kept in a new table (migration V57).

## Out of Scope

- The web client. The student still sees the bug until the follow-up is done.
- A general idempotency mechanism, a header, expiry by time, a setting for the 10.

## Follow-up issue

One, filed later in this change, milestone 06: the practice page makes one key per first send, "Try again" sends the same key, a new send makes a new key (`web-vocabulary` R7).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `vocabulary`: ADDED R14 (a repeated practice answer is counted once); MODIFIED R6 (wording only: `requestId` and what is stored).

## Impact

Backend only: the practice answer controller, request record, service and repository; one new table. The response body does not change. No new dependency.
