# Proposal

## Why

On `/teacher/imports/<id>` a "Save as image" save that fails at almost the same moment as the
import turns gone or not ready can leave the page saying nothing, also when the image may
already be in the lesson (#1194).

## Clarifications

Unattended run: D1-D11 were decided by the change-orchestrator and the main agent on the
engineer's delegation.

- D1 Scope: `web-import` R13 only, one MODIFIED requirement, new scenarios from S11. R11 and
  R12 are not changed. Frontend only, no API change.
- D2 Outcome, not order: a save that fails is said also when its answer and the import's
  answer land in one batch, in either order (import first; save first). The issue probes only
  import first. In save-first order a failure set while the form is open is wiped by the
  closing in the same way.
- D3 What counts as "said": the failure was committed to the screen (rendered in the form)
  before the closing. An alert already shown when the import goes, with no save running, does
  not appear at the top (the issue's second point). A failure not yet rendered is kept and
  shown at the top in its closed wording.
- D4 It covers every end of a save that the closing can hide: create 5xx or no answer, create
  404, a full library, crop 400 on `rect`, create 400 `TOO_LONG` on the caption, and the notes
  "elsewhere" and "caption not added" (they say where the image already is).
- D5 A crop 404 or 409 `IMPORT_NOT_READY` whose import read finds the import gone or not ready
  stays silent (R13-S5): the viewer's own state says why.
- D6 Texts: only existing ones, by `closedFailure`: unknown create -> `closedMaybeSaved`; quota
  and unreadable keep their text; everything else -> `closedFailed`. No new i18n key. An
  outcome that may have saved the image is never worded as "could not be saved".
- D7 Mechanism, replaced after research. First choice (close the form where the import's answer
  is received, in `read` and `readImportAgain`): rejected, because it loses every failure in
  save-first order (on a 404, a refused `rect` or a long caption the open form never calls
  `say`, so there is nothing to keep), and a second clearing on the page fallback stays.
  Decided: points 1-4 of `frontend-researcher-1.md` ("Replacement for D7", its option B), which
  passed the probe in both orders (see design.md).
- D8 Known limit, accepted and logged: a failure rendered in the form a few milliseconds before
  the import goes counts as shown (D3) and goes with the form.
- D9 Tests (Vitest, `ImportRegionImageFailures.test.tsx`): the four "Done when" points of the
  issue; both orders of D2, both answers in one `act` with the order fixed, for create 500,
  create 404, quota and crop 400 on `rect`; the import gone during the lists' re-read after a
  404; the row of the issue's comment (an unanswered create, the second press reads that part,
  the import goes, the read answers 404 -> `closedFailed`). The tests that are green on main
  (R13-S13, S14, S15) are proven by a deliberate break. Existing tests are not changed. No e2e scenario: the
  race cannot be timed reliably there.
- D10 Screenshots: `no screenshots: only an existing message appears in its existing place`,
  and no visual-reviewer. Confirmed by the research.
- D11 The clearing of messages on the page change that a gone or not ready import causes
  (`?n=2` or higher) is fixed in this change, for a failure, a note, the success and the
  draft's saved line, with `?n=2` tests for a failure and for the success. R11 is not changed:
  its S9 already asks for the success on every page. R13 gets the scenario for the failure on a
  later page; the success test names R11-S9 or an R13 scenario, whichever the coverage script
  accepts without a change of R11.
- D12 The one local full build (011f2144b) was red in one test of a page this change does not
  touch (`StudentsPage.test.tsx`, `web-teacher-students/R8-S4`, focus on the body; 1 of 9837). The
  file passes alone; the cause is unknown, the machine was loaded. No second full build and no
  issue: a green `ci-ok` on the head is the proof.

## Research

One angle, `frontend-researcher`: can a failure, note or success still be hidden, and does D7
fix it? Conclusion: yes, in both answer orders, and on a later page also the success; D7 does
not fix every path; its replacement does. D1-D6, D8 and D10 hold.

## What Changes

- A failure or note of an image save that was not yet shown when a gone or not ready import
  closes the form is shown at the top of the page, whichever answer came first.
- On page 2 or later, the fall back of the page number to 1 that such an import causes no
  longer clears the failure, the note, "Image saved." or the draft's saved line.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-import`: R13, a failed image save is also said when the import goes (S11-S16).

## Impact

`frontend/src/pages/`: `useRegionImageForm.ts`, `ImportPage.tsx`, `ImportRegionImageForm.tsx`,
`regionMessages.ts`, `ImportRegionImageFailures.test.tsx`. No API, backend, migration,
dependency or i18n change.

## Out of scope

- A message rendered in the form just before the import goes (D8).
- R11 and R12, and any new text.
- An e2e scenario.
