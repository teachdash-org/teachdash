# Design

## Context

See `proposal.md`. No frontend code or strings for the vocabulary exist. The backend is on
`main` (spec `vocabulary`): `GET/POST /api/student/vocabulary`,
`PATCH/DELETE /api/student/vocabulary/{id}`, and `GET /api/student/courses` (unpaged, with
`targetLanguage`); `/api/me` gives the student's `nativeLanguage`. The list is ordered by
the backend: entries of a lesson are contiguous (lessons by newest entry), entries without a
lesson come last, and a page border can cut a group. `course` and `lesson` are null when the
source is deleted or the course is no longer assigned.

The only list with search and pager in the web client is the admin teacher list
(`web-admin-teachers` R6). The students and courses lists the issue names have neither.

## Goals / Non-Goals

**Goals:** one page, `/student/vocabulary`, with two form dialogs and a delete confirmation,
built from `src/ui/` components; a student navigation item.

**Non-Goals:** the trainer (#577), the import (#592), the teacher's view (#499), export,
sorting. No new dependency, token, icon or Flyway migration; no backend change.

## Decisions

U numbers are those of `proposal.md` "Clarifications".

- **List pattern (U1, U-search, O2).** `Page layout="full"`, `PageHeader` (count = `total`),
  `Toolbar` with `SearchField` and `Pager`, page size 20. URL, debounce, stale-answer guard,
  past-the-end, pager focus and announcements follow `web-admin-teachers` R6, in a new hook
  `pages/useVocabularyList.ts`; `readQuery` and `readPage` move to `ui/listQuery.ts`.
  Alternative: a generic hook extracted from `AdminTeachersPage` (less duplication, rewrites
  a tested page and grows the diff).
- **Rows (U2, U7).** One `DataTable` `primary-fit` per run of equal `lesson.id`, with a new
  `hideHead` option. Alternative: a new list component (about 100 lines of new CSS, a third
  list type). The client never sorts or merges groups.
- **Courses (D6, O1, U9, U10).** A course is offered when `targetLanguage` is set and differs
  from `user.nativeLanguage`, because the backend answers 409 `TRANSLATION_NOT_APPLICABLE`
  otherwise. The page reads the courses once; the dialog does not load them itself
  (alternative, as `AssignStudentDialog`: the "disabled with hint" state would be lost).
- **Request bodies.** Add sends `courseId`, `text`, `translation`, `context` as typed, and
  leaves `courseId` out when none is chosen, so that the backend answers `REQUIRED`
  (vocabulary R5-S3) and not a format error. Edit sends only the fields whose value differs
  from the one the dialog opened with, `{}` when none does, because a one-line input drops
  newlines and an untouched Save must not rewrite a text added through the API (U18).
- **No client checks (U12, U13).** No `required` checks and no `maxLength`: the backend
  answers per field (`useFieldErrors`, `web-client` R17).
- **After a write (U15, U16, U17; F1, F7, F8).** Add reloads the view and keeps `q` and page.
  Edit does not reload: it overwrites only `text`, `translation` and `context` of the old row
  with the response, so list-only properties survive and the grouping never changes in place. A list load still
  pending when the 200 arrives is sent again, so an older answer cannot bring the old texts
  back.
  Delete drops the row at once and reloads; the past-the-end rule handles an emptied page.
  404 on edit or delete closes the dialog, drops the row, shows a danger banner and reloads.
  While a reload runs the remaining rows stay, and with none "Loading…" shows, never the
  empty or no-match text. A failed reload of the same view keeps those rows and the last
  count and shows the load error with "Try again", as a failed refresh in
  `web-admin-teachers` R1-S8. One success or gone message shows at a time; a search, a page
  change, Back, Forward or an opening dialog drops it, the past-the-end replace does not.
- **Refused add (F3).** 409 `TRANSLATION_NOT_APPLICABLE` and 404 re-read the courses. After
  the 409 the choice stays while the course is still offered; after the 404 it is cleared.
  With no suitable course left "Add" is removed. A failed re-read keeps the course list,
  the texts and the alert, and shows no second alert.
- **Navigation (D7, D5).** `ui/Rail.tsx` gets a fourth student item: `book`, `rail.dictionary`,
  `/student/vocabulary`, current with `end: true`. `More` then appears by the existing
  `web-client` R47 rule; no layout code changes.
- **Route.** `App.tsx`, inside `RequireRole role="STUDENT"`.

### Changed existing tests

These tests assert three student links or a Teachers link in the phone bar. They follow the
changed THENs of `web-client` R36-S1, S2, S26, S29, R47-S4 and `web-homework` R12-S4, S5.
The tests of `web-student-content` R1-S8 and `web-student-teachers` R1-S6 keep their own
scenario's checks; only their list of bar items follows `web-client` R36-S2. No check is
removed; a check that read Teachers in the phone bar now reads "More" or its menu.

- `frontend/src/frame.test.tsx`: `web-client` R36-S1, R36-S2 (also opens "More" and checks its
  two items)
- `frontend/src/moreMenu.test.tsx`: `web-client` R47-S4 (the same for the student;
  retitled)
- `frontend/e2e/rail.spec.ts`: R36-S12 (the Teachers line check is by position, one is added
  for Dictionary), R36-S2 (student), R36-S29 (retitled to four links; on a phone Teachers and
  Dictionary are read in the "More" menu; Dictionary is in every `current` check), R36-S26
  (retitled "does not fill Homework or More"; the Teachers fill check is now of "More"),
  R36-S24 (a student run is added, because its Tab order now names "More")
- `frontend/e2e/studentHomework.spec.ts`: `web-homework` R12-S4 (retitled; "no More" became
  "More is not current"), R12-S5
- `frontend/e2e/studentCourses.spec.ts`: `web-student-content` R1-S8
- `frontend/e2e/studentTeachers.spec.ts`: `web-student-teachers` R1-S6
- `frontend/src/pages/StudentTeachersPage.test.tsx`: `web-student-teachers` R1-S1

Any other check that reaches Teachers through the phone bar is changed the same way.

### Scenario titles that become stale

`openspec` matches a scenario of a MODIFIED requirement by its whole heading, so the delta
cannot retitle one. The headings of `web-client` R36-S29 ("two role links"), R47-S4 ("show
no More") and `web-homework` R12-S4 ("no More") are corrected by hand in `openspec/specs/`
in the archive task. The test titles of R36-S29 and R12-S4 already use the new wording.

### Reuse seams (nothing is built for them)

- #577 practice: the row keeps `practice` from the list (U16); the name cell has the badge
  slot for a learned marker; the header takes a second button; Dictionary's current rule is
  extended to the practice route there.
- #499 teacher view: `useVocabularyList`, the row detail, the group heading and the dialogs
  take data and callbacks, not the student endpoints by name; the 409 texts are neutral.
- #592 import: an "Import" button beside "Add word", with the same suitable-course rule.

### Proposal for the engineer: `.agents/design/design-code.md` (not edited here)

- "Components/Rail and phone tab bar", the bullet at about line 325: after the Teachers item
  add "Dictionary (`book` icon, `rail.dictionary`, opens `/student/vocabulary`, added by
  #498)".
- The same section, the bullet at about line 323: replace "and Teachers on
  `/student/teachers`." with "Teachers on `/student/teachers`, and Dictionary on
  `/student/vocabulary`."
- "Buttons, icons and tooltips", the "Meanings are fixed" paragraph at about line 279: add
  "`book` is also the student's "Dictionary" link."

## Run load rules

- Local Playwright runs only the spec files of the changed pages, on all 3 projects; the full
  run is started by the main agent on GitHub Actions at the code gate.
- A local run over 5 minutes waits in the queue of `.agents/reports/lane-b-rules.md`;
  Vitest uses `--maxWorkers=4` while another clone runs tests.

## UI design

### Screens touched

- `/student/vocabulary` (new), with the add, edit and delete dialogs.
- The student rail and phone tab bar (one more item, so "More" appears below 64rem).

New: `api/vocabulary.ts`, `pages/VocabularyPage.tsx`, `pages/VocabularyDialogs.tsx`,
`pages/useVocabularyList.ts`, `ui/VocabularyEntryDetail.tsx` and `.module.css`,
`ui/VocabularyGroupHeading.tsx` and `.module.css`, `ui/listQuery.ts`,
`ui/languagePair.ts`, `pages/useVocabularyCourses.ts`, `e2e/vocabulary.spec.ts` (paths under `frontend/src/` and `frontend/`). Changed: `App.tsx`,
`ui/Rail.tsx`, `ui/DataTable.tsx` and its CSS (`hideHead`), `pages/AdminTeachersPage.tsx`
(imports `listQuery`), `i18n/en.json`, `i18n/ru.json`.

### Layout

Desktop (64rem and wider):

```
| rail        | Dictionary  42                              [+ Add word] |
| Home        | Search the dictionary [_______]        < Page 1 of 3 >   |
| Homework    |                                                          |
| Teachers    | Food                                                     |
| Dictionary* | English B1                                               |
| Profile     | ------------------------------------------------------   |
|             | apple  [From your teacher]        Edit    Delete         |
|             | яблоко                                                   |
|             | An apple a day.                                          |
|             | English – Russian                                        |
|             | ------------------------------------------------------   |
|             | Other words                                              |
|             | ...                                    < Page 1 of 3 >   |
```

360 px:

```
| Dictionary                 |
| 42              [+ Add word]|
| Search the dictionary      |
| [________________________] |
| < Page 1 of 3 >            |
| Food                       |
| English B1                 |
| apple [From your teacher]  |
| яблоко                     |
| An apple a day.            |
| English – Russian          |
| Edit   Delete              |
| Home Homework More Profile |
```

Long texts wrap and are never clamped; the sentence keeps its line breaks
(`white-space: pre-wrap`); the detail block is capped at `--content-width`.

### States per screen

| Screen | empty | loading | error | disabled | success |
|---|---|---|---|---|---|
| List | "No words yet…"; search with no match: text + "Clear search" | "Loading…"; a new view keeps the old rows, `aria-busy`; after a write the remaining rows stay, "Loading…" with none | banner + "Try again"; a failed reload keeps the rows and count | pager ends | message of the last write or the gone banner |
| "Add word" | no suitable course: disabled + hint | courses loading: disabled, no hint | courses failed: disabled + banner + "Try again"; both reads failed: the list banner, then the courses banner, each retrying its own read | see left | "added" status |
| Add dialog | - | busy "Adding…" | field errors; banner (409, 404, network, 5xx) | "Cancel" while busy | closes |
| Edit dialog | - | busy "Saving…" | field errors; banner; gone: closes, page banner | "Cancel" while busy | "saved" status |
| Delete dialog | - | busy "Deleting…" | banner under the buttons; gone: closes, page banner | "Keep word" while busy | "deleted" status |

### Copy

`~` shows a non-breaking space (U+00A0). Placement: a new `vocabulary` block next to
`studentHomework`; `rail.dictionary` after `rail.teachers`; `errors.*` at the end of
`errors`. Reused: `ui.loading`, `ui.tryAgain`, `adminTeachers.pager.*`, `languages.*`,
`errors.generic`. `rail.dictionary` is also the h1.

| key | en | ru |
|---|---|---|
| rail.dictionary (and h1) | Dictionary | Словарь |
| vocabulary.add.action | Add word | Добавить слово |
| vocabulary.add.hint | To add a word, you need a course with a target language other than your native language. Your teacher assigns courses. | Чтобы добавить слово, нужен курс, изучаемый язык которого отличается от вашего родного. Курсы назначает учитель. |
| vocabulary.coursesFailed | Your courses could not be loaded. | Не удалось загрузить курсы. |
| vocabulary.empty | No words yet. Words you add, and words your teacher adds for you, appear here. | Слов пока нет. Здесь появятся слова, которые добавите вы или учитель. |
| vocabulary.loadFailed | Your dictionary could not be loaded. | Не удалось загрузить словарь. |
| vocabulary.search.label | Search the dictionary | Поиск по словарю |
| vocabulary.search.noMatch | No words match “{{query}}”. | По запросу «{{query}}» ничего не найдено. |
| vocabulary.search.clear | Clear search | Сбросить поиск |
| vocabulary.search.found_one | {{count, number}}~word found | Найдено {{count, number}}~слово |
| vocabulary.search.found_few | - | Найдено {{count, number}}~слова |
| vocabulary.search.found_many | - | Найдено {{count, number}}~слов |
| vocabulary.search.found_other | {{count, number}}~words found | Найдено {{count, number}}~слова |
| vocabulary.search.noMatchStatus | No words match the search | По запросу слов не найдено |
| vocabulary.group.other | Other words | Другие слова |
| vocabulary.columns.word / .actions | Word / Actions | Слово / Действия |
| vocabulary.fromTeacher | From your teacher | От учителя |
| vocabulary.edit.action / .actionFor | Edit / Edit: {{word}} | Изменить / Изменить: {{word}} |
| vocabulary.delete.action / .actionFor | Delete / Delete: {{word}} | Удалить / Удалить: {{word}} |
| vocabulary.add.title | Add a word | Новое слово |
| vocabulary.form.course / .coursePlaceholder | Course / Choose a course… | Курс / Выберите курс… |
| vocabulary.form.word | Word or phrase | Слово или выражение |
| vocabulary.form.translation | Translation | Перевод |
| vocabulary.form.context | Sentence with the word (optional) | Предложение с этим словом (необязательно) |
| vocabulary.add.submit / .submitting | Add / Adding… | Добавить / Добавление… |
| vocabulary.cancel | Cancel | Отмена |
| vocabulary.edit.title | Edit word | Изменение слова |
| vocabulary.edit.course / .lesson / .languages | Course: {{title}} / Lesson: {{title}} / Languages: {{pair}} | Курс: {{title}} / Урок: {{title}} / Языки: {{pair}} |
| vocabulary.edit.submit / .submitting | Save / Saving… | Сохранить / Сохранение… |
| vocabulary.delete.title | Delete “{{word}}”? | Удалить «{{word}}»? |
| vocabulary.delete.body | The word is removed from your dictionary. This cannot be undone. | Слово будет удалено из словаря. Отменить это нельзя. |
| vocabulary.delete.keep / .confirm / .confirming | Keep word / Delete word / Deleting… | Оставить слово / Удалить слово / Удаление… |
| vocabulary.added | “{{word}}” added. You can find it under “Other words”. | Добавлено: «{{word}}». Ищите в разделе «Другие слова». |
| vocabulary.saved | “{{word}}” saved. | Сохранено: «{{word}}». |
| vocabulary.deleted | “{{word}}” deleted. | Удалено: «{{word}}». |
| vocabulary.errors.gone | This word no longer exists. | Этого слова больше нет. |
| vocabulary.errors.courseGone | This course is no longer available. | Этот курс больше недоступен. |
| vocabulary.errors.courseRequired | Choose a course. | Выберите курс. |
| errors.DUPLICATE_ENTRY | This word is already in the dictionary. | Это слово уже есть в словаре. |
| errors.VOCABULARY_LIMIT_REACHED | The dictionary is full. Delete words you no longer need, then try again. | Словарь заполнен. Удалите ненужные слова и повторите попытку. |
| errors.TRANSLATION_NOT_APPLICABLE | Words cannot be added for this course. It needs a target language other than the native language. | Для этого курса нельзя добавлять слова: изучаемый язык должен отличаться от родного. |

The language pair has no key: `ui/languagePair.ts` composes it as "<source> – <target>" from
`languages.<code>`, because the copy test requires Cyrillic in every `ru` string.
`ru.json` also has U+00A0 after one-letter words (the copy rules); the table shows a plain
space there.

### A11y

- Focus order: skip link, rail or (after the content) tab bar, h1, "Add word", search,
  pager, each row's "Edit" and "Delete", bottom pager.
- Headings: h1 "Dictionary", an h2 per group; each table has explicit roles, is named by its
  group heading, and keeps its header row for assistive technology while hiding it.
- Row buttons: visible "Edit" and "Delete", `aria-label` "Edit: {word}", "Delete: {word}".
- The disabled "Add word" has `aria-describedby` on the hint.
- `lang` on the word, the sentence and the inputs for them (source language) and on the
  translation and its input (translation language); none on lesson and course titles.
- `LiveStatus` announces the found count and the page; success messages use `role="status"`.
- Dialogs: first focus on the first field, or on "Keep word"; Escape closes an idle dialog.
- After a confirmed delete or a gone entry: next row's "Edit", else previous, else "Add
  word", else the search field.
- "Add word" disabled when it should get focus (a courses retry that finds no suitable
  course; closing the dialog after the last one is gone): the search field gets it
  (`Dialog` `fallbackFocus`). A retry moves focus only if the student did not move it.
- Focus after a refusal: the submit button (limit reached; edit 409, network, 500; add
  network, 500 and duplicate; `TRANSLATION_NOT_APPLICABLE` with the course still offered or
  the re-read failed); the course select when the choice was cleared; "Cancel" when "Add"
  was removed; the topmost marked field after a 400; a failed delete: "Keep word"
  (`DeleteDialog`).
- List retry: focus to the search field; courses retry: to "Add word".
- A row that leaves the list while its edit or delete dialog is open (a pending search, Back,
  a reload): closing the dialog focuses the search field (`Dialog` `fallbackFocus`).

### Components and tokens

Reused: `Page`, `PageHeader`, `PageContent`, `Toolbar`, `SearchField`, `Pager`,
`LiveStatus`, `ErrorWithRetry`, `DataTable` (`primary-fit`), `StatusBadge`, `StatusMessage`,
`Text`, `Button`, `Dialog`, `DeleteDialog`, `TextInput`, `TextArea`, `Select`,
`useFieldErrors`, `useSubmit`, `useDebouncedCallback`, icons `plus`, `pencil`, `trash`,
`people`, `book`. New: `VocabularyEntryDetail`, `VocabularyGroupHeading`, `DataTable`
`hideHead`. `TextArea` is not changed: only the two `TextInput` fields set `autocomplete`.
New tokens: none.

### Visual plan per screen and state

valid for this change only; on a conflict `design-code.md` wins
Tokens (all existing, no new ones): `--color-surface/-divider/-text/-text-muted/-surface-sunken/-neutral-*`, `--text-title/-large/-base/-small`, `--space-adjacent/-inline/-group/-block/-section/-page`, `--content-width`, `--list-width`, `--list-gutter`, `--search-width`, `--dialog-width`.
1. List. Primary: the word (600) and "Add word". Secondary: translation (text colour), group heading. Tertiary: sentence (muted), pair (small muted), badge, actions, pager.
   Wide: header (title + count, Add right), toolbar (search left, pager right), then per group an h2 (+ muted course line) on the header gutters and a table edge to edge, content capped at `--list-width`; groups `--space-section` apart; rows as data table; bottom pager right.
   360: title bar; count and Add below; search, pager full width; row = word + badge (wraps), translation, sentence, pair, then Edit/Delete on their own line. Gutter `--space-group`.
2. Loading: header with reserved count, search field, "Loading…". New view: old rows stay, list area `aria-busy`, no dimming.
3. Empty: muted sentence only, search stays, no pager; Add in header is the action. Empty search: muted sentence + secondary "Clear search".
4. Load error: danger banner + secondary "Try again" under the header; search stays.
5. No suitable course: Add dimmed, muted hint line above the toolbar. Courses failed: banner + "Try again" there, Add dimmed.
6. Success/gone banners: under the header, above the toolbar.
7. Add dialog: `--dialog-width`; title, four fields `--space-block` apart, banner above footer, Cancel then "Add". Primary: "Add". 360: footer buttons stacked. Scrolls inside when taller than the screen.
8. Edit dialog: as add, three fields, muted read-only lines first; "Save".
9. Delete: confirmation, anchored top, "Keep word" (focused) then danger "Delete word"; error under footer.

### Live-check items

Account: seeded or e2e student; `/student/vocabulary` unless said.
- 360 px, en and ru: list with 200/500/1000-character entries, with and without spaces: no horizontal scroll (not a shot: phone).
- 360 px ru: add and edit dialogs with field errors and a 409 banner; footer stacks; header Add wraps under the count.
- 1280 ru: actions drop under the word (main ≤72rem rule); rail label «Словарь» fits (locale not shot).
- Keyboard: Tab order header Add, search, pager, rows (Edit, Delete); Escape returns to opener; focus after delete on the next Edit and after the last row of page 2 (behaviour, not a shot).
- Screen reader: found-count and page announcements, `lang` switching on word and translation, disabled Add description.
- Back/Forward with `?q=&page=`; reload keeps the view.
- Student with no suitable course, and courses request blocked (network state).
- Rail/More at 360 px: Dictionary current only here (also covered by e2e).

### Shot list

Desktop 1280x800, `en`, student. No "before" shot (new page); the nav "before" is the nav agent's call.
Full: 1) list with two lesson groups + "Other words", a teacher badge, a long sentence, pager (main screen); 2) add dialog over it (main action); 3) empty dictionary (first-visit screen).
Crops: a) empty search with "Clear search"; b) load error + retry; c) disabled Add + hint; d) add dialog with field errors and the duplicate banner; e) edit dialog with read-only lines; f) delete confirmation; g) the success message after an add; h) courses failed: banner, "Try again" and the disabled "Add word". Also: i) the first load, "Loading…"; j) both reads failed, two banners with "Try again"; k) a failed delete, the banner under the footer. Eleven crops in twelve files (d is two: a 400 and a 409 cannot show at once): one per distinct state of the page and its new components. The gone banner has no shot: it is the same Banner component in the same place as the load error. 360 px and `ru` are not shot: phone Playwright assertions and the live check cover them.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins
- design-code.md#Components/Data table: "Wide: one grid whose first and last tracks are the gutters ... no outer box, a divider above and below the table and between rows"; "the table always carries explicit ARIA roles".
- design-code.md#Components/Data table: "With one page (or a search with few results) the pagers are not rendered and reserve no space. While a new view loads the old rows stay and the list area has `aria-busy="true"` (no spinner, no dimming). A search with no match shows muted wrapping text and a secondary "Clear search" button below it, with no table and no pager. A visually hidden always-rendered `role="status"` region (`LiveStatus`) announces the result".
- design-code.md#Components/Fields: "Optional fields get "(optional)" in the label"; search field "`min(100%, var(--search-width))` wide. Enter submits without a reload; typing is debounced and keeps focus in the field."
- design-code.md#Components/Page header: "The action is the accent primary ... Below `64rem` the action sits under the title bar next to the count and wraps under it when long."
- design-code.md#Components/Badge: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600".
- design-code.md#Components/Dialog: "The safe choice comes first"; "First focus skips the head close button and goes to the first field, or to the safe choice"; "Form dialogs stay centred, their errors above the footer."; "A confirmation's body text is `--color-text` and is the dialog's description".
- design-code.md#Buttons, icons and tooltips/Button roles: "Primary ... one primary per group"; "Danger ... only for the destructive confirmation inside a dialog"; the dialog's submit has no icon.
- design-code.md#States: "Page loading is the text "Loading…" in the page body, with no spinner or skeleton until lists are real. A list of unknown height reserves no space"; "Empty: text that says what is missing and, where there is one, a `src/ui/` action".
- design-code.md#States: "Error: an input gets a `--border-width-strong` `--color-danger-text` border ... `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner."
- design-code.md#Space and shape: "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute"; "Parents lay children out with `gap`".
- design-code.md#Accessibility: "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element; then the delete rule applies."; "When the pressed control disappears, focus moves to a named target, never to `<body>`".
- design-code.md#Accessibility: "A query-only change made by a page's own controls (a search commit, a pager press) is not a view change"; "typing keeps it in the search field; a pager press keeps it on that button".
- design-code.md#Accessibility: "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language".
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- design-code.md#Type: "Never below `--text-small`"; "student content is never small" (word, translation and sentence are `--text-base`; only metadata is small).
- design-code.md#Colour: "The accent is for actions and place, never for status."
- design-code.md#Copy and languages: "A busy label on a button is a noun too"; "a non-breaking space (U+00A0) between a number and its unit"; "Always write ё".
- project-rules.md#Base rules: pages "import no CSS and set no `className`: they use `src/ui/` components"; C10 "neutral, in the second person, with no apologies".
- checklist.md#Navigation & State: "URL reflects state"; checklist.md#Forms: "Submit button stays enabled until request starts".
- refactoring-ui-patterns.md#Text wrapping and truncation: "Don't truncate: body text, important information, search results, error messages."

