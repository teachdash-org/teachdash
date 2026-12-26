# Wait for the page in the translate and live lesson tests

## Clarifications

Unattended run. Decisions 1-6 are "decided by the main agent on the engineer's delegation", decisions 7-11 are "decided by the orchestrator in the unattended run"; the engineer was not asked.

1. One PR for one class of gap in the newest test files (all under `frontend/src/pages/`): `translate.test.tsx` (the `setImmediate` in `choose`, the `[data-translate]` wait in `open`, the waits after `press`), `StudentLivePage.test.tsx` (web-live-lesson R5-S2, R5-S5, `settled`, R6-S17, R6-S19), `LiveTeacherPage.test.tsx` R2-S12, and `StudentLiveBanner.test.tsx` (checked, fixed only if it has the same gap).
2. `CoursesPageLive.test.tsx` R15-S12 "a read with the same session changes nothing" cannot fail, because the observer callback consumes the records. It is made able to fail, and this is proven.
3. No assertion is weakened, removed or renamed. Only waits are added, and for decision 2 the check is made to work. An assertion that nothing happens first waits for a state that shows the page has loaded.
4. The older files that also fail under delay are out of scope: one comment on #1144 with the list and the way to reproduce, posted in the code phase.
5. Proof: every changed test is seen failing with the delay, the hold or the break before the fix and passing after it in the same config; all five files are green in the normal config; one `scripts/full-build` before the code gate.
6. A product defect found on the way is reported, not fixed here.
7. R6-S17 and R6-S19 are test gaps, not product defects. R6-S17 waits for requests sent, not for answers read. R6-S19 has no gap of its own: it failed only because the trial fix of the diagnosis used one global `answered` array. So the array is made per `backend()` call, and R6-S17 gets the same wait as `settled`.
8. `StudentLiveBanner.test.tsx` is not changed (design, Risks).
9. web-translate R1-S17 gets its own wait, for the course answer to have been read, because the wait in `open` does not apply when no translation is offered. Today, when the course list is late, it passes on the 6 lesson and homework rows whose course read succeeds without checking anything; its proof is a break of `translationFor.ts` with the list 600 ms late.
10. The changes to existing tests go to the PR block "Decisions to check".
11. Three checks in `StudentLivePage.test.tsx` that nothing shows wait for no answer, and are fixed with no assertion changed: web-live-lesson R5-S2 and R5-S16 "no session while the lesson is still read" wait until the lesson body has been read, R6-S4 "a second session read still pending at the end changes nothing" until the session body has been read twice. The code review added checks of the same kind: web-live-lesson R2-S5 "A state of another session reads the session again and applies no marks" and the failing row of R3-S8 "The ended event before the answer" in `LiveTeacherPage.test.tsx` wait until the released body has been read, and so does R6-S4 "the ended state when the read of a sent answer answers 404" for the re-read before its send; two more waits with the same comment as that one follow it. Beside added waits, only these replacements are made: in `settled`, R6-S17, that R6-S4 row, the R6-S14 test and the helper `offeringReload` the wait for requests sent becomes a wait for bodies read; `getBy` becomes an awaited `findBy`; the first `expect` of R5-S2 is rewritten (design); R15-S12 gets a record list.

## Research

- Diagnosis `.agents/reports/red-main-1213/researcher-1.md`: a test gap. jsdom sends its own `selectionchange` from a `setImmediate`, which restarts the hook's timer after the test has started its own. This cause is reproduced, but the CI log cannot prove that it is what happened in CI.
- `.agents/reports/fix-live-test-waits/researcher-1.md`: the exact edits, the counts per mode and the breaks; R6-S17 and R6-S19 are test gaps; R15-S12 cannot fail; `StudentLiveBanner.test.tsx` needs nothing as far as the probes reach.

## Why

`main` went red (#1213): web-translate R1-S9 "The title of a closed homework item offers nothing" failed in CI. It and its neighbours in `translate.test.tsx` can look for the button before it is there. The newest live lesson tests have the same class of gap: they read the page before an answer has arrived, and one check cannot fail at all.

## What changes

- Waits in `translate.test.tsx`, `StudentLivePage.test.tsx` and `LiveTeacherPage.test.tsx`.
- A working check in `CoursesPageLive.test.tsx` R15-S12.

## Out of scope

- The older tests of Clarifications 4.
- `StudentLiveBanner.test.tsx` (Clarifications 8).
- Product code.

## Impact

Four Vitest files (`skip_specs: true`). No product code, capability, API, migration or dependency change.
