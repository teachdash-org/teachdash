# Design

## Context

See `proposal.md`. The backend is on `main` (spec `vocabulary` R6-R8):
`GET /api/student/vocabulary/practice` (`mode`, `size`, a language pair; `pairs` and
`tasks`, 409 `NOT_ENOUGH_ENTRIES`), `POST /api/student/vocabulary/{id}/practice`
(`{mode, answer}`, answering `{correct, expected, streak, learned}`), and `practice` on
each list item. `pairs` carries no count of different translations, so the page learns that
choosing is not possible only from a 409. A POST is not idempotent (#1085). `apiRequest`
has no timeout.

## Goals / Non-Goals

**Goals:** one route with the views start, question, feedback and summary, the "Practise"
button and the learned marker.

**Non-Goals:** the teacher's view (#499), import (#592), a timer, scores, sound. No new
dependency, token or icon; no Flyway migration; no backend change.

## Decisions

D numbers are those of `proposal.md`.

- **Views in component state (D14).** No state in the URL; leaving loses the session.
  Alternative: query parameters for mode and pair (more to keep in step, not asked for).
- **`practice` on an entry.** `api/vocabulary.ts` reads it as `{streak, learned, ...}` or
  null. Absent reads as null, because `PATCH` answers carry no `practice` (vocabulary
  R8-S3) and share `toEntry` with `listVocabulary`; a present value without a numeric
  `streak` and a boolean `learned` is a malformed entry. The page takes only `text`,
  `translation` and `context` from a `PATCH` answer, so the marker stays. The fixture
  `practice: { correct: 1 }` of `api/vocabulary.test.ts` becomes a valid value; the fixtures
  without `practice` stay as they are. #499's teacher list can share `toEntry`.
- **Start data.** One `GET ... mode=TYPE` on arrival gives `pairs` and the default pair
  (never a 409). "All learned" is `learned === total` of the chosen pair, so a pair change
  sends nothing. The pairs and the "all learned" test are in `PracticeStart`. "Start" and "Practise again" send `mode` and both languages and leave
  `size` to the default. Returning to the start view inside a session (a 409, "End session"
  with no answer) keeps the pair and mode and sends nothing.
- **A batch with no tasks** shows the start view built from that response. When the chosen
  pair is not among its `pairs` and others remain, the first pair of the response is
  selected, with no error and focus on the h1.
- **Every task answered 404.** No "0 of 0" summary: focus moves to the h1 before the question
  goes (unless the person moved it out of the question during the request), then the arrival
  `GET` is sent again. The page shows "Loading…", then the start view
  as on arrival (the default pair, "Choose the translation" selected, the block of choosing
  cleared) with the skip line, or the arrival load error (R6-S11). "End session"
  with no answer, also after skips, returns to the start view without a request.
- **Failed batch request.** On arrival the error replaces the form; after "Start" or
  "Practise again" the view stays and the error stands under it, so the choice is kept.
- **Errors kept as kinds.** The page stores the failure, not its translated text, so a
  language switch re-renders it.
- **Late answers.** A POST is never aborted. Its response is applied only when the session
  and the task position it was sent from are still the ones shown, never by entry id: a new
  session usually serves the unanswered entry again.
- **A result.** A 200 to the POST without a boolean `correct` and `learned`, a string
  `expected` and a numeric `streak` is a failure with "Try again", like a 5xx.
- **Keys (D4).** 1-4: `onKeyDown` on the question group, ignoring `repeat`, Ctrl, Meta and
  Alt. Held keys: while the page is mounted, one capture-phase `keydown` listener on the
  document prevents the default of a repeated Enter or Space, so it covers the TYPE input,
  "Next", "Start" and "Try again" too. No handler on a `<button>`.
- **Busy controls.** No change of `ui/Button.tsx`. The pressed "Start", "Practise again",
  "Check", "Try again" or option uses the native `busy` (disabled, `aria-busy`, busy label:
  "Loading…" for a batch, "Checking…" for an answer). The other three options use
  `ariaDisabled` (variant `secondary`). "Check" beside a failed answer, and "Start" or
  "Practise again" while its "Try again" is pending, are plain `disabled`. The mode radios
  and the pair select are disabled while a batch request from the start view is pending.
  These "Try again" buttons are `Button`s under a danger `StatusMessage`, not
  `ErrorWithRetry`, which keeps a pending retry `aria-disabled`; only the arrival load
  error uses `ErrorWithRetry`.
- **Focus.** Native `disabled` would drop focus, so the page moves it before disabling:
  option or "Try again" in CHOOSE to the question group; "Check" or "Try again" in TYPE to
  the input (read-only while pending); "Start" and its "Try again" to the h1; "Practise
  again" and its "Try again" to the summary heading. After a failure focus goes to "Try
  again" (answer) or to the pressed button (Start, Practise again). After a late 404 the
  summary heading or the h1 takes focus unless the person moved it out of the question (the
  answer controls and "End session") during the request.
- **Skip line.** One `role="status"` (`StatusMessage`, neutral) rendered by `PracticePage`
  above all views and kept mounted across them; it has no children when there is no line.
  It goes on "Next", "End session", a POST 409 and a batch request that succeeds; so on the
  start view after a reload it stays through a change of mode or pair.
- **Answered options.** The `CHOOSE` busy label stands where the option's digit was; after
  a failed answer no option is marked.
- **"Learned in this session"** lists every answer with `learned: true`.
- **Full width on phones.** "Check" and "Next" get it from a layout wrapper in
  `ui/PracticeTask` (`PracticeAction`), not from `Button fullWidth`: `web-client` R27-S9
  keeps that variant for the lone submits of login, set-password and join, and its test is
  unchanged. "Practise again" and "Back to the dictionary" are stacked and full width below
  64rem (`SummaryActions` in `ui/PracticeResults`).
- **Long pair label.** A closed native select cuts it at 360 px (R6-S14 forbids it), so
  `ui/Select` has an optional `wrapValue`: the label is drawn, `aria-hidden`, over the
  select's transparent text and wraps; the select grows with it and keeps its accessible
  value. Under forced colours the drawn label is hidden. Other selects do not change.
- **Marker (R9).** `ui/LearnedMarker` takes the `practice` value only, so #499 can use it
  in the teacher's list. Nothing else is prepared for #499 or #592.
- **"Practise" (D11, D13).** Uses the list's last `total`, which is the unsearched total
  only while no search is active; with a search the button is enabled. "A search is active"
  means the search of the shown `total` (`searched` of the list hook), not the URL's `q`, so
  clearing a no-match search does not disable it before the answer. While no list is shown,
  the URL's `q`, which `useVocabularyList` returns as `query`, decides it. The hint shows only when
  "Add word" is enabled.

## File plan

Paths under `frontend/src/` unless said otherwise.

- New: `pages/PracticePage.tsx` (session state), `pages/PracticeStart.tsx`,
  `pages/PracticeQuestion.tsx`, `pages/PracticeSummary.tsx`, `ui/ChoiceGroup.tsx` and CSS
  (fieldset, legend and the radio's hint), `ui/PracticeOptions.tsx` and CSS (option buttons
  and the static list; long texts wrap), `ui/PracticeTask.tsx` and CSS (prompt, feedback and
  the layout of the task's buttons), `ui/PracticeResults.tsx` and CSS (word lists and summary
  buttons), `ui/LearnedMarker.tsx` and CSS, `frontend/e2e/practice.spec.ts`,
  `pages/PracticePage.test.tsx`. `PracticeStart.tsx` also exports `BatchFailure` (the alert
  and "Try again" of a batch request), which the summary uses.
- Changed: `api/vocabulary.ts` (`practice` typed and checked, the two calls),
  `pages/VocabularyPage.tsx` (header action, marker), `pages/useVocabularyList.ts` (returns
  `query`), `ui/Choice.tsx` and CSS (`disabled`), `ui/TextInput.tsx` (`judged`, styled in
  `ui/Field.module.css`), `ui/StatusBadge.tsx` and CSS (`alignBaseline`), `ui/Select.tsx`
  with `ui/Field.module.css`
  (`wrapValue`), `ui/Rail.tsx` (Dictionary `end: false`), their tests,
  `frontend/e2e/vocabulary.spec.ts`.
- Shared files, small edits only, because open PRs #1076 and #1047 touch them: `App.tsx`
  (one import, one route), `i18n/en.json` and `i18n/ru.json` (keys added beside the
  `vocabulary` section, none reordered).
- `scripts/check-scenario-coverage.sh` already lists `web-vocabulary`.

## Decisions to check

Exact wording proposed for `.agents/design/design-code.md`; the file is not edited here.
It goes into the PR block "Decisions to check".

For the engineer:

- A pending "Try again" under "Start", "Practise again" and a failed answer is natively
  disabled with focus moved away, not `aria-disabled` with focus kept as
  `design-code.md#States` says for a pending retry. Chosen so that `ui/Button.tsx` does not
  change.
- `web-client` R27-S9 limits `Button fullWidth` to the lone submits of login, set-password
  and join, so "Check" and "Next" get their width from a wrapper instead. Should R27-S9 name
  the practice page?
- One change although it touches the dictionary page too, past the one-page limit of
  `openspec/workflow.md`: the button and the marker are the entry and the result of the
  same flow, and the issue asks for them together.

The file does not name Dictionary yet (the text proposed by #498 was not applied), so:

- "Components/Rail and phone tab bar", the bullet about current items: replace "and Teachers
  on `/student/teachers`." with "Teachers on `/student/teachers`, and Dictionary on
  `/student/vocabulary` and below."
- The same section, the student's links: after the Teachers item add "Dictionary (`book`
  icon, `rail.dictionary`, opens `/student/vocabulary`, added by #498)".
- "Buttons, icons and tooltips", "Meanings are fixed": add "`book` is also the student's
  \"Dictionary\" link; `play` also means \"Practise\" on the dictionary page; `check` also marks a learned word (the
  \"Learned\" marker and \"Learned!\")."

## Run load rules

- Local Playwright runs only the spec files of the changed pages, on all 3 projects; the
  full run is started by the main agent on GitHub Actions.
- A local run over 5 minutes waits in the queue of `.agents/reports/lane-b-rules.md`;
  Vitest uses `--maxWorkers=4` while another clone runs tests.

## UI design

### Screens touched

- `/student/vocabulary/practice` (new): start, question, feedback, summary.
- `/student/vocabulary`: the header action row and the row name line.
- The student rail and "More" menu: Dictionary stays current on the new route.

### Layout

Desktop (64rem and wider), reading column:

```
| rail | < Back: Dictionary                                   |
|      | Practice                                             |
|      | 3 of 10                                              |
|      | apple                                                |
|      | [ 1  яблоко                                        ] |
|      | [ 2  груша                                         ] |
|      | [ 3  слива                                         ] |
|      | [ 4  инжир                                         ] |
|      |                                                      |
|      | End session                                          |
```

360 px: title bar (back button, parent "Dictionary", "Practice"), the same column;
"Check", "Next", "Practise again" and "Back to the dictionary" full width; a long pair label
wraps inside the select; the tab bar below.

### Visual plan

valid for this change only; on a conflict `design-code.md` wins

Tokens (all existing, none new): `--content-width`, `--text-title/-large/-base/-small`,
`--weight-strong`, `--space-adjacent/-inline/-group/-block/-section`, `--space-button-gap`,
`--color-surface/-surface-sunken/-divider/-text/-text-muted/-control-border/-success-*/-danger-*/-neutral-*`,
`--control-height`, `--radius`, `--icon-size/-small`.

Frame (all practice views): `Page` reading column; wide: `BackLink` "Back: Dictionary",
h1 "Practice"; 360: title bar with back button and parent "Dictionary". `FrameBanner` first.

1. Start. Primary: "Start". Secondary: mode radios (legend "Mode"). Tertiary: hint. Order: pair `Select` (2+ pairs), radios, hint under the disabled radio (`--text-small` muted), "Start". Blocks `--space-block` apart.
2. Start, loading / error: "Loading…"; danger banner + secondary "Try again". No form.
3. Start, no entries: muted sentence + link "Open the dictionary". All learned: the pair `Select` stays, sentence "All words learned." replaces radios and "Start".
4. Question CHOOSE. Primary: the word (`--text-large` 600, `lang`). Secondary: four full-width secondary options, one column, `--space-button-gap`, text start-aligned, wraps. Tertiary: "3 of 10" (small muted, above), digits, quiet "End session" (`--space-section` below).
5. Question TYPE: the translation in the same place; labelled input, "Check" primary (full width at 360); "End session" below.
6. Feedback: same layout and position; options static (chosen: icon + border) or the typed input read-only; `ResultLine`; "Expected:" line; "Learned!" success badge; primary "Next" (full width at 360). Controls above do not move. A pending answer keeps the normal input look; the judged read-only input has the sunken read-only look.
7. Busy: chosen option, "Check" or the retry shows "Checking…" with width kept, natively disabled; other options `aria-disabled`. Retry: banner + "Try again" below the answer. Skipped: neutral banner above the task.
8. Summary. Primary: h2 "4 of 6 correct" (focused). Secondary: h2 "Learned in this session" and "Missed words", plain lists (word, then translation muted; `lang`); an empty list is left out. Then "Practise again" primary, "Back to the dictionary" quiet, stacked at 360.
9. Dictionary page: header action row "Practise" (quiet, `play`) + "Add word" (primary); disabled hint line in `PageContent`. Row name line: word, "From your teacher", then "Learned" badge or "2 of 3".

### States per screen

| View | Loading | Empty | Error | Disabled / busy | Success |
| --- | --- | --- | --- | --- | --- |
| Start | "Loading…" | no words; all learned | load banner with retry; "Start" failure under the form; skip line | "Start" or its retry busy, mode and pair disabled; choosing disabled with hint | first task |
| Question | - | - | field error (TYPE); banner with retry; skip line | chosen option, "Check" or retry "Checking…" | feedback |
| Feedback | - | - | - | options static, input read-only | result, expected, "Learned!" |
| Summary | - | a list left out | "Practise again" failure with retry | "Practise again" or its retry busy | counts and lists |
| Dictionary | - | "Practise" disabled with hint | - | disabled while nothing loaded | marker on rows |

### Copy

Keys under `vocabulary.practice.*` and `vocabulary.learned*`. Reused: `ui.loading`,
`ui.tryAgain`, `studentLesson.result.correct` / `.wrong`, `errors.*`.

| en | ru |
| --- | --- |
| Practise (button) | Тренировка |
| Practice (h1) | Тренировка |
| Back: Dictionary | Назад: Словарь |
| Add a word to start practising. | Чтобы начать тренировку, добавьте слово. |
| Mode | Режим |
| Choose the translation | Выбрать перевод |
| Type the word | Написать слово |
| Languages | Языки |
| {{pair}} ({{count}} word(s), {{learned}} learned), plural forms | {{pair}} ({{count}} слово / слова / слов, выучено {{learned}}) |
| Start | Начать |
| No words to practise yet. | Пока нет слов для тренировки. |
| Open the dictionary | Открыть словарь |
| All words learned. | Все слова выучены. |
| Add at least 4 words with different translations. | Добавьте не меньше 4 слов с разными переводами. |
| Your practice could not be loaded. | Не удалось загрузить тренировку. |
| {{n}} of {{total}} | {{n}} из {{total}} |
| Your answer | Ваш ответ |
| Check / Checking… | Проверить / Проверка… |
| Type the word. | Напишите слово. |
| Expected: {{word}} | Правильный ответ: {{word}} |
| Learned! | Выучено! |
| Next | Дальше |
| End session | Закончить |
| The previous word was deleted, so it was skipped. | Предыдущее слово удалено, поэтому пропущено. |
| {{right}} of {{total}} correct | Верно {{right}} из {{total}} |
| Learned in this session | Выучено сейчас |
| Missed words | Слова с ошибками |
| Practise again | Тренироваться ещё |
| Back to the dictionary | Вернуться в словарь |
| Learned | Выучено |
| {{n}} of 3 | {{n}} из 3 |
| Practice: (hidden) | Тренировка: |

Non-breaking spaces after one-letter words and ё as in the copy rules.

### A11y

- Focus: the moves before a button is disabled are in "Decisions", Focus. Arrival and a successful load retry, the h1; after a 409 on "Start", the "Type the word" radio; each `CHOOSE` task the option group (named by the word, `aria-describedby` progress); each `TYPE` task the input (described by word and progress); a failed answer "Try again"; after an answer "Next"; the summary its heading; never `<body>`.
- Keys: 1-4 only with focus in the group, no modifiers, no repeat; Enter and Space native; Enter sends the form in `TYPE`.
- `lang`: the source language on the word and the typed input, the translation language on translations, in options, feedback and summary.
- Skip line: in the page-level `role="status"`, present before its text (WCAG 4.1.3).
- Result: icon and word; `role="status"` present before its text; decorative digits `aria-hidden`; `aria-keyshortcuts` optional.

### Components and tokens

Reused: `Page`, `PageHeader`, `TitleBar`, `BackLink`, `Button`, `ButtonLink`, `ButtonRow`,
`Select` (with the new `wrapValue`), `Choice`, `TextInput` (with the new `judged`), `Form`,
`Section` (summary headings), `ResultLine`, `StatusBadge` (with the new `alignBaseline`),
`StatusMessage`, `ErrorWithRetry`, `LiveStatus`,
`Text`, `TextLink`, the `play` and `check` icons.
New: `ChoiceGroup`, `PracticeOptions`, `PracticeTask`, `PracticeResults`, `LearnedMarker`.
New tokens: none.

### Live-check items

Account: an e2e or seeded student with 12 or more words in one pair and a second pair.

- `/student/vocabulary/practice`, 360, en and ru, all four views, a 500-character translation option and a 200-character word: no horizontal scroll, nothing under the tab bar (phone, not shot).
- `/student/vocabulary`, 360 and 1280 ru: header with "Practise" and "Add word"; name line with both badges (locale, width).
- `/student/vocabulary/practice`, the account above, keyboard only, one session per mode: focus after each step, held Enter does not skip feedback or answer the next task, 1-4 inert outside the group and with Ctrl or Cmd (behaviour).
- The same route and account, VoiceOver: the prompt read on each task, the result announced once with the expected word in its language, the skip line announced (not a shot).
- The same route and account: browser Back, Forward and reload mid-session; language switch on the feedback view; expired session on "Check", then sign in (state, not a shot).
- The same route and account: delete a served word on `/student/vocabulary` in another tab, then answer it (404 skip).

### Shot list

Desktop 1280x800, `en`, student.

Full screens:

1. Practice start with two pairs: the new page's first view.
2. `CHOOSE` question: the main working view.
3. Summary with learned and missed words: the end view.
4. Dictionary page with "Practise" and both marker kinds: the changed page; with a "before" crop of the header and one row, because the look changes.

Crops, one per distinct state of the new components:

- (a) `CHOOSE` wrong feedback.
- (b) `TYPE` correct with "Learned!".
- (c) `TYPE` question with the field error.
- (d) Start with choosing disabled.
- (e) All learned.
- (f) No entries.
- (g) Answer retry banner.
- (h) Disabled "Practise" with its hint.
- (i) Option busy "Checking…" (response held): the new option component's busy look.
- (j) `CHOOSE` right feedback: (b) shows only `TYPE`.
- (k) `TYPE` wrong feedback: (a) shows only `CHOOSE`.
- (l) "Start" failure under the form: a new place for an error and retry.
- (m) Skip line above a task.
- (n) "Start" pending (batch response held): the wrapped pair select and the chosen radio disabled.

Not shot: the load error and the "Practise again" failure, which look like (g), (l) and the
load errors of existing screens.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins
- `design-code.md#Direction`: "A calm working tool, not a playful one"; "One accent ... used rarely, for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Tokens/Layout`: `--content-width` 40rem "forms and text pages"; wide is `64rem`.
- `design-code.md#Type`: "`--text-large` 600: dialog titles and section headings (h2)"; "Never below `--text-small`"; "student content is never small"; "Numbers in columns and counters use `font-variant-numeric: tabular-nums`".
- `design-code.md#Space and shape`: "Parents lay children out with `gap`"; "Disabled = `--opacity-disabled` ... native `disabled` attribute"; "Buttons never touch fields, cards or each other".
- `design-code.md#States`: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... `aria-busy=\"true\"`, and its width does not change"; "Page loading is the text \"Loading…\""; pending retry: "`aria-disabled=\"true\"` and no native `disabled`, so focus stays on it".
- `design-code.md#States`: "Error: an input gets a `--border-width-strong` `--color-danger-text` border ... `aria-invalid=\"true\"` and `aria-describedby`. A form-level error is a banner."; "Empty: text that says what is missing and, where there is one, a `src/ui/` action".
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary ... one primary per group"; "Secondary: surface fill, control border. Quiet: transparent"; "A full-width variant exists for phones"; "Create and page-level quiet actions are icon + word"; "Do not append arrows to button text."
- `design-code.md#Buttons, icons and tooltips/Icons`: "Meanings are fixed: ... `right`, `wrong`, `clock` are answer results; ... `check` marks the chosen language, a saved state and \"just added\"."
- `design-code.md#Components/Fields`: "A field is a label (600), the control, an optional hint ... and an error"; "Select: native `<select>`".
- `design-code.md#Components/Badge`: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... Tones: neutral, success, danger".
- `design-code.md#Components/Banner`: "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`."
- `design-code.md#Components/Page header`: "The action is the accent primary ... and a quiet button may sit beside it in a `ButtonRow`"; "Below `64rem` the action sits under the title bar ... and wraps under it when long."
- `design-code.md#Components/Rail and phone tab bar`: "A title bar ... shows ... a small muted parent line above it when there is one, and a back icon button when the page has a parent."
- `design-code.md#Components/Lesson and homework (student)`: "Result lines are icon + word: right (success), not quite (danger)".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "layouts absorb it with wrapping ... not by truncating."
- `design-code.md#Copy and languages`: "neutral, sentence case, second person, no apologies"; «вы», action buttons in the infinitive, "A busy label on a button is a noun too", "Always write ё", U+00A0 after a one-letter word.
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target"; "Use native keyboard behavior first".
- `design-code.md#Accessibility`: the sticky/fixed bar reserves "its height ... with `scroll-padding-bottom`" (WCAG 2.4.11).
- `project-rules.md#Base rules`: pages "import no CSS and set no `className`"; C3 tokens only; C6 "a change of state stays visible"; C7 "Never add key handlers to a `<button>`"; C12 focus on error; C16 no icon sets.
- `accessibility-wcag22.md#Success criteria by level`: "2.1.4 Character Key Shortcuts" (W3C: or "only active when that component has focus"); "4.1.3 Status Messages".
- `refactoring-ui-patterns.md#Text wrapping and truncation`: "Don't truncate: body text, important information, search results, error messages."
- `frontend-design-copy.md#Writing in the interface`: "An action keeps the same name through the whole flow".
- `critique-rubric.md#Cognitive load`: "up to 4 visible options at any decision point"; "one decision per screen".
