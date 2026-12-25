# Proposal

## Why

Two defects of the teacher's "Move" dialog, left over from `ui-item-move` (issue #1053, which merges #1024 and #1037). A 404 of the current course's lessons request is shown as a gone target course, although the page itself is gone. A course list read that fails after the teacher has made a new choice blocks the dialog until "Try again".

## What Changes

- The dialog's 404 handling is one rule: an answer the dialog still waits for that shows the current course or lesson gone closes the dialog and shows the lesson not-found state; any other 404 it waits for is a gone target or a gone item. So a 404 of the current course's lessons request, on opening, after "Try again", on a return to the current course or after a move answered 404, shows the not-found state.
- A course list read of a move the teacher has dropped by a new choice changes nothing, whether it fails or succeeds. A list without the current course still ends in the not-found state.
- New runs in web-content-structure R17-S19 and R17-S20: the two runs of #1037 in the held-retry test (the late failed course read, a new part during the held parts read), and a move that answers 200, 200 to another lesson or 404 after the not-found state. The code already behaves so for the new part and the late move answers; only the tests and scenario lines are missing.
- Tests only: the flaky tests R17-S11, S13 and S23 of `frontend/src/pages/MoveItem.test.tsx` (issue #969).

No new copy, component, token, dependency, endpoint or migration. No breaking change.

## Clarifications

No question was put to the engineer. Each decision below is **decided by the main agent on the engineer's delegation** (unattended run).

1. A new choice, then the dropped move's course read fails: say nothing and keep the dialog usable. Reason: a choice already drops the move and its alert (R17-S4, S20). *(decided by the main agent on the engineer's delegation)*
2. Superseded answers (a late lessons or parts 404 of a choice already left) stay dropped (R17-S2). Only a course list without the current course always closes the dialog. *(decided by the main agent on the engineer's delegation)*
3. A dropped move's course list that succeeds is ignored (R17-S2), except for the check that the current course is still in it. *(decided by the main agent on the engineer's delegation)*
4. R17-S19 and R17-S20 are extended, IDs and titles kept; no new scenario. *(decided by the main agent on the engineer's delegation)*
5. The fix of the late course read is option A: an optional `dropped` check in `reload` of `useMatchingCourses`; the current-course check runs before the `dropped` check; the copy dialog calls `reload` as before. *(decided by the main agent on the engineer's delegation)*
6. Only web-content-structure R17 is MODIFIED, nothing ADDED; R9-S44 and R16 unchanged. No screenshots ("no screenshots: no visible change"), no `.agents/design/` edit, no new copy. *(decided by the main agent on the engineer's delegation)*
7. All points of the issue count: the case named in S19, the 404 rule written as one rule, both runs of #1037 in the held-retry test, the late 404 and the late move to another lesson from the comment. *(decided by the main agent on the engineer's delegation)*
8. Extra task, tests only: `frontend/src/pages/MoveItem.test.tsx` is flaky in CI in R17-S11, S13 and S23 (`expected '?item=i1' to be ''`, #969). In the code phase the implementer finds the cause: a test that does not wait, or a real late navigation. A test cause is fixed here without losing an assertion. A small product bug inside the move dialog goes back as a question with the options; any other product bug becomes an issue or a comment on one. *(decided by the main agent on the engineer's delegation)*
9. Result of point 8: a test cause. React Router applies a new address as a React transition, after the rows, the dialog and the status of the same answer are on screen; the tests read the address without waiting. A slow scheduler clock reproduces the exact failure before the fix (S11, S13, S23) and not after it. Existing tests of R17-S8, S11, S13, S17, S23, S24 and R3-S33 now wait for the address, the count line or the status; no assertion is dropped. The late 200 inside the lesson (R17-S19) moved to its own test with the new runs. *(decided by the main agent on the engineer's delegation)*

## Research

One angle, `frontend-researcher` (move dialog behaviour): all four points of #1053 are still true; the fix is frontend only, a few lines in two hooks plus test runs and scenario lines in R17-S19 and R17-S20; one PR. It recommended option A for the late course read. Read in the code, not reproduced.

## Out of scope

- The lesson copy dialog (web-content-structure R16): its behaviour does not change.
- Backend, API and the 404 answers themselves.
- Other flaky tests listed in #969.
- Any visible change to a screen.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-structure`: R17 "Move an item to another part, lesson or course": scenarios R17-S19 and R17-S20 gain runs; the requirement text does not change.

## Impact

- `frontend/src/pages/useMoveTarget.ts`, `frontend/src/pages/useMatchingCourses.ts` (shared with `CopyLessonDialog.tsx`).
- `frontend/src/pages/MoveItem.test.tsx`.
