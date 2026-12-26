# Proposal: ui-homework-teacher-only-text (issue #1092)

## Clarifications

The questions left open by the issue, and their answers. The run is unattended.

- D1: replacing the raw code asserted by `web-homework/R3-S3` and `HomeworkDialog.test.tsx` with the new text is the issue's own instruction. No assertion is dropped. A fresh `reviewer` checks the test diff in the code phase. (decided by the main agent on the engineer's delegation)
- D2: the text. `REASONS` gets `ITEM_TEACHER_ONLY: 'hidden'`, key `homeworkDialog.error.hidden`. en "The item is hidden from students. Show it, or the part it is in, to students first." ru «Элемент скрыт от учеников. Сначала откройте ученикам сам элемент или часть, в которой он находится.» (U+00A0 after «в»). The options and their trade-offs are in design.md "Decisions". (decided by the main agent on the engineer's delegation)
- D3 (engineer must look): the text names the part although the web client cannot show a hidden part until #1230. The issue's "only the race is left" does not hold, because items of a hidden part stay selectable (#1229, #1230); the text names the part for that reason. (decided by the main agent on the engineer's delegation)
- D4: screenshots are one crop: the dialog with the `POST` alert, `en`, 1280x800, no before shot. (decided by the main agent on the engineer's delegation)
- D5: the spec delta modifies `web-homework` R3 only (0 added requirements, no new scenario). The new text goes in R3-S3; R3-S10 gets one AND for the `ru` alert. No separate `PUT` run with this code. (decided by the main agent on the engineer's delegation)
- D6: R3-S3 gets a `POST` run with an unknown 409 code (`UNKNOWN_CODE`), so "This item cannot be added (UNKNOWN_CODE)." after the same lead stays asserted. It is an added assertion; the existing one changes only from the raw code to the new text. (decided by the main agent on the engineer's delegation)
- D7: scope is text only. The proposal and the PR state the hidden-part gap. No comment on #1230 and no new issue, since open issues cover it. (decided by the main agent on the engineer's delegation)
- D8 (code phase): the R3-S10 test expects a plain space after «в», because the unit-test build (`frontend/vite.config.ts`) reads U+00A0 after a one-letter Russian word as a space. `ru.json` keeps U+00A0, checked on the raw file by `web-client/R15-S5`. (decided by the main agent on the engineer's delegation)

Research: one `frontend-researcher` angle (the text and its key, its callers, the fallback, tests, shots, spec effects). Conclusion: one entry in `frontend/src/pages/homeworkRefusal.ts` and one string in `en` and `ru`; only `HomeworkDialog` can show it; the backend sends the same code for an item of a hidden part, so the text covers both.

## Why

A homework write answers 409 `ITEM_TEACHER_ONLY` when a ticked item is hidden from students, for example hidden in another tab after it was ticked. The dialog has no text for the code and shows "This item cannot be added (ITEM_TEACHER_ONLY).", which tells the teacher neither what happened nor what to do.

## What Changes

- The "Add to homework" dialog says, in `en` and `ru`, that the item is hidden from students and to show it, or the part it is in, to students first.
- A 409 code with no text of its own keeps the message "This item cannot be added ({{code}}).".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-homework`: R3 (scenarios R3-S3 and R3-S10).

## Impact

- `frontend/src/pages/homeworkRefusal.ts`, `frontend/src/i18n/en.json`, `frontend/src/i18n/ru.json`, `frontend/src/pages/HomeworkDialog.test.tsx`.
- No backend, API, database or dependency change.

## Out of Scope

- The hidden-part gap: the backend also answers this code for an item of a hidden part, but the web client neither marks such items as unselectable nor has a control to show a part until #1230 (open). A teacher can tick such an item, for example on a drafted page (#1229), and get this alert; until then the only way round is to move the item to a visible part.
- Reading the items again after this 409: the row stays ticked and enabled.
- A separate comment on #1230 or a new issue.
