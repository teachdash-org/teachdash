# Proposal

## Why

The backend (#1067) accepts `payload.extraRights`, up to 10 right options that belong to no left item, and a right of up to 500 characters. The web client cannot add them, drops stored ones on any pair edit and still states a limit of 100 for a right. Issue #1072 gives the teacher the spare options and offers them to students.

## Clarifications

The run is unattended: every gate and question is delegated to the main agent.

Fixed by the issue (#1072):

- I1: No new interaction: the answer works as today.
- I2: Strings in `en` and `ru` through i18n.
- I3: Two ADDED requirements in `web-item-matching`: R7 (editor and view), R8 (Russian, phones, keyboard).
- I4: Spare options stand after the last pair (order note with #1279 `ui-matching-aligned`). Whichever merges later rebases.
- I5: How a long option is shown in the control at 360 px is decided in the spec.

Fixed by the archived backend change `item-matching-extra-rights`:

- B1: Error codes, paths and order for `payload.extraRights`.
- B2: The student view keeps `left` and `right`; `right` is one shuffled list that does not say which options are extra. The UI does not reveal it either.
- B3: The clause "until #1072 the check does not compare rights over 100" in `web-item-matching` R2 ends with this change, so R2 is MODIFIED.
- B4: The editor's message and hint for a right say 500, not 100.
- B5: A change in the editor keeps `extraRights`.

Each of D1-D14 was decided by the main agent on the engineer's delegation (27 Dec 2026). LOOK means "Engineer must look"; the others are routine.

- D1: The extras are a sibling group after "Add pair" and its counter: label, hint, rows with a remove button, quiet "Add extra item", "n of 10", messages; the empty state is hint, button and "0 of 10". No reorder (the pattern of "Extra labels" of the picture labels). Not taken: inside the "Pairs" group, before "Add pair". Undo: move the block.
- D2 (LOOK, user-facing wording): "Extra right items" / «Лишние правые элементы», matching "Right item"; keys and texts as in design.md "UI design", the two-limit hint included. Not taken: "Extra matches" / «Лишние соответствия»; the issue's "spare options". Undo: change the strings.
- D3 (LOOK): The right input stays a one-line field: a long text scrolls sideways in it, and the preview shows it whole. The issue's "long texts wrap and stay readable on a phone" holds for the student view and the previews, not inside the editor's input. Not taken: a textarea or a growing field (it changes R1-S2, R1-S3 and Enter-to-save and lets line breaks in). Undo: swap the field later.
- D4: An extra's input takes the full width with a visible label at every width. Not taken: aligned under the right column with a hidden label. Undo: CSS.
- D5 (decided by the design sources): Long matches are shown whole and wrapped, never clamped. Add focuses the new input; Remove focuses the input that took its place, else the previous one, else "Add extra item"; no confirm dialog; Add is disabled at 10. The remove button is named "Remove extra item: <text>", or the row name when blank. Inputs have the content `lang`, no `maxlength`, no key handlers. The student view gets no marker of an extra and no new hint.
- D6: `extraRights` is omitted when the list is empty; `[]` is sent only when the loaded item had `[]`, so opening an item or undoing an edit never leaves it dirty. Not taken: always send `[]`. Undo: one condition.
- D7: `project` drops blank and repeated extras and returns empty lists without a complete pair; it rotates the rights by one when every pair's right stands at its own left index (only the first n are compared). Not taken: compare the whole lists (with extras every pair could show in line). Undo: one function.
- D8: The check before Save mirrors the backend: extras after the pairs, against the same seen rights; blank is REQUIRED, a repeat INVALID_FORMAT at the extra; a value with its own error is not compared. Over 500 and over 10 are left to the backend's 400, shown at the field or under the list. Not taken: a length check in the client (R2 keeps the limits in the backend).
- D9 (LOOK, scope): ADDED R7 and R8; MODIFIED R1, R2 and R3, each copied whole from current `main`. R1: the emitted payload and the hint. R2: the limits 100 (left) and 500 (right), the clause "until #1072" goes. R3: only the Tab order in R3-S8. #1279 will modify R3 too; it has no open PR, so nothing runs in parallel now, and whoever merges later copies R3 again. Spare options stand after the last pair (I4).
- D10: R2's text may name the extras while their cases live in R7. Scenario IDs of the modified requirements keep their numbers; new ones continue after the last `S<n>` on `main`.
- D11 (LOOK, existing tests): `Editor.test.tsx` (hint of R1-S2, right limit of R2-S5), `Preview.test.tsx` (Tab stop of R3-S8) and `frontend/e2e/itemMatching.spec.ts` (right limit of R2-S6, Tab stop of R3-S8) follow the new number, text and stop. Every assertion is kept; dropping or weakening one is a stop. The code phase gets a fresh `reviewer` on the test diff.
- D12: Shots at 1280x800 and the live-check items as design.md lists them.
- D13: The "loaded `[]`" flag of D6 is refreshed from the last payload that the editor did not emit itself, so opening an item or undoing an edit is never dirty, a list reload included. Not taken: keep the flag from mount and resync only and record the limit. Undo: one condition.
- D14: The hint of the extras and the pairs hint above it both get `max-inline-size: var(--hint-width)`, an existing token that `design-code.md` gives to the hint above an item editor's rows. Not taken: cap only the new hint (two hints of one editor with different widths). Undo: one CSS line.
- D15 (code phase): Shots 1 and 6 of the shot list are two images each. The editor and its preview box do not fit one 1280x800 view, and the check before Save stops a blank or repeated extra before the backend can refuse a length. Not taken: a taller viewport or a faked state. Undo: none needed.

Research angles: one, the UI of the matching editor, views and tests (read in code, nothing run). Conclusion: only the editor (`Editor.tsx`, `limits.ts`, `messages.ts`, CSS, i18n) and `project` in `entry.tsx` change. The student `View` and its CSS already work with more matches than items, and long texts already wrap. No new dependency and no token change.

## What Changes

- The matching editor gets a block "Extra right items" after the pairs: add, remove, up to 10, and it keeps `extraRights` through every edit (R7).
- The check before Save and a backend 400 reach the extras; a right's limit reads 500 and a left's 100 (R2, R7).
- The student view, the "How students see it" box and the lesson preview page offer the extras among the matches, unmarked (R7).
- Russian, phones (360 and 320 px) and keyboard for the new controls and long matches (R8).

## Out of scope

- Backend, API and database: #1067 has done them.
- Matched pairs on one level (#1279) and import of extra items (#1233).
- A multi-line or growing right field, reordering extras, a length or count check in the client, any marker or new hint for students.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-matching`: R7 and R8 added; R1 (payload, hint), R2 (limits) and R3 (Tab order in R3-S8) modified.

## Impact

- `frontend/src/items/matching/`: `Editor.tsx`, `Editor.module.css`, `limits.ts`, `messages.ts`, `entry.tsx` (`project`) and their tests.
- `frontend/src/i18n/en.json` and `ru.json`.
- `frontend/e2e/itemMatching.spec.ts`: new cases, one number and one Tab stop.
- No API, migration or dependency change.
