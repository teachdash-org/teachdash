# Confirmation dialogs and the hovered table row

## Clarifications

Unattended run (issue #869). Sources: `.agents/reports/ui-dialog-and-row-hover-decisions/clarify.md` and `.agents/reports/ui-dialog-and-row-hover-decisions/frontend-researcher-1.md`.

### Decisions of the owner (2026-12-24, last comment of #869, final)

1. Q: Do the other confirmations get `aria-describedby`, and do the delete dialogs stay as they are? A: Confirmation dialogs get `aria-describedby` to their body text through an optional `Dialog` prop. The lesson, part and item delete dialogs stay without it, because their count line is a live region; web-content-structure R13-S7 does not change.
2. Q: Should the muted body text of destructive confirmations be `--color-text`? A: Yes, `--color-text`, not muted, in all of them at once.
3. Q: Which hover fill does a quiet control take inside a hovered `DataTable` row? A: `--color-surface` (white). `--color-neutral-background` stays the pressed fill.
4. Q (from the visual review of PR #951): the error makes a centred dialog grow and moves the footer buttons; anchor the top or reserve the space? A: The dialog's top is anchored and the error stands below the footer buttons, so the buttons do not move. No space is reserved.

Points 2 to 4 are also written into `.agents/design/design-code.md`. No token is added, changed or deleted.

### Instructions of the main agent

Prefer the shared component. #999 (`CloseAllLessonsDialog`) and #984 (edits `design-code.md`) are not touched; the design says what #999 needs after the merge. Prefer MODIFIED requirements and log the reach in "Decisions to check". Follow-up issues go to milestone `14 Teaching comfort`. Frontend only, no tests gate.

### Decisions of the orchestrator (decided by the main agent on the engineer's delegation, unattended run, 2026-12-24)

- D1. `Dialog` gets `body?: string | string[]` (rendered first, `--color-text`, the description target, switches on the anchored top), `describeBody?: boolean` (default true) and `error?: string` (danger banner after the children, under the footer). Reason: a new confirmation gets decisions 1, 2 and 4 by passing `body`. Rejected: a bare `describedBy` id (easy to forget), a new `ConfirmDialog` (larger refactor).
- D2. The anchor is CSS only: top at the existing `--login-top-offset` (12vh), `--space-group` in a window shorter than 30rem, `max-height` adjusted. The token's value and name do not change; its Use cell gains the confirmation dialog. A confirmation opens about 170 px higher at 1280x800. Rejected: a JS pin at the centred place (layout code, resize handling). All confirmations are anchored, also those without a request error, so they look the same.
- D3. Form dialogs (Add student, Assign student, Copy lesson, create and rename, Add teacher) are not confirmations: unchanged, centred, errors above the footer. Anchoring them as they are would double their button shift. The #869 comment names Add student and Assign student, so follow-up issue #1004 is filed. No scenario pins the forms' present place, because #1004 may change it.
- D4. Where the dialog with the error does not fit below its anchored top, the dialog scrolls and the error is scrolled into view; only there may the buttons move with the scroll. Being seen wins over not moving.
- D5. The count line of the delete dialogs takes `--color-text` with the body (web-content-structure R13, S1 and S6 say "muted", so they are MODIFIED; S7 is unchanged).
- D6. Course delete is described by its body paragraph only; its count live region stays outside the description.
- D7. Row hover applies to data rows only, not the follow row; `muted` row words and "Deactivate" (danger fill) are unchanged; the pressed fill is unchanged.
- D8. First focus, focus after a failure, `role="alert"` and all copy are unchanged.
- D9. #999 `CloseAllLessonsDialog`: whoever merges second adapts it (pass `body` and `error`, drop its `Text` and `StatusMessage`); nothing fails without it. Not touched here.
- D10 (2026-12-24). web-content-structure R14-S2 and web-student-content R8-S5 and R9-S4 become MODIFIED: only the order words change (body text, line, buttons, banner; the alert below its buttons), no assertion is dropped and all else in each scenario stays word for word. Reason: on main they put the alert above the buttons, against owner decision 4 ("the error stands below the footer buttons"), which web-client R50-S4 already states for these dialogs.

### Research

The orchestrator ran one angle (`frontend-researcher-1`): the dialog inventory, positioning and description mechanics, the row hover, the specs and tests in reach and the `design-code.md` wording. Conclusion: all four decisions fit in `Dialog` (three props), one `Text` tone and one rule in `Button.module.css`; no new token and no new i18n key.

## Why

Confirmation dialogs read their warning in muted text that a screen reader does not tie to the dialog, a failed request moves their buttons under the pointer, and a quiet button in a hovered table row shows no hover of its own (#869).

## What Changes

- A confirmation dialog's body text is its accessible description, except the lesson, part and item delete dialogs.
- Body text and count line of confirmation dialogs are in the normal text colour.
- A confirmation's top is anchored; its request error is a banner below the footer buttons, scrolled into view where the dialog scrolls. The buttons do not move where the dialog with the error fits below its anchored top.
- A quiet control in a hovered data table row takes the surface fill on its own hover.
- `design-code.md` records the colour, the position, the error place and the row hover.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: ADDED R50 "Confirmation dialogs"; MODIFIED R38 "Data table wide layout" (new S7).
- `web-content-structure`: MODIFIED R13 "The delete dialogs show the affected students" (the line is no longer muted; S1 and S6) and R14 "Timing of the count read" (S2: the banner comes after the buttons).
- `web-student-content`: MODIFIED R8 "A student starts one item again, and an item in sent homework is read-only" (S5) and R9 "A student starts the lesson again, in Russian, on phones and by keyboard" (S4): the alert is below the buttons.

## Out of scope

- Form dialogs (D3).
- `CloseAllLessonsDialog` of #999 (D9) and the `design-code.md` regions of #984.
- Copy, focus rules, the announcement of errors, the `muted` and danger row buttons, hover in lists other than the data table.
- A new token, a change of a token value, a new component.

## Impact

Frontend only: `ui/Dialog`, `ui/Text`, `ui/DataTable`, `ui/Button.module.css`, the confirmation callers, `.agents/design/design-code.md`, Vitest and Playwright tests. No API, backend, migration or dependency.

## Decisions to check

- No screen reader was run: agents check only the accessible name and description in the browser's accessibility tree. The pass with a real screen reader (VoiceOver: course delete reads title and body once, then the count; lesson delete reads no description) is the engineer's.
- A visible change beyond the error: every confirmation now opens higher (about 170 px at 1280x800, 50 to 80 px at 360x640), also the ones with no request (D2).
- Form dialogs keep the button shift that the #869 comment named for Add student and Assign student; follow-up issue #1004 (D3).
- Reach: one ADDED requirement (web-client R50) covers the confirmations instead of MODIFIED on each feature requirement. The exceptions are the three scenarios that stated the alert's place above the buttons (D10).
- Existing tests changed, because the alert moved below the footer: `pages/CoursePage.test.tsx`, `pages/PartDialogs.test.tsx` and `pages/ItemDialogs.test.tsx` (web-content-structure R14-S2) and `pages/StudentLessonPage.test.tsx` (web-student-content R9-S4), and `e2e/studentLesson.spec.ts` (web-student-content R9-S6: the gap was measured from the alert down to "Cancel", now from the danger button down to the alert; the scenario names no order). Only the asserted order changes; the number of assertions is the same or higher (D10).
- R13 and R38 had to be at most 500 characters to be MODIFIED: their detail stays in their scenarios, with no behaviour change and every scenario ID kept.
- If #999 merges without the adaptation, "Close all lessons" stays muted, undescribed and centred, and no test fails (D9).
