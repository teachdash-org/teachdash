# Design

## Context

See proposal.md, "Why" and "Clarifications". Answers R17 and R18 already return the counts; this change only reads and shows them. The issue defines the scope: one feature, the same counts on the teacher's and the student's lesson list, so both pages are in one change.

## Goals / Non-Goals

**Goals:** the four counts per lesson and the total on the teacher's `StudentLessonsPage` and the student's `StudentCoursePage`, with loading, failure and retry of the progress request that never hide or block the list.

**Non-Goals:** backend changes, a refresh after Open or Close (RD12), a new column, a chart or percentage, a new token, a new dependency, a Flyway migration.

## Decisions

- **Client.** New `frontend/src/api/progress.ts` with the types `ProgressCounts` (`answerable`, `correct`, `wrong`, `unchecked`, `unanswered`), `TeacherProgress` (`lessons` with `lessonId`, `title`, `position`, `open` and the counts; `total`), `StudentProgress` (the counts optional on a lesson) and the two functions `getStudentProgressForTeacher(courseId, studentId)` and `getMyProgress(courseId)`, both through `apiRequest` with its default session handling (RD14). The client converts the JSON number `lessonId` to a string (`String(lessonId)`), as `api/lessons.ts` does for the list ids, so a row and its entry match by the same type. The JSON field `wrong` is shown as "Not correct", `unchecked` as "Waiting for the teacher", `unanswered` as "Not answered".
- **Own non-blocking effect.** Each page sends the progress GET in the same moment as the lessons request (not after its answer), in its own effect with its own load sequence, as the title lookup of `StudentCoursePage` does. The list never waits for it and its failure never reaches the list's states. The progress state is `loading | ready | failed`; it is shown (loading line, error, total, counts) only while the list is shown with at least one lesson. While the list is held, failed, empty, not found or not assigned, a progress answer that arrives is kept and shown when the list arrives, and nothing of it is shown otherwise; when a later reload turns the list into the not-assigned or not-found state, the total and the counts go with the table. The request is sent again with the list's "Try again" (RD10) and alone with the progress "Try again".
- **Counts by id.** A map `lessonId` to counts is built from the progress answer; a row takes its counts by its own id, and an id in only one answer gets nothing (RD11). A row has counts only when `answerable` is above 0. On the student's page the list's own open state decides: a row the list gives as closed shows none even if its progress entry has counts, and an open row shows counts when its entry has them; for a student's closed lesson the count properties are absent anyway. The total is shown when `total.answerable` is above 0.
- **Component.** `src/ui/ProgressCounts` renders the `<ul>` of four items from a counts object and a `size` (`small` for rows, `base` for the total); the page passes the words from i18n and the component formats numbers with `Intl.NumberFormat` of the UI language. The total is the component plus its label.
- **Placement.** Teacher: `DataTableRow`'s existing `detail` slot, with one rule in `DataTable.module.css` indenting the detail of a numbered row to the title (RD1). Student: a new optional `counts` prop on `ShortLinkStatusRow` renders a sibling line in the `<li>` (RD2).
- **Retry focus.** The progress "Try again" uses `focusUnmoved` (the helper of the other pages): on success focus goes to the `h1` only when it was on the removed button or nowhere; on failure it stays on the button.
- **i18n.** New keys `courseProgress.unanswered`, `courseProgress.total.teacher`, `courseProgress.total.student`, `courseProgress.loading`, `courseProgress.loadFailed`; the existing `studentLesson.result.correct`, `.wrong`, `.unchecked` and the button "Try again" are reused (RD8).

- **Session.** A 401 on a progress GET (also on the retried one) ends the session and a 403 shows the progress error, as for every other GET of the pages (RD14).
- **Design source.** The one line about the counts line for `design-code.md` ("Short link list", "Data table") is not written in this change; it was sent as a point on issue #816.

## Existing tests this change edits (RD13, engineer must look)

The two pages now make a second GET, so the mocks of their tests need a progress route; nothing else changes.

- `frontend/src/pages/StudentLessonsPage.test.tsx`: its `backend()` mock answers unknown URLs 500; it gets a route for `/progress` answering a valid progress body by default (a test of the scenarios overrides it).
- `frontend/src/pages/StudentCoursePage.test.tsx`: its mock answers unknown paths 401 `UNAUTHENTICATED`, which would end the session; it gets a route for `/progress`.
- Rule: no assertion is removed and no THEN is weakened. Call-count assertions are keyed by path and are expected unchanged. The e2e specs that open these two pages (`studentLessonsFit`, `studentCourses`, `russianFit` and similar) run against the real backend, which already has the endpoints; the implementer runs them and names any edit under the same rule.

