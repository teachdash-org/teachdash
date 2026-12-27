# Design

## Context

See `proposal.md`. The web drops courses without a target language (`useVocabularyCourses`), sends
no `kind`, throws on `translationLanguage: null`, and groups the received rows by lesson only
(`VocabularyScreen` `byLesson`). Backend contract: `vocabulary` R1, R2, R4, R5, R9-R12.

## Goals / Non-Goals

Goals: terms in list, dialogs and import of both roles, with words unchanged (D9). Non-goals:
practice (PR 2, which also MODIFIES R12), any backend change.

## Decisions

### Kind in the type
`VocabularyEntry` = common fields and `{kind: 'WORD', translationLanguage: string}` or
`{kind: 'TERM', translationLanguage: null}`. `toEntry` checks the pairing (D10). `languagePair`
takes a `string`, so it compiles only inside the `WORD` branch. `translation` holds the definition.
The list read takes `kind` and writes it first (`?kind=ALL&page=0&size=20`, then `q`). A new entry
sends no `kind`: the course sets it.

### Grouping: one pure function
`pages/vocabularyGroups.ts`: `groupEntries(entries)` returns the groups in shown order,
`{key, lesson?, course?, rows}`: first the lesson entries and lessonless words, cut into runs as
received (as today, D34), then lessonless terms per `course.id`, then terms with `course` null. The rendering and the focus
rule both use it; the shown order is `groups.flatMap(rows)` (D12). React keys: `lesson:<id>`,
`words`, `course:<id>`, `no-course`, a repeated one with its number (`words:2`); never `lesson?.id ?? ''`, and never a row id (removing a row
must not remount its group). A group's column header is chosen by the kinds of its rows.

### Texts by kind: one map per role
Each page builds `texts.byKind[kind]` (`kind`: `WORD`, `TERM`) with every text that depends on the
kind (dialog title, labels, delete copy, messages, refusals, import texts), and the screen and
dialogs index it; no `kind === ... ?` around single strings in the JSX. The `both` texts (mixed
courses, none chosen) are a third key of the same map. `pageKind` = `TERM`, `BOTH` or `WORD`, one
function over the courses read, leaving out native-language targets and ignoring deactivation;
`WORD` when none, loading or failed. It picks the header button, the add and import dialog titles
and the empty text. Entries-found and "Nothing found" are used when the student is not words-only:
a course without a target language is read, or a term was shown on this visit. A dialog's kind is
the chosen course's, else `pageKind`; the field is a text area only for `TERM`. When it turns into
an input, the state's line breaks become one space each (the browser would drop them).

An open add or import dialog that loses its last course without a target language does not fall
back to `pageKind` (D29): it keeps its title kind and field kind until it is closed. A course chosen
after that sets the field kind, not the title.

The teacher's term and both empty texts have no unnamed form: `pageKind` is `TERM` or `BOTH` only
after the courses read, which holds the student's name.

### Import totals (D25)
The import dialog keeps the course (id, title, kind) of the last answer beside `totals`. At an
answer for another course, when either of the two has no target language, `totals` start at zero
before the answer is added. The closing message takes its kind and place from the submitted course.

### Courses hook
`suitable()` becomes: none for a deactivated student, else `targetLanguage === null` or different
from the native one (D22, D23). It also returns the courses read, for `pageKind`, D19 and D17.
`listStudentVocabularyCourses` sends `?kind=ALL` and accepts a null target.

### List hook
The only edit (D7): `found(total, q, rows)`, so the announcement can choose between "words found"
and "entries found". The import list and the Students page ignore the third argument.

### Practise (D17)
These rules hold until `ui-dictionary-term-practice` (PR 2), which MODIFIES R12 with R6, R7 and R8,
adds R13 and removes the `kind=WORD` read and its hook (D28).

A small hook `pages/useKnownWords.ts`, called by the screen only for the student. State: `W` =
`yes`, `no`, or unknown (also after a failed read), and a sequence number.
- The screen wraps `api.list` and remembers each answer's `items` array; the hook acts only when
  the shown `items` is such an array, so a local drop or update is not an answer and a stale
  answer, never shown, is ignored. The hook's rules are not edited for this.
- An answer with a word: `W = yes`, sequence + 1.
- While `W` is not `yes`, ask (`kind=WORD&page=0&size=1`, sequence + 1) on an answer with a term
  and no word, and on a search with no match when a course without a target language is offered
  or a term was shown (also when the courses arrive after the answer).
