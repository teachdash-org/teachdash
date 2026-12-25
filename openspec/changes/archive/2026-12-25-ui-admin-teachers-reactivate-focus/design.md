# Design

## Context

Frontend only. `TeacherRow` disables every row button while the row's request runs (`AdminTeachersPage.tsx`, `Button` `disabled={disabled || busy}`). A browser drops focus from a button that becomes disabled and does not return it when it is enabled again (checked in Chromium and WebKit; jsdom keeps focus, so unit tests model the loss with `loseFocus()` or `blur()`). The existing restores: the deactivate `refocusId` effect (set only on deactivate success), `refusedIssuer` (link buttons), and the `Dialog`'s `returnFocusTo` and `fallbackFocus`. Reactivate has none, and the deactivate `Dialog` passes no `fallbackFocus`.

## Goals / Non-Goals

Goals: the proposal's "What changes". Non-goals: the proposal's "Out of scope".

## Decisions

The orchestrator's decisions D1 to D10 and the engineer's E1, E2 are in the proposal's Clarifications. How each is undone:

- D1: one effect (below) names the link button; undo by deleting it, or by focusing Add teacher in the same place (one line).
- D2: no code; the alternative `focusLink` for `reactivate` is one condition in `runRowAction`.
- D3, D10: no code; #931 owns it.
- D4: one prop, `fallbackFocus={addTeacher}` on the deactivate `Dialog`; undo by removing it.
- D5, D6: the not-in-view branch of the effect and the clearing of the intent; undo by removing the branch.
- D8: spec only.
- D9: one assertion in one test.

## Implementation notes

