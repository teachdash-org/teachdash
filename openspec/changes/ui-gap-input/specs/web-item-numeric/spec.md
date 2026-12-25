# Spec Delta

## MODIFIED Requirements

### Requirement: R3 The interactive view: a text input with a unit suffix per question

The `numeric` `View` SHALL show `{questions: [{text, unit?}]}` in stored order: each text labels a text input, the unit after it. Where `field-sizing` is supported, the input SHALL grow with its typed text, from `--answer-width` to the row. With `onAnswer` it is controlled (R5), else it keeps the typed text and sends nothing. It never shows an answer or tolerance. `project` returns that shape with each question's stored index `at` and the stored `count`, without blank questions.

#### Scenario: web-item-numeric/R3-S1 The view shows each question as a label, a text input and the unit after it
- **GIVEN** a numeric content `{"questions": [{"text": "A train covers 120 km in 2 hours. How fast is it?", "unit": "km/h"}, {"text": "Freezing point of the solution?"}]}` (a component test of the `View`), UI language `en`, content language `en`; in a second run the UI language `ru` with the content `{"questions": [{"text": "Поезд проходит 120 км за 2 часа. Какая у него скорость?", "unit": "км/ч"}]}`; in a third run the texts `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)` as questions and a unit `<i>u</i>`, and a question text of two lines; and in a fourth run the backend's own shape and the shape `project` returns, both given to the `View` in turn
- **WHEN** the `View` is shown with no `answer`, `onAnswer`, `disabled` or `errors` prop
- **THEN** two question blocks stand in the stored order, each with the question text (in the content language as `lang`, line breaks kept by `white-space: pre-wrap`, wrapping anywhere) as a `<label>` for its input, and below it one row holding a text input and, in the first question, the unit "km/h" after the input as a suffix text (the content language as `lang`); the second question has no unit text; there is no question number
- **AND** the input of the first question has the accessible name "A train covers 120 km in 2 hours. How fast is it? km/h" (`aria-labelledby` naming the question text and then the unit, so the unit is not skipped and the visible label text is contained in the name), the input of the second has the name "Freezing point of the solution?", and the inputs are empty
- **AND** in the third run each text is shown literally: the text nodes hold the characters `<b>x</b>`, `**a**`, `$$a$$`, `[l](u)` and `<i>u</i>`, and the markup has no `b`, `strong`, `i`, `a` or formula element made from them, and in the fourth run both shapes give the same blocks
- **AND** the View shows no answer and no tolerance and no hint of them (the content has none), the DOM holds no `data-*` attribute that tells a number, there is no hidden live region, and no "comma or dot" line is shown (the View stays as #467 left it, #534 D1)

#### Scenario: web-item-numeric/R3-S2 The label and the input are one target, and the keyboard is the native one
- **GIVEN** the `View` of R3-S1 in the editor at 1280 CSS px, and in a second run at 360 CSS px, in `en` and in `ru` (a browser test)
- **WHEN** the teacher presses the question text of the first question with a pointer, then tabs from the Title field through the editor to the View, and types `42` in the focused input, then presses Enter and then Escape in it
- **THEN** the press on the question text puts focus on its input (the text is a `<label for>` the input), and after the editor's controls ("Add question", "Save", "Discard" when enabled) the Tab goes through the View's inputs in order, one stop each, the unit being no stop
- **AND** the typed `42` is shown, Enter and Escape do nothing of the page's (no dialog, no request, no submit, since the preview is outside the editor form), and the keys are the native input's own, with no key handler of the page

#### Scenario: web-item-numeric/R3-S3 Typed text is local, kept as typed by question index, and the controlled props are ignored
- **GIVEN** the `View` of R3-S1 with `42` typed in question 1 and `-1,5` in question 2, then rendered again with the content where the text of question 1 is changed, then with question 2 removed, then with a question 2 added again, then with `answer`, `onAnswer`, `disabled` and `errors` props given (a component test)
- **WHEN** the content changes as said, and a character is typed in the last run
- **THEN** after the changed text the typed `42` stays in question 1's input (the typed values are kept by question index), after question 2 is removed the value `-1,5` of an index that no longer exists is dropped and `42` stays, and the question 2 added again is shown with an empty input, since the dropped value does not come back
- **AND** the typed text is kept exactly as typed (a comma is not converted to a dot, nothing is trimmed or checked), no request is sent, no result, mark or check button is shown, and the note and the draft do not change
- **AND** in the last run, with `onAnswer` given, the `View` is controlled (R5): a keystroke calls `onAnswer` with the new array, the texts shown are `answer`, `disabled` disables the inputs and `errors` marks the fields; the local state this scenario describes is the mode without `onAnswer`, which the previews and the lesson preview page use

#### Scenario: web-item-numeric/R3-S4 `project` gives the student's shape in the stored order and leaves out what students cannot use
- **GIVEN** the `numeric` entry (a unit test) and the payload of the questions 1 and 2 of R1-S2 with their answers and tolerances, and the payloads: a question with a blank (whitespace-only) text between two good ones; a question with the unit `   `; a question with `"unit": ""`; a question with the unit `m/s`; a question with a non-string unit; `null`; `{"questions": "x"}`; questions holding a `null`, a question with a non-string text; and the backend's own student shape `{"questions": [{"text": "A", "unit": "m"}]}`
- **WHEN** `project` is called with each, twice with the first
- **THEN** the first result is an object with the keys `questions` and `count` only: `questions` an array of `{"text", "at"}` plus `"unit"` in the stored order, where `at` is the index of the question in the stored array and `count` is the length of the stored array, with no `answer`, no `tolerance` and no other key anywhere in its JSON, the same in both calls
- **AND** a question with a blank or non-string text and a `null` question are left out and the others keep their stored `at` (the blank question between two good ones gives `at` 0 and 2 and `count` 3); a unit that is absent, blank (as `String.isBlank` reads it), empty or not a string gives a question with no `unit` key, and `m/s` is kept as it is
- **AND** `null` and a non-array `questions` give `{"questions": [], "count": 0}`, a payload with nothing left gives `{"questions": [], "count": <the array length>}`, none of them throws, and the backend's own shape comes back with the same keys: `{"questions": [{"text": "A", "unit": "m", "at": 0}], "count": 1}`

#### Scenario: web-item-numeric/R3-S5 The look of the field and the unit: idle, hover and focused, with the ring and the unit apart
- **GIVEN** the `View` of R3-S1 in the preview at 1280 CSS px with `42` typed in one input and the others idle (a browser test with computed styles)
- **WHEN** the question text, the input and its unit are measured, one input is hovered with a pointer and one input is focused with the keyboard
- **THEN** an idle input has the `--color-surface` fill, a `--border-width` `--color-control-border` border, the radius `--radius`, `--text-reading`, tabular figures, the text colour `--color-text`, a minimum height of `--control-height`, an inline padding (left and right) of `--space-group`, and the width `--answer-width` of the shared component while the typed text fits it (R3-S8); the unit is in `--text-reading` and `--color-text`, centred on the input's height within 1 CSS px, the box of the input and the unit are `--space-inline` apart, and the box of the question text and the input are `--space-inline` apart (the text is the label above the row)
- **AND** under a pointer the border of the hovered input is `--color-text-muted` (only under `@media (hover: hover)`), and a typed value is plain text with no checked look and no result mark (nothing is checked in the preview; the result is R6)
- **AND** the keyboard focus ring of the focused input (2px with an offset of 2px) is complete and its outer edge is 4 CSS px short of the unit's box and 4 CSS px short of the question text's box, so the ring never touches the unit, the text or another question's input, since the questions are `--space-section` apart

#### Scenario: web-item-numeric/R3-S6 The input is a short field, the unit wraps under it when it does not fit, and long text wraps
- **GIVEN** a numeric content of two questions: one whose text has 500 characters with line breaks and a word of 100 letters with no space and the unit "km/h", and one with a short text and a unit of 20 letters "W", in the preview at 360 CSS px, at 1280 CSS px in the single-column editor, at 1600 CSS px on `desktop-chromium` only in the two-column editor with the tree shown, and on the lesson preview page at 1280 CSS px (a browser test); the widths of the View are those of web-item-test R3-S6, cited and not measured in this change: about 312 CSS px at 360, 527 at 1280, 395.5 in the preview column at 1600 and 640 on the lesson preview page
- **WHEN** the `View` is shown and the input of the last question is focused
- **THEN** in every run each empty input has the width `--answer-width` of the shared component (10ch, never wider than the row; typed text grows it, R3-S8), at least `--control-height` high, left-aligned, and the unit "km/h" stands beside it on the same line with `--space-inline` between them
- **AND** the unit of 20 "W" is beside the input when the input, `--space-inline` and the unit's own width fit in the row measured in that run, and otherwise it wraps under the input's start edge, `--space-inline` below it (the test computes the room from the measured row width); at 360 CSS px, where the row leaves about 200 CSS px beside the input and the unit of 20 "W" is about as wide as the whole row, it is under the input
- **AND** the question text wraps anywhere and is never clamped, the 100-letter word wraps inside the block, the blocks and the page have no horizontal scroll (at 360 CSS px too, web-client R7), a focused input is not hidden by the sticky footer or the tab bar, and the questions are `--space-section` apart

#### Scenario: web-item-numeric/R3-S7 The View's input is a text input with the keyboard hints of R1-S7 and no autocorrection
- **GIVEN** the `View` of R3-S1 (a component test), and for the keyboards a live check on real phones (design.md, L2, L3 and L7)
- **WHEN** an input of the `View` is read and a paste into it is attempted
- **THEN** it has `type="text"` and `inputmode="text"` and no `type="number"` (the View cannot know the sign of the right answer: the student's shape has no answer, and the decimal pads of iOS and of Chrome on Android have no minus key), `autocomplete="off"`, `autocorrect="off"`, `autocapitalize="off"` and `spellcheck="false"`
- **AND** the input is the shared `ui/InlineAnswerInput` with its width variant, which the controlled mode (R5) uses with its `disabled`, `invalid` and `describedBy` props, and the paste is not prevented

#### Scenario: web-item-numeric/R3-S8 The input grows with the typed text up to the row, and no margin is added
- **GIVEN** the `View` in the preview with two questions with the unit "km/h", at 1280 CSS px and at 360 CSS px, UI language `en`, and in a second run `ru` with Russian questions and the unit «км/ч» (a browser test)
- **WHEN** the first input is read empty, then a number of 20 digits is typed, then 100 digits, and then the input is cleared
- **THEN** the empty input is `--answer-width` wide within 0.5 CSS px, and with 20 digits it is wider and shows them whole (its width, measured by a probe in the input's font, is at most the input's width less its padding and border (plus 1 CSS px), and the input's `scrollLeft` is at most 2 CSS px), with the unit `--space-inline` beside it, or under its start edge where the two do not fit the row
- **AND** with 100 digits the input is as wide as its row within 1 CSS px, the text scrolls inside it (measured the same way, it is wider than the input's width less its padding and border), the unit stands under it, the page has no horizontal scroll, and the cleared input is `--answer-width` wide again
- **AND** the input's computed margins are 0 and the questions stay `--space-section` apart

### Requirement: R5 The student sends a numeric answer

The `View` of `numeric` SHALL be controlled by `answer`, `onAnswer`, `disabled` and `errors` over `(string | null)[]`, the text typed in each question, keyed by the stored question index. The entry's `check` stops a send when a field is not a number the backend accepts; the body is the default `{answer: value}`; a 400 at `answer[i]` marks that question's field with a message.

#### Scenario: web-item-numeric/R5-S1 The controlled View shows the answer by stored index and reports the fitted array
- **GIVEN** the `View` of a numeric content of three questions (`{"questions": [{"text": "A train covers 120 km in 2 hours. How fast is it?", "unit": "km/h"}, {"text": "Freezing point of the solution?"}, {"text": "How many wheels does a car have?"}]}`) with `onAnswer` given (a component test), UI language `en`, and in a second run `ru`
- **WHEN** it is shown with `answer` `undefined`, then with `["58", "-0,5", null]`, then with `["58", 7, "x", "y"]`, then, on a fresh mount, with a content of two questions and an answer of two strings, and then rendered again with a content of four questions
- **THEN** with `undefined` the three inputs are empty and `onAnswer` is called once, on mount, with `[null, null, null]`; with `["58", "-0,5", null]` the inputs show `58` and `-0,5` as given (the comma kept) and the third is empty, and `onAnswer` is not called
- **AND** with `["58", 7, "x", "y"]` the first input shows `58` and the other two are empty (a non-string is no text), and `onAnswer` is called once with the fitted `["58", null, "x"]` (a non-string becomes `null`, the array has the length of the question count, the extra slot is dropped); a rerender with a misfit `answer` calls nothing; on a fresh mount with a content of two questions and a rerender with a content of four it is called once with the answer fitted to the count (missing slots `null`), never twice for the same value, and only when `answer` does not already fit
- **AND** an `answer` that is not an array (a string, an object, a number, or `null`) is read as no texts: the inputs are empty and `onAnswer` is called once with the fitted `[null, null, null]`
- **AND** the text lives only in `answer`: the `View` keeps no text of its own while `onAnswer` is given, and a keystroke made before the report effect is not overwritten by the old answer

#### Scenario: web-item-numeric/R5-S2 Typing reports the whole array as typed
- **GIVEN** the controlled `View` of R5-S1 with `answer` `[null, null, null]` (a component test), UI language `en`
- **WHEN** the student sets each text by one change event (a paste or a single `change` with the whole text, not keystroke by keystroke): `58` into question 1, then ` -0,5 ` (with the spaces) into question 2, then clears question 1, then pastes `1,000` into question 3
- **THEN** `onAnswer` is called after each change with the whole array, the text exactly as typed: `["58", null, null]` (a field the student never touched stays `null`), `["58", " -0,5 ", null]`, `["", " -0,5 ", null]` (a cleared field is the empty string, not `null`), and `["", " -0,5 ", "1,000"]`; nothing is trimmed, a comma is not converted to a dot and nothing is filtered, and the paste is not prevented
- **AND** the entry adds no key handler to the inputs, the inputs keep `type="text"`, `inputmode="text"` and the autocorrection hints of R3-S7, and no "comma or dot" line is shown

#### Scenario: web-item-numeric/R5-S3 The answer is keyed by the stored index, so a left-out question cannot shift an answer
- **GIVEN** the content that `project` returns for the stored payload of three questions whose second has a blank text (`at` 0 and 2, `count` 3), a stored `answer` of `["58", null, "4"]`, and in a second run the backend's own shape `{"questions": [{"text": "A"}, {"text": "B"}]}` without `at` and `count` (a component test of the `View`, `AnswerResult` and `check` with the entry)
- **WHEN** the `View` is shown, the text of the second input shown is changed to `7`, and `check` is called with `["58", null, "4"]`
- **THEN** two inputs are shown, the first holding `58` and the second `4`; the typed `7` is reported as `["58", null, "7"]`, so the answer of the question shown second is written to the stored index 2 and the slot 1 of the question left out stays `null`; the array always has length `count` (3)
- **AND** `check` ignores the slot of the question left out (it needs no number there and gives no error for it); with the backend's own shape (no `at`, no `count`) the position in the array is the stored index and the array length is the number of questions, so two inputs are shown and the reported array has length 2

#### Scenario: web-item-numeric/R5-S4 The client check accepts what the backend accepts and gives each failing field its code
- **GIVEN** the `check` of the entry (a unit test), the content of R5-S1, and texts in the fields: `58`, `-0,5`, `4.25`, ` 7 ` (with spaces), `0`, `-0`, `007`, a 32-unit text: 30 digits, a comma and one digit, then the failing texts: an empty text, `   `, `null`, `abc`, `1e5`, `1.`, `.5`, `1,2,3`, `+5`, `- 1`, `1 2`, `٣` (an Arabic-Indic digit), `５` (a full-width digit), `--1`, and a 33-unit text of 33 digits
- **WHEN** `check` is called with each, in each field
- **THEN** the accepted texts give no error: after `trim()` they match `-?[0-9]+([.,][0-9]+)?` with ASCII digits only and they have at most 32 UTF-16 units as typed (the length is counted before the trim, as the backend counts before strip); `1,000` is a number, read as 1.000, in an English course too
- **AND** an empty, blank or `null` field gives the code `REQUIRED`, a text that does not match gives `INVALID_FORMAT`, and a text over 32 units gives `TOO_LONG` (the length is tested first); every failing field is returned at once, by stored index, so the frame marks them all and focuses the first; `check` never throws and never compares an answer with the right one
- **AND** an `answer` that is not an array (including `undefined`) gives `REQUIRED` for every kept question
- **AND** the client `trim()` and the backend strip are not the same set: a text of ASCII digits wrapped in U+FEFF passes the client check (JS `trim()` strips it) and is refused by the backend (Java's strip does not; this is what R5-S8 relies on), and U+001C to U+001F are stripped by Java and not by `trim()`, so the client refuses a text the backend would accept; U+00A0, U+2007 and U+202F are stripped by both

#### Scenario: web-item-numeric/R5-S5 Send sends the typed texts in the stored order, as typed
- **GIVEN** a lesson page with a numeric item of three questions (the units "km/h", none, none) over the real backend, and a log of the requests (a browser test; its component part is over a stubbed lesson), UI language `en`
- **WHEN** the student types `58` into question 1, ` -0,5 ` into question 2 and `4` into question 3, then presses "Send"
- **THEN** one `PUT` is sent whose body is `{"answer": ["58", " -0,5 ", "4"]}`, the texts exactly as typed with the comma and the spaces kept, in the stored question order, and the item shows the result of R6
- **AND** the entry has no `answerBody`, so the body is the default `{answer: value}`; the body is never `{answer: undefined}`, and an untouched field never reaches a send, since the check stops it (R5-S6)

#### Scenario: web-item-numeric/R5-S6 A field that is not a number stops the send, is marked, and takes focus
- **GIVEN** the item of R5-S5 on the lesson page with `58` in question 1, nothing in question 2 and `abc` in question 3, and in a second run `ru`, a log of the requests (a browser test; the component part is over a stubbed lesson)
- **WHEN** the student presses "Send" with the keyboard, and then types a number into question 3 and presses "Send" again
- **THEN** no request is sent by the first press; the fields of questions 2 and 3 are marked at once: each has `aria-invalid="true"`, the `--border-width-strong` `--color-danger-text` border (the padding reduced by one border width so the text does not move) and an `aria-describedby` naming its message, and under its row stands the message "Enter a number." («Введите число.») through `ui/UnitMessages` with `inset` (the alert icon and danger `--text-small` text, no question number, no `role="alert"`); the field of question 1 is not marked
- **AND** focus is on the field of question 2, the first marked field in the stored order (the frame's first `[aria-invalid="true"]`), the typed texts stay, no banner is shown, and the second press, with question 2 still empty, is stopped again with only question 2 marked

#### Scenario: web-item-numeric/R5-S7 While busy or held every field is disabled and focus comes back
- **GIVEN** the item of R5-S5 on the lesson page with a stored answer and result (so a result block is shown) and numbers in every field, and the `PUT` of a new send held (a browser test; the component part is over a stubbed lesson), and in a second run the answers read failing so that the frame is held
- **WHEN** the student presses "Send" with the focus in a field, while the request is pending, and after it ends
- **THEN** while the `PUT` is held every input is natively `disabled` with `--opacity-disabled` and `cursor: not-allowed` and no hover change on its border, the unit text keeps its full colour, "Send" is disabled and reads "Sending…" («Отправка…») at its kept width, and the old result block is `aria-busy` and not dimmed
- **AND** after the request ends focus returns to the field that had it (enabled again), else to "Send"; in the held run the inputs and "Send" are natively disabled with no busy label; the typed texts stay throughout

#### Scenario: web-item-numeric/R5-S8 A 400 at a question's field marks that field and shows its message
- **GIVEN** a lesson page with the numeric item of R5-S5 over the real backend, in which the student types a number wrapped in a zero-width no-break space (U+FEFF), `\uFEFF4\uFEFF`, in question 3 and numbers in the others (the browser's `trim()` strips U+FEFF and the backend's strip does not, so the client check accepts it and the backend answers `INVALID_FORMAT` at `answer[2]`; U+00A0 cannot be used, since the backend strips it too), UI language `en`, and in a second run `ru`; and a component run over a stubbed lesson whose 400 carries `TOO_LONG` at `answer[0]`, `INVALID_TYPE` at `answer[1]` and a code that has no `fieldErrors` text at `answer[2]`
- **WHEN** the student presses "Send" and the 400 arrives
- **THEN** in the real run only the field of question 3 is marked: it has `aria-invalid="true"`, the strong danger border and an `aria-describedby` naming its message, which stands under its row (`ui/UnitMessages` with `inset`, the alert icon and danger `--text-small` text) and reads "Enter a number." («Введите число.»), and focus is on that field (the frame's first `[aria-invalid="true"]`); the test asserts the border, the message and the focus and not a focus ring
- **AND** in the component run `TOO_LONG` reads "Enter a number of at most 32 characters." («Введите число не длиннее 32 символов.»), `INVALID_TYPE` and `INVALID_FORMAT` read "Enter a number.", a code that has a `fieldErrors.<code>` text of its own shows that text alone, and a code that has none (the one at `answer[2]`) reads "Enter a number." at its field, so the field is always marked and the frame finds it; the typed texts stay, no banner is shown and no other field is marked

#### Scenario: web-item-numeric/R5-S9 A message clears when its field is edited
- **GIVEN** the `View` with `errors` `{0: ["INVALID_FORMAT"], 2: ["TOO_LONG"]}` over the content of R5-S1 (a component test, `en` and `ru`); the browser run with several marked fields is R5-S12
- **WHEN** the component run shows the `View`, and then the student types a character into question 1, and then the frame gives a new `errors` object with the same codes
- **THEN** at first the fields of questions 1 and 3 are marked, each with its message and `aria-describedby` naming the message; after the edit question 1 has no `aria-invalid`, no danger border and no message and no `aria-describedby`, question 3 stays marked, and the next `errors` value marks both again
- **AND** the record of edited fields is derived during render from the identity of `errors`, never in an effect, so the frame's focus in the commit that applies the errors finds the marked field; the typed text is not changed by the clearing

#### Scenario: web-item-numeric/R5-S10 A 400 at the answer, a missing item, a locked answer and any other failure are the frame's banners
- **GIVEN** the item of R5-S5 and the failures: a 400 at `answer` (the teacher added a question after the load, so the array has the wrong length), a 404, a 409 locked answer, a 413 and a network error, on the real backend or stubs
- **WHEN** the student presses "Send" with numbers in every field
- **THEN** a 400 at `answer` shows the frame's item-changed banner with "Reload" (web-student-content R4-S11), no field is marked and no message is shown; the other failures show the banners of web-student-content R4-S12 and R4-S13
- **AND** the typed texts stay in every case, and the entry adds no text of its own for these

#### Scenario: web-item-numeric/R5-S11 Enter in a field sends natively and the entry adds no key handler
- **GIVEN** the lesson page of R5-S5 with numbers in every field, in Chromium and in WebKit (a browser test)
- **WHEN** the student focuses a field and presses Enter
- **THEN** the form submits as it does for "Send" (a request is sent with the texts as they stand) and a result line appears, since a text input in a form with a submit button submits it on Enter; with a blank field Enter is stopped by the check as "Send" is
- **AND** the entry has no `keydown` handler on the inputs, and Escape does nothing of the page's

#### Scenario: web-item-numeric/R5-S12 The fields, messages and Send fit a phone in English and Russian
- **GIVEN** a numeric item of 25 questions, each with a text of 500 characters with a word of 100 letters with no space, and a unit of 20 letters in some of them, and a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru`, with several fields left blank or holding `abc` so that the check marks them (a browser test, `phone-chrome` and `phone-safari`; on `phone-safari` it also covers the scroll after the frame's focus)
- **WHEN** the page is shown and "Send" is pressed
- **THEN** the questions are one column, each input is at least `--answer-width` wide and at most as wide as its row, and wider than `--answer-width` only for a typed text that does not fit it (question 4, 33 digits; R3-S8), with the unit beside it or wrapped under it as R3-S6 says, the messages wrap (the 33-character text "Введите число не длиннее 32 символов." included) and are `--space-inline` below their row (not doubled), "Send" is full width below 64rem, the page has no horizontal scroll, and the focused marked field is not hidden by the tab bar
- **AND** a touch pointer shows no sticky hover border, and each input is at least `--control-height` high

#### Scenario: web-item-numeric/R5-S13 A stored, a disabled and a marked field keep the grown width
- **GIVEN** a student lesson page over a stubbed lesson with a numeric item whose stored answer is `123456789012345678901234567890,5`, at 1280 CSS px, with the `PUT` of a new send held and then answered 400 at `answer[0]` (a browser test)
- **WHEN** the page is shown, "Send" is pressed, and the 400 arrives
- **THEN** on arrival the stored text is whole inside the input without typing (its width, measured by a probe in the input's font, is at most the input's width less its padding and border (plus 1 CSS px), and the input's `scrollLeft` is at most 2 CSS px) and the input is wider than `--answer-width`
- **AND** while the request is held the disabled input has the same width, and the input marked by the 400 has the same width and left edge within 0.5 CSS px
