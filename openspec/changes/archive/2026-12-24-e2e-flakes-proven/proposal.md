# Proposal: e2e-flakes-proven (Refs #817)

## Why

Some e2e tests fail now and then and pass on a rerun. For two of them the cause is now shown with
a forced order: both are races in the test, not product defects.

## What Changes

- `frontend/e2e/publicFrame.spec.ts`, `titleOffset` (web-client/R43-S5, also used by R43-S4):
  the positions of the title and the band are read in one `evaluate`. After a failed submit the
  page gives the focus back to the button and a 400 px high window scrolls; between the old two
  reads this gave a wrong offset.
- `frontend/e2e/parts.spec.ts`, `realLesson` (web-content-structure/R12-S3, also used by R10-S2,
  R11-S2 and R10-S5): it also waits for one "Add item" button per part. Item lists that load late
  moved "Delete: Dialogues" under the click, and the dialog did not open.

`skip_specs: true`: test code only, no product code, no spec delta, no scenario added, removed or
changed, no new dependency.

## Out of scope

The other entries of #817 stay open and the issue is not closed:

- B (`adminDialogs`, web-client/R32-S3): already fixed by cf5f6fbff.
- D (`courses` R2-S12, R3-S4, `lessons` R6-S5), E (`fieldStates` R30-S2, R30-S4) and F (`auth`
  R36-S10, `adminTeachers` R2-S1): cause unknown. D and E get at most one diagnostic run each;
  its result goes only into a comment on #817, and this change does not depend on it.
- `joinFrame` (R43-S8) has the same two-read helper, but its held order did not fail, so it is not
  changed (D11).
- Product code; `fillChecked`, retries, longer timeouts, removed or weaker assertions.

## Clarifications

Unattended run; the engineer was away. D1-D6 were decided by the main agent on the engineer's
delegation, D7-D13 by the orchestrator on the same delegation.

- D1. Fix only a test whose cause is shown with a forced order: the old test fails with the
  original kind of error, the new one passes under the same order. No `fillChecked`, retry,
  longer timeout or removed assertion.
- D2. A, publicFrame R43-S5: read both rects in one `evaluate`.
- D3. B, adminDialogs R32-S3: already fixed by cf5f6fbff; recorded on the issue only.
- D4. C, parts R12-S3: fixed only if its own experiment proves the cause.
- D5. D, E, F: cause unknown. At most one diagnostic run each for D and E (phone-safari, no other
  clone's e2e running); result to the issue. A product defect is described for a separate issue.
- D6. The issue stays open: the PR says "Refs #817", never "Closes".
- D7. A is proven: with React's scheduler messages held from the alert and let go between the two
  reads, the old helper gave -74 for 48 at 1280x400 (the CI numbers) and -62 for 32 at 360x400;
  one `evaluate` under the same order gave 48 and 32 before and after the release. A timed sweep
  (31 delays, 0-120 ms) gave no wrong offset with either version: only the forced order shows it.
- D8. C is proven: items answers that land between press and release change the height of the
  "Loading..." rows, "Delete: Dialogues" moves from 291.98 to 347.17 px, the mouseup falls on a
  DIV and no dialog opens ("Keep part" not found, the CI error). With the test's unmodified click
  and answers let go 0, 1 and 2 ms after the pointer reaches the button, the click was lost 3/6,
  6/6 and 3/6 times, and 0/6 from 3 ms on. A network-only sweep (0-300 ms, 51 clicks) lost none.
  With a wait for loaded items, answers delayed 1500 ms and the pointer held 2000 ms, the test
  passes; the old one fails.
- D9. The fix of C is in `realLesson`, not only in R12-S3: every caller clicks part actions or
  "Add part" after it. The wait is positive: one "Add item" button per given part title (0 parts
  gives 0). Chosen over "no Loading..." because a failed list has no "Loading..." either.
- D10. `scripts/flow/pr-draft` always writes "Closes #817" and nobody may run `gh pr edit`: the
  line stays (PR #884 had it too and the issue stayed open). The main agent checks after the
  merge that #817 is open.
- D11. `joinFrame` R43-S8 has the same two-read helper, but its held order did not fail
  (phone-safari, en and ru, 1280x800 and 360x800: old and new gave the expected offset). Under D1
  it is not changed; recorded in Out of scope and on #817.
- D12. The one-`evaluate` `titleOffset` keeps the box check: title and band both have a non-zero
  width and height, with the old message "the element has a box".
- D13. (code phase) In the real `parts.spec.ts` the forced order of C lost the old test's click in 4
  of 10 runs, not 6 of 6 as in D8; with the edited helper 0 of 10, where the wait for the items
  makes the answers arrive before the pointer moves. The old one lost none until the temporary code
  waited for the held answers before the click and logged later: the window is about 1 ms.

## Research

Agreed angle: the cause of each entry A-F of #817. Read-only research, then forced-order
experiments on phone-safari (macOS WebKit).

- A, C: test races, proven (D7, D8).
- B: fixed by cf5f6fbff.
- D, E, F: cause unknown.

A forced order proves that the race exists and that the fix holds against it, not that the CI
failures had no other cause.
