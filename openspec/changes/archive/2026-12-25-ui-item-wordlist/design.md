# Design

## Context

The backend contract is `item-wordlist` R1-R3, on `main`. See the proposal for the motivation and `specs/` for behaviour.

- Payload and student content: `{translationLanguage, words: [{word, translation}]}`, in stored order.
- Add: `POST /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/vocabulary` with exactly one of `{words: [1-50 stored words]}` or `{all: true}`; 200 `{added: [vocabulary entry], skipped: [{word, reason}]}`; refusals 404, 400, 409 `TRANSLATION_NOT_APPLICABLE`, 409 `VOCABULARY_LIMIT_REACHED`.
- The type is not answerable: no answers, marks, progress or homework.
- Lengths are UTF-16 units on both sides.

## Goals / Non-Goals

- Goal: one `items/wordlist/` folder plugged into the existing registry, with the fewest changes outside it.
- Non-goals: the `ViewProps` contract, the answer frame and the dictionary pages do not change.

## Decisions

1. **Folder.** `items/wordlist/`: `entry.tsx`, `Editor.tsx`, `View.tsx`, `limits.ts`, `messages.ts`, CSS modules, following `items/matching/`. The catalogue row goes after `embed` with the icon `book`; the registry entry is appended last, so no other "nth entry" changes.
2. **Picker filter in the picker, not in the registry.** The entry carries `needsTargetLanguage`; `ItemPicker` gets a prop `hasTargetLanguage`, default `false`, and drops such entries without it. `LessonPage` keeps, beside the content language, whether the course has a target language (false while loading or after a failed load). Filtering `ItemTypesContext` instead would turn a stored word list in a course with no target language into "Other".
3. **The add capability comes through a React context**, provided by `StudentLessonPage` around the item: the add call with `courseId`, `lessonId` and `itemId` bound, and the page's `reload`. The View shows add actions only inside it, so the preview page and the editor box get none by doing nothing. A new `View` prop was rejected: `web-content-items/R7-S8` lists the props of the contract.
4. **The call lives in `api/studentLessons.ts`**, next to the other calls of a lesson item. It reads `added[].text` and `skipped[].word` from the answer.
5. **No client check.** The backend alone checks a word list; the client uses its limits only for the counters, the hint and the disabled "Add word" and "Remove word".
6. **Marks are View state**, a set of the words the answers named plus the result of the last add; a row is marked when its word is in the set, by exact string equality (`===`), with no trimming, case or ё/е folding. The backend returns each word as stored: a requested word must equal a stored one (`WordlistAddService.chooseRows`, `String.equals`), `{all: true}` takes the stored rows, `skipped[].word` is `rows.get(position).word()`, and `added[].text` is that same string, inserted and read back unchanged (`WordlistRepository.insertAll`, `readBack`). `translate(lower(..), 'ё', 'е')` there only decides what is a duplicate: each row of the request still ends in `added` or `skipped` with its own word. So every row the answer covers is marked and no other (`R3-S10`). The page already remounts a part's items on a new load of the lesson, so nothing needs clearing; an answer after unmount is ignored.
7. **Select mode and homework need no code:** they disable the catalogue group "material" (`ui/ItemRows.tsx`, `pages/LessonPage.tsx`).
8. **The shared `Button` does not change.** The pressed add button uses `busy` (natively disabled, `aria-busy`, "Adding…"), so focus is lost while the request runs; after the answer the View moves it to the target of the case only when `ui/focusUnmoved` allows it and no other list of the lesson got an add press after its own (a busy button there leaves focus on `<body>`, which `focusUnmoved` alone reads as not moved). "Add all" with every row marked uses the existing `ariaDisabled` of the secondary variant. A retry keeps `ErrorWithRetry` mounted with its own `busy` (`aria-disabled`, label and focus kept).
9. **Plain text.** Word and translation are shown with `items/PlainText.tsx` in the student row and both teacher views; the outline text and the buttons' `aria-label` are plain strings (`R2-S5`).
10. **`project`** keeps the rows with both sides filled, so a saved item with its rows cleared previews the empty line; a draft's pane stays as `web-content-items/R15-S2` (`R2-S3`).
11. **`IconButton` gets an optional `accessibleName`**, the whole name where "label: context" does not fit ("Remove word 2"); the tooltip stays the label. Other uses do not change.