## Risks / Trade-offs

- [Rows grow when the counts arrive late, and a teacher's Open or Close button can shift under the pointer] -> accepted by design-code "States" (a list of unknown height reserves no space); the progress request starts together with the list's.
- [On the student's page the hover fill and the focus ring cover the link row only, not the counts line] -> accepted, it keeps the link's name as R2-S1 says.
- [Counts could be read as the count of open lessons that R3-S1 of web-course-students excludes] -> the requirements say that they count results.
- [Counts can go stale after the student answers elsewhere or the teacher marks results] -> accepted, the page loads them once per visit (RD12); a reload shows the new numbers.
- [Russian words are long («Ждёт проверки учителем 12»)] -> items wrap, never truncate; checked at 360 px and in the live check.

## Tests

Vitest: the `api/progress.ts` client (paths, optional properties), `ui/ProgressCounts` (items, order, zero, `aria-hidden` icon, number formatting) and both pages (every scenario of R11, R12 and R13-S1; held and failing requests with fake responses). Playwright (desktop-chromium, `--workers=2`): one e2e of each page with real counts for R11-S1, R11-S5, R12-S1, R12-S5 and the 360 px, keyboard and 200% zoom scenarios of R13 in both languages. No `--grep-invert` is needed beyond the existing `zshots` rule while that spec exists.

## UI design

### Screens touched

- Teacher: `StudentLessonsPage`, `/teacher/courses/:courseId/students/:studentId` (rows, total, loading and error slot).
- Student: `StudentCoursePage`, `/student/courses/:courseId` (open rows, total, loading and error slot).

### Layout (desktop and 360 px)

- Teacher row, desktop: the counts are a line in the primary cell under the title line, `--space-adjacent` below the title, starting at the title's left edge (after the position number); the badge, the link "Results" and the Open or Close button stay in place. One line at 1280.
- Teacher row, 360 and Russian: the row stays one column: title block (number, title, badge), the counts line (wraps to two or three lines, items never cut), then the actions on their own line. In Russian at a container of 64 to 72rem the actions stay on grid row 2 under the primary cell.
- Student open row: the link row as today; the counts line directly under it inside the same `<li>`, `--space-group` below, its left edge under the title (row padding plus `--icon-size` plus `--space-inline`); the divider belongs to the `<li>`. The closed row is unchanged. At 360 the band is full width as today and the counts wrap under the title.
- Total, both pages: one line, label then the items, wrapping; no box. Teacher: after the `h1`, before the status line, `--space-block` above the table. Student: in the intro block under the title bar, before the list. At 360 the label stands above the items.

```
Teacher, 1280                                   Student, 1280
Lessons of Anna Smith                           Greetings course
Total for the course                            Total for open lessons
(ok) Correct 4  (x) Not correct 1  ...          (ok) Correct 5  (x) Not correct 1  ...
Lesson                          Actions         
1  Greetings            Results  [Close]        Greetings   Open
   (ok) Correct 2  (x) Not correct 1 ...        (ok) Correct 2  (x) Not correct 1 ...
2  Numbers  [Closed]    Results  [Open]         Numbers     Closed (lock, muted)
   (ok) Correct 2  ...
3  Theory               Results  [Open]
```

### States per screen

- Loaded: rows with counts (`answerable` above 0), the total when `total.answerable` is above 0.
- Progress loading: the muted text "Loading progress…" in the total's slot, no spinner and no skeleton; the rows are visible without counts and fully usable; no reserved space.
- Progress error (any failure, 404 included): `ErrorWithRetry` (danger alert plus secondary "Try again") in the total's slot; rows unchanged; the pending retry is `aria-disabled` and dimmed as everywhere.
- List loading, list error, empty course, not assigned or not found: unchanged, and no progress state is shown.
- Disabled: only the progress "Try again" while its request runs.
- Success of a retry: the error is replaced by the total and the counts.

### Copy (i18n keys and text)

| Key | en | ru |
|---|---|---|
| `courseProgress.unanswered` | Not answered | Без ответа |
| `courseProgress.total.teacher` | Total for the course | Итого по курсу |
| `courseProgress.total.student` | Total for open lessons | Итого по открытым урокам |
| `courseProgress.loading` | Loading progress… | Загрузка прогресса… |
| `courseProgress.loadFailed` | The progress could not be loaded. | Не удалось загрузить прогресс. |

Reused: `studentLesson.result.correct` (Correct / Верно), `.wrong` (Not correct / Неверно), `.unchecked` (Waiting for the teacher / Ждёт проверки учителем) and the existing "Try again" / «Повторить попытку».

### A11y (focus order, keyboard, aria-*)

- The counts are a `<ul>` of `<li>`; the icon is `aria-hidden`; word and number are text and read as "Correct 5". No `aria-label` per row and no `aria-describedby` on the link, so the link's name stays "Greetings Open" (R2-S1). The total's list is named by its label (`aria-labelledby`).
- Counts, totals and the loading line are not tab stops; the tab order of web-course-students R4-S3 and web-student-content R2-S2 is unchanged. The progress error's "Try again" comes in the total's place, before the table or list.
- The error is `role="alert"` (existing `ErrorWithRetry`); the loading line has no live region.
- Retry focus: success moves focus to the `h1` when it was on the removed button and nothing moved it; failure keeps it on "Try again"; moved focus stays moved (`focusUnmoved`).
- Numbers go through `Intl.NumberFormat` of the UI language.

### Components and tokens

- New component `src/ui/ProgressCounts` (list of four items, `size` small or base).
- New component `src/ui/ProgressTotal` (the total's label and its `aria-labelledby` counts list, used by both pages, since pages set no CSS of their own); and a shared rule in `ui/Page.module.css` (`.intro:not(:empty):has(+ ul)`: a block's distance between the student's intro with the progress line and the lesson list).
- Two small additions in existing components: `DataTable.module.css` (`.numbered + .detail` indent of `--control-height` plus `--space-inline`) and `ShortLinkList` (`counts` prop and its line).
- Reused: `ErrorWithRetry`, `DataTableRow` `detail`, icons `right`, `wrong`, `clock`, `todo`.
- Tokens, all existing: `--text-small`, `--text-base`, `--icon-size-small`, `--space-adjacent`, `--space-inline`, `--space-group`, `--space-block`, `--weight-strong`, `--color-success-text`, `--color-danger-text`, `--color-neutral-text`, `--color-text`, `--color-text-muted`. New tokens: none (no existing token changes, C5).

### Visual plan per screen and state

Item (both pages): icon in tone (`right` success, `wrong` danger, `clock` neutral, `todo` muted) plus a muted word plus a strong number (`tabular-nums`); zero counts in the same style; four items always, in the order correct, not correct, waiting, not answered; gap `--space-group` between items, `--space-adjacent` inside an item.

Teacher page, loaded, desktop 1280
- Hierarchy: `h1` (primary); the total line (secondary, `--text-base`, label 600); row title (existing); row counts (tertiary, `--text-small`); row buttons unchanged.
- Density: one extra `--text-small` line per row with counts; a row without answerable items keeps today's height.

Teacher page, narrow 360 and ru: as "Layout"; the total wraps the same way, label above the items.

Teacher page, progress loading and error: as "States"; the rows already visible without counts.

Student page, loaded, desktop
- Hierarchy: `h1` (primary); total (secondary, same as the teacher's); open row title or link (existing); counts line (tertiary).
- Closed row unchanged, no counts; the hover fill and the focus ring stay on the link row only.

Student page, 360 and progress loading or error: as the teacher page, in the intro block above the list.

### Live-check items

- Teacher, `/teacher/courses/:id/students/:id`, en and ru, 360 px: long Russian words in the counts, a 60-letter lesson title, a lesson with counts and the badge "Closed"; no horizontal scroll, counts wrap, order link "Results" then button unchanged. Reason: phone widths are not shot.
- Teacher, same route, ru, container 64rem to 72rem (window about 1100 px): the counts line above the actions row, no overlap. Reason: a width between the shot width and the phone.
- Student, `/student/courses/:id`, en and ru, 360 and 320 px: counts under open rows, the closed row unchanged, the tab bar does not cover the last row. Reason: phone, locale.
- Both pages at 200% zoom with counts of three digits. Reason: zoom is not shot.
- Both pages, keyboard and VoiceOver: the tab order is unchanged (counts are not stops); on the student page the link name read is still "Greetings Open" and the counts are read after it as a list. Reason: needs a real screen reader.
- Progress request held and failing (500) on both pages, en and ru: loading text, alert, retry focus (success to the `h1`; failure on the button; moved focus stays). Reason: states reached with a held or failed request.
- A student's closed lesson that has answers: no counts on the student's row and not in the total; the teacher sees the counts of that closed lesson. Reason: data state.
- A course whose lessons are all theory (`total.answerable` 0): no total and no counts. Reason: data state.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Direction`: "Status is never colour alone: success, neutral and danger always carry an icon and a word." "The accent is for actions and place, never for status."
- `design-code.md#Colour`: "Success is green and danger is red, because right and wrong are a domain convention; neutral is the blue-grey." Text pairs on surface, sunken, rail all pass 4.5:1.
- `design-code.md#Type`: "Never below `--text-small`. It is the size for hints, table headers, badges, ... metadata ...; student content is never small." "Numbers in columns and counters use `font-variant-numeric: tabular-nums`." Weights 400 and 600 only; hierarchy by size, weight, colour.
- `design-code.md#Space and shape`: "A box is a surface fill plus a divider; a card is not wrapped around everything." Parents lay children out with `gap`; components carry no outer margins. Spacing roles: adjacent inside a thing, inline between siblings, group inside a group, block between blocks.
- `design-code.md#States`: "Page loading is the text 'Loading…' in the page body, with no spinner or skeleton ... A list of unknown height reserves no space: the content grows downward." Error: a danger banner with a way to retry; "Empty: text that says what is missing ... no image assets". Pending retry: `aria-disabled`, focus stays on it.
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never `<body>`"; "Icons that carry no information are `aria-hidden`"; error banners `role="alert"`.
- `design-code.md#Components/Data table`: the lesson list is the fifth shape (Title, Actions; position slot before the title; Russian actions under the title at a container of 72rem or less); narrow rows are blocks, actions on their own line.
- `design-code.md#Components/Short link list`: an open lesson row is a link (accent, 600), a closed row muted with `lock` and "Closed"; rows have `--radius`; on phones a full-width band with dividers.
- `design-code.md#Icons`: "`right`, `wrong`, `clock` are answer results; `todo`, `send`, `right` are homework status"; inline SVG from `src/ui/icons`, `--icon-size-small` inside badges and small text; decorative icons `aria-hidden`.
- `design-code.md#Copy and languages`: ru formal «вы», neutral, sentence case, «…» ellipsis, non-breaking space between a number and its unit, text wraps and is never truncated; "Labels are not shortened to fit".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping".
- `project-rules.md`: C1 sentence case; C3 tokens only, reuse first; C5 no change of existing tokens; C10 neutral, second person, no apologies, say what happened and how to fix it; C14 empty states are text plus a `src/ui` action; base rules: pages import no CSS and set no `className`, use `src/ui` components, no inline styles.
- `refactoring-ui.md#1. Visual hierarchy`: combine levers, do not multiply; labels are secondary (muted), values emphasised; here the figure is emphasised by weight and colour, not size, to stay quiet in a list.
- `refactoring-ui.md#4. Colour`: "Never convey meaning by colour alone: add text or an icon."
- `refactoring-ui-patterns.md#Text wrapping and truncation`: do not truncate important information; flex children need `min-width: 0`.
- `critique-rubric.md#Checklist`: chunking up to 4 items per group; "Empty, loading and error states keep the layout steady" (`visual-criteria.md#6. Density`) is met by one slot that holds loading, error and total in the same place.
- `visual-passes.md#Quieter`: let neutrals do more of the work; colour as an accent; avoid everything loud.
- `checklist.md`: numerals for counts, numbers through `Intl.NumberFormat`, loading text ends with `…`, text containers handle long content, headings hierarchical.
- `accessibility.md`: native elements first; no keyboard traps; contrast 4.5:1 text and 3:1 icons; reflow at 360; screen-reader names carry the visible text (WCAG 2.5.3).

### Shot list

Desktop 1280x800, en only.

Full screens (after):
1. Teacher lessons page with the total and rows: one open lesson with counts, one closed lesson with counts and the badge "Closed", one lesson without answerable items. Reason: main screen of R11.
2. Student course page with the total, two open rows with counts, one closed row. Reason: main screen of R12.

Element crops (after):
3. Teacher row with counts, numbered, title and Results and Open buttons (indent alignment, baseline), and next to it a row with a zero count ("Not correct 0" in the same look).
4. Student open row with its counts line, the link row hovered (the fill covers the title row only), and a second crop with the keyboard focus ring.
5. Total line crop (teacher) with the label and the four items.
6. Progress loading crop (total slot, rows below without counts), teacher page.
7. Progress error crop (alert and "Try again"), student page.
8. Progress error crop, teacher page (alert in the total's slot, rows below).
9. Pending retry crop (the "Try again" `aria-disabled` and dimmed), student page.
10. Progress loading crop, student page (line in the intro block, rows below without counts).
11. Total line crop, student page ("Total for open lessons" with the four items).

Before (crops only, same data without counts): 12. teacher page top (`h1` to the second row); 13. student page top. Reason: the look of both lists changes.

No phone or Russian shots: the phone Playwright assertions and the live check cover them.
