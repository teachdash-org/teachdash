# Design

## Context

See `proposal.md`. `PracticePage` loads one `TYPE` batch of words, holds the pairs and the chosen
pair, and runs a session of one batch; `PracticeQuestion` is the only caller of `answerPractice`.
Backend contract: `vocabulary` R6, R7, R12, R13.

## Goals / Non-Goals

Goals: practice of terms, words unchanged. Non-goals: `requestId` (#1332), any backend change.

## Decisions

### The choice is a union with one key
`pages/practiceChoices.ts`: `PracticeChoice` = `PracticePair & {kind: 'WORD'}` or
`PracticeGroup & {kind: 'TERM'}`; `choicesOf(pairs, groups)` = pairs then groups;
`choiceKey` = `<source>-<translation>` (as today's select values) or `group:<groupId>`. The page holds
`pairs`, `groups` and the chosen key; a session holds its own choice (`WORD` with the languages of the
batch, `TERM` with `groupId` and course id), which keys "Practise again" and the return to the start view.

### Reads
`api/vocabulary.ts` gets `getTermBatch({mode, groupId?})` (`mode`, `kind=TERM`, `groupId`), answering
`{groups, groupId, tasks}`; it throws on a malformed body and on a `groupId` other than the asked one.
`getPracticeBatch` is unchanged. Arrival is `Promise.all` of both: the first failure is the load error,
and the other answer of that attempt is never applied.

### Texts by kind
One map `Record<'WORD' | 'TERM', {choose, type, chooseHint, allLearned, enterEntry, skipped, missed}>`,
indexed by the kind of the choice or session; no `kind === ...` around single strings in the JSX.

### Numbers, loss and nothing left
A word batch sets `pairs` only, a term batch `groups` only. If the asked key is not in the new list of
choices, the first choice is selected (`chooseBlocked` reset) and, when a group was ever received and
a choice is left, the line of P8 is set; a session starts only when the asked choice is kept and there
are tasks. With no choice: the empty text, chosen by whether a group was ever received (one sticky
flag, also the switch of the courses read). The start over of R7-S14 is "as on arrival": the first
choice, the skipped line only (P8 names "Start" and "Practise again").

### Status line
One state, `{type: 'skipped', kind, count}` or `{type: 'moved'}` or none, drawn in the one
`StatusMessage`, so there are never two lines. The kind is stored, so it outlives the session; the
name of the moved line is taken from the chosen choice at render, so it follows the UI language.
`onPair`, `onMode`, `start` and `blockChoice` drop the moved line; the skipped line lives as today.

### What arrives late
Arrival: `Promise.all` and the mounted ref. Batch: one in flight (controls disabled), mounted ref.
Answer: `PracticeQuestion` is keyed by session and task and ignores its answer once gone (unchanged).
Courses: an effect on the flag, its cleanup drops the answer; a failure is swallowed.

### `lang` and body text
`lang` of a term session = `instructionLanguage` of the course with the session's course id, computed
at render, else none; `PracticePrompt`, `PracticeOptions`, `TextInput`, `PracticeFeedback` and
`WordList` take an optional `lang`. They know no kind: a `bodyText` prop (set for a definition) gives
regular weight, `pre-wrap` (as the dictionary does, D38 of `ui-dictionary-terms`), `--text-base` for
the prompt, and for options the digit and mark at the first line.

### One place sends an answer
`PracticeQuestion` `send` stays the only caller of `answerPractice`, for both kinds.

### Dictionary page
`VocabularyScreen` takes `practise` (boolean) in place of `readWords`: link when a search is active or
`total` > 0, else disabled, with `byKind[pageKind].practiseHint` when an entry can be added.
`useKnownWords.ts`, the remembered list answers and the link's focus handoff are deleted.

## Risks / Trade-offs

- [One failed read of two blocks words practice] -> accepted (P1); both are one endpoint.
- [After a start over (R7-S14) with one choice left no line names it] -> the skipped line says what
  happened; the choice is the default, as today.
- [A course assigned after the courses read] its group has no `lang` until the page is opened again.

## Migration Plan

Frontend only; no Flyway migration, no new dependency. Rollback is a revert.

## Open Questions

None.

## UI design

### Screens touched
`/student/vocabulary/practice`; the header of `/student/vocabulary`.

### Layout (desktop and 360 px)
Today's reading column. No new element but the status line; the select wraps (`wrapValue`); options in
one column; summary rows wrap the definition under the term.

### States per screen
- Practice: loading (both reads), load error, start (choices; blocked; all learned), pending, batch
  error, task, feedback, answer error, skipped, moved line, summary, empty (words; all).
- Dictionary header: "Practise" link, disabled, disabled with a hint.

### Copy (i18n keys and text)
Insert next to the section, reorder nothing. In `ru.json` a no-break space follows each one-letter
word (as D36 of `ui-dictionary-terms`: «в словаре»). `vocabulary.group.otherTerms`, "Learned in this
session" and the other practice strings are reused. All keys are under `vocabulary.practice`.

| Key | en | ru |
|-----|----|----|
| `what` | What to practise | Что тренировать |
| `group_one` | {{course}} ({{count, number}} term, {{learned, number}} learned) | {{course}} ({{count, number}} термин, выучено {{learned, number}}) |
| `group_few` (ru) | | {{course}} ({{count, number}} термина, выучено {{learned, number}}) |
| `group_many` (ru) | | {{course}} ({{count, number}} терминов, выучено {{learned, number}}) |
| `group_other` | {{course}} ({{count, number}} terms, {{learned, number}} learned) | {{course}} ({{count, number}} термина, выучено {{learned, number}}) |
| `otherTermsNumbered` | Other terms {{n}} | Другие термины {{n}} |
| `chooseTerm` | Choose the definition | Выбрать определение |
| `typeTerm` | Type the term | Написать термин |
| `chooseHintTerm` | There are fewer than 4 different definitions here. | Здесь меньше 4 разных определений. |
| `allLearnedTerms` | All terms learned. | Все термины выучены. |
| `moved` | What you chose is no longer in your dictionary. Now selected: {{name}}. | Выбранного больше нет в словаре. Сейчас выбрано: {{name}}. |
| `emptyAll` | Nothing to practise yet. | Пока нечего тренировать. |
| `enterTerm` | Type the term. | Напишите термин. |
| `skippedTerm` | The previous term was deleted, so it was skipped. | Предыдущий термин удалён, поэтому пропущен. |
| `missedTerms` | Missed terms | Термины с ошибками |
| `hintTerm` | Add a term to start practising. | Чтобы начать тренировку, добавьте термин. |
| `hintBoth` | Add a word or term to start practising. | Чтобы начать тренировку, добавьте слово или термин. |

### a11y (focus order, keyboard, aria-*)
Focus order and keys as today, 1-4 included. A lost choice focuses the h1, never `<body>`. One
`role="status"` region, on the page before its text. Content carries the course's `lang` (P12), the UI
the UI language. The mode hint describes the disabled radio as today.

### Components and tokens (reused or new)
All reused (`Select`, `ChoiceGroup`, `StatusMessage`, `PracticePrompt`, `PracticeOptions`,
`PracticeFeedback`, `WordList`), with a `bodyText` variant in the CSS of `ui/Practice*`. No new
component, no new token.

### Visual plan per screen and state
Tokens: existing only (`--text-large`, `--text-base`, `--weight-strong`, `--weight-regular`,
`--color-text`, `--color-text-muted`, `--space-section`, `--space-group`, `--space-button-gap`). No
new token.
- Practice start. Select "What to practise" (wraps with `wrapValue`), Mode radios, "Start" primary.
  Blocked: Choose disabled with hint.
- Practice task (terms). CHOOSE: progress (muted), term (`--text-large`, 600), four definition buttons
  (regular weight, left aligned, wrap, no clamp). TYPE: progress, definition (`--text-base`, regular),
  field "Your answer", "Check". Feedback and "End session" as today.
- Summary (terms). Score heading, term with muted definition below when it wraps, "Missed terms",
  "Practise again" primary.
- Moved line: the neutral status line above the start view, where the skipped line stands.
- Dictionary header of an empty dictionary: the disabled "Practise" with its hint, as today.

### Live-check items
- `/student/vocabulary/practice`, student (en, ru), 360 px: CHOOSE with four 500-character
  definitions, TYPE with a 500-character prompt; focus stays visible above the tab bar.
- Same, keyboard: select of pairs and groups, keys 1-4, blocked CHOOSE on a course with 3 terms.
- Same, a deleted course's terms: label, practice, no `lang` errors.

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
| Start view, closed select with pairs and a group | `practice-start-groups`, full |
| CHOOSE task of terms, four long definitions | `practice-choose-terms`, full |
| TYPE task, 500-character prompt | `practice-type-term`, full |
| Blocked CHOOSE of a group | `practice-choose-blocked`, crop (the term hint) |
| Summary of terms | `practice-summary-terms`, crop (term and definition rows) |
| The line of a gone choice | `practice-moved-line`, crop (new line, no other state shows it) |
| Feedback, skipped line, all learned, nothing left, loading, errors | no shot: today's look with other strings (unit tests) |
| Dictionary header hint for terms | no shot: today's look with another string (unit test) |
| Words-only practice | no shot: unchanged (R13-S1) |

No "before" shots: the look for words does not change.

## Text for design-code.md (PR block, not edited)

none

## Decisions to check

Engineer must look:
- P1: every student sends a second arrival read and waits for it; its failure is the load error.
- P8: a new status line, also for a chosen pair of a student who has or had a term.
- P14: "Practise" is no longer hidden for anyone; a term course's empty dictionary gets the disabled
  button and a hint.
- P16 and every other changed or deleted Then of an approved test: R6-S6 (two requests; the request
  counts and indexes of `PracticePage.test.tsx` move by the term read), R6-S8 (its Given), R6-S11 (two
  reads), R7-S14 (two requests), R6-S4 (no longer of words-only students alone), R12-S14 (P15), the
  tests of R12-S17 to S19 deleted.
- R12 is written as REMOVED plus ADDED "R12 Terms by course on both dictionary pages": `openspec`
  refuses a MODIFIED block that drops a scenario. Ids and texts of S1-S16 stay but for S14.

Routine:
- "Without numbers" (P8) means without the counts; "Other terms 2" keeps its ordinal.
- A start over (R7-S14) selects the first choice and shows the skipped line, not the line of P8.
- The load error comes at the first failed read, without waiting for the other.
- A definition shows its spaces as typed in practice too (`pre-wrap`).
- An empty dictionary opened by address reads as today (P9).
- R9 needs no change.
