# Design

## Context

See `proposal.md`. The endpoints exist (#434, `vocabulary` R4, R5, R9); the student read is `GET /api/teacher/students/{studentId}` (`active`, `nativeLanguage`). The student's page is `pages/VocabularyPage.tsx` with `useVocabularyList`, `useVocabularyCourses`, `VocabularyDialogs.tsx` and `api/vocabulary.ts`.

## Goals / Non-Goals

- Goal: one screen for both roles, the student page unchanged for its user and its tests.
- Non-goal: anything for #592 beyond a header that can take a second action.

## Decisions

### A shared screen with parameters

The body of `VocabularyPage` (grouping, columns, search, pager, rows, marker, dialogs, messages, focus after removal, `LiveStatus`) moves to a shared screen; two thin pages use it. Rejected: a second page copying the JSX (about 300 duplicated lines, two places for #592).

| Parameter | Student | Teacher |
|---|---|---|
| list (stable identity) | `listVocabulary` | same parser, base `teacher/students/{id}/vocabulary` |
| create, update, remove | current exports | same base |
| courses loader (stable): `{courses, nativeLanguage?, student?: {name, active}}` | `listMyCourses`, language from the session | student read and courses read |
| title and way back | `rail.dictionary`, none | "Dictionary for {{name}}", "Students" |
| extra header action and hint | "Practise" (gets `{total, query, searched, canAdd}`) | none |
| lead line | none | language line |
| badge per entry | teacher entries only | both |
| copy | `vocabulary.*` | `teacherVocabulary.*` |
| translation label of the add dialog | "Translation" | "Translation (<language>)" |
| add disabled with its hint | no | deactivated (wins over no course) |
| add dialog alert after a re-read | as today: "This course is no longer available" after a 404, the translation refusal after a 409 `TRANSLATION_NOT_APPLICABLE` | the same, but the deactivated hint when `student.active` is false |
| not found | ignored | swaps to `NotFoundPage` |

- `useVocabularyCourses` takes the loader in place of its three `listMyCourses` calls and reports `notFound`. A failure of either teacher read is one failed courses read; a 404 of either is `notFound`, also on a retry and on the dialog's re-read. The load, the retry and the re-read all keep `nativeLanguage` and `student` (the re-read also returns the offered courses and `student` to the dialog): the title takes `student.name`, the hint and the dialog `student.active`, the language line and the dialog's label and `lang` `nativeLanguage`.
- `useVocabularyList` adds `notFound` for a 404 of the newest load; `loadError` stays as it is, so the student page does not change.
- A list or loader built inline on each render would reload in a loop: both are stable per `studentId`, and the teacher page is keyed by `studentId`.
- The `NotFoundPage` swap focuses its h1 itself (`AppFrame` moves focus on view changes only).
- The name comes from `ownLinkState(location.state, userId).studentName`, then the student read, as on the homework page.
- `api/vocabulary.ts`: a base path for the four CRUD functions; the practice functions stay student-only; it also gets the teacher's courses read (`.../vocabulary/courses`). `api/teacherStudents.ts` gets `getStudent` with `active` and `nativeLanguage`.
- `ButtonLink` gets `rowAction`: the `rowAction` class of `Button` and the label wrapped as `Button` wraps it, else the label loses the row alignment.

No new dependency. No Flyway migration.

## Changed existing tests

No assertion is dropped or weakened.

| File | Tests | Why |
|---|---|---|
| `frontend/e2e/students.spec.ts` | [web-teacher-students/R2-S1] | one more Tab stop ("Dictionary") between "Add student" and "Password reset link"; assert it |
| `frontend/e2e/students.spec.ts` | [web-teacher-students/R5-S13] | also checks the link's icon, word and fit |
| `frontend/e2e/studentsHomework.spec.ts` | [web-homework/R17-S1] (row count of 1) and [R17-S5] (table count of 0), [R18-S2], [R18-S4], [R18-S5] | they count or index every link of a row or table: narrow to the count links (the name cell) |
| `frontend/e2e/studentsHomework.spec.ts` | [web-homework/R18-S3] | the stops include each row's "Dictionary"; the count of links is narrowed to the count links |
| `frontend/src/pages/StudentsHomework.test.tsx` | [web-homework/R17-S2], [R17-S3], [R18-S1] | the same: links of a row narrowed to the name cell |

Expected to pass unchanged: the [web-teacher-students/R3-S2] tests (`students.spec.ts`, `StudentsPage.test.tsx`; the link stands before the button they start from), `StudentsPage.test.tsx` R2-S1 and R5-S1, `studentsJoinLink.spec.ts`, `rail.spec.ts`.

Student page, must pass unchanged: `pages/VocabularyPage.test.tsx`, `e2e/vocabulary.spec.ts` (its [R1-S8], [R3-S14], [R9-S2]), `e2e/practice.spec.ts`, `api/vocabulary.test.ts`, `PracticePage.test.tsx`. `VocabularyPage.test.tsx` fakes `student/vocabulary*` paths, so the student's requests must keep their URLs.

## Text for `design-code.md` (not edited; PR block "Decisions to check")

In `#Buttons, icons and tooltips/Icons`, the "Meanings are fixed" paragraph does not name `book`. Add: "`book` is the teacher's "Courses" and the student's "Dictionary" rail items and the "Dictionary" row link on `/teacher/students`;".

## Risks / Trade-offs

- [PR #1093 (`ui-mail-links-students`, #526) also changes `pages/StudentsPage.tsx`, `api/teacherStudents.ts` and `e2e/students.spec.ts`] → keep the edits there small; the change that lands second resolves the conflicts. Its new R2 and R3 text and its R6 do not name the link; R7 is read with them. Its R6-S2, R6-S3 and R6-S9 Tab tests walk the row's stops and fail by one stop once both land: the change that lands second adds the "Dictionary" stop.
- [`book` also means "Courses" on the teacher rail] → accepted: it is the student's Dictionary icon, and no new icon is drawn.
- [Three row actions may crowd the name column: in English at 1280 a long email (44 characters in the test) already wraps to two lines; Russian at about 1232-1300 px is not measured] → live check.
- [A duplicate 409 reveals that a word the teacher cannot see exists] → backend behaviour (`vocabulary` R5); the copy explains it.
- [Leaving by "Dictionary" while a reset link is being created loses that link] → as rail links already do.
- [Count links now share the row with another link] → R18 tests narrowed, spacing of count links still measured against every target.

## UI design

### Screens touched

`/teacher/students` (the row) and the new `/teacher/students/{studentId}/vocabulary` with its add, edit and delete dialogs. `/student/vocabulary` looks and behaves as before.

### Layout

```
1280                                                360
rail | < Back: Students                             [<] Students
     | Dictionary for Anna Smith  3   [+ Add word]      Dictionary for Anna Smith
     | Translations are in Russian, ...             3   [+ Add word]
     | [search........]            Page 1 of 3      Translations are in ...
     | Food                                         [search.....]
     | English B1                                   Food / English B1
     |  apple [Added by you] [Learned]  Edit Delete  apple [Added by you]
     |  яблоко / sentence / English - Russian        яблоко ... / Edit Delete
```

### States per screen

- Students row: the link is always enabled.
- Loading: h1 ("Dictionary" or the passed name), search, "Loading…"; "Add word" disabled, no hint, no language line. While the student or courses read is pending, one blank line, hidden from assistive technology, holds the place of the language line, so at widths where that line fits on one line the list does not move when it arrives (where it wraps, as at 360, the list moves by one line); it goes if the read fails or no line comes. The student page holds nothing.
- Empty: the teacher's empty sentence; "Add word" stays; no table or pager.
- Empty search: "No words match “x”." and "Clear search".
- Error: `ErrorWithRetry` "The dictionary could not be loaded."; separately "The student's courses could not be loaded." (also for a failed student read).
- Disabled: "Add word" with the no-course hint or the deactivated hint under the header.
- Success / gone: one status banner under the header.
- Not found: the standard page, frame kept.
- Dialogs: as `web-vocabulary` R2 and R3; busy "Adding…", "Saving…", "Deleting…". A deactivation found while the add dialog is open: the hint as the dialog's alert, only "Cancel". Whenever a re-read offers no course, the dialog keeps the "Course" select, empty but for its placeholder, as on the student page.

### Copy

| Key | en | ru |
|---|---|---|
| `students.dictionary.label` | Dictionary | Словарь |
| `students.dictionary.aria` | Dictionary: {{name}} | Словарь: {{name}} |
| `teacherVocabulary.title` | Dictionary for {{name}} | Словарь ученика: {{name}} |
| `teacherVocabulary.titleFallback` | Dictionary | Словарь |
| `teacherVocabulary.back` | Back: Students | Назад: Ученики |
| `teacherVocabulary.addedByYou` | Added by you | Добавлено вами |
| `teacherVocabulary.addedByStudent` | Added by the student | Добавлено учеником |
| `teacherVocabulary.language` | Translations are in {{language}}, the student's native language. | Перевод — на родной язык ученика: {{language}}. |
| `teacherVocabulary.translationLabel` | Translation ({{language}}) | Перевод ({{language}}) |
| `teacherVocabulary.empty` | No words for your courses yet. Words you add, and words {{name}} adds in your courses, appear here. | Слов для ваших курсов пока нет. Здесь появятся слова, которые добавите вы, и слова, которые на ваших курсах добавит ученик: {{name}}. |
| `teacherVocabulary.emptyUnnamed` | No words for your courses yet. Words you add, and words the student adds in your courses, appear here. | Слов для ваших курсов пока нет. Здесь появятся слова, которые добавите вы или ученик на ваших курсах. |
| `teacherVocabulary.loadFailed` | The dictionary could not be loaded. | Не удалось загрузить словарь. |
| `teacherVocabulary.coursesFailed` | The student's courses could not be loaded. | Не удалось загрузить курсы ученика. |
| `teacherVocabulary.hint.noCourse` | To add a word, this student needs one of your courses with a target language other than their native language. | Чтобы добавить слово, ученику нужен ваш курс, изучаемый язык которого отличается от родного языка ученика. |
| `teacherVocabulary.hint.deactivated` | This student's account is deactivated, so words cannot be added. | Учётная запись ученика деактивирована, поэтому добавлять слова нельзя. |
| `teacherVocabulary.deleteBody` | The word is removed from the student's dictionary. This cannot be undone. | Слово будет удалено из словаря ученика. Отменить это нельзя. |
| `teacherVocabulary.added` | “{{word}}” added to {{name}}'s dictionary. You can find it under “Other words”. | Слово «{{word}}» добавлено в словарь ученика: {{name}}. Ищите в разделе «Другие слова». |
| `teacherVocabulary.errors.duplicate` | This student already has this word. If you don't see it in the list, it may belong to a course you don't teach. | У ученика уже есть это слово. Если его нет в списке, возможно, оно относится к курсу, который ведёте не вы. |
| `teacherVocabulary.errors.full` | The student's dictionary is full. Words need to be deleted before new ones can be added. | Словарь ученика заполнен. Чтобы добавить новые слова, нужно сначала удалить часть старых. |

The other texts reuse `vocabulary.*`; the title bar's parent line reuses `rail.students`. Language names come from `languages.*`. Keys go next to their own sections.

### A11y

Tab: back link, "Add word", search, pager, rows. Dialog focus and return as `web-vocabulary` R2, R3; duplicate row names are told apart by the word ("Edit: apple"). Icons are decorative. Disabled "Add word" is described by its hint. Content texts carry `lang`. Focus never falls to the body.

### Components and tokens

Reused: `Page`, `PageHeader` (`phoneTitleBar`, `back`, `reserveCount`), `BackLink`, `ButtonRow`, `Toolbar`, `SearchField`, `Pager`, `DataTable hideHead`, `VocabularyGroup`, `VocabularyEntryDetail`, `StatusBadge` (`alignBaseline`), `LearnedMarker`, `Dialog`, `ErrorWithRetry`, `StatusMessage`, `LiveStatus`. Changed: `ButtonLink` (+`rowAction`). New tokens: none.

### Visual plan

- Students row. Primary: name. Secondary: email, homework marker. Tertiary: "Dictionary", "Password reset link", "Remove" (quiet, `--text-small`, muted icon). Wide: in the actions track; Russian at main <= 72rem on their own line. 360: own block, wrapping with `--space-button-gap`. Density unchanged.
- Dictionary, ready. Back link; h1 with the muted count; primary "Add word" alone in a `ButtonRow`. Muted language line. Toolbar: search left, pager right. Level-2 lesson headings with a muted course line; rows: word (600), the "Added by" badge then the learned marker; translation, sentence, muted pair; "Edit" and "Delete" quiet. Density as the student dictionary.
- 360. Title bar: back button, parent "Students", wrapping h1; count and "Add word" below; badges wrap under the word; row actions on their own line.
- Loading, empty, search, error, disabled, not found: as "States per screen", in the look of the student page.
- Dialogs. As the student's; "Translation (Russian)"; refusal alerts above the buttons.

### Live-check items

- `/teacher/students` (teacher, en and ru) at 1024, 1240 and 1280: three row actions beside a long name with a homework marker; wrap and crowding (width and locale, not measured).
- `/teacher/students` (teacher, en) at 1280: the third row action narrows the name column, so a long email (44 characters in the test) wraps to two lines; check it reads well (width).
- `/teacher/students` 360, ru: actions stacked, join-link panel and link box still fit (phone).
- `/teacher/students/<id>/vocabulary` (teacher, en/ru) 360: long student name in the title bar, both badges plus learned marker, dialogs (phone, locale).
- Same route, ru 1280: title, badges, hints, messages (locale).
- Same route, other teacher's or removed student id, direct load and reload: not-found page, focus on h1 (state).
- Same route, student removed in another tab, then "Delete word": not-found, no dead retry (state).
- `/teacher/students/<id>/vocabulary` (teacher, a student of theirs with `users.active` set to false in the local database, as no backend path deactivates a student): disabled "Add word" with hint; edit and delete work (state).
- Browser Back from the dictionary to the list; Ctrl/Cmd-click "Dictionary" opens a new tab (behaviour).
- `/teacher/students` (teacher, en and ru) at 360 with homework count links and three row actions (phone, not a shot).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins
- `design-code.md#Direction`: "One accent, petrol `#155770`, used rarely, for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Tokens/Space (named by role)`: `--space-adjacent` "parts of one thing", `--space-inline` "siblings on one line", `--space-block` "between blocks", `--space-button-gap` "between buttons side by side".
- `design-code.md#States`: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... `aria-busy=\"true\"`, and its width does not change"; "Page loading is the text \"Loading…\""; "Empty: text that says what is missing and, where there is one, a `src/ui/` action"; "Error: ... A form-level error is a banner."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary ... one primary per group"; "Quiet: transparent"; "Admin row actions are icon + word at every width"; "Danger ... only for the destructive confirmation inside a dialog."
- `design-code.md#Buttons, icons and tooltips/Icons`: "`book`" is in the set; "Meanings are fixed"; "Never emoji (C16)."
- `design-code.md#Components/Badge`: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600"; tones neutral, success, danger.
- `design-code.md#Components/Dialog`: "The safe choice comes first"; "First focus skips the head close button and goes to the first field, or to the safe choice"; form errors above the footer, confirmation errors under the buttons.
- `design-code.md#Components/Page header`: "title and the count (muted) on the left, the page action on the right ... Below `64rem` the action sits under the title bar."
- `design-code.md#Components/Data table`: explicit ARIA roles; "Narrow: ... each row is a block ... the actions below"; "A search with no match shows muted wrapping text and a secondary \"Clear search\" button"; "`LiveStatus` announces the result."
- `design-code.md#Components/Rail and phone tab bar`: "Students on `/teacher/students` and below"; title bar "a small muted parent line ... and a back icon button".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies"; "A name stays in the base case through a colon form"; «вы» lower case, «ученик», no «пожалуйста», ё, «».
- `design-code.md#Accessibility`: "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element"; "When the pressed control disappears, focus moves to a named target, never to `<body>`"; content carries the course's `lang`.
- `project-rules.md#Base rules`: tokens only; "pages in `frontend/src/pages/` import no CSS and set no `className`".
- `project-rules.md#Resolved conflicts` C7: "Native elements first"; C9: 24 CSS px floor, `--row-action-size`.
- `checklist.md#Accessibility`: "`<button>` for actions, `<a>`/`<Link>` for navigation".
- `visual-criteria.md#1. Hierarchy`: "one clearly primary element per screen".

### Shot list (desktop 1280x800)

Full: (1) `/teacher/students` with the "Dictionary" action and a homework marker; (2) teacher dictionary with groups, both "Added by" badges and a learned marker; (3) add dialog with "Translation (Russian)".
Crops: (a) one students row "before" and after (the look changes); (b) empty dictionary; (c) disabled "Add word" with the hint; (d) duplicate alert in the dialog; (e) delete dialog; (f) not-found page; (g) add dialog after a found deactivation (alert, only "Cancel"); (h) success message with the student's name; (i) disabled "Add word" with the deactivated hint under the header (`dictionary-deactivated.png`, route-mocked). Reason: one per new or changed state; loading, search and load error look as on the student page and are not shot.
