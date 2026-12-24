# Design: ui-mail-links-admin

## Context

See proposal.md "Why" and "Clarifications". `frontend/src/pages/AdminTeachersPage.tsx` keeps one shown link (`ShownLink = {id, name, link, issuer?}`), rendered by `linkBox` in the teacher's `follow` row when the row is in the view, else above the list. `frontend/src/api/adminTeachers.ts` turns `mailedTo` into a plain Error (`readLink`) or drops it (`createTeacher`). The scenarios are in the delta spec (`web-admin-teachers` R2, R4, R5 MODIFIED, R8 ADDED).

## Goals / Non-Goals

Goals: show the mail-mode answer as a notice in the R3 slot, with Send again and Close; keep the notice reusable.

Non-goals: proposal.md "Out of scope". No backend change (§3), no auth or access change (§8), no new dependency (§7), no new token. Copy in en and ru (§9).

## Decisions

1. **API layer.** `createTeacher` returns `{id?, link?, mailedTo?}`; `issueResetLink` and `reactivateTeacher` return a union of link, mailed (`mailedTo`) or none. `mailedTo` is read before the link is judged unshowable. A usable link wins over `mailedTo` (R8-S12). An answer with neither keeps today's handling: the no-link alert for a create (R2-S24), the unshowable-link alert for link buttons and Reactivate (R5-S8).
2. **One slot.** `ShownLink` becomes a union (`{kind: 'link', ...}` | `{kind: 'mailed', id, name, mailedTo, issuer?}`), and `linkBox` branches on `kind`. "A new one closes the old one", removal on deactivation, the standalone placement above the list and Close focus (`closeLink`) then hold for the notice with no extra code (R8-S2, R8-S3). The notice takes no focus when it appears.
3. **Send again** is the `issueResetLink(id)` call run through `runRowAction` with its own `RowAction` value `resend`, so the row guard of R5 holds, the row's buttons are disabled and keep their labels, and only Send again shows a busy label (R8-S4). The notice is keyed per box: a number set each time a notice or link box is placed, so a successful resend (which places nothing) keeps one element and the focus, and the notice is not remounted when it moves between the slot above the list and the follow row; its state is kept (R8-S13). #526, #348 and #528 key it per box too. A resend answer that arrives when the notice is no longer the shown one (Close, replaced by another link or notice) is dropped by a sequence check tied to the shown notice (R8-S9); a view change moves the notice instead (R8-S13, D22). An answer with a usable link replaces the notice with the R3 link box; the focus is decided when the answer arrives (on the body or inside the notice: the link field, D24) and applied once, when the link box first mounts, so a later move of the box does not take focus again (R8-S14); one with neither, or malformed, shows the R5-S8 alert text inside the notice with Try again (R8-S14). A usable `mailedTo` is a non-empty string (R8-S12). A 409 `TARGET_ACCOUNT_DEACTIVATED` shows the error with no Try again and removes Send again (R8-S16, D16). It reloads the list like every link press (D8).
4. **Component boundary (engineer decision 4).** `frontend/src/ui/MailedLinkNotice.tsx` (+ `.test.tsx`, + `MailedLinkNotice.module.css` with one rule, the `--space-block` gap above the error block, D23) is a `Panel` box like `IssuedLink`. Props: `email`, `onClose`, `onSendAgain?` (absent: Close only, R8-S8; it must not reject, a rejection ends like a press that ran nothing), `sendDisabled?` (the owner disables Send again while the row runs another request), `actions?: ReactNode` (a slot between Send again and Close, left empty here for #528). The notice owns its busy, error and "sent again" state; the page passes `onSendAgain: () => Promise<{ok: true} | {ok: false, message, retryable, final?} | undefined>` (`final`: Send again cannot work any more, for example a deactivated account, R8-S16, so it is removed and focus goes to Close; `undefined`: a press that ran nothing). Pages set no `className`, so the piece lives in `src/ui`. #526 and #348 reuse it; #528 MODIFIES R8 for its action.
5. **Announcement.** The announcement region is page-level and always rendered, outside the notice component (a region must exist before its text); the page `status` is not used because every failed load clears it. The text is cleared on Close, and a repeated identical text is cleared and set again so it is announced again (R8-S3, R8-S10). The success line "The link was sent again." is an always-rendered success `StatusMessage` below the buttons, cleared and set again on a repeat as `IssuedLink`'s copy feedback is.
6. **Errors.** Below the button row, so the pressed button does not move: 429 RATE_LIMITED is a danger `StatusMessage` with `errors.RATE_LIMITED` and no retry; other errors use `ErrorWithRetry` (`aria-disabled` while pending, keeps focus). After a successful retry focus goes to Send again (R8-S6, R8-S7).
7. **Busy label (D1).** The key `mailedLink.sending` joins `BUSY_KEYS` in `i18n/busyLabels.test.ts`. R8-S4 states its own busy rule for Send again (natively disabled, `aria-busy="true"`, the label ends "…", in Russian a noun, no spinner, unchanged width) and does not cite web-client R29, which is not modified (D14). The key joins `BUSY_KEYS` as an extension of an existing test (D15).
8. **Tests.** Existing tests that pin the old mail answer change as proposal D12 says. Mail answers in Playwright come from `page.route` (D10).

## Risks / Trade-offs

- A native-disabled button that had focus can lose it in some browsers; the page restores focus when the request ends, unless the person moved it (live-check item on Safari and Firefox).
- Send again does two jobs with "Try again" after a generic error; kept as the issue says.
- R2, R4, R8 are near 500 characters; edits to them need a count.

## UI design

### Screens touched

`/admin` (admin): the issued-link slot of the teacher list (the full-span row after a teacher, or above the list). No other screen; the create dialog is unchanged.

### Layout (desktop and 360 px)

Desktop (1280): the notice is a `Panel` box (surface fill, `--color-divider` edge, `--radius`, `--space-group` padding, at most `--content-width`) in the follow row, its content aligned with the name column, no divider between the teacher row and the notice row; above the list it is the same box above the toolbar. One paragraph, then a button row (Send again, Close), then the status or error line. 360 px: one column, the box fills the row padding; buttons wrap in `ButtonRow` and never touch; the email wraps (`overflow-wrap: anywhere`); banners wrap. ru text is longer and wraps; nothing is truncated.

### States per screen

- Idle: the sentence and two buttons; the status regions are empty.
- Loading: Send again native-disabled, "Sending…", `aria-busy`, width unchanged; Close enabled; the row's buttons disabled with their labels; the notice has no loading state of its own beyond this, and the list's own `aria-busy` while it reloads is unaffected.
- Success: the status line "The link was sent again." below the buttons.
- 429: a danger alert with the rate-limit text; both buttons enabled.
- Other error: a danger banner with "Try again" below it.
- 409 `TARGET_ACCOUNT_DEACTIVATED`: a danger banner with no Try again; Close only (R8-S16).
- Empty / disabled: no `onSendAgain` (no usable id) shows Close only; a deactivated teacher has no notice (R5-S3).

### Copy

| key | en | ru |
|---|---|---|
| `mailedLink.text` (`{{email}}`) | A link is on its way to {{email}}. It works once within 7 days and replaces any earlier link. | Ссылка отправляется на {{email}}. Она действует один раз в течение 7 дней и заменяет любую предыдущую ссылку. (NBSP in «в течение 7 дней») |
| `mailedLink.sendAgain` | Send again | Отправить ещё раз |
| `mailedLink.sending` | Sending… | Отправка… |
| `mailedLink.close` | Close | Закрыть |
| `mailedLink.sentAgain` | The link was sent again. | Ссылка отправлена ещё раз. |
| `mailedLink.announce` (`{{email}}`) | A link is on its way to {{email}}. | Ссылка отправляется на {{email}}. |

Rate limit reuses `errors.RATE_LIMITED`; other errors use `errorMessage(failure, t)`; "Try again" is `ui.tryAgain`. Neutral tone, no apologies.

### Accessibility

Tab order in the follow row: name link, row actions, Send again, Close. The notice appearing is announced once by the page-level announcement region (R8-S10); the visible sentence is not a live region (no double announcement). The success line is `role="status"`; errors are `role="alert"`. Focus: Close as R3 (`closeLink`); Send again keeps focus through success, 429 and error, restored when its request ends unless the person moved it; after a successful "Try again" focus goes to Send again. Icons carry no information and are `aria-hidden`. No key handlers on buttons.

### Components and tokens

Reused: `Panel`, `ButtonRow`, `Button` (secondary, busy label), `StatusMessage`, `ErrorWithRetry`, `focusUnmoved`, the `follow` row of `DataTable`. New component: `src/ui/MailedLinkNotice.tsx`. Tokens in use: `--space-group`, `--space-inline`, `--space-button-gap`, `--color-surface`, `--color-divider`, `--radius`, `--content-width`, `--text-base`, status colours through `StatusMessage`. New tokens: none. New CSS: `src/ui/MailedLinkNotice.module.css` with one rule, a `--space-block` gap above the error block under the button row; no shared CSS change. New dependency: none.

### Visual plan

1. Notice in the follow row (1280): primary is the sentence (text colour, base size); secondary are Send again and Close (secondary buttons, `--space-button-gap` apart); tertiary is the status or error line below. One box, no nested card; density as the R3 link box.
2. Notice above the list: the same box above the toolbar, same width cap, the gap to the next element as the link box has today.
3. Sending: only Send again changes (disabled, "Sending…", width reserved by the busy label); nothing else moves.
4. Sent again: a success line (check icon and text, `role="status"`) below the buttons, stretched to the box; the region exists from the first render so the box height changes only when the text appears.
5. 429: a danger alert below the buttons; no Try again.
6. Other error: a danger banner filling its column, then "Try again" at its own width below it.
7. 360 px: as Layout. 8. Russian: longer text wraps; box width stays at the cap.

### Live-check items

- `/admin`, admin, en: 360 px, the notice in the follow row after a create (mail mode), then Send again busy, sent, 429 and a generic error (phone width is not shot).
- `/admin`, admin, ru: 360 px and 1280 px, the same states; button wrapping and long text (the other locale is not shot).
- `/admin?q=...`, admin, en: the notice above the list when the row is not in view (create, then search); Close focus goes to Add teacher.
- Create with a 200-character email: the email wraps in the notice at 360 and 1280.
- Keyboard pass: Tab order in the follow row; Send again keeps focus after success, after 429 and after an error with Try again; Close focus per R3 (VoiceOver and keyboard only; not shot).
- Screen reader (VoiceOver, Safari): one announcement when the notice appears, one per Send again success, an alert for errors, no double announcement.
- Safari and Firefox: focus on a button that became native-disabled and enabled again.
- Real smtp mode with a rate limit (backend 429 on repeated Send again), if the live stack has mail mode.
- 200% zoom and 1920 px: the notice is capped at `--content-width`, left-aligned.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "All colours, fonts, sizes, spacing, radii and shadows are tokens ... pages in `frontend/src/pages/` import no CSS and set no `className`: they use `src/ui/` components." "Buttons never touch fields, cards or each other." C3: reuse a token first. C5: `--radius` and `--shadow-overlay` are not changed. C10: "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." C7: "Never add key handlers to a `<button>`." C9/C18: touch floor 24 px; controls `--control-height`. (`project-rules.md#Base rules`, `#Resolved conflicts`)
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`. ... A banner fills its column or container, also when it has a retry; the retry button sits below it at its own width." (`design-code.md#Banner`)
- "the issued-link box sits in its own row directly after the person's row ... one cell spanning all columns ... its content is aligned with the name column and there is no divider between the person's row and its link row." Same box = `Panel` (surface fill, `--color-divider` edge, `--radius`, `--space-group` padding, at most `--content-width`). (`design-code.md#Components/Data table`)
- "Disabled: ... the native `disabled` attribute (the focus-keeping pending retry in States is the one exception)." "Loading (a request in flight): the button is disabled, its label becomes the progressive form ('Saving…', 'Sending…'), `aria-busy="true"`, and its width does not change." "Error: ... A form-level error is a banner." "Hover is applied only under `@media (hover: hover)`." (`design-code.md#States`)
- "'Try again' while its retry runs: `aria-disabled="true"` and no native `disabled`, so focus stays on it ... presses ignored, no `aria-busy`." (`design-code.md#States`)
- "Parents lay children out with `gap`; components do not carry outer margins." "`--space-button-gap` between buttons." "Shadow only on overlays." (`design-code.md#Space and shape`)
- "Primary: accent fill ... one primary per group. Secondary: surface fill, control border." "Do not append arrows to button text." (`design-code.md#Buttons/Button roles`)
- "The accent is for actions and place, never for status." Status is never colour alone: icon and word. (`design-code.md#Colour`)
- "UI copy is neutral, sentence case, second person, no apologies." ru: "action buttons are verbs in the infinitive ... A busy label on a button is a noun («Сохранение…»)"; "a non-breaking space (U+00A0) between a number and its unit («7 дней»)"; "In Russian copy a one-letter word is followed by a non-breaking space"; "Always write ё"; "Labels are not shortened to fit: a long Russian label wraps." (`design-code.md#Copy and languages`)
- "After a form request ends, in every form, focus returns to the control that had it when the request started ... nothing is restored to a control that has left the page, and nothing is restored when the person moved focus to another control during the request. When the pressed control disappears, focus moves to a named target, never to `<body>`." "A dialog that closes returns focus to the element that opened it." "Icons that carry no information are `aria-hidden`." (`design-code.md#Accessibility`)
- A success or neutral status region must be in the page before its text; an alert is announced when inserted (`StatusMessage.tsx` comment).
- "Async updates (toasts, validation) need `aria-live="polite"`"; "Loading states end with `…`"; "Specific button labels"; "Flex children need `min-width: 0`"; `overflow-wrap: anywhere` for long content (`checklist.md`).
- "Use live regions to announce dynamic content changes without moving focus." (`accessibility.md#Live regions (4.1.3)`); "Clear the container before writing to ensure the same message triggers a new announcement." (`accessibility-patterns.md#Live regions`)
- One clearly primary element; secondary quieter "through size, weight or colour"; "Do empty, loading and error states keep the layout steady, with no jumps?" (`visual-criteria.md#1 Hierarchy`, `#6 Density`)
- "never nest cards inside cards"; "Remove borders, shadows and backgrounds that do not serve hierarchy" (`visual-passes.md#Distill`).
- "up to 4 visible options at any decision point"; heuristic 1 "confirmation of user actions"; heuristic 9 error messages "suggest a fix" (`critique-rubric.md`).
- "Loading: ... announce the result through a `role="status"` message (`src/ui/` StatusMessage)." (`refactoring-ui-patterns.md#Dialogs / Interaction states`)
- Precedence: spec > design code > project rules > `visual-criteria.md` > vendored sources (`index.md#Precedence`).

### Shot list

Desktop 1280x800, `en`, admin, mail answers by `page.route` mocks. Shots go to `frontend/screenshots/ui-mail-links-admin/`.

Full screens (4):
1. `/admin` after creating a teacher in mail mode: the new row pinned first with "Just added", the notice in the follow row (the main change).
2. `/admin` after "New invite link" on a middle row in mail mode: the notice after that row, other rows around it.
3. `/admin` with the notice above the list (standalone: the lookup finds nothing).
4. `/admin` with the notice showing a generic error and "Try again" in the follow row.

Element crops of the notice box (each is a state of the one changed component): idle; Close only (no usable id, R8-S8); Send again sending ("Sending…", disabled); sent again (success line); 429 (alert, buttons enabled); the error with Try again; the deactivated 409 (error, Close only); the focus ring on Send again; `notice-retrying` (Try again pending: Try again and Send again disabled, focus kept on Try again, R8-S7; hold the retry with `page.route`).

No "before" shot: the R3 link box does not change and the notice replaces its content only. No phone or `ru` shots (the phone Playwright run and the live check cover them).
