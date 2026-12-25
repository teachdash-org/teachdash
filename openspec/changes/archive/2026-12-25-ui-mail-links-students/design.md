# Design: ui-mail-links-students

## Context

See proposal.md "Why" and "Clarifications". `frontend/src/pages/StudentsPage.tsx` keeps one shown link (`ShownLink {id, name, link, issuer?}`), rendered by `linkBox` in the student's follow row when the row is in the list, else above the list. `frontend/src/api/teacherStudents.ts` drops `mailedTo` (`readLink` returns `undefined`, `onAdded` shows nothing). The scenarios are in the delta spec (`web-teacher-students` R2, R3 MODIFIED, R6 ADDED). The pattern is `web-admin-teachers` R8 (S1-S16) and the archived `ui-mail-links-admin` design; this page follows it except where "Differences from admin R8" says otherwise.

## Goals / Non-Goals

Goals: show the mail-mode answer as the shared notice in the R3 slot, with Send again and Close; translate 429 and 422 on the first actions.

Non-goals: proposal.md "Out of scope". No backend change (§3), no auth or access change (§8: the notice shows the address of the teacher's own student), no new dependency (§7), no new token. Copy in en and ru (§9).

## Decisions

1. **API layer.** `addStudent` returns `{id, link?, mailedTo?}`; `issueResetLink` returns a union of link, mailed (`mailedTo`) or none-usable (which throws as today). Link and `mailedTo` are read as non-empty strings (R6-S22). A usable link wins over `mailedTo`. An answer with neither keeps today's generic error (dialog banner for create, page alert for the row action).
2. **One slot.** `ShownLink` becomes a union (`{kind: 'link', ...}` | `{kind: 'mailed', id, name, mailedTo, issuer?}`); `linkBox` branches on `kind`. "A new one closes the old one", removal with the student (R5-S7, R6-S17) and Close focus (`closeLink`, R3-S5) hold for the notice with no extra code. The notice takes no focus when it appears.
3. **Send again** is `issueResetLink(id)` run through the page's request guard (`busyRef`, page-wide), so the row buttons and every Remove are disabled and Remove cannot overlap a resend (R5-S11, R6-S9). It has its own path, not `onLink`: a `busyAction` ('link' | 'resend') beside `busyId` keeps the busy label off the row's reset button, it does not set `refocusId`, and its own `catch` shows failures inside the notice, never in `actionError`. It reloads the list, as every link press does. A resend answer that arrives when the notice is no longer the shown one (Close, or a new box from Add student) is dropped by a sequence check tied to the shown notice (R6-S16).
4. **Notice state when it moves (decision 3 of the proposal).** After every add the notice shows above the list first and moves into its row when the reload lists the student; `frontend/src/ui/NoticeSlot.tsx` (a copy of the admin page's `NoticeSlot`) hosts it by `createPortal`, keyed per box, so its busy state, error, "sent again" line and focus survive (R6-S18). The admin page keeps its own copy until #1063 merges.
5. **Component boundary.** `frontend/src/ui/MailedLinkNotice.tsx` is reused as it is: props `email`, `onClose`, `onSendAgain`, `sendDisabled` (`busyId !== undefined`: any row action or resend running, the page guard is page-wide), `actions` (empty here), and the result `{ok: true} | {ok: false, message, retryable, final?}`. 404 and 409 return `final`.
6. **Announcement.** A separate always-rendered `LiveStatus` on the page, written once when the notice appears, cleared on Close, on a replacing link box and when the notice goes with its student, cleared and set again for a repeat (R6-S20). The page's own success message (removal) is not used: `clearMessages()` clears it.
7. **Errors.** On the first actions the places are as today: create fails in the `useSubmit` banner of the dialog (429 through `errors.RATE_LIMITED`, 422 through the new key; no code needed, `messageForCode` finds the key); a row action fails in `actionError` above the list (R3-S7), 403 keeps the list. Send again failures go inside the notice below the buttons: 429 a danger alert without retry; other errors `ErrorWithRetry` (pending retry `aria-disabled`, focus kept); 404 and 409 final.
8. **Busy label.** `mailedLink.sending` is already in `BUSY_KEYS`; no change to `busyLabels.test.ts`. `copyRules.test.ts` already lists `mailedLink.text`.

## Differences from admin R8

1. **Page-wide guard.** The admin page runs a resend as its own `RowAction` per row; here the one `busyRef` guard is page-wide, so the resend needs its own `busyAction` (no busy label on the reset button) and no `refocusId` (else focus would go to the row's button, not Send again). Reason: code (`StudentsPage.tsx` `onLink`). Admin R8-S4 says the same words for the user.
2. **404 is final like 409** (R6-S13). Reason: R3-S7 lists 404 `NOT_FOUND` and 409 `TARGET_ACCOUNT_DEACTIVATED` as this page's refusals and both are permanent; admin R8-S16 knows only 409.
3. **The notice moves into its row after every add** (R6-S2, R6-S18). On admin the row of a created teacher is found by a lookup and can stay out of view; here the list reload always puts the student first. Hence `NoticeSlot` (decision 4).
4. **Error places as today** (decision 7), because the students page has no row-level error place (#931) and the issue leaves them unchanged. No R8-S8 analog (decision 8 of the proposal) and no R8-S2 "row not in the view" search case.
5. **Link and `mailedTo` read as non-empty strings** (R6-S22). `optionalString` in `teacherStudents.ts` accepted `''` as a usable link; admin's `stringField` did not. A `''` link with no `mailedTo` is now the generic error, not an empty link box.

Same as admin R8 and not repeated: both buttons secondary, 429 without retry, 422 with Try again, a link answer to Send again replacing the notice (R6-S14), a malformed answer inside the notice (R6-S15), the announcement, the copy.

## Risks / Trade-offs

- A native-disabled button that had focus can lose it in some browsers; the page restores focus when the request ends unless the person moved it (live-check item).
- The duplicate `NoticeSlot` is removed in a follow-up after #1063.
- R2 and R6 bodies are near 500 characters (493 and 490); later edits need a count.
- A 422 retry cannot succeed (the address is refused deterministically); it is harmless and keeps both pages alike (proposal decision 6).
- Until #528, an existing student's address cannot be edited; the 422 text stays true.

## Existing tests that change (proposal decision 9)

- `frontend/src/pages/StudentsPage.test.tsx`: the two "smtp mode" tests (about lines 1498-1550) expected no notice and no Close; they now expect the notice, Close and the announcement (R6-S2, R6-S3, R6-S20).
- `frontend/src/api/teacherStudents.test.ts`: the tests at about lines 40-44 (`addStudent` returns `mailedTo`) and 66-70 (`issueResetLink` returns the answer union, not `undefined`).
- No e2e test pins a mail answer today; `e2e/students.spec.ts` gets new tests with `page.route` mocks.

## UI design

### Screens touched

`/teacher/students` (teacher): the issued-link slot (the full-span row after a student, or above the list), the "Add student" dialog's error banner (new 422 text) and the page alert above the list (new 422 text). No other screen. `/admin` shows the new 422 text through the shared key with no layout change.

### Layout (desktop and 360 px)

Desktop (1280): hierarchy as today: the one primary "Add student", the table, then the notice. The notice is a `Panel` box (surface fill, `--color-divider` edge, `--radius`, `--space-group` padding, at most `--content-width`) in the follow row, content aligned with the name column, no divider between the student's row and the notice row; above the list it is the same box above the table, with the list error and Try again below it. One paragraph, then a button row (Send again, Close), then the status or error line. 360 px: one column, the box fills the row's inline padding; buttons wrap in `ButtonRow` and never touch; the email wraps (`overflow-wrap: anywhere`); banners wrap. ru text is longer and wraps; nothing is truncated.

### States per screen

- Idle: the sentence and two buttons; the status regions are empty.
- Sending: Send again native-disabled, "Sending…", `aria-busy`, width unchanged (the longer label reserves it); Close enabled; every row action disabled with its own label.
- Send again disabled by another request: while any row action runs, Send again of a notice shown for another student is natively disabled (`sendDisabled={busyId !== undefined}`), enabled again when the request ends; "Add student" and "Join link" stay enabled (R6-S3, R6-S16).
- Sent again: the status line "The link was sent again." below the buttons (the region exists from first render).
- 429: a danger alert below the buttons, no Try again; both buttons enabled.
- Other error: a danger banner filling its column with "Try again" at its own width below it; the pending retry is dimmed with `--opacity-disabled`, `aria-disabled`, focus kept.
- Final error (404, 409): a danger alert, no Try again, Send again removed, Close only.
- Add student dialog with 429 or 422: the existing danger banner above the footer buttons, fields keep their values.
- Page alert for a row action 429 or 422: the existing `actionError` danger `StatusMessage` above the list.
- Notice above the list: same box, list error and Try again below it (R6-S18).

### Copy

| key | en | ru |
|---|---|---|
| `mailedLink.*` (six keys, existing, from #489) | as in `web-admin-teachers` R8-S1, R8-S5, R8-S10 | as there |
| `errors.EMAIL_NOT_DELIVERABLE` (new) | A link cannot be sent to this email address. Check that the address is correct. | На этот адрес электронной почты нельзя отправить ссылку. Проверьте, что адрес указан верно. |

Rate limit reuses `errors.RATE_LIMITED`; 404 and 409 reuse `errors.NOT_FOUND` and `errors.TARGET_ACCOUNT_DEACTIVATED`; other errors use `errorMessage(failure, t)`; "Try again" is `ui.tryAgain`. Neutral tone, no apologies.

### Accessibility

Tab order after "Add student": the new row's Password reset link, Remove, Send again, Close; after a row action: its Remove, Send again, Close. The notice appearing is announced once by the page-level `LiveStatus` (R6-S20); the visible sentence is not a live region. The success line is `role="status"`; errors are `role="alert"`. Focus (case by case, never bundled): after Add student on "Add student"; after a row action stays on its button; Close to the issuing action or "Add student" (R3-S5); Close during a resend goes to "Add student" (the issuer is disabled) and the late answer is dropped; Send again keeps focus through success, 429 and error and after a successful Try again; 404 and 409 focus Close; a link answer focuses the link field once; a removed student's notice closes and focus follows R5-S5; the join-link panel is independent (R4-S11). Icons carry no information and are `aria-hidden`. No key handlers on buttons.

### Components and tokens

Reused: `MailedLinkNotice`, `Panel`, `ButtonRow`, `Button`, `IssuedLink` (with `focusOnMount`), `LiveStatus`, `StatusMessage`, `ErrorWithRetry`, `focusUnmoved`, the `follow` row of `DataTable`. New: `src/ui/NoticeSlot.tsx` (a copy, no style). Tokens in use: `--space-group`, `--space-inline`, `--space-button-gap`, `--space-block`, `--color-surface`, `--color-divider`, `--radius`, `--content-width`, `--text-base`, `--opacity-disabled`, status colours through `StatusMessage`. New tokens: none. New CSS: none. New dependency: none.

### Visual plan

1. Notice in the follow row (1280), idle: primary is the sentence (`--text-base`, `--color-text`, wraps); secondary are Send again and Close (secondary buttons, `--space-button-gap` apart); tertiary is the empty status line. One box, no nested card, density as the R3 link box; after Add student the new row first with "Just added".
2. Notice above the list (row not yet in the list, or the reload failed): the same box above the table, same width cap, with the list error and Try again below it.
3. Sending: only Send again changes; the row's buttons are disabled with their labels; Close enabled; nothing moves.
4. Sent again: success line (check icon and text, `role="status"`) below the buttons.
5. 429: a danger alert below the buttons, `--space-block` gap above the error block (the component's one rule), no Try again; both buttons enabled.
6. Other error: a danger banner filling the box column, "Try again" at its own width below it; the pending retry dimmed, focus kept.
7. Final error (404, 409): a danger alert, no Try again, Close only.
8. Add student dialog with the 429 or 422 banner: the existing banner position, fields keep their values.
9. Page alert for a row action 429 or 422: existing place above the list.
10. 360 px: as Layout. 11. Focus: the global `:focus-visible` ring; no new focus styles.

### Live-check items

- `/teacher/students`, teacher, en, 360 px: add a student in mail mode (the notice in the follow row), then Send again busy, sent, 429, other error with Try again, final error (shot as crops 15-20; check the live behaviour).
- `/teacher/students`, teacher, ru, 360 px and 1280 px: the same states; button wrapping, the longer sentence with a 200-character email (shot as crops 25-26; check the live behaviour).
- `/teacher/students`, teacher, en: add in mail mode while the list reload fails (route 500 on the list): the notice above the list with Try again, then the retry moves it into the row with its state.
- Keyboard pass, en: Tab order after Add student and after Password reset link; Close focus in both; Send again keeps focus after success, 429 and error; removing the notice's student closes it (keyboard and VoiceOver only, not shot).
- Screen reader (VoiceOver, Safari): one announcement when the notice appears, one per successful Send again, an alert for errors, no double announcement.
- Safari and Firefox: focus on Send again after it was natively disabled and enabled again.
- 422 and 429 texts in ru in the dialog banner and the page alert at 360 px (shot as crops 27; text length checked live).
- Real smtp mode with the mail throttle (repeated Send again until 429), if the live stack has mail mode; otherwise `page.route` mocks only.
- 200% zoom and 1920 px: the box stays capped at `--content-width`, left-aligned in the follow row.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "All colours, fonts, sizes, spacing, radii and shadows are tokens ... pages in `frontend/src/pages/` import no CSS and set no `className`: they use `src/ui/` components." "Buttons never touch fields, cards or each other." C3: reuse a token first. C7: "Never add key handlers to a `<button>`." C9/C18: touch floor 24 px; controls `--control-height`. C10: "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." C1: sentence case. C11: ru quotes «». (`project-rules.md#Base rules`, `#Resolved conflicts`)
- "the issued-link box sits in its own row directly after the person's row ... one cell spanning all columns ... its content is aligned with the name column and there is no divider between the person's row and its link row." `Panel` = surface fill, `--color-divider` edge, `--radius`, `--space-group` padding, at most `--content-width`. "'Just added' is a neutral badge with the `check` icon ... on the pinned row at the top." (`design-code.md#Components/Data table`)
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`. ... A banner fills its column or container, also when it has a retry; the retry button sits below it at its own width." (`design-code.md#Components/Banner`, `#Accessibility`)
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute (the focus-keeping pending retry in States is the one exception)." "Loading (a request in flight): the button is disabled, its label becomes the progressive form ('Saving…', 'Sending…'), `aria-busy="true"`, and its width does not change." Pending "Try again": `aria-disabled="true"`, no native `disabled`, focus stays. (`design-code.md#States`, `#Space and shape`)
- "Primary: accent fill ... one primary per group. Secondary: surface fill, control border." (`design-code.md#Buttons, icons and tooltips/Button roles`); "Parents lay children out with `gap`; components do not carry outer margins." "`--space-button-gap` between buttons." (`#Space and shape`)
- "Focus after actions ... After a form request ends ... focus returns to the control that had it when the request started ... nothing is restored to a control that has left the page, and nothing is restored when the person moved focus to another control during the request. When the pressed control disappears, focus moves to a named target, never to `<body>`." "A dialog that closes returns focus to the element that opened it." (`design-code.md#Accessibility`)
- "Form dialogs stay centred, their errors above the footer." (`design-code.md#Components/Dialog`)
- "UI copy is neutral, sentence case, second person, no apologies." ru: "formal «вы»"; "action buttons are verbs in the infinitive ... A busy label ... is a noun («Отправка…»)"; "a non-breaking space between a number and its unit («7 дней»)"; "Always write ё"; "Labels are not shortened to fit: a long Russian label wraps"; "the glossary: email = «Электронная почта»". (`design-code.md#Copy and languages`)
- "At 360 every page fits without horizontal scroll (`specs/web-client` R7)." "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating." (`design-code.md#Layout and screens`)
- "Use live regions to announce dynamic content changes without moving focus." "Clear the container before writing to ensure the same message triggers a new announcement." (`accessibility.md#Live regions (4.1.3)`, `accessibility-patterns.md#Live regions and notifications`); "Async updates (toasts, validation) need `aria-live="polite"`" (`checklist.md#Accessibility`)
- "Error messages say what happened and how to fix it"; "Loading states end with `…`"; "Specific button labels"; "Flex children need `min-width: 0`"; `overflow-wrap: anywhere` for long text. (`checklist.md#Forms`, `#Typography`, `#Content Handling`)
- "One clearly primary element per screen"; "Do empty, loading and error states keep the layout steady, with no jumps?" (`visual-criteria.md#1 Hierarchy`, `#6 Density`); "never nest cards inside cards" (`visual-passes.md#Distill`)
- Heuristics 1 (confirmation of actions), 4 (same words, same actions), 9 (plain message, a fix) (`critique-rubric.md#Nielsen's 10 heuristics`)
- "The accent is for actions and place, never for status." Status is icon and word, not colour alone. (`design-code.md#Colour`, `#Direction`)
- Precedence: spec > design code > project rules > `visual-criteria.md` > vendored sources (`index.md#Precedence`). Only desktop is shot (`index.md#Visual sources`).

### Shot list

Desktop 1280x800, `en`, teacher, mail answers by `page.route` mocks, into `frontend/screenshots/ui-mail-links-students/`. No "before" shots: the look of the link box does not change and the notice replaces its content. Desktop shots below are `en`; the 360 px and `ru` crops are listed after them.

Full screens (4):
1. `/teacher/students` right after Add student in mail mode: the new row first with "Just added", the notice in the follow row (the main change).
2. `/teacher/students` after "Password reset link" on a middle student in mail mode: the notice after that row, other rows around it.
3. `/teacher/students` with the notice above the list and the list error with Try again (the reload after the add failed): the standalone placement.
4. `/teacher/students` with the notice showing the 429 alert, focus on Send again (the error placement inside a full row).

Element crops (each a state of the changed component or text):
5. Notice idle. 6. Sending ("Sending…", disabled, `aria-busy`). 7. Sent again (status line). 8. Other error with Try again. 9. Retrying (Try again `aria-disabled`, held by `page.route`). 10. Final error (404 or 409, Close only). 11. Focus ring on Send again.
12. Add student dialog with the 422 banner (new text; fields keep values). 13. Add student dialog with the 429 banner. 14. The page alert above the list for a reset-link 422 (new text, existing place). 28. Send again natively disabled by another request: one student's notice while another student's "Password reset link" is held by `page.route` (R6-S3).


360 px and `ru` crops (viewport 360x800 set before navigation, `locator.screenshot`, `scale: 'css'`, under `desktop-chromium`; one crop per state and width/language that differs):
15. 360 px, `en`: the notice in the follow row idle with a 200-character email. 16. Sending. 17. Sent again. 18. 429. 19. Other error with Try again. 20. Final error. 21. The Add student dialog banner with the 422 text. 22. The dialog banner with the 429 text. 23. The page alert with the 422 text. 24. The page alert with the 429 text.
25. `ru`, 1280 px: the notice idle, sending, sent again, 429, other error with Try again and final error (six crops, 25a to 25f). 26. `ru`, 360 px: the same six notice states plus the button wrapping (26a to 26f; the idle crop shows the wrapping). 27. `ru`: the 422 and 429 texts in the dialog banner and the page alert at 360 px (four crops, 27a to 27d).

Total 4 full screens and 11 desktop crops (5-14 and 28), 10 crops at 360 px in `en`, and 16 `ru` crops (6 at 1280 px, 6 at 360 px, 4 of the 422 and 429 texts).