Reused from the dictionary: `errors.VOCABULARY_LIMIT_REACHED` (it arrives as the `ApiError` message) and `languages.*`. Not reused: `LearnedMarker` (needs practice data), `ui/languagePair.ts` (the student view has no reliable source language), `errors.TRANSLATION_NOT_APPLICABLE` (it speaks only of the native language, not of the list's translation language) and the plural result texts of the import dialog.

## Existing tests that change

No assertion is removed and no count of assertions falls.

`ITEM_TYPES` gains `wordlist` as its last entry. `toHaveLength(19)` on `ITEM_TYPES` becomes 20 (positions unchanged) in the `R1-S1` test of `src/items/` `audio/entry.test.tsx`, `video/entry.test.tsx`, `embed/entry.test.tsx`, `image/entry.test.tsx`, `link/entry.test.tsx`, `labelPictures/entry.test.tsx`, `voice-recording/entry.test.tsx`, `photo-answer/entry.test.tsx`, `sort/registered.test.tsx`, `true-false/registered.test.tsx` and `wordBox/registered.test.tsx`. In `photo-answer/entry.test.tsx` `ITEM_TYPES.at(-1)` becomes `ITEM_TYPES.at(-2)`.

The exact code list gains `'wordlist'` after `'photo-answer'` in:

- `web-item-true-false/R1-S1` (`true-false/registered.test.tsx`), `web-item-word-box/R1-S1` (`wordBox/registered.test.tsx`), `web-item-free-text/R1-S1` (`free-text/registered.test.tsx`);
- `web-content-items/R7-S9` (`registry.test.tsx`), `web-content-items/R13-S4` (`testOnlySetup.test.ts`);
- `web-content-items/R7-S17` and `R12-S9` (`src/ui/ItemPicker.test.tsx`).

`web-content-items/R12-S6` (`registry.test.tsx`) also reads the `wordlist` entry, with its `en` and `ru` texts and its `items.types.wordlist.*` keys.

Catalogue (`src/items/catalogue.test.ts`): `CODES` gains `'wordlist'` after `'embed'` and the `en` and `ru` text tables a `wordlist` row (`R12-S1` to `R12-S4`); `R12-S1` adds it to the `material` list; `R12-S2` expects 20 different icons, not 19.

Icons, `web-content-items/R12-S5` (`src/ui/icons.test.tsx`): the `t-*` rows stay 19 and equal the catalogue's icon names without `book` (the set comparison); the two "different icons" counts become 20; `book` is added to the loop's expectations by looking each catalogue row up in the whole table, and its own row is asserted to exist. The `book` row then gets every attribute assertion of the loop.

`wordlist` used as a tickable type: in `src/ui/ItemRows.test.tsx` and `web-homework/R1-S5` (`src/pages/LessonPage.test.tsx`) `wordlist` moves to the display-only list and `photo-answer` takes its place among the others.

Browser tests and fixtures:

- `e2e/itemWordBox.spec.ts`, `e2e/itemSort.spec.ts`, `e2e/itemReorder.spec.ts` (`R4-S1` of each): the course of this test has no target language, as the GIVEN says; no assertion changes.
- `e2e/fixtures/typeCatalogue/mountTypeCatalogue.ts`: the mocked course gets `targetLanguage: lang`, so the picker holds all 20 types.

Unchanged: every count of picker buttons (19) in the tests that render the picker without the new prop, or for a course with no target language; `reorder/registered.test.tsx`; `src/pages/ItemEditor.test.tsx` (the application registry run of `web-content-items/R7-S1` already uses a course with no target language); `e2e/items.spec.ts` and `e2e/russianFit.spec.ts` (mocked courses with no target language).

## Risks / Trade-offs

- [Two rows with the same word: "Add" on the second takes the first's translation, and both are marked] -> accepted (backend rule); the scenario says it.
- [A translation language equal to the course's target can be saved; every add then answers 409] -> the student reads the "cannot be added" message.
- [The teacher edits the list while the lesson is open: a row's "Add" answers 400, "Add all" adds words the student has not seen] -> the "changed" message with "Reload"; the counts report what was added, and a shown word the answer does not name stays unmarked.
- [A natively disabled busy button drops focus to `<body>` while the request runs] -> accepted (`design-code.md` "States"); focus is restored after the answer.
- [Buttons are shown although the add is known to fail] -> one rule in the backend; decided (proposal, 12).

## Migration Plan

No migration. Reverting the frontend hides the type again; stored items are untouched.

## Text for `design-code.md` (not edited by this change)

For the PR block "Decisions to check":

- In "Copy and languages", the list of item type names: after "Photo answer / Photo" add "; Word list / Vocab", and after «Ответ фотографией / Фото» add «; Список слов / Лексика».
- In "Buttons, icons and tooltips", "Icons", after "`t-*` are item types" add: "except Word list, which reuses `book`".

## UI design

### Screens touched

- Teacher lesson page: the picker, an outline row, the editor pane with "How students see it".
- Student lesson page: the item.
- Teacher lesson preview page: the item, no add actions.

### Layout

Desktop, editor (container 30rem and wider):

```
Title            [______________________]
Translation language  [Russian        v]
Words
Up to 50 words. A word is up to 100 characters, a translation up to 200.
Word                    Translation
[apple______________]   [яблоко_____________]  x
[dog________________]   [собака_____________]  x
(+ Add word)   Words: 2 of 50
```

At 360 px each row is stacked: "Word 1", its input, "Translation 1", its input, then "x", with a divider between rows.

Desktop, student:

```
Translation: Russian                     [ Add all ]
Added: 2. Already in your dictionary: 1.
apple          яблоко                    + Add
dog            собака                    (v In your dictionary)
```

At 360 px: the header wraps; each row is word, translation, then button or badge, stacked.

### States per screen

| Screen | Empty | Loading | Error | Disabled | Success |
|---|---|---|---|---|---|
| Picker | no entry without a target language | "Adding…" does not apply (a draft) | as today | as today | draft opens |
| Editor | draft with one empty row; preview `items.draft.preview` | language list loading, as `LanguageSelect` does | field errors; language list alert with "Try again"; footer banner; conflict banner | "Remove word" at 1 row, "Add word" at 50 | "Saved" |
| Student view | not reachable (1 word at least) | "Adding…", other add buttons disabled; on a retry the alert stays and "Try again" is `aria-disabled` | full, not applicable (focus back to the pressed button), failure with "Try again", changed with "Reload"; each cleared when the next add starts | "Add all" once all rows are marked; every add button while "Reload" runs | result line, badges |
| Preview | a saved item with no complete row: `items.editor.preview.empty`; a draft: `items.draft.preview` | none | none | none | list only |

### Copy

| Key | `en` | `ru` |
|---|---|---|
| `items.types.wordlist.short` | Vocab | Лексика |
| `items.types.wordlist.full` | Word list | Список слов |
| `items.types.wordlist.description` | Words with translations the student can add to the dictionary. | Слова с переводом, которые ученик может добавить в словарь. |
| `items.wordlist.language` | Translation language | Язык перевода |
| `items.wordlist.words` | Words | Слова |
| `items.wordlist.hint` | Up to 50 words. A word is up to 100 characters, a translation up to 200. | До 50 слов. Слово — до 100 символов, перевод — до 200. |
| `items.wordlist.word` / `.translation` | Word / Translation | Слово / Перевод |
| `items.wordlist.wordN` / `.translationN` | Word {n} / Translation {n} | Слово {n} / Перевод {n} |
| `items.wordlist.remove` / `.removeN` | Remove word / Remove word {n} | Удалить слово / Удалить слово {n} |
| `items.wordlist.add` | Add word | Добавить слово |
| `items.wordlist.count` | Words: {n} of 50 | Слов: {n} из 50 |
| `items.wordlist.characters` | Characters: {n} of {max} | Символов: {n} из {max} |
| `items.wordlist.errors.wordRequired` / `.wordTooLong` | Enter the word. / The word is longer than 100 characters. Shorten it. | Введите слово. / Слово длиннее 100 символов. Сократите его. |
| `items.wordlist.errors.translationRequired` / `.translationTooLong` | Enter the translation. / The translation is longer than 200 characters. Shorten it. | Введите перевод. / Перевод длиннее 200 символов. Сократите его. |
| `items.wordlist.errors.language` | Choose the translation language. | Выберите язык перевода. |
| `items.wordlist.errors.wordsRequired` / `.wordsTooLong` | Add at least one word. / A list holds at most 50 words. Remove some. | Добавьте хотя бы одно слово. / В списке не больше 50 слов. Удалите лишние. |
| `items.wordlist.view.translation` | Translation: {language} | Перевод: {language} |
| `items.wordlist.view.add` / `.addName` | Add / Add: {word} | Добавить / Добавить: {word} |
| `items.wordlist.view.addAll` | Add all | Добавить все |
| `items.wordlist.view.adding` | Adding… | Добавление… |
| `items.wordlist.view.added` | In your dictionary | В вашем словаре |
| `items.wordlist.view.resultAdded` / `.resultSkipped` | Added: {n}. / Already in your dictionary: {n}. | Добавлено: {n}. / Уже в словаре: {n}. |
| `items.wordlist.view.notApplicable` | These words cannot be added to your dictionary for this course. | Для этого курса эти слова нельзя добавить в словарь. |
| `items.wordlist.view.failed` | The words could not be added. Try again. | Не удалось добавить слова. Попробуйте ещё раз. |
| `items.wordlist.view.changed` | This list changed or is no longer available. Reload the lesson. | Список изменён или больше недоступен. Загрузите урок заново. |

Existing keys: `errors.VOCABULARY_LIMIT_REACHED`, `languages.*`, `ui.tryAgain`, the "Reload" of the answer frame, `items.editor.preview.empty`, `items.draft.preview`.

### a11y

- Editor focus order: Title, language select, then per row word, translation, "Remove word", then "Add word", footer. "Add word" focuses the new word input; a removal focuses the word input that took its place, else the one above.
- Column headings are visual; every input has its own label ("Word n", "Translation n"). "Words" is a `fieldset` with a legend.
- A counter and an error describe their input; errors use `aria-invalid`.
- Student: a row's button is named "Add: {word}" (it starts with the visible text). Word and translation carry `lang`. The badge takes `tabindex="-1"` and focus. The status region is in the page before its text.
- A busy add button is natively disabled with `aria-busy` (the shared `Button`); after the answer focus goes to: the row's badge, "Add all", "Try again", "Reload", or back to the pressed button (full, not applicable). Never moved when the student focused another control.
- Word and translation are plain text everywhere, the buttons' accessible names included.
- Enter and Space activate native buttons; no key handler is added.

### Components and tokens

Reused: `LanguageSelect`, `TextInput`, `IconButton` (`close`), `Button` (quiet with `plus`, secondary, `busy`; `ariaDisabled` on the secondary "Add all"; unchanged), `focusUnmoved`, `FieldErrors`, `StatusBadge` (success, `check`), `StatusMessage`, `ErrorWithRetry` (secondary), `LiveStatus`, `PlainText`. New components: the Editor and the View of the type only. No new token and no new icon.

### Visual plan

**Editor**
- Hierarchy: the footer "Save" is the only primary; then the rows; hint, counters and headings are muted.
- Order: Title, "Translation language", fieldset "Words": hint, column headings, rows, "Add word" with "Words: n of 50", list errors.
- Row in a container of 30rem and wider: `minmax(0,1fr) minmax(0,1fr) auto`, labels visually hidden, headings as columns. Narrower: labelled "Word n", "Translation n", then "x", divider between rows.
- Tokens: as `items/matching/Editor.module.css` (`--space-group`, `--space-inline`, `--space-block`, `--color-divider`, `--color-text-muted`, `--text-small`).
- Density: that of the matching editor.

**Picker and row**
- Entry: `book` icon, "Word list" (600), muted description; group "Material", last.
- Outline row: `book`, "Vocab", "word - translation" of the first row.

**Student view**
- Hierarchy: words first (`--weight-strong`), translations second (regular), "Translation: ..." muted, actions quiet.
- Header: flex wrap, language line at the start, secondary "Add all" at the end, `--space-button-gap`; the result line directly under it, with one line kept while it is empty (student page only), then the banner.
- Rows: a `ul`, `--color-divider` between, `--space-group` padding; container of 30rem and wider: word, translation, action in columns, the action column holding button or badge so nothing jumps; narrower: stacked.
- Type: `--text-reading` on `--line-height-reading`; `overflow-wrap: anywhere`.

**Teacher preview (page and box)**
- The same list without the action column; the box is the existing sunken preview.

### Live-check items

| Route, account, locale | State | Why not a shot |
|---|---|---|
| `/teacher/courses/:c/lessons/:l`, teacher, en and ru, 360 | editor with 50 rows: scroll, Add and Remove, "Save" reachable over the footer and tab bar | phone |
| the same, 64-80rem and 80rem and wider | editor columns or stacked by container; preview beside | other widths |
| the same, teacher, ru, 1280 | the picker with 20 entries scrolls; «Список слов» fits; the row column «Лексика» | locale |
| `/student/courses/:c/lessons/:l`, student, en and ru, 360 and 320 | 50 rows of 100 and 200 characters, a long unbroken word, badges and banners wrap | phone |
| the same, student whose native language is the course's target | "Add all" gives the not-applicable message | needs a special account |
| the same, student with a full dictionary | the full message | needs 2000 entries (a component test covers it) |
| the same, student, Safari | focus after "Add" and "Add all" | browser-specific |
| `/teacher/courses/:c/lessons/:l/preview`, teacher, ru | no buttons | locale |

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- design-code.md#Direction: "One accent ... used rarely, for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- design-code.md#Tokens/Type: `--text-small` is "the smallest size, never undercut"; "student content is never small" (#Type); counters use `tabular-nums` (#Type).
- design-code.md#Space and shape: "Parents lay children out with `gap`"; "Buttons never touch fields, cards or each other (`--space-button-gap` ...)"; shadow only on overlays.
- design-code.md#States: loading: "the button is disabled, its label becomes the progressive form ..., `aria-busy=\"true\"`, and its width does not change".
- design-code.md#States: error: danger border, alert icon, message below; `aria-invalid` and `aria-describedby`; "A form-level error is a banner."
- design-code.md#Buttons, icons and tooltips/Button roles: "one primary per group"; "Create and page-level quiet actions are icon + word in text colour ... Their icon is `plus`."
- design-code.md#Buttons, icons and tooltips/Icons: "Meanings are fixed: `t-*` are item types"; "Never emoji". (Departure: the reuse of `book`, proposal 2.)
- design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons: `aria-label` = tooltip text plus the object; icon-only at 360 only for listed cases such as "Remove option x" beside its text.
- design-code.md#Components/Fields: label 600, control, hint and error `--space-adjacent` apart; fields `--space-block` apart; native select.
- design-code.md#Components/Badge: "Icon (`--icon-size-small`) + word ... no wrapping."
- design-code.md#Components/Banner: tone fill; alert for errors, status for success; retry button below at its own width.
- design-code.md#Components/Builder: "A phone shows the item type's name on a small muted line above the preview"; "How students see it" is a sunken box in `--text-reading`; picker entry = icon, full name (600), muted line.
- design-code.md#Components/Lesson and homework (student): text column `--reading-width`, `--text-reading` on `--line-height-reading`.
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- design-code.md#Copy and languages: nouns for type names; ru formal «вы», «» quotes, `…`, ё, a busy label is a noun («Добавление…»).
- design-code.md#Accessibility: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; nothing restored when the person moved focus; content carries the course `lang`; sticky bars never cover focus.
- project-rules.md#Base rules: tokens only, no raw lengths or colours; copy through i18n. C7 native elements; C10 "A message says what happened and how to fix it"; C14 empty = text plus action; C16 no icon library.
- checklist.md#Forms: "Submit button stays enabled until request starts"; "Never block paste". #Content Handling: anticipate very long inputs; `overflow-wrap`. #Performance: over 50 rows needs paging (50 is the cap here).
- accessibility.md#Live regions (4.1.3): announce dynamic results without moving focus; the region exists before its text changes.
- visual-criteria.md#1. Hierarchy, visual-criteria.md#5. Alignment, visual-criteria.md#6. Density: one primary element; shared left edges; loading and error states "keep the layout steady, with no jumps".

### Shot list

Desktop 1280x800, `en`. No "before" shots: the type is new.

1. Full: the lesson page with a saved word list open in the editor (3 rows, preview). The new editor.
2. Full: the student lesson with a word list before any add. The new view.
3. Full: the same after "Add all" with one skipped word. The result line and badges.
4. Full: the picker open in a course with a target language. The new entry and icon.
5. Crop: editor errors (language, word, translation) and an over-limit counter.
6. Crop: a row "Adding…" with the other buttons disabled.
7. Crop: the full-dictionary banner.
8. Crop: the failure with "Try again".
9. Crop: the changed list with "Reload".
10. Crop: the student row and "How students see it" with Markdown, HTML and `$` values shown literally.
11. Crop: the not-applicable banner.
12. Crop: the draft editor: one empty row, "Remove word" disabled, the select's placeholder and the draft preview line.
13. Crop: the row badge holding keyboard focus.
14. Crop: "Try again" while its retry runs, the add buttons disabled.
15. Crop: the error of the list itself under "Add word".

More than five crops: each is a distinct state of the one new component.