- A read's answer counts only if the sequence is unchanged: `total` 0 gives `no`, above 0 `yes`,
  a failure unknown with the link.
- Delete of a word, or a gone word: `W` unknown, sequence + 1.
- While a read is out, the header keeps what it showed (disabled at first load). Then `total` 0
  without a search is decided first, whatever `W` is: as before (the disabled button, with its
  hint when an entry can be added), but with `pageKind` `TERM` nothing. Else `no` shows nothing
  and a failed read the link.
- A link that leaves the page with the focus on it gives the focus to the search field.

### Navigation (D18)
`readDictionaryEntry`: any course, else `total > 0` of the list with `kind=ALL`, size 1; a failure
is true. Its comments follow.

## Risks / Trade-offs

- [Headings are per page] a course's terms can stand on several pages -> accepted (D2); only a
  backend order by course would fix it.
- [Deleted courses] "Other terms" mixes them -> the answer does not tell them apart.
- [Between the PRs] the practice route by its address says "No words to practise yet." -> PR 2.

## Migration Plan

Frontend only; no Flyway migration, no new dependency. Rollback is a revert.

## Open Questions

None.

## UI design

### Screens touched
`/student/vocabulary`, `/teacher/students/{studentId}/vocabulary`, their add, edit, delete and
import dialogs, the student's navigation entry.

### Layout (desktop and 360 px)
Today's full page. Term groups after the lessonless words, the same `VocabularyGroup` and
`DataTable`; a term row is today's row without the language line. 360 px: header buttons wrap,
definitions wrap, "Edit" and "Delete" on their own line; the import dialog full screen below 64rem.
On a page whose courses are all without a target language the held blank line of the lead
(`holdLead`) goes when the courses arrive, once per load: accepted (D32), nothing is built for it.

### States per screen
- List: loading, load error, empty, no match, pending search as today, with the texts of
  `pageKind`; "Practise" is a link, disabled, or absent.
- Add and edit: field errors, refusal banner, busy, as today.
- Import: as today, without the pair line for a term course.
- Delete: as today with term copy.

### Copy (i18n keys and text)
New keys next to their section; nothing is reordered. One-letter Russian words take a no-break
space after them in the file (`web-client` R15, D36). "Edit", "Delete", "Cancel", "Add", "Save",
busy labels, "Import", the counter and "Search the dictionary" are reused.

