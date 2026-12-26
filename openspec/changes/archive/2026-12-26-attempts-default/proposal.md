# Proposal

## Why

A new exercise has no attempt limit, so a student can guess until the answer is right, and can restart a limited one to get the count back (issue #1156). The teacher has to set a limit on every item by hand.

## Clarifications

Unattended run: every question not answered by the issue is decided by the main agent on the engineer's delegation. LOOK marks "Engineer must look" in the PR block "Decisions to check". Checked on 2026-12-26 against origin/main 952752762: `items` R14 and `answers` R23, R24 are free and reserved by no other issue; the highest migration is V52, so V53 is planned.

### Decided by the engineer (issue text)

1. 3 attempts by default on every creation path of an automatically checked item; the teacher changes or removes it with the existing endpoints; an item edit never sets it again; a copy keeps the source value, also null.
2. The migration sets 3 where `max_attempts` is null on automatically checked types, not on unchecked tests. Stored `answers.attempts` stay.
3. A student cannot restart a limited stored answer, also while attempts are left: 409 `RESTART_NOT_ALLOWED`; the lesson restart keeps such answers and gives 204. Only the teacher resets.
4. The same answer to the same item version is not counted and writes nothing; not for a `redo` item of a `returned` homework. After `HOMEWORK_LOCKED`, before `NO_ATTEMPTS_LEFT`.
5. #1289 (attempts per unit) comes right after: nothing here may block it.

Corrections to the research: the repeat rule (R24) covers only automatically checked items (issue), so the voice, photo and free-text cases do not change.

### Decided by the main agent on the engineer's delegation

1. LOOK. After the migration an old wrong answer with attempts left hides its accepted answers and marks (R20 unchanged); on locked homework this stays so until the teacher resets it or removes the limit. Nothing stored changes.
2. An item created unchecked, or made unchecked, and checked later keeps the limit null.
3. LOOK. A student restart of a limited item with a stored answer is 409 also when the item is `redo` in a returned homework: a redo submit is not limited anyway. This changes answers/R19-S7.
4. A repeat publishes no live event (no `answer-saved`, no `answer-updated`, no `draft-changed`) and leaves the live draft. Note for #1271 in the design.
5. LOOK (narrows the issue text, which says JSON equality and version only). answers/R4-S20 is about an already checked `wrong` result that a resubmit corrects after the check rules changed. It stays true and unchanged: a submit is a repeat only when the answer and the item version are equal AND the stored result is `correct` or equals the result of checking it now. So a stored `unchecked` or outdated `wrong` is checked, stored and counted as today (and limited as today), and a repeat never turns `correct` into `wrong`.
6. LOOK. A `correct` answer (or a used-up one) of a limited item that the teacher then edits stays refused until a teacher reset or the removal of the limit. Known limit; #1289 restarts the counts at the next submit after an edit. It also holds for rows that exist before the migration: on a correct or used-up answer whose item was already edited, an equal or another answer is 409 `NO_ATTEMPTS_LEFT` and the restart is 409, until the teacher resets it or removes the limit.
7. One statement decides the repeat: a condition in the `where` of the upsert, not a Java read before it (two submits of one student do not serialise). On 0 rows the stored row, now locked, is read to choose 200 or 409. `isRedo` is then read for every automatically checked item. A refused or no-row restart of a limited item runs no delete at all. A test for each race.
8. LOOK. No `frontend/src` change. This PR adapts the e2e specs and seeds that the default breaks (remove the limit in setup; no check weaker). Known interim state until #596, which lists it: every 409 of a submit or an item restart, whatever its reason, shows "This item is in homework you sent" and locks the item on the page until a reload (after a refused restart the homework page also lifts it by itself), and the lesson restart says all answers are removed although limited ones stay. No stored answer is lost; text typed and not sent is lost by the reload. Details: design.md "Interim frontend state".
9. Existing backend tests that submit an equal answer again get another answer or no limit in the setup; every assertion stays. THENs change only where this spec changes the behaviour: items/R12-S6 (3 on create) and answers/R19-S7 (redo restart).
10. `live-lesson` R5, R14, R15 say that every submit is announced and drops the draft; they get a minimal MODIFIED delta (a repeat sends nothing). #1271 and Andrei's #1242 change R5 too; the first PR of #1242 (#1301, opened on 2026-12-26) changes other requirements of `live-lesson`.
11. `answers` R1 and R21 are not modified: R24 says that a repeat writes nothing in place of their overwrite and `previous`.
12. A double press on a `redo` item of a returned homework, or on an item not checked automatically, still counts twice, as today and as the issue says.
13. The title of items/R12-S6 ("an add never sets one") stays, although an add now gets the default of R14. The code review asked for a new title (F1, low), but `openspec validate --strict` refuses it: 'MODIFIED "R12 A teacher sets and clears the attempt limit of an item" omits scenario(s) the current spec still has: "items/R12-S6 Other writes keep the limit, and an add never sets one"'. R12 instead says that an add ignores a sent `maxAttempts`, as the THEN of S6 already does. No behaviour, scenario or test changes.

## Research

- Creation paths, migration, old rows: the default belongs in `ItemService.create` (editor add and page import both call it); copy and move already keep the value; the migration is one `update`; no stored answer is lost or changes between right and wrong.
- Submit, restart, races: two submits of one student do not serialise, so the repeat test has to be in the upsert statement; a limited item's restart must run no delete.
- Readers, specs, tests, frontend: no progress, group, homework-count or review query changes meaning; about a dozen backend tests and several e2e specs rely on a null limit, a restart or an equal resubmit.

## What Changes

- A new automatically checked item gets `maxAttempts` 3 on every creation path; a migration sets 3 on the existing ones without a limit.
- **BREAKING** A student restart of a stored answer to a limited item is 409 `RESTART_NOT_ALLOWED`; the lesson restart keeps such answers.
- A repeated submit (same answer, same item version) of an automatically checked item returns the stored result, writes nothing and sends no live event.
- The e2e specs and seeds that rely on a null limit are adapted.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `items`: new R14 (default limit); R12 no longer says null on create.
- `answers`: new R23 (no student restart of a limited answer) and R24 (a repeat is not counted); R2, R15, R19 and the scenario R20-S2 follow them.
- `live-lesson`: R5, R14, R15 say that a repeat sends nothing and keeps the draft.

## Impact

- Backend: `ItemService`, `ItemRepository`, `AnswerService`, `AnswerRepository`, `AnswerRestartService`, migration V53.
- API: a new 409 code `RESTART_NOT_ALLOWED` on the item restart; `maxAttempts` 3 in the create response.
- Data: `items.max_attempts` is set on existing rows; `answers` is not touched by the migration.
- `frontend/e2e` only; no `frontend/src` change.

## Out of scope

- Attempts per gap or unit (#1289).
- Frontend texts and buttons for the refusal and the attempt count (#596).
- Stored live drafts (#1271).
- Removing the Save and Check buttons (#1261).
- Setting the limit again when a test becomes checked (decision 2).
