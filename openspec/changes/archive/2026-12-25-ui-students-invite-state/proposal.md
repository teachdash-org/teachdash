# Proposal

## Why

The teacher's Students page does not show who has not used their invite, so the teacher cannot
see who is still waiting, send the invite again or fix a wrong address (issue #583). The list
already answers `hasPassword` for each student (#582) and the address dialog exists (#528).

## Clarifications

All entries: decided by the main agent on the engineer's delegation (unattended run).
`[L]` = the engineer must look, `[R]` = routine.

- **D1 [L] Spec shape.** MODIFY only R1, R3 and R8. R3's body carries one sentence: for a
  student without a password the action reads "Send invite again" and is followed by "Change
  email", also where other scenarios name "Password reset link". R2-S1, R5-S1, R6-S2, R6-S3 and
  R7-S3 are read through it. Alternative: also MODIFY R2, R5, R6 and R7 (7 requirements, large
  deltas). The issue's R7 is R8 on main. The sentence's wording after critique round 1: for such
  a row a scenario's "Password reset link" means the invite action, and Tab counts include
  "Change email" next.
- **D2 [R]** "Change email" sits between "Send invite again" and "Remove". Tab order:
  Dictionary, Send invite again, Change email, Remove, then the follow box.
- **D3 [R]** Icons: `link` stays for "Send invite again" (same request), `pencil` for "Change
  email"; the badge is neutral with `clock`; badge order "Just added", then "Invite not used".
- **D4 [L] Russian at 64rem and wider.** In `ru`, while any shown row is invited, the actions of
  the Students table take their own line under the name at every wide width (the existing Russian
  rule without its 72rem limit; a `DataTable` prop and CSS). `design-code.md` is updated in the
  same PR. Reason: with four actions the badge overflows into the language column and words
  break mid-word at 1280 and 1440 (static mock). Alternatives: always in `ru` (changes rows of
  students with a password); only let the badge wrap (easiest to undo, but leaves mid-word
  breaks, a broken layout). Undo: remove the prop and the CSS lines. No token changes.
- **D5 [R]** Opener gone after `EMAIL_LOCKED`: focus goes to the same row's link button (now
  "Password reset link"), else "Add student"; also when Cancel is pressed before the reload
  lands and the focused "Change email" is then removed. Never `<body>`.
- **D6 [R]** After success from a row, focus is as in R8-S4 / R8-S5; Close of the new notice or
  link box returns to the row's "Change email", else "Add student".
- **D7 [R]** The busy label of "Send invite again" stays `students.resetLink.busy` ("Creating
  link…").
- **D8 [R]** The Russian label is «Изменить email», exactly as the issue says, although the
  glossary says «Электронная почта».
- **D9 [R]** Accessible names "Change email: {name}" / «Изменить email: {name}».
- **D10 [R]** Pressing "Change email" clears an old removal message or refused-link alert, as
  "Remove" does (R5-S12).
- **D11 [R]** An open link box or notice stays while the dialog is open and after Cancel; only
  success replaces it.
- **D12 [R]** A deactivated student without a password also shows the badge and both actions,
  and `errors.TARGET_ACCOUNT_DEACTIVATED` keeps its text; the list type has no `active`. Out of
  scope.
- **D13 [R]** `hasPassword` is kept only when it is a boolean; `true`, missing or another type
  shows today's row.
- **D14 [L] English between 64rem and a main container of 72rem** (critique round 1, F1/Q1;
  decided by the main agent on the engineer's delegation). Option (a): the D4 layout applies in
  `en` too while any shown row is invited and the main container is 72rem or less (with the 5rem
  rail, viewports from 64rem up to 77rem); above it the English actions stay beside the name, so
  1280 is as before; `ru` stays as D4 (every wide width). Reason: four actions squeeze the name
  column and emails break mid-word in every row (static mock, 1024 and 1100). Alternatives:
  (b) accept the squeeze; (c) actions under the name at every width in both languages. Undo:
  remove one CSS rule. `design-code.md` is updated with it.
- **D15 [L] `web-client` R40** (found by the spec writer; decided by the main agent on the
  engineer's delegation). R40 on main says English actions stay beside the name at every width
  and Russian ones above 72rem; D4 and D14 contradict it for the Students table with an invited
  row. So the change also MODIFIES `web-client` R40, in addition to the three requirements of D1:
  the default stays, a table may opt in to D4/D14 (`web-teacher-students` R1). R40-S1 to S3 stay
  verbatim (tables without the opt-in); new R40-S4 covers the opt-in at the 72rem limit in both
  languages. Alternative: state the exception only in `web-teacher-students`, which leaves two
  specs in contradiction. No open PR has a `web-client` delta (checked: 1131, 1129, 1114, 1098).
  Undo: drop the delta with the prop.
- **D16 [L] English at 1280 with an invited row** (visual review round 1, F1, low; decided by the
  main agent on the engineer's delegation). D14's "1280 is as before" holds only while no invited
  row is shown: with one, the four actions beside the name narrow the text columns of every row
  (name about 340 to 273 px, one more line per time zone, a long address breaks mid-word). Kept
  as D14 decided; nothing is cut or overlaps. Alternative: D14 option (c) for English.
- **D17 [L] Changed existing test.** Only R3-S1 of `StudentsPage.test.tsx`, as design.md "Tests"
  says; a fresh `reviewer` found no weaker test (`reviewer-1.md`).

## Research

One angle, a `frontend-researcher` on the students page (agreed by the main agent on the
engineer's delegation; report `.agents/reports/ui-students-invite-state/frontend-researcher-1.md`).
Conclusion: a small change in `StudentsPage.tsx` and `api/teacherStudents.ts`; the #528 dialog
needs no change to open from a row; three points need care (Tab order of just-added students,
focus when `EMAIL_LOCKED` removes the opener, the Russian wide layout with four actions).

## What Changes

- A student with `hasPassword` `false` gets a neutral "Invite not used" badge in the name cell.
- For that student the row action reads "Send invite again" (same request) and a new row action
  "Change email" opens the address dialog of R8 with the current address.
- While such a row is shown, the Students table puts row actions under the name: in Russian at
  every wide width, in English while the main container is 72rem or less;
  `.agents/design/design-code.md` says so.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-teacher-students`: R1 (the badge), R3 (the invite actions), R8 (the dialog also opens
  from a row).
- `web-client`: R40 (a data table may opt in to the actions line of D4 and D14; the default is
  unchanged).

Four requirements are MODIFIED, none ADDED.

## Impact

- Frontend only: `api/teacherStudents.ts`, `pages/StudentsPage.tsx`, `ui/DataTable.tsx` and its
  CSS module, `i18n/en.json` and `ru.json`, tests, `e2e/students.spec.ts`,
  `e2e/dataTable.spec.ts` and its fixture.
- `.agents/design/design-code.md` (the actions-under-the-name rule of the Students table).
- No backend, API, migration, dependency or token change.

## Out of scope

- Bulk invite (#585).
- Row action errors in the follow row (#931).
- D12: a deactivated student without a password, and the wording of
  `errors.TARGET_ACCOUNT_DEACTIVATED`.
