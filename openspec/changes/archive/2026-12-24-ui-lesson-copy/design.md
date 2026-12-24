# Design

## Context

See `proposal.md`. The endpoint `POST /api/teacher/courses/{courseId}/lessons/copy` takes `{sourceLessonId}`; `courseId` is the target. It answers 201 with `{id,title,position,createdAt,updatedAt}`, 404 for a gone target and for a gone source (identical answers), and 409 `LESSON_LIMIT_REACHED` or `LANGUAGE_PAIR_MISMATCH`.

`pages/CoursePage.tsx` shows the lesson rows with four muted buttons and keeps the course title but not its languages. `pages/AssignStudentDialog.tsx` is the nearest dialog: one loaded select, phases, retry in the foot and recovery from a 404. `listCourses()` reads every page, and since #866 a malformed course rejects the whole list.

## Goals / Non-Goals

**Goals:** one dialog flow on the course page; the course picking logic reusable by #595.

**Non-Goals:** no `CoursePickerField` component, no lesson or part picker, no backend change.

## Decisions

1. **API.** `copyLesson(targetCourseId, sourceLessonId)` in `api/lessons.ts`, returning `toLesson` of the answer.
2. **Hook `pages/useMatchingCourses.ts`.** It takes the current course id and loads `listCourses()` when the dialog mounts. It returns the phase (loading, ready, error), the matching courses (same instruction and target language, `null` equal to `null`), the current one first and the others in the API order, and reload and retry. A list without the current course tells the owner the current course is gone. A sequence counter drops late answers. The dialog renders the `Select` itself. Alternative: a picker component, rejected because its shape depends on pickers of #595 that do not exist yet.
3. **Dialog `pages/CopyLessonDialog.tsx`**, built on `Dialog`, `Form`, `FieldSpace`, `Select`, `useSubmit` and `useFieldErrors`, with the focus rules of `AssignStudentDialog` (first focus on Cancel, then the select; retry keeps focus). The dialog title carries the lesson title.
4. **Telling the two 404s apart.** The backend answers them alike, so the dialog reads the course list again, once, inside the running submit (it stays busy), and classifies in this order:
   1. the current course is not listed: the current course is gone (this covers "both courses gone");
   2. else the chosen course is not listed: the target is gone;
   3. else the source lesson is gone. A copy into the current course that answers 404 lands here.

   The banner of a gone target names the chosen course by its title (`coursePicker.gone`), also when it is classified after a retry: "this course" in the same dialog means the open one.

   If the chosen course and the lesson are both gone, the first answer reports the course and the next press reports the lesson. The lesson list is not read for the classification; it is reloaded when the dialog closes (D5).
5. **That read fails.** The dialog cannot tell which end is gone, so it shows its own load-error state with "Try again" (the state of a failed first load) and classifies after a successful retry. "Cancel" leaves the rows as they are. Alternative: a generic banner over the select, rejected because the select would offer a list that may hold a deleted course.
6. **The page after the lesson is gone.** Closing the dialog runs the existing gone flow of the page (`dropGone` then `load()`, as for a rename answered 404): the status "This lesson no longer exists. The list has been updated.", focus on a neighbour. A failed reload there is the page's existing load alert (R7-S11).
7. **Success.** Current course: as `onCreated` (`supersedeLoad()`, insert at `position`, no reload). The row is inserted into the current list, not the list of the time of the press, and an entry with the same id is replaced, because a load may answer while the copy is in flight. Other course: only the status, with the link under it. The link passes `{title, userId}` in the link state, so the `h1` shows at once. Focus goes back to the row's "Copy" through `returnFocusTo`.
8. **Page wiring.** "Copy" honours `blocked()` and `clearStatuses()`. The new dialog state joins the dialogs that the students' 404 closes and the condition of the pending-focus effect. A late answer after `stale()` does nothing.
9. **Errors.** A 409 `LESSON_LIMIT_REACHED` shows a banner of the dialog that names the chosen course, not the generic key. Every other failure shows `errorMessage(failure, t)`, so `LANGUAGE_PAIR_MISMATCH` falls back to the generic text.

No new dependency. No Flyway migration.

## Existing tests the fifth button changes

Found by grep for the row button names and counts; to be updated with the change, without weakening what they check.

| File | Test | Change |
|---|---|---|
| `frontend/src/pages/CoursePage.test.tsx` | `[web-content-structure/R5-S2]` | the list of row buttons gets "Copy" |
| `frontend/src/pages/CoursePage.test.tsx` | `[web-content-structure/R8-S1] The page and dialogs read in Russian` | «Копировать» in the names and in the `slice(0, 4)` list (becomes 5) |
| `frontend/e2e/lessons.spec.ts` | `[web-content-structure/R5-S9]` | `toHaveCount(4)` becomes 5 |
| `frontend/e2e/lessons.spec.ts` | `[web-content-structure/R8-S2]` | comment "four row buttons"; assertions stay |
| `frontend/e2e/lessons.spec.ts` | `[web-content-structure/R8-S3]` | the tab order list gets "Copy: …" in both rows; the 28 Tab steps may need more |
| `frontend/e2e/courseStudentsFit.spec.ts` | `[web-course-students/R2-S3]` | the lesson rows order list gets "Copy: …"; the 38 Tab steps may need more |

