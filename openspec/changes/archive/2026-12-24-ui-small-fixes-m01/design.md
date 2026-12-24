# Design: ui-small-fixes-m01

## Context

Three small frontend fixes (proposal.md "Why"). No backend change. `ui/focusUnmoved.ts` and `api/toId.ts` exist.

## Goals / Non-Goals

See proposal.md "What Changes" and "Out of scope". No new dependency, i18n key, token or Flyway migration.

## Decisions

### 1. The lesson page knows that a load came from "Try again"

`StudentLessonPage` moves focus in a layout effect on `settled`, which "Reload", the restarts and the lesson-delete path also set through `load(true)`. The effect must know that the load came from one of the two "Try again" presses (for example a flag in `settled` or a ref set in the two `onRetry` and cleared by `reload`), and then return unless `focusUnmoved(retryButton.current)`. When the effect runs, a removed button is detached: its ref is null and `activeElement` is `body`, so success and 404 still go to the h1; a failed retry keeps the button node. One retry leaves no button: a lesson with no parts while the answers read failed; focus then goes to the h1, on the same condition (for example `(retryButton.current ?? title.current)?.focus()`). `notAvailable` is unchanged.

Rejected: the condition over the whole effect, as `StudentCoursePage` has it. After "Start the lesson again" answers 404, focus stays on the surviving lesson button and R9-S4 fails (run on a copy).

### 2. One user check

