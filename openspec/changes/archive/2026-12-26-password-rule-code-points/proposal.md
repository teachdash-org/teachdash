# Proposal: password-rule-code-points

Closes #726.

## Clarifications

The questions were answered by the main agent on the engineer's delegation (unattended run).

- D1. **Which requirements get the delta?** MODIFIED `web-client` R14 only, with the new scenario
  `web-client/R14-S18`. The sentence covers the hint and the check before sending. Reason: one
  block, and R14 already names set-password, join and profile. `web-auth` R5 and `web-profile` R3
  stay as they are ("characters" stays true).
- D2. **Add tests for the two unproven server `TOO_SHORT` paths** (profile `newPassword`, first
  join submit)? No. Reason: outside the issue, which is the length count only. The issue comment
  asks whether the forms show the field error when the server answers the password with
  `TOO_SHORT`: by reading the code, all three forms show it under the field with the generic
  "This value is too short." text. A test proves it for set-password (`web-client/R17-S2`) and for
  the join "Send again" (`web-auth/R11-S10`); the profile form and the first join submit have no
  `TOO_SHORT` test.
- D3. **Do the texts change, and what is counted?** The hint text and the server message text stay
  as they are. The count is code points, not visible characters (graphemes), because the server
  counts code points (`accounts` R28).

Spec critic round 1 (all four findings accepted):

- F1: the valid mixed case, 7 Latin letters and 1 emoji, is added to R14-S18 and the unit tests;
  3 Latin letters and 4 emoji stays.
- F2: the sentence is "The minimum SHALL count code points."
- F3: "an empty field shows none" stays in R14, and so do main's words "the first field with a
  hint or required message".
- F4: R14-S18 asserts the hint after typing, before the button is pressed.

Code phase:

- D4. **The one local `scripts/full-build` was red; what proves task 2.1?** The run on ad79c0247
  passed the checks, scenario coverage and bridge parts and failed 7 backend and 11 Vitest tests,
  under a machine load of 31-43 from other sessions. The cause was not investigated. The PR CI on
  the same head is green (backend, Vitest, `ci-ok`; no e2e), and its backend and Vitest jobs stand
  in for the two red halves. The PR has no backend file. No failed Vitest file imports
  `passwordRules` directly; all load it through `App`. Undo: run `scripts/full-build` again on a
  quiet machine.

### Decisions to check

Engineer must look: D4. Routine: D1-D3.

Not filed: no `TOO_SHORT` test for the profile `newPassword` path and for the first join submit
(D2).

## Research

One angle (`frontend-researcher`): where the frontend states and applies the minimum length.

- One requirement is enough: `web-client` R14 names all three forms.
- The set-password, join and profile forms and the announcer hook use the one rule in
  `frontend/src/passwordRules.ts`; no other place in `frontend/src` or `frontend/e2e` counts the
  length of a password.
- `[...password].length` equals the server's `codePointCount` (checked by reading, not run); the
  TypeScript target and lint allow it.
- Nothing new is visible: the existing hint only appears for more inputs. No design questions.

## Why

The frontend counts the minimum password length in UTF-16 units, so 4 emoji pass its check while
the server, which counts code points, refuses them (#726).

## What Changes

- The minimum length is counted in code points, both in the hint while typing and in the check
  before sending, on the profile, set-password and join forms.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: R14 says how the minimum length is counted and has the new scenario R14-S18; its
  text is reworded to stay under 500 characters.

## Out of scope

- The 72-byte limit, the hint and error texts, the look.
- Counting visible characters (graphemes).
- The server and `accounts` R28.
- `web-auth` R5 and `web-profile` R3.
- Tests of the server `TOO_SHORT` answer (D2).

## Impact

`frontend/src/passwordRules.ts`, `frontend/src/passwordRules.test.ts`,
`frontend/src/pages/PasswordHints.test.tsx`. No backend, API, migration or dependency change.