The other tests that press course-page row buttons find them by name and do not count them.

## Risks / Trade-offs

- [The answer is lost after the server committed, and a second press makes a second copy] → accepted; the duplicate is visible and deletable.
- [A copy into the current course while an older list load is pending drops the new row] → `supersedeLoad()`, as for a created lesson.
- [A list load answers while the copy is in flight, and the insert overwrites the newer list or shows the copy twice] → insert into the current list and replace an entry with the same id (D7).
- [Five Russian buttons take their own line more often] → the existing `primary-fit` table and `ButtonRow` wrap; live checks at 360, 1024 and 1280.
- [On a long list the success banner (above the table) or the appended row (below) can be out of view, and a second press would make a second copy] → accepted; no scroll and no focus change, as for the other row actions.
- [A native select clips a long course title] → the browser's behaviour; the full title is in the banner and the link.

## UI design

### Screens touched

The teacher's course page `/teacher/courses/{courseId}` (lesson rows, the status area) and the new copy dialog on it.

### Layout (desktop and 360 px)

- Course page, desktop: the existing `primary-fit` table; the five buttons on one line beside the title at 1280 in both languages; on their own line under the title in `ru` in a main container of 72rem or less.
- Course page, 360: the buttons under the number and title, wrapping to two lines or more.
- Dialog: `--dialog-width`, foot buttons right-aligned; at 360 the foot is stacked with Cancel first.

```
+ Copy “Greetings”                                [x] +
| Students do not see the copy until you open it      |
| for them.                                           |
| Course                                              |
| [ English B1 (this course)                      v ] |
|                             [Cancel] [Copy lesson]  |
+-----------------------------------------------------+
```

### States per screen

| State | What shows |
|---|---|
| Dialog, loading | body line; "Loading…" in `FieldSpace`; submit disabled; focus on Cancel |
| Dialog, load error | body line; danger banner in `FieldSpace`; "Try again" (secondary) in the primary's place, `ariaDisabled` while retrying |
| Dialog, ready | body line, select with the current course, Cancel and "Copy lesson" |
| Dialog, busy | body line; "Copying…" at the reserved width; select, Cancel and close disabled; Escape blocked |
| Dialog, lesson limit or other failure | body line; danger banner above the foot; select usable; a choice change clears the banner |
| Dialog, target gone | body line; banner; select with the placeholder; a submit with no choice shows the field error |
| Dialog, lesson gone | no body line; banner; no select; foot holds only "Close" (focused) |
| Page, success | success banner; for another course a text link under it |
| Page, lesson gone after close | the existing danger status and the reloaded list |
| Page, current course gone | the existing not-found state |
| Empty | none: a course with no lesson has no "Copy", and the current course is always offered |

### Copy (i18n keys and text)

`lessons.copy.*` goes after `lessons.rename`; `lessons.copied` and `lessons.copiedTo` after `lessons.renamed`; `coursePicker.*` is a new top-level block right before `lessons`. In `ru.json` a one-letter word is followed by U+00A0 ("В курсе", "в конец", "в курс"). The status "lesson gone" after close reuses `lessons.errors.gone`; "Loading…" and "Try again" reuse `ui.*`.

| key | en | ru |
|---|---|---|
| lessons.copy.action | Copy | Копировать |
| lessons.copy.actionFor | Copy: {{title}} | Копировать: {{title}} |
| lessons.copy.title | Copy “{{title}}” | Копировать урок «{{title}}» |
| lessons.copy.body | Students do not see the copy until you open it for them. | Ученики не увидят копию, пока вы не откроете её для них. |
| lessons.copy.submit | Copy lesson | Копировать урок |
| lessons.copy.submitting | Copying… | Копирование… |
| lessons.copy.cancel | Cancel | Отмена |
| lessons.copy.close | Close | Закрыть |
| lessons.copy.limit | “{{course}}” has reached the lesson limit. Choose another course or delete a lesson there. | В курсе «{{course}}» достигнут предел числа уроков. Выберите другой курс или удалите там урок. |
| lessons.copy.gone | This lesson no longer exists. | Этого урока больше нет. |
| lessons.copy.openCourse | Open “{{course}}” | Открыть курс «{{course}}» |
| lessons.copied | Lesson “{{title}}” copied to the end of this course. | Урок «{{title}}» скопирован в конец этого курса. |
| lessons.copiedTo | Lesson “{{title}}” copied to “{{course}}”. | Урок «{{title}}» скопирован в курс «{{course}}». |
| coursePicker.field | Course | Курс |
| coursePicker.current | {{title}} (this course) | {{title}} (этот курс) |
| coursePicker.placeholder | Choose a course… | Выберите курс… |
| coursePicker.required | Choose a course. | Выберите курс. |
| coursePicker.loadFailed | Your courses could not be loaded. | Не удалось загрузить список курсов. |
| coursePicker.gone | “{{course}}” no longer exists. The list has been updated. | Курса «{{course}}» больше нет. Список обновлён. |

