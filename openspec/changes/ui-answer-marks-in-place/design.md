# Design

## Context

See proposal.md "Why". `ui/AnswerFrame.tsx` renders the entry's controlled `View`, the button, the result line and the entry's `AnswerResult` (rows) over the stored `answer`, `marks` and `acceptedAnswers`. The View knows nothing of the result. After #943 the frame keeps the checked answer (`partial`, else the stored entry that is not `itemChanged`) and compares it with the typed one by `ui/sameAnswer.ts` (JSON of the whole body, no trimming). The backend gives one mark and one accepted list per unit, and sends both as `null` to a student while attempts are left and the result is not correct (`AnswerReadService`). `ui/AnswerResultItem` (teacher) is the only other caller of `AnswerResult`.

## Goals / Non-Goals

**Goals:** each unit of six types shows its own result; one rule for when it does; small edits in the shared files (`registry.ts`, `AnswerFrame.tsx`; open PRs #1114, #1103).

**Non-Goals:** no change of `ui/ResultRows` or of any `AnswerResult`; no API, token, i18n key, dependency or Flyway migration; matching, reorder and sort.

## Decisions

Numbers are those of proposal.md "Clarifications" (1 to 15, 18 and 21 to 23 decided; 16, 17, 19 and 20 assumed).

| # | Decision | Rejected | Undo |
|---|---|---|---|
| 1 | A `checked` View prop in a type of its own, `MarkedViewProps`, and `marksInView?: true`; `ViewProps` stays as web-content-items/R7-S8 lists it | a `marks` prop per index computed by the frame (pushes per-type equality into the registry); a React context (hides the input, breaks component tests) | remove one prop, its type and the flag |
| 2 | Derived on every render from value and checked answer | a "touched" flag that a restore does not clear | add the flag to the helper's caller |
| 3 | No marks on partial, `itemChanged`, null or misaligned data; old marks stay during a send | keeping older marks on a partial result (they belong to an older send) | pass `checked` in those states |
| 4 | No rows for the flagged types | rows and marks together (the page stays long) | drop the flag |
| 5 | Right answer in the text flow after an inline unit, under a block control | a list under the paragraph (brings the rows back) | move one element |
| 6 | Single choice marks the option, several answers mark the legend | a per-option result, see "Alternatives" | derive per-option marks in the test View |
| 7 | Existing tokens and copy | new tokens or keys | not needed |
| 8 | Description only, no `aria-invalid`, no live region | `aria-invalid` on a wrong unit (the frame's focus effect would jump to it and it would be read "invalid") | attributes only |
| 9 | Fixed DOM shape around a field | a wrapper added when marked (remounts the input, loses focus) | not needed |
| 16 | The shown error wins | hiding the mark as long as the frame holds any error for the unit | pass the raw `errors` to the condition |
| 17 | Exact per-element equality | a set comparison of test picks (research), trimming: both can show a mark while the previous-answer line says the answer changed | change one comparison in the helper |
| 18 | A marked row of a disabled question is dimmed whole, icon included, by `ui/Choice` as it is; the icon sits inside the label | dimming input and text but not the icon (main's R5-S4 and R5-S6 say the row) | CSS only |
| 19 | No right-answer text for an empty list | "Right answer: " with nothing after it | one condition |
| 20 | A legend icon is not dimmed, as the legend | dimming it alone beside an undimmed legend | CSS only |
| 21 | The test right-answer line stands in the message's place, above "Clear choice" (the two never show together) | below the button (the answer away from its options) | move one element |

### Implementation notes

- `items/registry.ts`: `ViewProps<C, A>` stays exactly as web-content-items/R7-S8 lists it, and the R7-S8 type test stays as on `main`. A separate type, `MarkedViewProps<C, A>`, is `ViewProps<C, A>` plus `checked?: { answer: A; marks: unknown; acceptedAnswers: unknown }`, and the entry type ties it to `marksInView`: the View of an entry with `marksInView: true` may take `checked`, the View of an entry without it may not. A type test of its own, not under R7-S8, proves both. Set the flag in the six `entry.tsx` files only.
- The View of a type that marks in place therefore takes one prop that web-content-items/R7-S8 does not list. web-student-content R5 defines it (the checked result). R7-S8 gets it in part 2 of #944 if #1112 is merged by then, else through a follow-up issue (Clarification 23).
- `ui/AnswerFrame.tsx`: pass `checked={entry.marksInView && !partial ? checked : undefined}` as that shape (the frame already has `checked`; give the View `undefined`, not `null`), and draw `AnswerResult` only when `!entry.marksInView`. Nothing else changes: the button, the previous-answer line, the live region and focus stay as they are.
- `items/resultUnits.ts`: `unitMarks(checked, value, count)` returns `count` entries, each `{mark, accepted: string[]}` or `undefined`. All are `undefined` unless `checked` is given, `isMarkList(marks, count)`, `isAcceptedList(acceptedAnswers, count)`, `checked.answer` and `value` are arrays and `checked.answer.length === count`. Entry `i` also needs `same(value[i], checked.answer[i])`, where `same` is `JSON.stringify(x ?? null) === JSON.stringify(y ?? null)`. It never throws: it runs inside the form's one `ItemBoundary`, so a throw would drop the whole item.
- Each View passes the **raw** `answer` prop, never its fitted array, so the helper agrees with `sameAnswer` at every render: a stored element the View cannot show (an index or code that does not exist, a blank word not in the box) is unequal after the View reports the fitted array, and the previous-answer line shows too.
- Each View then drops the mark of a unit that shows an error: `const own = messages.length > 0 ? undefined : units[i]`.

Unit and equality per type (`value[i]` against `checked.answer[i]`):

| Type | Unit, `count` | Element | Equal means | Empty unit |
|---|---|---|---|---|
| gap fill | gap, gap count | string | the same text: case, spaces and a trailing space count | `""` can be checked and marked |
| dropdown | gap, gap count | index or `null` | the same index | `null` (API client only, the check refuses it) marked at "Choose" |
| word box | gap, gap count | word or `null` | the same **word**, whatever box slot gave it, so duplicates are alike | `null` marked on the empty gap (API client only) |
| test | question, question count | array of option indexes | the same indexes in the same order; the View reports them ascending, so pressing order never matters | `[]` can be checked and marked, at the legend |
| true / false | statement, statement count | code or `null` | the same code | `null` marked at the legend (API client only) |
| numeric | stored slot `at`, stored `count` | string or `null` | the same text: "58", "58 " and "58.0" differ | `""` or `null` marked on the empty field (API client only) |

`sameAnswer` compares the JSON of `{answer: value}` for these types (none has `answerBody`), so for arrays of the same length the whole is equal exactly when every element is.

### Existing tests that change

Read in the tree at `e85514690`. Each test keeps its ID and checks the same facts in place; a "no rows" assertion that would now pass without testing anything gets the matching "no mark" assertion.

| File | Tests | Why |
|---|---|---|
| `e2e/itemDropdownAnswer.spec.ts` | both R5-S2 (`:313`, `:376`), R6-S1, S2, S3, S5, S6, S7 | they read the list "Result per gap"; S6 asserts it is absent |
| `e2e/itemNumericAnswer.spec.ts` | R5-S5, R6-S1, S2, S3, S4, S6, S7, S8 | they read "Result per question"; S7 asserts it is absent |
| `e2e/itemTestAnswer.spec.ts` | R5-S3, R5-S10, R6-S1, S2, S3, S4, S6, S7, S8 | the same |
| `e2e/itemTrueFalseAnswer.spec.ts` | R5-S3, R6-S1, S2, S3, S4, S6, S7, S8 | "Result per statement" |
| `e2e/itemWordBoxAnswer.spec.ts` | R5-S4, R5-S7, R6-S5, S6, S7 | "Result per gap"; R5-S7 asserts it is absent |
| `e2e/studentLesson.spec.ts` | R4-S7, R4-S8, R4-S9, R5-S2, R5-S5, R5-S10 | they use the gap-fill list |
| `e2e/answerResultLayout.spec.ts` | R4-S19, R5-S9, R6-S2 | R4-S19 finds the result block and its presence by the `ol`; R5-S9 expects lists of three types on the student page, now matching only there; R6-S2 expects `DIV, OL, DIV`. Gap fill loses its list in group 1, dropdown in group 2, so both groups adapt it |
| `e2e/russianFit.spec.ts` | R5-S7 | it measures the 25 rows |
| `items/dropdown/Answer.test.tsx` | R6-S1, S3, S5, S6 | list "Result per gap" |
| `items/numeric/Answer.test.tsx` | R6-S1, S4, S6, S7 | list and row texts |
| `items/test/Answer.test.tsx` | R6-S6 (the first), R6-S7 | row texts; S7 asserts the list is absent |
| `items/true-false/Answer.test.tsx` | R6-S4, R6-S6 (the first), R6-S7 | the same |
| `items/wordBox/Answer.test.tsx` | R6-S1, S3, S5, both S6 | the same |
| `pages/StudentLessonPage.test.tsx` | R4-S7, R4-S8, R4-S9 (the first), R5-S5, R5-S6, R5-S8, R6-S2, R6-S4, R7-S3 | they use gap-fill rows or `closest('ol')` / `querySelector('ol')`; R7-S3 keeps its order check on an item of a type with rows |
| `pages/StudentLessonPage.test.tsx` | R3-S14 | its "shown once" filter excluded rows by `closest('ol')`; it now excludes the mark's hidden word by its `lang`; the same fact |
| `pages/StudentLessonPage.test.tsx` | R5-S1 (the second) | its data had one accepted list for two gaps, so it never drew rows; now two lists, so the marks show and the one visible word is checked beside them |

Also changed, found during the implementation:

| File | Tests or helper | Why | Checks no less because |
|---|---|---|---|
| `e2e/itemDropdownAnswer.spec.ts` | R5-S5 | a mark stays while a send is in flight, so the second run's selects no longer have the unmarked border | a hover still must not change a disabled select's border; it is read before each send |
| `e2e/itemWordBoxAnswer.spec.ts` | R5-S6 | the same, for the gap buttons and words | the same |
| `e2e/itemNumericAnswer.spec.ts` | R5-S7 | the busy block was found by its `ol`; a mark stays during a send | the block is `div[aria-busy="true"]`, still one and undimmed; each field's hover border is compared with its own border before the send, not with field 1's |
| `e2e/itemTestAnswer.spec.ts`, `e2e/itemTrueFalseAnswer.spec.ts` | test R5-S4, true / false R5-S6 | the marked row or box stays marked while busy (decision 18) | assertions added only |
| `items/test/Answer.test.tsx`, `items/true-false/Answer.test.tsx` | the second R6-S6 | a stored pick the View cannot show gets no mark | an assertion added only |
| `e2e/itemWordBoxAnswer.spec.ts` | R6-S7 data (the test is in the table above) | the old data had 13 and 12 of two words, so gap 25 could not be filled with a wrong one | three words moved on by one gap: all 25 gaps are wrong, as the GIVEN says |
| `items/wordBox/Answer.test.tsx`, `items/wordBox/ControlledView.test.tsx`, `e2e/itemWordBox.spec.ts`, `e2e/itemWordBoxAnswer.spec.ts` | the gap locators and the layout helpers, also under R5-S1 (component) and R5-S5, R5-S8 (browser) | the mark's wrapper stands between the paragraph and the gap button: `p > button` became `p button` | the same buttons in the same order, and the assertions on them are as before |
| `items/test/Answer.test.tsx`, `items/true-false/Answer.test.tsx` | the item result line helper | it left out rows by `closest('ol')`; it now leaves out the mark's hidden word by its `lang` | the same fact: the visible result word |
| `e2e/itemNumericAnswer.spec.ts`, `e2e/itemTestAnswer.spec.ts`, `e2e/itemTrueFalseAnswer.spec.ts` | the `openLesson` helper for a right answer | it waited for `form ol`, now for a described field or a mark icon | it is the wait for the loaded result, not a checked fact |

The teacher's row facts that the student page no longer shows (row texts, weight, spacing, colours, wrapping) are asserted on the teacher's results page in the same tests: numeric R6-S1, S2, S3 and S8, test and true / false R6-S1, S2 and S3. The same holds for the other three types: "Gap n" in weight 600 and the muted right-answer line of a row (gap fill), the long sent option (dropdown), and the label and the sent word of a row (word box) are asserted on the teacher's results page too. In test and true / false R6-S8 the rows are measured there at 360 px, the width the scenario gives for the teacher; the student page at 360 and 320 px is checked for the marks and fit.

The busy and held tests, web-item-test/R5-S4 and web-item-true-false/R5-S6, keep their earlier assertions and gain the mark's (decision 18). In web-item-test/R5-S10 the spacing above "Clear choice" is measured from the right-answer line when it is shown.

New runs: the teacher-page clause of word-box and dropdown R6-S7 and of numeric, test and true / false R6-S8 is added to the same browser test as the student run.

Unchanged: the existing tests of every `AnswerResult.test.tsx` (the dropdown and word-box files gain R6-S4 View tests), `AnswerResultItem*.test.tsx`, `StudentResultsPage*.test.tsx`, `e2e/studentResults*.spec.ts`, the R6-S8 / S9 tests of the teacher's page, `e2e/answerButton.spec.ts` (it reads no list) and the stub-type tests of `StudentLessonPage.test.tsx`.

### Open pull requests

- #1114: `items/registry.ts` and the six `entry.tsx`: add the prop, the flag and the marks only, move nothing.
- #1112: word-box R4 and `web-content-items`, with the whole of web-content-items R7 as MODIFIED. R7-S8 lists the View props, so this change leaves R7 and `ViewProps` as they are (Clarification 23).
- #1103 (homework): `ui/AnswerFrame.tsx`, a textual overlap of a few lines. Its page gets the marks with no work.
- #1098: `ui/ResultRows` is not touched here. Picture labels keeps rows; a follow-up issue after it (decision 12).

## UI design

### Screens touched

The student lesson page, one answer frame, for the six types. The teacher's results page, lesson preview and editor preview are unchanged.

### Layout (desktop and 360 px)

No new column or container. The rows block under the result line is gone, so the page is shorter by one row per unit.

- Gap fill and dropdown: `field icon Right answer: X` in the text flow. The icon stays on the field's line (the field's largest width leaves room for it); the right answer wraps anywhere.
- Word box: the same after the gap button.
- An inline right answer is followed by an extra `--space-inline` when the text after its unit starts with whitespace, so its end is visible; before punctuation or at the end of the paragraph there is none. The right-answer line under a block control has none.
- Numeric: `input unit icon` on the field's line; the right-answer line below, inset like a unit message.
- Test and true / false: the picked row or box holds the icon at its end; with several answers, or no pick, the icon follows the legend text; the right-answer line stands below the options, where a unit message stands (never both), before "Clear choice".
- At 360 and 320 px the same order; long answers and Russian lines wrap; no horizontal scroll.

### States per screen

| State | Look |
|---|---|
| Empty (not answered) | as today |
| Success, all right | every unit marked correct, no right answer, no button (#943), result line "Correct" |
| Mixed or wrong | each unit marked; wrong ones with the right answer |
| Unit edited | that unit as before a check, no reserved space; "Result of your previous answer" |
| Unit error | the error look and message only |
| Loading (send in flight) | the View disabled, marks of unchanged units stay |
| Error (banner) | as today plus the marks of unchanged units |
| Disabled (held, locked) | controls dimmed, a marked test row or true / false box whole with its icon; the other mark icons (inline, numeric, legend) and the right answers not dimmed |
| Partial, `itemChanged`, marks held back | no marks |

### Copy

No new key. Hidden words `studentLesson.result.correct` / `wrong` ("Correct" / «Верно», "Not correct" / «Неверно»). Right answers: `items.gapFill.result.rightAnswer` (`{{answers}}`), `items.dropdown.result.rightAnswer`, `items.wordBox.result.rightAnswer`, `items.test.result.rightAnswer` and `rightAnswerNone`, `items.trueFalse.result.rightAnswer`, `items.numeric.result.rightAnswer`.

### a11y

Focus order and keyboard are unchanged: a mark adds no tab stop and no key handler. Icons are `aria-hidden`. The control keeps its name. `aria-describedby` names the hidden word and, when wrong, the right-answer text: on the input, select or word-box gap button; on the checked radio; on the `fieldset` for several answers or no pick (after the hint id of a test question). A radio's hidden word stays outside its `<label>`. No `aria-invalid`, no `role="alert"`, no live region. The hidden word and the "Right answer" words carry the UI language as `lang`, also inside a `<p lang={content}>`; right answers that are content stand in a span with the content `lang` (WCAG 3.1.2). After Enter in a field a screen reader may say the result word twice (live region, then the field's description): accepted.

### Components and tokens

- New `ui/UnitMark.tsx` with its CSS: the `aria-hidden` mark icon and the description span (hidden word, optional right answer); spans only, as it stands inside a `<p>`. The hidden word and the right-answer line carry `lang={ui}`, the content answers inside it `lang={content}`.
- `ui/InlineAnswerInput`, `ui/InlineSelect`: an optional `mark` prop for the look; without it they render as today (previews).
- Reused: `RightIcon`, `WrongIcon`, `UnitMessages`, `ChoiceInput` (`describedBy`), `PlainText`.
- Tokens, all existing: `--color-success-text`, `--color-success-background`, `--color-danger-text`, `--color-danger-background`, `--color-text-muted`, `--text-base`, `--border-width`, `--border-width-strong`, `--space-adjacent`, `--space-inline`, `--icon-size-small`, `--opacity-disabled`. New: none.

### Visual plan

Hierarchy: content and fields first; marks second (colour and icon); right answer third (`--color-text-muted`, `--text-base`); then "Check", the result line, "Answer again".

- Marked control: border `--border-width-strong` `--color-success-text` / `--color-danger-text`; fill `--color-success-background` / `--color-danger-background`; padding reduced by one border width so the text does not move. Icon `--icon-size-small` in the same text colour, `--space-adjacent` after.
- A hover keeps the status border (the marked selector must outrank `.input:hover:not(:disabled)` of `InlineAnswerInput.module.css`). A marked test row or true / false box replaces the accent checked look.
- End of an inline right answer: an extra `--space-inline` after it when the text after the unit starts with whitespace; none before punctuation or at the end of the paragraph, and none on the line under a block control.
- Density: the rows block goes; a correct unit adds only its icon.
- Selected and pending looks (`accent`) are unchanged; an unmarked unit looks as today.

### Live-check items

Student, `/student/courses/:c/lessons/:l`:

- every marked type wrong and right at 360 and 320 px, `en` and `ru`, with a long right answer, a long Russian line and a select as wide as the line; 200% zoom;
- VoiceOver (macOS, iOS): gap, select, radio, checkbox group, number field, word-box gap: name, description, no invalid state, how often the result word is read;
- Safari: type in a marked gap, focus and caret stay while the mark goes; forced-colors mode: the mark is readable by icon and border;
- a locked item (sent homework) with marks: dimmed but readable; an item with attempts left: no marks.

Teacher, `/teacher/courses/:c/students/:s/lessons/:l`: rows as before.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Direction`: "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Colour`: "The accent is for actions and place, never for status. Success is green and danger is red".
- `design-code.md#Tokens/Colour`: `--color-success-background` / `-text` "success"; `--color-danger-background` / `-text` "danger badge, banner, error text and error border".
- `design-code.md#States`: "Error: an input gets a `--border-width-strong` `--color-danger-text` border (padding reduced by one border width so the text does not move)".
- `design-code.md#States`: "Focus: `:focus-visible` shows a `--border-width-strong` outline ... `outline: none` is never used."
- `design-code.md#Buttons, icons and tooltips/Icons`: "Meanings are fixed: ... `right`, `wrong`, `clock` are answer results"; "Decorative icons carry `aria-hidden="true"`".
- `design-code.md#Components/Lesson and homework (student)`: "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)." and "inline answers are an inline select or a short input (`--answer-width`)".
- `design-code.md#Space and shape`: "Parents lay children out with `gap`; components do not carry outer margins."; "`--space-adjacent` inside a thing".
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; content carries the course's `lang`.
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- `accessibility.md#Color contrast (1.4.3, 1.4.11)`: "Don't rely on color alone"; "UI components and graphics ... 3:1".
- `accessibility.md#Live regions (4.1.3)`: "Use live regions to announce dynamic content changes without moving focus."
- `project-rules.md#Base rules`: tokens only; "Buttons never touch fields, cards or each other."; C3, C7 (no key handlers on a `<button>`), C16 (icons from `src/ui/`).
- `checklist.md#Animation`: never `transition: all`; reduced motion keeps state visible.
- `visual-criteria.md#4. Colour roles`: "does colour never carry meaning alone?"; "#6. Density": "nothing that could be removed".

### Shot list (1280x800)

| # | Shot | Reason |
|---|---|---|
| 1 | full: gap fill and dropdown, mixed right and wrong | the inline marks and right answers in running text |
| 2 | full, two viewport shots (the pages are taller than 800 px): test (single and several answers) and true / false, wrong | option, box and legend marks, the right line under them |
| 3 | full, two viewport shots (the pages are taller than 800 px): numeric and word box, mixed | the field with a unit and the gap buttons |
| 4 | crop: all right, no button | the quiet success state |
| 5 | crop: one unit edited | the mark gone, the others and the previous-answer line stay |
| 6 | crop: a wrong mark beside a unit error | the two danger looks must be told apart |
| 7 | crop "before": today's gap fill with rows (from `main`) | what the change removes |
| 8 | two crops: a locked item with marks (a test question and a gap fill) | what is dimmed and what is not |
| 9 | crop: a test question answered with no pick | the icon at the legend |
| 10 | crop: a picked test row or true / false box marked correct | the success fill beside the accent radio dot |
| 11 | crop: a marked field with the focus ring | the usual state after Enter in a gap; the ring must stay clear of the icon |

## Proposed design-code.md text (not applied)

Under "Lesson and homework (student)":

> Checked answers are marked in place: the unit's control gets a `--border-width-strong` success or danger text-colour border, the matching background fill and the `right` or `wrong` icon after it, with the word hidden in its description. The right answer of a wrong unit follows it, muted `--text-base`. A mark is not an error: no `aria-invalid`. The mark goes while the unit differs from the checked answer.

## Risks / Trade-offs

- [The mark and right answer go on the first keystroke, so inline text reflows while typing, and the answer cannot be copied while editing the same gap] → restoring the value brings it back; decided (2, 5).
- [`unitMarks` or a View throws] → the whole item is dropped, not only rows as before; the helper is total and tested with malformed data for every type.
- [A wrong mark and a validation error both use a strong danger border] → fill, icon (`wrong` against `alert`), message and `aria-invalid` differ; shot 6.
- [CSS specificity: `.row:has(input:checked)` (test, true / false) and `.gap[aria-invalid]` outrank a single class] → the marked selectors name the row and the mark; a computed-style assertion checks the border colour.
- [`.row > span` in the test CSS gives every span child `flex: 1`] → the icon's wrapper needs its own rule.
- [Multiple choice does not say which option is wrong] → the right answers are listed under the question (6).
- [A stored value only an API client can write shows the previous-answer line on load] → as today.
- [Merge overlap with #1114 and #1103] → minimal edits; merge `main` only on a `git merge-tree` conflict.

## Alternatives

- **Per-option result for several answers.** It can be derived without guessing: a picked option is right exactly when its text is in `acceptedAnswers[q]`, the content and the snapshot lining up whenever marks are shown. It rests on option texts being unique within a question, which the student's content has but the spec of the accepted list does not promise. Not taken (6); undo of the decision is inside the test View.
- **Keeping the rows too**, folded behind a disclosure: keeps the page length problem and doubles the reading for a screen reader. Undo of the decision: remove the flag.
- **A naming sentence in R5 instead of restating the item R6** (as #943 did): their scenarios assert rows and would be false (11).