One function (for example `api/toUser.ts`, beside `toId.ts`) is used by `readUser` in `AuthProvider` (current user, login, set-password, join's read) and by `updateProfile` in `api/profile.ts`. It throws a plain error on rejection.

| Field | Rule |
| --- | --- |
| `id` | rejected unless `toId` accepts it |
| `role` | rejected unless `ADMIN`, `TEACHER` or `STUDENT` |
| `name` | rejected unless a string |
| `email`, `timeZone` | a non-string becomes `''` |
| `nativeLanguage` | kept only when a non-empty string, else left out |
| other fields | ignored |

What the backend answers (`UserResponse`; columns of `V1__accounts.sql`):

| Field | ADMIN | TEACHER | STUDENT |
| --- | --- | --- | --- |
| `id` (UUID string) | always | always | always |
| `name`, `email`, `timeZone` (NOT NULL) | always | always | always |
| `role` (NOT NULL, DB check on the three values) | `ADMIN` | `TEACHER` | `STUDENT` |
| `nativeLanguage` (left out when null) | never | present (DB constraint) | present (DB constraint) |

`id`, `name` and `role` are NOT NULL in the database and `role` is held to the three values by a DB check, so every real account passes and nobody is locked out.

### 3. Media checks

`getMediaLimits` throws on an answer that is not limits (`image.maxBytes`, `audio.maxBytes`, `usedBytes`, `quotaBytes` finite numbers; `image.types`, `audio.types` arrays of strings; nothing else). The existing callers already treat a rejection as a failed request: the first read leaves the formats-only control, a refresh keeps the last values.

`uploadMedia` requires only `id` (`toId`) and `sizeBytes` (finite number); a `kind` or `contentType` that is not a string becomes `''` and never rejects. On a 2xx whose body fails the check or is not JSON it rejects with an `ApiError` that has `status: xhr.status`, not with the no-status network error, so `MediaUpload` shows `media.upload.errorGeneric`. "Try again" then stores a second copy; accepted, the unused-media cleanup removes one (inferred).

### 4. Teacher `role` is deleted

No reader of `Teacher.role` exists. Deleting the field is chosen over requiring it (decision 8 of the proposal).

### 5. `toId` in the remaining parsers

`items.ts`, `courses.ts`, `parts.ts`, `courseStudents.ts`, `lessons.ts`, `lessonAccess.ts` (two parsers, near lines 16 and 105). The only difference is that `""` is now rejected.

### 6. FieldSpace: a constant margin

Cause: the auto margin of `.space > div:only-child` is the min-height (70.4px) minus the field (67.2px) = 3.2px; an error makes the field taller than the min-height and the margin becomes 0. Replace that rule with:

```css
.space > div:only-child:has(> label) {
  margin-block-start: calc(
    max(
        1lh + var(--space-adjacent) + var(--control-height),
        2lh + 2 * var(--space-group)
      ) -
      (1lh + var(--space-adjacent) + var(--control-height))
  );
}
```

An equal shorter form is allowed if the measurements below stay the same. `:has(> label)` keeps the margin off the `ErrorWithRetry` box of `HomeworkDialog`, which has 0 today. Rejected: deleting the auto margin, which raises the ready field 3.2px and makes the gap under it 23.19px, not the 20px asserted by `e2e/courseAssign.spec.ts`.

Measured in Chromium (vite dev, API mocked), offsets from the dialog top in px, mouse pointer, 1280 and 360, `en` and `ru`:

| | label / select, no error | label / select, with error |
| --- | --- | --- |
| Assign, before | 75.19 / 102.38 | 72 / 99.19 |
| Assign, after | 75.19 / 102.38 | 75.19 / 102.38 |
| Copy (`en`), before | 118.38 / 145.56 | 115.19 / 142.38 |
| Copy, after | 118.38 / 145.56 | 118.38 / 145.56 |

- After: unchanged also with a 2 and 3 line error, at 360 and in Homework. Gap from select to foot stays 20.
- Field space height: loading, ready and load error 70.38 (unchanged); with a one-line error 89.38 before, 92.56 after (2 lines 110.75, 3 lines 128.94). So the dialog is 3.2px taller than before, in error states only. Assign dialog: 222.38 ready (274.38 at 360).
- Touch pointer at 360 (control 44): field 71.19 is above the min-height, the margin is 0, nothing changes.
- In viewport coordinates the select still moves when an error appears, because the centred dialog recentres. By design.

## UI design

### Screens touched

Assign student, Copy lesson and Add to homework dialogs (field position). Student lesson page (focus only). Login, set-password, join, startup error, profile, media upload control, admin list: no new state or look.

### Layout (desktop and 360 px)

Only the field inside the three dialogs: it keeps its place when the error appears. No other change at any width.

### States per screen

- Dialogs: loading, ready and load error keep the same height (70.4px field space, 71.2px touch). Error: the text is added under the select, the foot moves down, label and select stay.
- Student lesson page: the existing loading, load error, not-available and success states; only the focus rule differs.
- Rejected user: startup: the startup error with "Try again". The 403 role check: ignored, the page's own error stays. Login: the generic error banner, the form stays usable (the server session exists, so a reload signs in). Set-password: the form's generic banner, as for an unreadable body today (the link is already used; pressing again is expected to show the invalid-link message, inferred). Join: the startup error with "Try again" (already caught). Profile save: the generic error, typed values and the old header kept.
- Rejected limits: formats only, no size check, no library line, upload not blocked; on a refresh the last values stay.
- Rejected upload answer: the generic upload error with "Try again".

### Copy (i18n keys and text)

No new or changed key. Existing: `startup.error`, `errors.generic`, `media.upload.errorGeneric`.

### a11y (focus order, keyboard, aria-*)

Focus order, keyboard and `aria-*` are unchanged. A retry on the lesson page moves focus only when the student has not moved it.

### Components and tokens

Reused: `FieldSpace`, `ErrorWithRetry`, `focusUnmoved`. Tokens used by the new CSS: `--space-adjacent`, `--control-height`, `--space-group`. No new component or token; no token, radius or shadow changed or deleted.

### Visual plan

Assign, Copy and Add-to-homework dialogs, field with its error (1280 and 360):

- Primary: the field and its primary button. Secondary: the error under the select. Tertiary: the title and Cancel.
- Label and select keep their place inside the dialog; the error text is added below, the foot moves down, the centred dialog recentres.
- Tokens: existing only (`--space-adjacent`, `--control-height`, `--space-group`, `--color-danger-text`, `--text-small`). No new token.
- Density unchanged: gap from field to foot 20px (`--space-block`) without error.
- Loading, ready and load error: unchanged, same height (70.4px field space, 71.2 touch).

Student lesson page: no visual change (focus only).

Login, set-password, profile, upload control, admin list: no new state or look; the existing error banner or startup error shows.

### Live-check items

- `/teacher/courses/<id>` as teacher, 360 px, `ru`, "Assign student", press "Assign" with nothing chosen: the field does not move. Not a shot: phone width and locale.
- Same route, "Copy" on a lesson, "Choose a course." after a gone course: needs a deleted target course; 1280 and 360. Not a shot: the state needs two tabs.
- Lesson page as teacher, "Add to homework", press submit with no student, 360 px on a touch device. Not a shot: phone.
- `/student/courses/<c>/lessons/<l>` as student: block the lesson request URL in DevTools for the first load, unblock it, set the network to slow, press "Try again", Tab to a rail link before the answer: focus stays. Not a shot: focus behaviour.
- Teacher item editor, image upload: one successful upload and the library line (the new checks accept the real answers). Not a shot: no look change.
- Sign in as admin, teacher and student and save the profile once: the user check accepts all three. Not a shot: no look change.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "A dialog whose body is one loaded field keeps its height between loading, ready and load error: its body keeps the height of the field or of a two-line banner, whichever is taller, and a load error's \"Try again\" takes the primary's place in the foot." design-code.md#Components/Dialog
- "Form dialogs stay centred, their errors above the footer." design-code.md#Components/Dialog
- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them" design-code.md#Components/Fields
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border (padding reduced by one border width so the text does not move), an alert icon ... and the message below it" design-code.md#States
- "Space is reserved for what has a known height (a page header's action and count, a dialog's field, a delete dialog's count line)." design-code.md#States
- "Space by role: ... `--space-block` between blocks and as pane padding" design-code.md#Space and shape
- "After a form request ends ... nothing is restored when the person moved focus to another control during the request. When the pressed control disappears, focus moves to a named target, never to `<body>`" design-code.md#Accessibility
- "Disabled ... One exception, the focus-keeping pending retry (\"Try again\" while its retry runs): `aria-disabled=\"true\"` and no native `disabled`, so focus stays on it" design-code.md#States
- "A block with the tone's fill and text ... Error banners are `role=\"alert\"` ... A banner fills its column or container, also when it has a retry; the retry button sits below it at its own width." design-code.md#Components/Banner
- "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." project-rules.md#Resolved conflicts (C10)
- "Tokens only. Reuse an existing token first" project-rules.md#Resolved conflicts (C3); no raw px or rem in CSS, project-rules.md#Base rules
- "Do empty, loading and error states keep the layout steady, with no jumps?" visual-criteria.md#6. Density

### Shot list

Desktop 1280x800, `en`, element crops only. No full screens: no screen changes its look.

1. Assign dialog, ready (reference for position).
2. Assign dialog with "Choose a student." (the fix).
3. "Before" of 2, from main (shows the 3px step against crop 1).
4. Assign dialog, loading.
5. Assign dialog, load error.

The Homework `ErrorWithRetry` box and the Copy dialog are proven by the measurement of task 3.3.

## Risks / Trade-offs

- [A user check stricter than the backend locks a signed-in person on the startup error with no log out] → the check rejects only the three fields of decision 2; unit tests cover every real shape per role.
- [Existing test mocks with partial users or uploads fail] → mocks without `email`, `timeZone` or `nativeLanguage` still pass; a mock without `id`, `name` or `role` is completed in its slice.
- [A second stored copy after "Try again" on a malformed upload answer] → accepted (decision 3).