### Accessibility (focus order, keyboard, aria-*)

- Row order: title link, Rename, Copy, Up, Down, Delete. The button's accessible name is "Copy: <title>".
- Dialog order: close, select, Cancel, Copy lesson. Native `<dialog>`; Escape closes an idle dialog and is blocked while busy.
- First focus: Cancel while loading, then the select. Failure: the submit button. Target gone and missing choice: the select. Lesson gone: "Close". Load error after a submit: "Try again".
- Focus returns to the row's "Copy" on success, Cancel and Escape; after a lesson gone, to a neighbour's "Rename", else "Add lesson"; if a list reload dropped the row while the dialog was open, Cancel or Escape puts it on "Add lesson"; never `<body>`.
- Select: `aria-required`; field error with `aria-invalid` and `aria-describedby`. Submit busy: `aria-busy`. Danger banners `role="alert"`; the success status region stays mounted.

### Components and tokens

All existing: `Dialog`, `Select`, `FieldSpace`, `Form`, `StatusMessage`, `Text`, `TextLink`, `Button`, `ButtonRow`, `DataTable`. No new component in `src/ui`, no new token, icon or CSS; pages set no `className`.

### Visual plan

Course page, lesson rows

- Primary: header "Add lesson" (unchanged). Secondary: lesson title link. Tertiary: five muted word buttons "Rename", "Copy", "Up", "Down", "Delete" (`Button variant="muted"`, `ariaLabel` actionFor).
- Layout: existing `primary-fit` DataTable and `ButtonRow flush`; 1280: one line beside the title in both languages; 64rem to 72rem container in `ru`: own line under the title; 360: under the title, wrapping to two lines or more.

Course page, after a copy

- Existing success `StatusMessage`; for another course a `Text` with `TextLink` directly under it. Same course: the row appears last, no scroll or highlight.

Dialog, ready

- `Dialog` (`--dialog-width`): title (`--text-large`, wraps), muted-weight body `Text`, `Select` "Course", foot "Cancel" (secondary) then "Copy lesson" (primary).
- One decision, nothing else: no lesson count, no language line (every option has the same pair).

Dialog, loading and load error

- The body line "Students do not see the copy…" shows in every dialog state but lesson gone (also ready, busy, limit, generic, course gone).
- `FieldSpace` holds "Loading…" or the danger banner, so title and foot do not move; primary disabled while loading, replaced by secondary "Try again" (`ariaDisabled` while retrying) on error.

Dialog, busy

- Submit shows "Copying…" at the reserved width; select, Cancel, close disabled.

Dialog, errors

- Limit or generic: danger banner above the foot, select stays usable, choice change clears the banner.
- Target gone: banner above the foot, select with placeholder; no choice: field error under the select.
- Source gone: no body line; banner, foot holds only secondary "Close" (focused); no select.