## Risks / Trade-offs

- [A hand-added word sorts into "Other words", which may be off the page] → the success
  message names the word and the group.
- [An edit rewrites a text added through the API (newlines, CRLF)] → only changed fields are
  sent.
- [`nativeLanguage` is cached at sign-in, so a course may look suitable, stay offered after the
  re-read and be refused again] → the 409 has its own message; the choice and the texts stay
  and the student can cancel or choose another course.
- [After a failed reload the count and pager still include a removed word] → the load error
  with "Try again" is shown, as on the admin list.
- [The copied list logic (focus, announcements, Back and Forward) is subtle] → one scenario
  per rule in `web-vocabulary` R1; no partial copy.
- [Column headers repeat per group, and two groups may carry the same name] → headers are
  hidden visually; the course line tells the groups apart.
- [The pager's i18n keys are named for the admin page] → reused as they are; renaming is out
  of scope.
- [Andrei's open #1047 changes `en.json`, `ru.json`, the `FRONTEND_CAPABILITIES` line and
  `russianFit.spec.ts`] → new keys next to their own section, no reordering; merge `main`
  only on a `git merge-tree` conflict.
- [The browser's handling of `pre-wrap` and long words in `DataTable` is not measured] →
  `web-vocabulary/R1-S8` in Playwright.