- The refocus mechanism is `refocusId` with `setRefocusId` and its effect in `AdminTeachersPage.tsx` (lines near 181-189, 1024, 1170). Today it handles only `!teacher.active` (the Reactivate after a deactivation). Extend the intent so it also names the link button of a reactivated row, set when a Reactivate request succeeds (after the answer, before the reload lands), and use `focusUnmoved` (`ui/focusUnmoved.ts`: body, null, `<main>` or the button itself) for "lost", not `=== document.body`, so Safari's `<main>` is covered. The unshowable answer (R4-S15) reaches the catch branch of `runRowAction` with `succeeded` false: the intent is set there too, for `pressed === 'reactivate'` with `LinkNotShownError`. Keep the deactivate path working.
- When the reload has landed and the row is not in the view, focus goes to `addTeacher` if it is lost, and the intent is cleared. The same clearing applies to the deactivate intent set at 1170 when her row is not in the view, so a later reload cannot pull focus.
- A late reload must not steal focus the admin gave to another control (existing test at 1869 stays green).
- Held Deactivate: `fallbackFocus={addTeacher}` on the deactivate `Dialog` (the same ref the Add teacher dialog passes). `Dialog` uses it when `returnFocusTo` is gone or did not take focus. Risk: if the dialog closes while the opener is still `busy`-disabled, focus would go to Add teacher instead of Deactivate (R4-S8, web-client R32-S6). Both state updates come after the same await, so it is inferred safe; the tests listed below check it. Code phase (decided by the orchestrator in an unattended run on the engineer's delegation, option easiest to undo; Routine): the inference was wrong, a bare `addTeacher` fallback broke "Focus moves to Reactivate after a successful deactivation", R2-S17 and the R3-S15 link runs (the reload lands before the dialog closes), so the `Dialog` gets `fallbackFocus={deactivateFallback}`, a ref an effect sets to Add teacher only while her row is not in the view; undo by removing the prop and the effect.
- The stale comment on `ShownLink.issuer` ("A successful reactivation replaces its issuing control") may be corrected in passing; `onReactivate` passes no `issuer`, and the target of Close stays Add teacher.
- No new i18n keys: the link buttons are `adminTeachers.actions.resetLink` and `.inviteLink`.

## Tests

- Vitest: one test per scenario R4-S12 to R4-S18, titled with `[web-admin-teachers/R4-S<n>]`; the runs of a scenario are separate tests or `test.each`. jsdom needs `loseFocus()` or `blur()` to model the lost focus.
- Existing test that changes (E2, D9): in `frontend/src/pages/AdminTeachersPage.test.tsx`, `'[web-admin-teachers/R3-S15] A held deactivation from a view left behind (link shown above the list: %s)'` (`test.each([true, false])`). Its `expect(document.activeElement).toBe(document.body)` becomes "Add teacher" in both runs; the title's "focus goes where it goes without one" is reworded to say so. The code phase has a fresh `reviewer` check that test diff against R4-S17 and R3-S15.
- Existing tests that must stay green: R4-S8 (opener, line near 1297), "Focus moves to Reactivate after a successful deactivation" and "Focus is not stolen by a late reload after a deactivation" (near 1839, 1869), R2-S22, the R3-S15 first and second runs, R5-S8, R4-S11 and R8-S3 (Close goes to Add teacher).
- Playwright: targeted run of `e2e/adminDialogs.spec.ts` R32-S2, R32-S4, R32-S6 (the held-refresh model) and `e2e/adminTeachers.spec.ts` R4-S11; add an e2e for the 204 reactivation in a real browser (focus on "Password reset link" after the swap) and one for the held deactivation then Back (focus on "Add teacher"), since jsdom cannot show the loss.

## Risks / Trade-offs

- Pressing Enter on the focused link button requests a new link at once and voids the old one (no confirmation). Web-client R32-S4 has the same property for Reactivate.
- `fallbackFocus` could fire when it must not (see Implementation notes); the listed tests guard it.
- A failed Reactivate still leaves focus on `<body>` (D3, #931).

## UI design

### Screens touched

`/admin` (the teachers list): the row actions, the link box and notice rows, the alert above the list, and the Add teacher button. No layout, copy, token, radius or shadow change; the global focus ring, `Button` and `Dialog.fallbackFocus` are reused.

### Visual plan

Focus-only change: no new look. Hierarchy unchanged (row actions tertiary, quiet buttons; Add teacher the one primary). Tokens: the global focus ring (`--border-width-strong`, `--color-focus-ring`, `--focus-offset`).

- a. Row after 204: "Password reset link" (quiet, icon `link`, `--text-small`) shows the focus ring (keyboard-initiated); status "Active"; no box.
- b. Row after 200 with a link: ring on "New invite link"; the link box row below shows no ring and no focus.
- c. Same with the R8 notice below the row; the status region announces it.
- d. Alert above the list (danger, `role="alert"`) naming "New invite link"; ring on that row button.
- f. Held deactivation after Back: ring on "Add teacher" (primary, icon `plus`) in the page header; the link box above the list is gone in the box run.
- g. Row not in the view, focus was lost: same as f.
- 360 px: row actions sit under the name (`design-code.md#Buttons, icons and tooltips/Button roles`, "Admin row actions"); the ring must not be clipped by the row's edge; Russian «Ссылка для сброса пароля» (24 characters) may wrap to two lines under the name.
- Failed Reactivate (researcher case e): not in this change (D3).

### Shot list

Desktop 1280x800, taken with a keyboard press (Enter on Reactivate) so `:focus-visible` shows the ring (a mouse click shows none). No "before" shots: only the focus ring changes.

1. Full screen `/admin`, teacher with a password reactivated (204): ring on "Password reset link", status "Active".
2. Full screen `/admin`, 200 with a link: ring on "New invite link", link box row below, no ring in the box.
3. Full screen `/admin`, held deactivation then Back: ring on "Add teacher".
4. Crop, row of case d: alert above, ring on "New invite link".
5. Crop, held deactivation that fails after Back (R4-S18): the header, the alert above the list and the ring on "Add teacher" (added in the code phase, visual-reviewer-1 F1).

The mailed-notice state (c) has no own shot: it differs from shot 2 only by the notice; covered by unit and e2e assertions.

### Live-check items

1. `/admin`, admin, `en`, Safari (macOS or iOS), mouse click on Reactivate for a teacher with a password: focus after the swap (a click does not focus the button; the active element may be `<main>`); expected: the link button focused.
2. `/admin` at 360 px, `ru` and `en`, Reactivate answered 200 with a link and with `{mailedTo}`: the ring on «Новое приглашение» / "New invite link" is not clipped, no horizontal scroll.
3. `/admin?page=2`, 21 or more teachers, hold the deactivate request, press Back, release: focus on Add teacher with the page scrolled to the top; on a phone, Add teacher is not covered by the title bar or the tab bar (WCAG 2.4.11).
4. `/admin`, `ru`, deactivated teacher with a password, Reactivate with the request held: move focus to the search field during the wait; focus stays there after the swap.
5. VoiceOver or NVDA after case d: the alert is announced and the focused button's name is read.

(The researcher's item 6, a failed Reactivate, belongs to #931, D3.)

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target."
- `design-code.md#Accessibility`: "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element; then the delete rule applies." and "After a form request ends, in every form, focus returns to the control that had it when the request started ... nothing is restored to a control that has left the page, and nothing is restored when the person moved focus to another control during the request."
- `design-code.md#Accessibility`: "A query-only change made by a page's own controls (a search commit, a pager press) is not a view change ... the page keeps focus where it was ... never `<body>`."
- `design-code.md#Components/Dialog`: "The safe choice comes first ... A dialog that closes ... Form dialogs stay centred." (the deactivate dialog: "Keep active", then "Deactivate" with the danger fill.)
- `design-code.md#States`: "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used."
- `design-code.md#States`: "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (why a pressed row button loses focus; the focus-keeping `aria-disabled` exception is for "Try again" only).
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Admin row actions are icon + word at every width, in `--text-small` ... on narrow screens they always sit under the name"; "Danger text ... only for admin account actions such as Deactivate."
- `design-code.md#Components/Data table`: "the issued-link box sits in its own row directly after the person's row"; the box and its states stay as built.
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`." (live regions announce without a focus move).
- `design-code.md#Copy and languages`: Russian "Reactivate = «Активировать снова»"; "The admin row buttons are «Новое приглашение» (active teacher without a password) and «Ссылка для сброса пароля» (teacher with a password)"; "Admin row action labels stay at most 24 characters".
- `project-rules.md` C7: "Native elements first ... Never add key handlers to a `<button>`." C12: "Focus on error follows the specs." C3/C5: tokens only; existing tokens are not changed.
- `accessibility.md#Operable/Keyboard accessible (2.1)`: "Dialogs use `src/ui/Dialog` ... focus goes back to the opener. Do not build a focus trap by hand."
- `accessibility.md#Operable/Focus not obscured (2.4.11)`: a sticky bar must not hide the focused element (the phone tab bar; `scroll-padding-bottom`, `design-code.md#Accessibility`).
- `checklist.md` Accessibility: "Native elements first"; "Async updates (toasts, validation) need `aria-live="polite"`"; Focus States: "Use `:focus-visible` over `:focus`".
- Sources that disagree: none.