| Key | en | ru |
|-----|----|----|
| `vocabulary.group.otherTerms` | Other terms | Другие термины |
| `vocabulary.columns.term` | Term | Термин |
| `vocabulary.columns.wordOrTerm` | Word or term | Слово или термин |
| `vocabulary.emptyTerms` | No terms yet. Terms you add, and terms your teacher adds for you, appear here. | Терминов пока нет. Здесь появятся термины, которые добавите вы или учитель. |
| `vocabulary.emptyBoth` | No words or terms yet. Words and terms you add, and those your teacher adds for you, appear here. | Слов и терминов пока нет. Здесь появятся слова и термины, которые добавите вы или учитель. |
| `vocabulary.search.entries_one` | {{count, number}} entry found | Найдена {{count, number}} запись |
| `vocabulary.search.entries_few` (ru) | | Найдено {{count, number}} записи |
| `vocabulary.search.entries_many` (ru) | | Найдено {{count, number}} записей |
| `vocabulary.search.entries_other` | {{count, number}} entries found | Найдено {{count, number}} записи |
| `vocabulary.search.nothing` | Nothing found | Ничего не найдено |
| `vocabulary.add.actionTerm` | Add term | Добавить термин |
| `vocabulary.add.actionBoth` | Add word or term | Добавить слово или термин |
| `vocabulary.add.titleTerm` | Add a term | Новый термин |
| `vocabulary.add.titleBoth` | Add a word or term | Новое слово или термин |
| `vocabulary.form.term` | Term | Термин |
| `vocabulary.form.definition` | Definition | Определение |
| `vocabulary.form.example` | Example (optional) | Пример (необязательно) |
| `vocabulary.form.wordOrTerm` | Word or term | Слово или термин |
| `vocabulary.form.translationOrDefinition` | Translation or definition | Перевод или определение |
| `vocabulary.form.sentence` | Sentence (optional) | Предложение (необязательно) |
| `vocabulary.edit.titleTerm` | Edit term | Изменение термина |
| `vocabulary.delete.bodyTerm` | The term is removed from your dictionary. This cannot be undone. | Термин будет удалён из словаря. Отменить это нельзя. |
| `vocabulary.delete.keepTerm` | Keep term | Оставить термин |
| `vocabulary.delete.confirmTerm` | Delete term | Удалить термин |
| `vocabulary.addedTerm` | “{{word}}” added. You can find it under “{{course}}”. | Добавлено: «{{word}}». Ищите в разделе «{{course}}». |
| `vocabulary.errors.goneTerm` | This term no longer exists. | Этого термина больше нет. |
| `vocabulary.errors.duplicateTerm` | This term is already in the dictionary. | Этот термин уже есть в словаре. |
| `vocabulary.errors.fullTerm` | The dictionary is full. Delete entries you no longer need, then try again. | Словарь заполнен. Удалите ненужные записи и повторите попытку. |
| `vocabulary.import.titleTerm` | Import terms | Импорт терминов |
| `vocabulary.import.titleBoth` | Import words or terms | Импорт слов или терминов |
| `vocabulary.import.textTerm` | Terms | Термины |
| `vocabulary.import.textBoth` | Words or terms | Слова или термины |
| `vocabulary.import.hintTerm` | One term per line: term — definition, with a dash that has a space on each side, or a tab. | По одному термину в строке: термин — определение. Тире с пробелами вокруг или табуляция. |
| `vocabulary.import.hintBoth` | One word or term per line: word — translation, or term — definition, with a dash that has a space on each side, or a tab. | По одному слову или термину в строке: слово — перевод, а термин — определение. Тире с пробелами вокруг или табуляция. |
| `vocabulary.import.addedTerm_one` | {{count, number}} term added | Добавлен {{count, number}} термин |
| `vocabulary.import.addedTerm_few` (ru) | | Добавлено {{count, number}} термина |
| `vocabulary.import.addedTerm_many` (ru) | | Добавлено {{count, number}} терминов |
| `vocabulary.import.addedTerm_other` | {{count, number}} terms added | Добавлено {{count, number}} термина |
| `vocabulary.import.underCourse` | You can find the new terms under “{{course}}”. | Ищите в разделе «{{course}}». |
| `vocabulary.import.fullTerm` | Nothing was added: these terms would take the dictionary over its limit. Import fewer lines or delete entries. | Ничего не добавлено: с этими терминами словарь превысил бы лимит. Импортируйте меньше строк или удалите записи. |
| `vocabulary.import.reasons.noTerm` | The term is missing. | Нет термина. |
| `vocabulary.import.reasons.noDefinition` | The definition is missing. | Нет определения. |
| `vocabulary.import.reasons.longTerm` | The term is longer than 200 characters. | Термин длиннее 200 символов. |
| `vocabulary.import.reasons.longDefinition` | The definition is longer than 500 characters. | Определение длиннее 500 символов. |
| `teacherVocabulary.emptyTerms` | No terms for your courses yet. Terms you add, and terms {{name}} adds in your courses, appear here. | Терминов для ваших курсов пока нет. Здесь появятся термины, которые добавите вы, и термины, которые на ваших курсах добавит ученик: {{name}}. |
| `teacherVocabulary.emptyBoth` | No words or terms for your courses yet. Words and terms you add, and those {{name}} adds in your courses, appear here. | Слов и терминов для ваших курсов пока нет. Здесь появятся те, что добавите вы, и те, что на ваших курсах добавит ученик: {{name}}. |
| `teacherVocabulary.hint.deactivatedTerm` | This student's account is deactivated, so terms cannot be added. | Учётная запись ученика деактивирована, поэтому добавлять термины нельзя. |
| `teacherVocabulary.hint.deactivatedBoth` | This student's account is deactivated, so words and terms cannot be added. | Учётная запись ученика деактивирована, поэтому добавлять слова и термины нельзя. |
| `teacherVocabulary.deleteBodyTerm` | The term is removed from the student's dictionary. This cannot be undone. | Термин будет удалён из словаря ученика. Отменить это нельзя. |
| `teacherVocabulary.addedTerm` | “{{word}}” added to {{name}}'s dictionary. You can find it under “{{course}}”. | Термин «{{word}}» добавлен в словарь ученика: {{name}}. Ищите в разделе «{{course}}». |
| `teacherVocabulary.errors.duplicateTerm` | This student already has this term in this course. | У ученика уже есть этот термин в этом курсе. |
| `teacherVocabulary.errors.fullTerm` | The student's dictionary is full. Entries need to be deleted before new ones can be added. | Словарь ученика заполнен. Чтобы добавить новые записи, нужно сначала удалить часть старых. |
| `teacherVocabulary.import.addedTerm_one` | {{count, number}} term added to {{name}}'s dictionary | Словарь ученика: {{name}}. Добавлен {{count, number}} термин |
| `teacherVocabulary.import.addedTerm_few` (ru) | | Словарь ученика: {{name}}. Добавлено {{count, number}} термина |
| `teacherVocabulary.import.addedTerm_many` (ru) | | Словарь ученика: {{name}}. Добавлено {{count, number}} терминов |
| `teacherVocabulary.import.addedTerm_other` | {{count, number}} terms added to {{name}}'s dictionary | Словарь ученика: {{name}}. Добавлено {{count, number}} термина |
| `teacherVocabulary.import.fullTerm` | Nothing was added: these terms would take the student's dictionary over its limit. Import fewer lines or delete entries. | Ничего не добавлено: с этими терминами словарь ученика превысил бы лимит. Импортируйте меньше строк или удалите записи. |

