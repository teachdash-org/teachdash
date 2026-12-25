# Design: ui-email-correct

## Context

See proposal.md "Why" and "Clarifications" (decisions 1-16). Both pages already show the shared `frontend/src/ui/MailedLinkNotice.tsx` (`web-admin-teachers` R8, `web-teacher-students` R6) with an `actions` slot between "Send again" and "Close". The backend endpoints exist (`accounts` R22, R23). The scenarios are in the two delta specs: ADDED `web-admin-teachers` R12 and `web-teacher-students` R8, MODIFIED `web-admin-teachers` R8 and `web-teacher-students` R6.

## Goals / Non-Goals

Goals: let the person fix a wrong address from the notice, in one dialog shared by both pages, with every backend answer handled and focus decided case by case.

Non-goals: proposal.md "Out of scope". No backend change (§3: the backend checks access and the lock; the UI only hides what the person cannot do), no auth change (§8: the dialog sends the id the notice already holds, an admin for a teacher, a teacher for her own student), no new dependency (§7), no new token, no new CSS. Copy in en and ru (§9). The dialog sends no new data to a third party and adds nothing to the logs or metrics (§5, §10).

## Decisions

The decisions are numbered as in proposal.md "Clarifications"; this part gives the reasons and the code.

1. **Button** (decision 2). Secondary like "Send again" and "Close": three equal low-key actions, no primary in the notice. It goes in the `actions` slot, so `MailedLinkNotice` gets no new prop. The owner passes `actions` only when the notice has an account id (admin R8-S8: no id, "Close" only) and sets `disabled` with the same expression as `sendDisabled`: students `busyId !== undefined` (the guard is page-wide), admin `shownLink.id in busyActions` (a resend or a row button of that account). Disabling it while a resend runs also closes a race: a late link answer from the resend would call `place()` while the dialog is open and drop the opener.
2. **One-line change in `MailedLinkNotice`** (decision 3): `{failure?.final ? null : actions}`. A final failure (admin 409 `TARGET_ACCOUNT_DEACTIVATED`, students 404 and 409) already removes Send again; the account cannot take a new address either, so the button goes too. The two existing admin tests that expect `[Close]` stay green; the unit test of the notice gains one case.
3. **Component** (decision 4): `frontend/src/ui/CorrectEmailDialog.tsx` on `ui/Dialog`, modelled on `TitleDialog` in `pages/LessonDialogs.tsx` (prefilled one-field dialog). Props: `currentEmail: string`, `opener: HTMLElement | null` (for `returnFocusTo`), `fallbackFocus: () => HTMLElement | null`, `send(email: string): Promise<void>` (the owner runs the request under the page guard, places the new box and throws an `ApiError` or an `Error` on failure), `onCancel(): void`, `onNotFound(): void`. It knows nothing of the notice, so #583 can open it from a row. It keeps the typed value in state, trims for the compare and the request, uses `useFieldErrors` (`rememberFocus`, `endRequest`) and `useRefocusAfterError` as `TitleDialog` does, and holds `readOnly={submitting}` on the field.
4. **Field and line** (decisions 5, 6): `TextInput type="email"`, `required`, `spellCheck={false}`, `autoCapitalize="off"`, `autoCorrect="off"`, no `autoComplete` (it holds another person's address, as the Add dialogs), `Form` without browser validation so the backend codes show. The caret is placed at the end on open. The current address is a `Text tone="body" wrap` paragraph with `overflow-wrap: anywhere`, not the field hint.
5. **Save** (decision 7): `disabled` natively while `submitting` or `value.trim() === ''` or `value.trim() === currentEmail` (case-sensitive), busy label `emailCorrect.saving`, `aria-busy`, width reserved. Enter in the field does nothing while Save is disabled (`Form` submits through the disabled default button only when enabled; the handler also returns early).
6. **Errors** (decision 8). A 409 `EMAIL_TAKEN`, a 400 with a field entry for `email` (`REQUIRED`, `TOO_LONG`, `INVALID_FORMAT`, `INVALID_TYPE`) and a 422 `EMAIL_NOT_DELIVERABLE` become a field error at `email` through `useFieldErrors` (the 422 has no field entry in the backend answer, so the dialog maps it by code to the field). Everything else becomes a `StatusMessage tone="danger"` banner inside the form above the footer: `emailCorrect.errors.locked` for `EMAIL_LOCKED`, `emailCorrect.errors.deactivated` for `TARGET_ACCOUNT_DEACTIVATED`, `errors.RATE_LIMITED` for 429 (no retry button), and `errorMessage` for the rest (a network failure and a malformed 200 give `errors.generic`). The dialog stays open with the typed value and Save stays enabled after every error (option A of decision 8, also for `EMAIL_LOCKED` and `TARGET_ACCOUNT_DEACTIVATED`).
7. **Focus** (decisions 9, 10, 11). Open: the field. A field error: the field, once. Any other failure: the control that had focus when the request started (the field if Enter sent it, else Save) unless the person moved it. Cancel and Escape: `returnFocusTo` the opener, else `fallbackFocus` ("Add teacher" or "Add student"). A second Escape from Chrome is absorbed by the existing `Dialog` guard (`dialog.open || !dialog.isConnected`, safe under StrictMode); Escape and Cancel are inert while the request runs. Success: the owner decides the focus target at the answer and spends it once; a notice answer sets a one-shot focus flag on the new box so its "Wrong address?" takes focus when it first mounts, a link answer uses the existing one-shot link focus (`focusLink`, `spendLinkFocus` on admin, the students equivalent). Both happen in the same async handler so the dialog's cleanup (it runs before the new notice's mount effect in the commit) does not win. 404: the dialog closes and the owner's not-found path runs with its own focus rule.
8. **Success** (decisions 11, 13). The owner calls its `place()` with a new `box` number and the old `issuer`, so Close returns to the same row button or Add; the box is the notice for `mailedTo` or the link box for `setPasswordLink` (a usable link wins; neither throws, so the dialog shows the generic banner). It updates the row email locally, then runs the usual reload; on admin it also sets the pin's `teacher.email` to the new address at the answer, because `repeatLookup` searches `q` by the pin's email and would otherwise end the pin and lose "Just added" (R12-S6). The new admin box has `hasPassword: false`. The announcement region is cleared and set again by the existing `place()`.
9. **404** (decision 12). Students: the existing `onRemoved(student, true)` path (row leaves the list locally, notice closed, `students.remove.alreadyRemoved`, reload, focus as R5-S5). Admin: `dropLink`, the page alert `errors.NOT_FOUND`, reload, focus "Add teacher". `onNotFound` closes the dialog and calls the page's path.
10. **API layer.** `correctTeacherEmail(id, email)` in `frontend/src/api/adminTeachers.ts` and `correctStudentEmail(id, email)` in `frontend/src/api/teacherStudents.ts`: `POST` with `{email}` through the existing client (CSRF, session handlers), read `setPasswordLink` or `mailedTo` as non-empty strings with the pages' existing helper (a usable link wins, neither throws a plain `Error`). The two `readLink` helpers already take the key as an argument.
11. **Page guard.** Students: `busyRef` plus a new `busyAction: 'correct'` (no busy label on a row button; the button's `disabled` is the same `busyId !== undefined` as Send again). Admin: `runRowAction` with a new `RowAction` value, errors caught inside the callback and returned as `resend` does, so they reach the dialog and not `actionError`.
12. **Existing tests that change** (proposal decision 15): `frontend/src/pages/StudentsPage.test.tsx` `tabsAfter(add, 4)` (about line 2525) and `tabsAfter(button, 3)` (about line 2612) gain "Wrong address?" before "Close"; `frontend/e2e/students.spec.ts` Tab list (about line 853); `frontend/src/i18n/busyLabels.test.ts` `BUSY_KEYS` gets `emailCorrect.saving` (the R29-S5 title drops the count). Unchanged: `AdminTeachersPage.test.tsx` (about lines 6303, 6661) and `e2e/adminTeachers.spec.ts` (about line 1286, `toHaveCount(1)`) because of decision 2. `e2e/adminTeachers.spec.ts` `fits()` (about lines 1393-1418) and the 360 px R8-S11 cases measure the notice and gain the third button without a change. New tests: `MailedLinkNotice.test.tsx` (hidden after final), the dialog's unit tests, both pages' scenarios, the e2e `page.route` mocks. `parity.test.ts` and `copyRules.test.ts` run on the new keys.

## Risks / Trade-offs

- `EMAIL_LOCKED` is reachable: the students list carries no password flag until #583, and admin shows the button on a reset-link notice of a teacher with a password; the button is then a guaranteed refusal with a clear message (decision 3 option (c) was not taken). Cost: one wasted press.
- Save disabled while unchanged departs from `checklist.md#Forms`; the issue decides it (C0). The "Current address" line explains it.
- A malformed 200 after the account changed: the generic text is true only after the reload shows the new address; a retry sends the same address again (the backend allows it, mails again, may meet 429).
- The old notice stays behind the dialog until success; a 403 does not reload the list.
- 360 px: three buttons wrap to two lines in en and ru (allowed by `design-code.md#Copy and languages`); measured by the phone Playwright cases R8-S19, R6-S27.
- `NoticeSlot` is still duplicated (`ui/NoticeSlot.tsx` and the admin copy); this change touches neither.

## UI design

### Screens touched

`/admin` (admin): the notice in the follow row or above the list gains a button; the new dialog; the page alert for a 404. `/teacher/students` (teacher): the same notice, the same dialog, the removal alert for a 404. No other screen. The row entry point is #583.

### Layout (desktop and 360 px)

Notice (1280): as today (a `Panel` box in the follow row, at most `--content-width`): the sentence, then one `ButtonRow flush` of three secondary buttons (Send again, Wrong address?, Close) `--space-button-gap` apart, then the empty status line. Dialog: native `<dialog>` at `--dialog-width`: head (title, close icon); body with the current-address line, the labelled field and, on error, the banner above the foot; foot with Cancel and Save right-aligned. 360 px: the notice's third button wraps under; the dialog is `100% - 2 * --space-group` wide, Cancel above Save stacked at full width, a long address wraps in its line and scrolls inside the field. Nothing is truncated; ru is 20 to 40 percent longer and wraps.

```
+-- Change email address ---------------- (x) --+
| Current address: anna@exmple.com              |
| New email address                             |
| [ anna@exmple.com|                          ] |
| [ danger banner (only on a banner error)      ] |
|                       [ Cancel ] [ Save ]     |
+-----------------------------------------------+
```

### States per screen

Status and answer table (dialog; focus per "Accessibility"):

| Answer | Shows | Key |
|---|---|---|
| 200 `{mailedTo}` | dialog closes; new notice for the new address; announcement; row email updated | `mailedLink.text`, `mailedLink.announce` |
| 200 `{setPasswordLink}` | dialog closes; link box; link field focus | `issuedLink.*` |
| 200 malformed | banner; reload | `errors.generic` |
| 400 field code at `email` | field error | `fieldErrors.*` |
| 400 no field | banner | `errors.MALFORMED_REQUEST`, `errors.VALIDATION_FAILED` |
| 401 | client handler goes to login | |
| 403 | banner, no reload | `errors.FORBIDDEN`, `errors.CSRF_INVALID` |
| 404 | dialog and notice close, reload, page message | students `students.remove.alreadyRemoved`; admin `errors.NOT_FOUND` |
| 409 `EMAIL_TAKEN` | field error | `errors.EMAIL_TAKEN` |
| 409 `EMAIL_LOCKED` | banner, Save stays enabled | `emailCorrect.errors.locked` |
| 409 `TARGET_ACCOUNT_DEACTIVATED` | banner, Save stays enabled | `emailCorrect.errors.deactivated` |
| 422 `EMAIL_NOT_DELIVERABLE` | field error | `errors.EMAIL_NOT_DELIVERABLE` |
| 429 | banner, no retry | `errors.RATE_LIMITED` |
| 5xx, network | banner; reload | `errors.INTERNAL_ERROR`, `errors.generic` |

- Notice idle: three buttons; hidden "Wrong address?" without an account id and after a final failure.
- Notice, a request for the account runs: "Wrong address?" natively disabled (`--opacity-disabled`, not-allowed); Send again shows "Sending…" when it is the request.
- Dialog idle: field prefilled, Save disabled. Edited: Save enabled. Saving: Save "Saving…" native-disabled, `aria-busy`, field read-only, Cancel disabled, Escape inert, layout still.
- Dialog field error: danger border, alert icon and message under the field, `aria-invalid`, `aria-describedby`, value kept. Banner error: `StatusMessage` danger above the foot, Save stays enabled.
- After success: dialog gone, new notice or link box, row email updated. After 404: dialog and notice gone, message above the list.

### Copy

| key | en | ru |
|---|---|---|
| `emailCorrect.open` | Wrong address? | Неверный адрес? |
| `emailCorrect.title` | Change email address | Изменение адреса электронной почты |
| `emailCorrect.current` (`{{email}}`) | Current address: {{email}} | Текущий адрес: {{email}} |
| `emailCorrect.field` | New email address | Новый адрес электронной почты |
| `emailCorrect.save` / `.saving` | Save / Saving… | Сохранить / Сохранение… |
| `emailCorrect.cancel` | Cancel | Отмена |
| `emailCorrect.errors.locked` | This account already has a password; the address cannot be changed here. | У этой учётной записи уже есть пароль; адрес здесь изменить нельзя. |
| `emailCorrect.errors.deactivated` | This account is deactivated, so its address cannot be changed. | Эта учётная запись деактивирована, поэтому изменить её адрес нельзя. |

In `ru`, «У этой» has a non-breaking space (U+00A0) after «У». Reused: `errors.EMAIL_TAKEN`, `errors.EMAIL_NOT_DELIVERABLE`, `errors.RATE_LIMITED`, `errors.FORBIDDEN`, `errors.CSRF_INVALID`, `errors.generic`, `errors.INTERNAL_ERROR`, `errors.NOT_FOUND`, `fieldErrors.*`, `students.remove.alreadyRemoved`, `mailedLink.*`. Neutral tone, no apologies. The ru "Неверный адрес?" is a question, a departure from the infinitive rule for ru action buttons (proposal decision 14).

### Accessibility

Tab order in the notice: Send again, Wrong address?, Close. The dialog is a native `<dialog>` named by its title; first focus is the field (not the head close button). Field errors: `aria-invalid="true"` and `aria-describedby`, no `role="alert"` as well; banners are `role="alert"`. The notice appearing is announced once by the page-level status region (R8-S10, R6-S20). Focus case by case, never bundled: open, the field with the caret at the end; Cancel and Escape, "Wrong address?" or the fallback; a second Escape, no change; Save pressed, the field stays focused (read-only) or Save keeps it; success with a notice answer, the new notice's "Wrong address?" once; success with a link answer, the link field once; a field error, the field once; a banner error, the control that had focus else Save, unless the person moved it; 404, the page's named target (students R5-S5 rule, admin "Add teacher"); the opener gone on Cancel, the fallback. No key handlers on buttons. Icons carry no information and are `aria-hidden`.

### Components and tokens

Reused: `Dialog`, `DialogActions`, `Form`, `TextInput`, `Text`, `Button`, `StatusMessage`, `MailedLinkNotice`, `IssuedLink`, `Panel`, `ButtonRow`, `LiveStatus`, `useFieldErrors`, `useRefocusAfterError`. New: `src/ui/CorrectEmailDialog.tsx`. Tokens in use: `--dialog-width`, `--space-block`, `--space-group`, `--space-button-gap`, `--space-adjacent`, `--text-base`, `--text-large`, `--color-danger-text`, `--opacity-disabled`, `--control-height`. New tokens: none. New CSS: none. New dependency: none.

### Visual plan

Hierarchy on every state: the sentence or the dialog title is primary; the one primary button is Save (the notice has none); everything else is secondary or muted text.

1. Notice, idle, 1280: sentence, one `ButtonRow flush` of three secondary buttons `--space-button-gap` apart, empty status line; same Panel box, no extra card; density as today plus one button width (about 8.5rem).
2. Notice, "Wrong address?" disabled while a request for the account runs: natively disabled, nothing moves. Hidden states (no id, after a final failure): the row is as today.
3. Dialog, idle: head with title (`--text-large`, 600) and close icon; current-address line (`--text-base`, body colour, wraps, `--space-block` below); labelled prefilled field (label 600, `--control-height`, control border); foot with Cancel (secondary) and Save (primary, disabled while unchanged), right-aligned. Focus ring on the field.
4. Dialog, edited and saving: Save enabled (accent); pressed, Save native-disabled "Saving…" at the longer label's width, `aria-busy`, field read-only, Cancel disabled; layout does not move.
5. Dialog, field error: strong danger border, alert icon and message in `--text-small` danger text under the field, focus on the field, value kept.
6. Dialog, banner error (429, 403, 5xx, network, locked, deactivated): `StatusMessage` danger inside the form above the foot, `--space-block` from the field; Save stays enabled and focus is on the control that had it (decision 8 of the proposal; the researcher's variant with Save disabled and focus on Cancel is not taken).
7. After success (notice): dialog gone, new notice for the new address, row email updated, focus ring on its "Wrong address?", the page region announces it; link answer: the link box, focus on the link field.
8. After 404: dialog and notice gone, a danger message above the list, list reloaded.
9. 360 px: the notice's third button wraps under; the dialog is `100% - 2 * --space-group` wide, Cancel above Save stacked at full width, long addresses wrap in the line and scroll inside the field.

### Live-check items

- `/admin` (admin) and `/teacher/students` (teacher), en and ru, 360 px: the notice with three buttons idle, Send again busy and the 429 error with Try again; wrapping, no touching (not shot: phone width).
- Same routes, en and ru, 360 px: the dialog idle, with a 200-character address in the line and in the field, `EMAIL_TAKEN`, the 429 banner and the locked banner (stacked buttons, text wraps; not shot: phone and ru).
- Keyboard pass, en: Tab order in the notice; open, Cancel and Escape return focus to the button; Escape twice in Chrome while idle and during a request; Enter in the field with Save disabled (nothing) and enabled; success focus on the new notice's button; focus after each answer of the status table, and after 404 (needs a second session that removes the student).
- Screen reader (VoiceOver Safari, NVDA Firefox): the dialog name and the field read on open, the field error and the banner alert once each, one notice announcement after success.
- Safari and Firefox on macOS: focus after Save was native-disabled and the request ended; focus on "Wrong address?" after it became disabled during Send again.
- Real smtp mode with the address throttle (5 per hour per address) and, on `/teacher/students`, the teacher budget: the 429 text; `response` mode: the link box and focus on the field.
- `/admin`, a just-created teacher: after a correction the row stays pinned with "Just added"; with a search on the old address the notice moves above the list.
- 200% zoom and 1920 px: dialog and notice stay at their caps.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Buttons never touch fields, cards or each other." "All colours, fonts, sizes, spacing, radii and shadows are tokens ... pages in `frontend/src/pages/` import no CSS and set no `className`: they use `src/ui/` components." C3 reuse a token first; C7 "Never add key handlers to a `<button>`"; C8 autocomplete tokens, never turned off to avoid password managers; C10 "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." (`project-rules.md#Base rules`, `#Resolved conflicts`)
- Dialog: "Native `<dialog>` ... foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow. The safe choice comes first ... First focus skips the head close button and goes to the first field ... Padding is `--space-block`. ... Form dialogs stay centred, their errors above the footer." (`design-code.md#Components/Dialog`)
- Fields: "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart. Input ... height `--control-height`, `--border-width` `--color-control-border`." (`design-code.md#Components/Fields`)
- Buttons: "Primary: accent fill ... one primary per group. Secondary: surface fill, control border. ... Form buttons, primary buttons, dialog footer buttons ... keep their text." (`design-code.md#Buttons, icons and tooltips`)
- States: "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute". "Loading: the button is disabled, its label becomes the progressive form ('Saving…'), `aria-busy="true"`, and its width does not change." "Error: an input gets a `--border-width-strong` `--color-danger-text` border ... an alert icon ... and the message below it ... `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner." (`design-code.md#States`)
- Banner: "Error banners are `role="alert"`; success and neutral banners are `role="status"`." (`design-code.md#Components/Banner`)
- Focus after actions: "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element ... After a form request ends, in every form, focus returns to the control that had it when the request started (the field that submitted by Enter, or the submit button) ... a field error keeps the focus on that field (web-client R17), and where a spec names another target for a failure, that target wins ... nothing is restored when the person moved focus to another control ... When the pressed control disappears, focus moves to a named target, never to `<body>`." "Inside a dialog, Escape ... With the tooltip hidden, Escape closes an idle dialog and returns focus to its opener. A pending request keeps the dialog open." (`design-code.md#Accessibility`)
- Focus on error: web-client R17-S3 "the focus is on the topmost field of the dialog with an error"; the field reads its description, no `role="alert"` as well (`accessibility-wcag22.md#Common ARIA patterns/Error states`, `accessibility-patterns.md#Error handling`).
- Forms: "Use correct `type` ... Disable spellcheck on emails ... Errors inline next to fields." `checklist.md#Forms` also says "Submit button stays enabled until request starts"; the issue (spec) overrides that for Save (C0). WCAG 3.3.7 Redundant entry: prefill what was already given (`accessibility-wcag22.md`).
- Copy: "UI copy is neutral, sentence case, second person, no apologies." ru: formal «вы», action buttons infinitives, busy labels nouns («Сохранение…»), no «пожалуйста», always ё, "a non-breaking space (U+00A0) between a number and its unit", one-letter word followed by U+00A0, "Labels are not shortened to fit: a long Russian label wraps (a button pair may sit on two lines at 360 px)". Glossary: учётная запись, электронная почта. (`design-code.md#Copy and languages`)
- Layout: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating." The dialog keeps a `--space-group` margin each side at 360 (`design-code.md#Layout and screens`; `refactoring-ui-patterns.md#Dialogs`). Long text wraps: `overflow-wrap: anywhere`, flex children `min-width: 0` (`checklist.md#Content Handling`).
- Hierarchy and density: "One clearly primary element per screen ... secondary and tertiary quieter through size, weight or colour"; "Do empty, loading and error states keep the layout steady, with no jumps?" (`visual-criteria.md#1 Hierarchy`, `#6 Density`); "never nest cards inside cards" (`visual-passes.md#Distill`); "up to 4 visible options at any decision point" and heuristics 5 (error prevention, work kept), 9 (plain message, a fix, input kept) (`critique-rubric.md`).
- "The accent is for actions and place, never for status." Status carries icon and word (`design-code.md#Colour`, `#Direction`).
- Only desktop is shot (1280x800 and state crops); a source rule to verify every viewport or locale is met by the phone Playwright projects and the live check (`index.md#Visual sources`).

### Shot list

Desktop 1280x800, `en`, mail answers by `page.route`, into `frontend/screenshots/ui-email-correct/`. Phone width and `ru` are covered by the phone Playwright assertions and the live check.

Full screens (4):
1. `/admin` with the notice in the follow row: three buttons (the modified notice, the main change on the admin page).
2. `/teacher/students` with the notice in the follow row: three buttons (the same on the students page).
3. `/admin` with the dialog open, idle (prefilled, Save disabled): the new UI.
4. `/teacher/students` after a successful correction: the new notice for the new address under the row, the row's email updated, focus ring on "Wrong address?".

Element crops (each a state of a changed component):
5. Before: the notice on `/admin` and on `/teacher/students` from `main` (two crops; the look changes by one button).
6. Notice with "Wrong address?" disabled while Send again runs.
7. Dialog edited, Save enabled, focus ring in the field.
8. Dialog saving ("Saving…", field read-only).
9. Dialog with the `EMAIL_TAKEN` field error.
10. Dialog with the 429 banner above the footer.
11. Dialog with the locked banner, Save enabled, focus on the control that had it (decision 8 of the proposal).
12. Focus ring on "Wrong address?" in the notice.

Reason for the count: two pages, one new dialog with five visually different states; the 422, 400, 403 and 5xx variants reuse the field-error and banner crops and are asserted in unit tests.