Tokens and components: all existing (`Dialog`, `Select`, `FieldSpace`, `Form`, `StatusMessage`, `Text`, `TextLink`, `Button`). No new token, component, icon or CSS; pages set no `className`.

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/teacher/courses/{id}`, teacher, `en` and `ru`, 360 | rows with five buttons and a long Cyrillic title | phone and locale |
| same, `ru`, 1024 and 1280 | where the Russian actions sit | other width and locale |
| same, `en` and `ru`, 360 | dialog ready with a 200-letter course title (native select clips it) and lesson title in the dialog title | phone |
| same, `ru`, 360 | limit banner and source-gone state | phone, long copy |
| same, `ru`, 1280 | dialog ready; success banner plus link to another course | locale |
| same, `en`, 200% zoom | dialog | zoom |

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- design-code.md#Components/Dialog: "Native `<dialog>`: width `min(var(--dialog-width), 100% - 2 * var(--space-group))` ... Head: the title (h2) and a close icon button ... foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow. The safe choice comes first ... First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields."
- design-code.md#Components/Dialog: "A dialog whose body is one loaded field keeps its height between loading, ready and load error: its body keeps the height of the field or of a two-line banner, whichever is taller, and a load error's "Try again" takes the primary's place in the foot."
- design-code.md#Components/Fields: "Select: native `<select>` with `appearance: none` and an inset chevron icon"; "A field is a label (600), the control, an optional hint ... and an error".
- design-code.md#States: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change". "Error: an input gets a ... `--color-danger-text` border ... and the message below it ...; `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner."
- design-code.md#States: focus is `:focus-visible` outline, never `outline: none`; the focus-keeping pending retry uses `aria-disabled="true"`, no native `disabled`.
- design-code.md#Buttons, icons and tooltips/Button roles: "Primary: accent fill ...; one primary per group. Secondary: surface fill, control border." "Edit actions on part and item heads (Rename, Up, Down, Delete) are words only, in muted text colour". "Form buttons, primary buttons, dialog footer buttons ... keep their text."; the dialog submit has no icon.
- design-code.md#Components/Banner: "Error banners are `role="alert"`; success and neutral banners are `role="status"`." (`StatusMessage`: keep the success element always mounted.)
- design-code.md#Components/Data table: "A fifth shape serves the course screen's lesson list: Title ... and Actions (four muted word buttons: Rename, Up, Down, Delete ...)" (to become five); "In Russian the row buttons ... sit under the title or the name when the main container is 72rem or less (at 64rem and wider)."; narrow: "the number and the title, then the four buttons on their own line, on two lines in Russian when needed".
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- design-code.md#Accessibility: "A pending request keeps the dialog open. With the tooltip hidden, Escape closes an idle dialog and returns focus to its opener." "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element". "When the pressed control disappears, focus moves to a named target, never to `<body>`".
- design-code.md#Copy and languages: "UI copy is neutral, sentence case, second person, no apologies"; ru: "action buttons are verbs in the infinitive"; "A busy label on a button is a noun too"; "No «пожалуйста»"; "a one-letter word is followed by a non-breaking space"; «» quotes; always ё.
- project-rules.md#Base rules: tokens only; "pages in `frontend/src/pages/` import no CSS and set no `className`"; "Buttons never touch fields, cards or each other."
- project-rules.md#Resolved conflicts: C7 "Native elements first ... Never add key handlers to a `<button>`"; C10 "A message says what happened and how to fix it."; C9 controls use `--control-height`.
- checklist.md#Forms: "Submit button stays enabled until request starts"; checklist.md#Content Handling: "User-generated content: anticipate short, average, and very long inputs".

### Shot list

Desktop 1280x800, `en`, by `.agents/zshots.md`; `ru` and 360 px are live-check items.

| # | File | Shot | Reason |
|---|---|---|---|
| 1 | `course-copied-other.png` | full: course page after a copy into another course | five row buttons, banner and link |
| 2 | `copy-dialog-ready.png` | full: dialog ready, current course preselected | the new dialog |
| 3 | `course-copied-same.png` | full: course page after a copy into the current course | the row appended last and its banner |
| 4 | `lesson-row.png` | crop: one lesson row, with a "before" crop | the look of the row changes |
| 5 | `copy-dialog-load-error.png` | crop: load error with "Try again" | dialog state |
| 6 | `copy-dialog-limit.png` | crop: limit banner | dialog state, long message |
| 7 | `copy-dialog-gone.png` | crop: lesson gone with "Close" | dialog state with another foot |
| 8 | `copy-dialog-course-gone.png` | crop: target gone, banner, placeholder and field error "Choose a course." | dialog state with a field error |
| 9 | `copy-dialog-loading.png` | crop: loading | dialog state |
| 10 | `copy-dialog-busy.png` | crop: busy, "Copying…" | dialog state |

The generic failure has no shot: it shares the layout of the limit banner (6).

## Decisions to check (for the PR)

### Engineer must look

`.agents/design/design-code.md` is not edited by this change. To be proposed there:

- "Components", "Data table", the lesson list shape: replace "four muted word buttons: Rename, Up, Down, Delete" with "five muted word buttons: Rename, Copy, Up, Down, Delete".
- The same paragraph: replace "(four on the lesson list, Unassign on the students rows)" with "(five on the lesson list, Unassign on the students rows)".
- The same section, the "Narrow" bullet: replace "lesson list: the number and the title, then the four buttons on their own line, on two lines in Russian when needed" with "lesson list: the number and the title, then the five buttons on their own line, wrapping when needed".
- "Layout and screens", the course screen bullet: replace "each row has Rename, Up, Down and Delete as muted words" with "each row has Rename, Copy, Up, Down and Delete as muted words".

### Routine

- A course list that cannot be read after a 404 shows the dialog's load error with "Try again" (Clarification 9).
- After "Close" on a gone lesson the page shows the existing "This lesson no longer exists. The list has been updated." (Clarification 10).
- The two identical 404s are told apart by one read of the course list, not of the lesson list (Clarification 11).
- The success banner or the appended row can be out of view on a long list; no scroll and no focus change (Clarification 12).