### a11y (focus order, keyboard, aria-*)
Tab order, dialog focus and row button names as today. Delete focus follows the shown order.
A "Practise" link that goes while focused hands focus to the search field. Term texts carry
`lang` = `sourceLanguage`; teacher dialogs have none. Announcements use the existing region.

### Components and tokens (reused or new)
All reused (`VocabularyGroup`, `DataTable`, `VocabularyEntryDetail`, `TextArea`, `TextInput`,
`Select`, `Dialog`). No new component, no new token.

### Visual plan per screen and state
- Dictionary list (student and teacher). Hierarchy: h1 and primary "Add ..." first; group
  headings (h2) second; row name; definition, then muted example. Layout and density as today.
  Tokens: existing only (`--text-large`, `--text-base`, `--weight-strong`, `--weight-regular`,
  `--color-text`, `--color-text-muted`, `--space-section`, `--space-group`, `--space-button-gap`).
- Add term dialog: Course, Term, Definition (3 rows), Example, Cancel, Add; one primary; errors
  under fields. Mixed and none chosen: the one-line "Translation or definition".
- Edit term dialog: "Course:" and "Lesson:" lines, no languages line, the same fields. The last
  read-only line shown keeps `--space-block` under it.
- Delete term dialog: today's, term copy.
- Import term dialog: today's without the pair line and the example. With mixed or several term
  courses and none chosen, the two blank lines that hold the pair and the example stay as today;
  choosing a term course removes both, so the dialog gets two lines shorter. A single term course
  is preselected and has neither.
- Terms-only header: no "Practise", no hint.

### Live-check items
- `/student/vocabulary`, student (en, ru), mixed courses, 360 px: header buttons, a 200-character
  term and a 500-character definition wrap, no horizontal scroll.
- `/student/vocabulary`, student, 45 entries across two term courses, desktop: headings on pages
  1-3, search, delete inside a group (focus on the next shown row).
- `/student/vocabulary`, student, add and import dialogs for a term course, ru, 360 px.
- `/teacher/students/{id}/vocabulary`, teacher (ru), student with a term course only, 1280 and
  360 px: no translation line, add and import work.
- `/student/vocabulary`, student with terms only, desktop: no "Practise"; after adding a word the
  link comes; after deleting it the link goes.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins
- `design-code.md#States`: "The same grammar for every component." Focus: `:focus-visible` outline on every interactive element; `outline: none` is never used.
- `design-code.md#Space and shape`: "Parents lay children out with `gap`; components do not carry outer margins." "Buttons never touch fields, cards or each other (`--space-button-gap`...)." Shadow on overlays only.
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies." "Quotes follow each language (ru «»)." Russian: formal «вы», infinitive on buttons, busy labels are nouns, "Always write ё", "Labels are not shortened to fit", "text wraps and is never truncated".
- `design-code.md#Accessibility`: "Error banners `role="alert"`, success and neutral `role="status"`." "When the pressed control disappears, focus moves to a named target, never to `<body>`." "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language."
- `project-rules.md#Resolved conflicts`: C3 "Reuse an existing token first"; C7 native elements first; C9 targets at least 24 CSS px, controls `--control-height`; C14 empty states are text plus a `src/ui/` action.
- `refactoring-ui.md#3. Typography`: use the type scale; "use bold (600-700) for emphasis, not everything".
- `refactoring-ui.md#1. Visual hierarchy`: one primary action per view.
- `refactoring-ui-patterns.md#Form design`: "Never use a placeholder as the only label"; one column.
- `refactoring-ui-patterns.md#Text wrapping and truncation`: "Don't truncate: body text, important information, search results, error messages."
- `checklist.md#Content Handling`: "User-generated content: anticipate short, average, and very long inputs"; `overflow-wrap: anywhere`, `min-width: 0` on flex children.
- `frontend-design-copy.md#Writing in the interface`: "Name things by what users understand"; "An action keeps the same name through the whole flow."
- `visual-criteria.md#6. Density`: show only what the task needs; empty, loading and error states keep the layout steady.
- `critique-rubric.md#Cognitive load`: up to 4 visible options at a decision point where possible.
- `accessibility.md#Focus visible (2.4.7)` and `#Focus not obscured (2.4.11), new in 2.2`: focus visible and not hidden behind the tab bar.
- `product-brief.md#Product Principles`: "Every language is first-class"; "On a phone, no one loses the next action."

### Shot list
| State | Shot |
|-------|------|
| List with words and terms mixed: a lesson group, lessonless words, two term courses, a deleted course's term | `vocabulary-terms-list`, full |
| Teacher's page of a student with a term course | `teacher-vocabulary-terms`, full |
| Add term dialog, term course chosen | `vocabulary-add-term`, full |
| Add dialog, mixed courses, none chosen | `vocabulary-add-mixed`, crop (D14 labels) |
| Import term dialog | `vocabulary-import-term`, crop (no pair line) |
| Import dialog, mixed courses, none chosen | no shot: R12-S10 |
| Partial term import with the term reasons | no shot: R12-S15 |
| Delete term dialog | `vocabulary-delete-term`, crop (copy) |
| Header of a terms-only student | `vocabulary-terms-header`, crop ("Practise" absent) |
| Edit term dialog, a term with a course and a lesson | `vocabulary-edit-term`, crop (the gap under the read-only lines; no languages line) |
| Loading, load error, empty, no match | no shot: today's look with other strings (unit tests) |
| Words-only page | no shot: unchanged (R12-S1) |

No "before" shots: the look for words does not change.

## Text for design-code.md (PR block, not edited)

none

## Decisions to check

Engineer must look:
- D2, D11: headings are per page; a course's terms can be on several pages.
- D9: a student with words and a course without a target language sees new header, title, empty
  and count texts.
- D17: "Practise" can be absent, and costs one extra read for a student with terms on screen.
- D24 and changed Thens of approved tests: R2-S1 and R10-S1 lose the "no target language" run
  (the button is now enabled); R2-S4 offers no course without a target language in its Given;
  R36-S35, S38, S39, S42 (any course, `kind=ALL`); `teacherVocabularyReads` "a null target throws".
- D33: `openspec/constitution.md` §9 says vocabulary applies only to courses with a target language,
  against `vocabulary` R12 (terms, in `main` since #1290). The file is the engineer's; no issue.

Routine:
- D28: the "Practise" rules of R12 hold until PR 2, which MODIFIES R12 too.
- D29: a dialog that lost its last term course keeps its term title also after a word course is
  chosen; its labels and fields follow that course.
- D30: a changed text is sent exactly as typed.
- D31: the teacher's duplicate message for a term names only this course.
- D32: the held blank line of a page with term courses only goes once per load.
- The import dialog's two held blank lines go when a term course is chosen.
- "Nothing found" is both the announcement and the visible no-match text of a student who is not
  words-only; the query is no longer named there.
- The import dialog's title follows the offered courses, as the add dialog's (D14).
- With no course that takes an entry (also a term course lost) the page texts and the hint are
  the word ones. A deactivated student keeps the texts of their courses.
- D25: after a partial import and a change of course that involves a term course, the closing
  message counts only the imports into the last course; the dialog showed the earlier counts.
- D15 "nothing is sent": a press with an empty choice sends a request with no `courseId`, as
  today, and the backend refuses it.
- D34: words keep the received order as today; only lessonless terms are gathered, after them.
- D35: R12-S14 names "the marker" for a term with practice null: such a term has none, as a word.
- D37: the screen renders "Practise" itself, for the focus handoff.
- D38: a definition shows its spaces as typed (`pre-wrap`).
- D39: the teacher's edit dialog of a term sets no `lang` on its fields, as R12-S12 says, though the
  entry has `sourceLanguage`. To undo: remove `noTermLang` (and change R12-S12).
- D40: the "deactivated" alert inside a dialog follows the dialog's title kind.
- A term shown once keeps "entries found" until the page is left.
- The practice route by its address still says "No words to practise yet." until PR 2.
