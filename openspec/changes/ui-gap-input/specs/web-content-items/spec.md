# Spec Delta

## MODIFIED Requirements

### Requirement: R10 Markup errors, syntax checked before Save and backend errors shown at the text area

A markup syntax error (an unclosed `[`, a stray `]`, a `[` inside a gap) SHALL stop the Save through the `Editor`'s check (R7-S15) before any request; every other error SHALL come from the backend 400. Each error is a message under the text area that names the gap by number and quotes its markup. The text area is marked invalid and takes focus by the first-invalid rule, with no `role="alert"`, and the messages are cleared when the next Save starts.

#### Scenario: web-content-items/R10-S1 A syntax error stops the Save and shows its message at the text area
- **GIVEN** a gap-fill item with unsaved changes whose text is `I have a [kitty/cat. Go now.`, UI language `en`, and in a second run the first Save of a draft with the text `A] b`, in a third run the text `[a [b]`, and in a fourth and a fifth run the first two with the UI language `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent (no `PATCH` for the item, no `POST` for the draft), and the text area is marked `aria-invalid="true"` and takes focus
- **AND** under the hint a list of one message per error is shown, each with the alert icon: in the first run "Gap 1 “[kitty/cat. Go now.” is not closed. Add ] after it." (Russian «Пропуск 1 «[kitty/cat. Go now.» не закрыт. Добавьте ] после него.» in the fourth run), in the second "A ] after “A” has no [ before it. Write \] to use it as text." (Russian «После «A» стоит ] без парной [. Напишите \], чтобы использовать её как текст.»), and in the third "Gap 1 “[a [b]” has a second [. Write \[ to use it as text." (Russian «В пропуске 1 «[a [b]» есть вторая [. Напишите \[, чтобы использовать её как текст.»)
- **AND** no banner is shown, the typed text stays, "Save" is enabled with its idle label, the note keeps its text ("Unsaved changes", for a draft "Not saved yet") and a draft stays open

#### Scenario: web-content-items/R10-S2 Several syntax errors are listed in text order
- **GIVEN** the text `[a] x] y [b` of an item with unsaved changes (a component test); the list is built from the text the Editor holds when "Save" is pressed
- **WHEN** the teacher presses "Save"
- **THEN** the list holds two messages in the order of the errors' offsets: "A ] after “[a] x” has no [ before it. Write \] to use it as text." and then "Gap 2 “[b” is not closed. Add ] after it." (the unclosed `[` is named by the number the gap would have, after the one gap `[a]` that was read)
- **AND** the list is one `ul` of rows, each row wraps and is never truncated, and the textarea is described by the hint and the list together
- **AND** the quoted snippet of an error is, for an unclosed or a nested `[`, the markup from the `[` that opens the gap to the end of its line, and for a stray `]` the text before it on its line, trimmed of edge spaces (when that is empty, the message of R10-S11 is shown instead and quotes nothing); it is shown inside the quotes of the UI language as a plain string and not marked up

#### Scenario: web-content-items/R10-S3 The first Save of an untouched draft shows the "add a gap" message, against the real backend
- **GIVEN** the real backend, the draft of R9-S7 open and untouched in a part with no item, the UI language `en`, at 1280 CSS px and in a run at 360 CSS px, and in a third run a Russian course and the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** one `POST` is sent with the body `{"type": "gap-fill", "payload": {"segments": []}}`, the answer is 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.segments", "code": "REQUIRED"}]`, and the text area shows "Add at least one gap, for example [kitty/cat]." (Russian «Добавьте хотя бы один пропуск, например [котёнок/кот].») with the danger border, the alert icon and no `role="alert"`
- **AND** focus is on the text area, no footer banner is shown, the note still reads "Not saved yet", "Save" is enabled with its idle label, and no row with an id has been added (at 1280 CSS px the part holds no row with an id; at 360 CSS px the editor view stays with `?item=new` in the address)
- **AND** this is the look of a field error on a real draft type (the open point of the stub-based tests of R16-S5)

#### Scenario: web-content-items/R10-S4 A backend 400 is mapped to a gap number and a message
- **GIVEN** the text `I [go/] to [school/school] with [a/b/c/d/e/f], then [` + 101 letters "a" + `] and [x].` of an item with unsaved changes, so the gaps are numbered 1 to 5 in text order, the payload holds them as the segments 1, 3, 5, 7 and 9 and the texts as the segments at the even indexes up to 10 (a component test with the `PATCH` answered by each of the errors in turn, UI language `en`, and each again in `ru`)
- **WHEN** the teacher presses "Save" and the `PATCH` is answered 400 `VALIDATION_FAILED` with one error of those named below, one run for each
- **THEN** `payload.segments[1].answers[1]` `REQUIRED` shows "Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash."; `payload.segments[3].answers[1]` `INVALID_FORMAT` shows "Gap 2 “[school/school]” lists an answer twice. List each answer once."; `payload.segments[5].answers` `TOO_LONG` shows "Gap 3 “[a/b/c/d/e/f]” has more than 5 answers."; `payload.segments[7].answers[0]` `TOO_LONG` shows "An answer in gap 4 “M” is longer than 100 characters.", where M is the gap's whole markup (`[`, the 101 letters and `]`)
- **AND** `payload.segments` `REQUIRED` shows "Add at least one gap, for example [kitty/cat]."; `payload.segments` `TOO_LONG` shows "Use at most 25 gaps."; `payload.segments[0].text` `TOO_LONG` shows "The text before gap 1 is longer than 500 characters. Add a gap or shorten it."; `payload.segments[10].text` `TOO_LONG` (the last text of the payload) shows "The text after the last gap is longer than 500 characters. Add a gap or shorten it."
- **AND** when the snapshot holds no gap and the `PATCH` is answered 400 with `payload.segments[0].text` `TOO_LONG` (a text of 501 letters and no `[ ]`), the message is "The text is longer than 500 characters. Add a gap or shorten it." and names no gap (the one segment is not "the text after the last gap")
- **AND** in `ru` the messages are those of the key list `items.gapFill.errors.*` of design.md "Copy", with the number and the unit of a limit separated by U+00A0 and the quotes «»
- **AND** the limit numbers in the messages (25, 500, 100, 5) come from one constants module of the client that mirrors item-gap-fill/R2 and is used only for the text of a message, formatted by `Intl.NumberFormat` (R10-S8)
- **AND** in every run the gap number is the 1-based count of gaps up to the segment of the path in the payload the Editor snapshotted when the check ran at the Save press (the payload the request carries), and the markup quoted is the gap's normalized markup, `toMarkup` of that snapshot's segment (so a gap typed as `[kitty / cat]` is quoted as `[kitty/cat]`), even if the teacher typed during the held request; the list is built once and not again (R10-S10), the text area is marked and focused, and the typed text stays

#### Scenario: web-content-items/R10-S5 An error the Editor cannot place falls back to a generic message or the banner
- **GIVEN** an item with unsaved changes and the text `I [go].`, and the `PATCH` answered 400 `VALIDATION_FAILED` with `[{"field": "payload.segments[1].answers[0]", "code": "INVALID_TYPE"}]` in the first run, with `[{"field": "payload.segments[0].type", "code": "INVALID_FORMAT"}]` in the second run, and with `[{"field": "payload.segments[0].text", "code": "UNKNOWN_FIELD"}]` in the third run, and with `[{"field": "payload.segments[9].answers[0]", "code": "REQUIRED"}]` in the fourth run, a segment index the sent payload does not have (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first run the message for the code falls back to `fieldErrors.<code>` as the Theory editor does ("This value is not valid. Check it."), under the text area, which is marked and focused
- **AND** in the second, third and fourth runs the Editor shows no message for the key, the text area is not marked, and the footer banner "Some of the entered values are not valid." is shown with focus on "Save", as R7-S13 says

#### Scenario: web-content-items/R10-S6 Two or more payload keys add the footer banner, one does not
- **GIVEN** an item whose text is `[a/a] [b//c] [d/e/f/g/h/i]` with unsaved changes, and in a second run the text `[a/a]`
- **WHEN** the teacher presses "Save" and the `PATCH` is answered 400 with the errors `payload.segments[0].answers[1]` `INVALID_FORMAT`, `payload.segments[2].answers[1]` `REQUIRED` and `payload.segments[4].answers` `TOO_LONG` in the first run, and with `payload.segments[0].answers[1]` `INVALID_FORMAT` alone in the second
- **THEN** in the first run the text area is marked with three messages (one per error, in text order) and the footer banner "Some of the entered values are not valid." is added, since one control is marked for three payload keys (R7-S14), and focus is on the text area, not on the banner
- **AND** in the second run the text area is marked with its one message and no banner is shown

#### Scenario: web-content-items/R10-S7 The text area is marked only while a message is shown, and the messages live until the next Save
- **GIVEN** the item of R10-S1 after a failed Save, with the list shown
- **WHEN** the teacher types in the text area, and then presses "Save" again
- **THEN** while the teacher types the messages and the marks stay as they were (the list is built once when the errors arrive, R10-S10, and is not a live check), and the text area has `aria-describedby` naming the hint and the list, and the list has no `role="alert"` and is not a live region
- **AND** when the next Save starts the Editor receives `errors` `{}`, so the list and the mark are gone before the check runs, and they come back only if the check or the backend finds an error again
- **AND** a text area with no message shown (no error, or an error the Editor does not show) has no `aria-invalid`

#### Scenario: web-content-items/R10-S8 The client checks nothing but the syntax
- **GIVEN** an item with unsaved changes and the text `[] [a//b] [a/a] [1/2/3/4/5/6] [` + 101 letters "a" + `] ` followed by 501 letters and 22 more gaps `[x]`, so the payload has 27 gaps (a component test with the `PATCH` held)
- **WHEN** the teacher presses "Save"
- **THEN** the request is sent with the payload exactly as parsed (an empty answer, a repeated answer, six answers, an answer of 101 characters, a text of 501 characters and 27 gaps all included; `[x]` repeated gives separate gaps), and no client message is shown for any of them
- **AND** the client checks no limit: the constants of the messages (R10-S4) serve only the text of a message and no comparison with them exists in the client, so every such error is shown only after the backend's 400 (R10-S4)

#### Scenario: web-content-items/R10-S9 Twenty-five messages keep the footer reachable
- **GIVEN** a text of 25 empty gaps `[] [] ...` of an item with unsaved changes, and the `PATCH` answered 400 with the 25 errors `payload.segments[0].answers[0]` to `payload.segments[48].answers[0]` `REQUIRED`, at 1280 CSS px and at 360 CSS px
- **WHEN** the teacher presses "Save"
- **THEN** the list shows 25 messages "Gap 1 “[]” has no answer. ..." to "Gap 25 “[]” has no answer. ...", the footer banner is added (25 keys), and focus is on the text area
- **AND** the page has no horizontal scroll at 360 CSS px, and "Save" and the banner stay reachable: the sticky footer keeps its place and the focused text area is not hidden under it or under the tab bar

#### Scenario: web-content-items/R10-S10 The message list is built once when the errors arrive and is not recomputed
- **GIVEN** the text `I [go/] to [a/a].` of an item with unsaved changes, the `PATCH` answered 400 with `payload.segments[1].answers[1]` `REQUIRED` and `payload.segments[3].answers[1]` `INVALID_FORMAT`, UI language `en` (a component test); and a second run where the `PATCH` for that text is held, the teacher deletes the gap `[go/]` and types more text while it is held, and it is then answered 400 with `payload.segments[3].answers[1]` `INVALID_FORMAT` (a path of the payload sent, which in the edited text names no gap or another one)
- **WHEN** the errors arrive, then the teacher inserts the gap `[x] ` at the start of the text, and then deletes the gap `[go/]`
- **THEN** in the first run on arrival the list holds "Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash." and "Gap 2 “[a/a]” lists an answer twice. List each answer once."
- **AND** in the first run after each edit the list still holds exactly those two messages, with the numbers and the quoted markup of the moment the errors arrived (no number shifts, no message is dropped when the markup it quotes no longer exists or its fault is fixed), and the text area keeps its mark
- **AND** in the second run the message is "Gap 2 “[a/a]” lists an answer twice. List each answer once.", the gap as it was at the Save press with its markup quoted from the snapshot (not a number or a snippet of the edited text), the text area is marked and focused, and no banner is shown; a path whose segment index the sent payload does not have gives no message, as an unknown key (R10-S5), and then the banner is shown

#### Scenario: web-content-items/R10-S11 A `]` at the start of a line gets a message with no quote
- **GIVEN** a gap-fill item with unsaved changes and one run for each of the texts `] b`, `a` + line break + `] b`, `a` + line break + two spaces + `] b` and, as the control, `a] b`, UI language `en`, and each again in `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, the text area is marked `aria-invalid="true"` and takes focus, and in each of the first three runs the list holds the one message "A ] at the start of a line has no [ before it. Write \] to use it as text." (Russian «В начале строки стоит ] без парной [. Напишите \], чтобы использовать её как текст.», with U+00A0 after «В»), which holds no quoted text
- **AND** in the control run the message is still "A ] after “a” has no [ before it. Write \] to use it as text."

#### Scenario: web-content-items/R10-S12 A gap with no answer has its own message, without the slash advice
- **GIVEN** a gap-fill item with unsaved changes, UI language `en`, and again in `ru` (a component test): a first run with the text `I [] and [ ] go.` and the `PATCH` answered 400 `VALIDATION_FAILED` with `REQUIRED` at `payload.segments[1].answers[0]` and `payload.segments[3].answers[0]`, and a second run with the text `I [go/] and [/] go.` and `REQUIRED` at `payload.segments[1].answers[1]` and `payload.segments[3].answers[0]`
- **WHEN** the teacher presses "Save"
- **THEN** in the first run the list holds "Gap 1 “[]” has no answer. Write the answer inside the brackets." and "Gap 2 “[]” has no answer. Write the answer inside the brackets." (Russian «В пропуске 1 «[]» нет ответа. Напишите ответ внутри скобок.», with U+00A0 after «В»; `[ ]` is quoted in its normalized markup `[]`)
- **AND** in the second run both messages are those of a gap with a slash: "Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash." and "Gap 2 “[/]” has an empty answer. Write the answer or remove the extra slash."
- **AND** in both runs the text area is marked and focused and the typed text stays

### Requirement: R11 The student preview of a gap-fill item and its outline row

The `gap-fill` `View` SHALL show the projected text with an input "Gap n" per gap: without `onAnswer` (preview) over its own state, with no request or result, else controlled (web-student-content R4). Every input SHALL sit on the text's baseline with side and block margins (no start margin at a line start) and, where `field-sizing` is supported, grow with its typed text only. `outlineText` SHALL give the first non-blank line, gaps as `___`; the row shows it wrapped, never clamped.

#### Scenario: web-content-items/R11-S1 The preview shows the text with one input per gap
- **GIVEN** a selected gap-fill item whose payload is the segments text "I have a ", gap "kitty" and "cat", text " and a ", gap "dog", text ".", at 80rem and wider, and in a second run a Russian course and the UI language `ru` with the payload text «У меня есть », gap «котёнок», text «.» (a component test, and the preview delay passed)
- **WHEN** the "How students see it" box is shown and the teacher types "puppy" into the first input and "x" into the second
- **THEN** the box shows the text in the reading size as plain text with its spaces and line breaks kept (`white-space: pre-wrap`, wrapping anywhere), and two native text inputs, "Gap 1" and "Gap 2" (Russian «Пропуск 1»), each `--answer-width` wide while the typed text fits (R11-S8), `--control-height` high, with autocomplete, autocapitalize and autocorrect off and `spellcheck` false, and no accepted answer appears anywhere in the box
- **AND** the typed values stay in the inputs until the item is left, discarded or reloaded (R11-S3), no request is sent, no result or mark is shown, there is no check button, the note and the draft do not change, and Enter in an input does nothing
- **AND** the `View` receives `content` `{"segments": [...]}` without answers and the content language as `lang`, and no `answer`, `onAnswer`, `disabled` or `errors` prop (R7-S7)

#### Scenario: web-content-items/R11-S2 The preview of an empty or gap-less text
- **GIVEN** a selected gap-fill item whose payload is `{"segments": []}` (saved earlier, or after the teacher cleared the text), and in a second run the text "Only text" with no gap
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.», the line of an empty Theory text, R8-S30) in the box, and the second run shows the text with no input
- **AND** the preview of a draft shows the muted line of R15-S2 and no box, whatever is typed

#### Scenario: web-content-items/R11-S3 The preview follows the typed text and keeps the typed answers by gap
- **GIVEN** the item of R11-S1 with "puppy" typed into the first preview input
- **WHEN** the teacher adds a gap at the end of the markup and, in a second run, adds a gap before the first one
- **THEN** after the preview delay the preview shows three inputs "Gap 1", "Gap 2" and "Gap 3"; in the first run "puppy" stays in "Gap 1"
- **AND** in the second run the typed value stays with its input's index, so it shows in the new "Gap 1" (the preview keeps no identity of a gap: the state is by gap index)
- **AND** in further runs the typed values are cleared by a confirmed "Discard changes", by "Load saved version" (R8-S17) and by opening another item, including another gap-fill item, whose inputs are empty: the preview is keyed by the item id and its resets, as the preview of a Theory item is

#### Scenario: web-content-items/R11-S4 The preview fits a phone with 25 gaps and a long word
- **GIVEN** a gap-fill item of 25 gaps and a text segment of 500 letters with no space, at 360 CSS px, and in a second run at 1100 CSS px
- **WHEN** the preview is shown and the teacher focuses the last input
- **THEN** the inputs wrap with the text, the long word wraps (`overflow-wrap: anywhere`), the page has no horizontal scroll, and a line with an input is as high as `--control-height` plus twice `--space-adjacent`: the tops of inputs on two consecutive lines are that far apart within 1 CSS px, so their boxes are at least twice `--space-adjacent` apart, less 1 CSS px
- **AND** the focused input is not hidden by the sticky footer or the tab bar (WCAG 2.4.11)

#### Scenario: web-content-items/R11-S5 Keyboard order in the preview
- **GIVEN** the item of R11-S1 in the editor at 80rem and wider, and in a second run at 360 CSS px
- **WHEN** the teacher tabs from the Title field
- **THEN** the order is the Title field, the text area, "Save", "Discard" when enabled, then the inputs "Gap 1" and "Gap 2" of the preview in the order of the text
- **AND** Escape and Enter in a preview input do nothing: no dialog, no request, no submit of the editor form, since the preview is outside it

#### Scenario: web-content-items/R11-S6 `outlineText` writes each gap as ___ and gives the first non-blank line
- **GIVEN** the `gap-fill` entry (a unit test), and the payloads: text "\n\nI have a ", gap "kitty", text " to school.\nSecond line"; gap "a", gap "b"; text "Hello"; `{"segments": []}`; `null`; `{"segments": "x"}`; a payload `{"segments": [null, {"type": "text", "text": "Hi"}]}`; and a Russian payload text «Я иду в », gap «школу», text «.»
- **WHEN** `outlineText` is called with each
- **THEN** the results are "I have a ___ to school.", "______", "Hello", "", "", "", "Hi" (a null segment is skipped), and «Я иду в ___.»
- **AND** the result is never clamped or ended with an ellipsis, and the function never throws, since the rows call it for every item, a corrupt one too

#### Scenario: web-content-items/R11-S7 The row shows the icon, the short name and the text, wrapped
- **GIVEN** a part with a theory item "Hello, my name is Anna." and a gap-fill item "I have a ___ to school every single day of the week, even on holidays.", at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` with the gap-fill item «Я иду в ___ каждый день недели, даже в праздники.»
- **WHEN** the teacher opens the lesson page, and chooses the gap-fill row
- **THEN** the row has the muted icon `tType` and the short name "Gaps" (Russian «Пропуски») in the type column, which fits `--type-label-width` (3rem; 5.5rem in Russian) without breaking the word, and the text wrapped on as many lines as it needs, never clamped, as R1-S3 says
- **AND** the accessible name of the row is "Gaps, I have a ___ to school every single day of the week, even on holidays." and the selected row is marked as the other rows are (the accent bar and fill from 64rem)
- **AND** the page has no horizontal scroll at 360 CSS px, and the editor heading of the item is "Gap fill" («Пропуски»)

#### Scenario: web-content-items/R11-S8 An input grows with the typed text and shrinks back
- **GIVEN** the preview of a gap-fill item with the text "She ", gap "has never seen", text " it.", at 1280 CSS px and at 360 CSS px, and in a second run a Russian course with a Russian text (a browser test)
- **WHEN** the input is read empty, then "has never seen" is typed (Russian «никогда не видела»), then "it is still little in the city" (Russian «если бы я знал это тогда»), and then the input is cleared
- **THEN** the empty input is `--answer-width` wide within 0.5 CSS px, and after each typed text the whole text is visible in the input (its width, measured by a probe in the input's font, is at most the input's width less its padding and border (plus 1 CSS px), and the input's `scrollLeft` is at most 2 CSS px) and it is never narrower than `--answer-width`
- **AND** with the last text it is wider than `--answer-width`, its height stays `--control-height` within 0.5 CSS px, the cleared input is `--answer-width` wide again, and the page has no horizontal scroll

#### Scenario: web-content-items/R11-S9 An input grows no wider than its line
- **GIVEN** the preview of a gap-fill item with one gap at the start of the text and one gap after words, at 360 CSS px, and a second run with Cyrillic typed text (a browser test)
- **WHEN** 200 letters "W" (Russian «Ш») are typed into each input
- **THEN** the input after words is as wide as the paragraph less `--space-inline` on each side, and the input at the start of the text as wide as the paragraph less one `--space-inline`, both within 1 CSS px
- **AND** the typed text scrolls inside the input (its width, measured by a probe in the input's font, is larger than the input's width less its padding and border, and the input is no wider than the maximum above) and the page has no horizontal scroll

#### Scenario: web-content-items/R11-S10 The width never tells the right answer
- **GIVEN** the preview of a gap-fill item of two gaps whose answers are "a" and a word of 60 letters (a browser test)
- **WHEN** both inputs are measured empty, and then after the same 20 letters are typed into each
- **THEN** the two widths are equal within 0.5 CSS px both times, and the empty ones are `--answer-width`

#### Scenario: web-content-items/R11-S11 The typed text stands on the baseline of the words around it
- **GIVEN** the preview of the text "The cat " + gap + " here." at 1280 CSS px and at 360 CSS px, and in a second run a Russian course with «Кот » + gap + « тут.», with the input empty and with "is" typed (a browser test)
- **WHEN** the baseline of the words on the input's line is read with a zero-size inline box, and the baseline of the input's text is computed from the input's box and the ascent and descent of its font
- **THEN** the two differ by at most 1 CSS px in every run

#### Scenario: web-content-items/R11-S12 Side margins keep the focus ring off the words, and a gap at a line start has no start margin
- **GIVEN** the preview of a text with gap A at the start of the text, then " then ", gap B, ". Next" + line break, gap C, gap D directly after C, " end ", and gap E, at 1280 CSS px and at 360 CSS px (a browser test)
- **WHEN** the inputs are measured, E is measured again after 200 letters are typed into it, and A is focused with the keyboard
- **THEN** the left edges of A and C equal the left edge of the paragraph within 0.5 CSS px, and B has a margin of `--space-inline` on both sides, so the "." after B starts at least `--space-inline` after B's right edge (less 0.5 CSS px) and the focus ring of B does not reach it
- **AND** D, directly after a gap, keeps its margin: its left edge is twice `--space-inline` after C's right edge within 1 CSS px when both stand on one line
- **AND** E, which now wraps onto a new visual line by itself, keeps its margin: its left edge is `--space-inline` from the paragraph's left edge within 1 CSS px
- **AND** no ancestor of the focused A that clips (computed `overflow-x` or `overflow-y` other than `visible`) has its left edge within 4 CSS px of A's left edge, and the page has no horizontal scroll

#### Scenario: web-content-items/R11-S13 A browser without `field-sizing` keeps the fixed width
- **GIVEN** the stylesheet of the inline answer input (a unit test that reads it)
- **WHEN** its rules are read
- **THEN** the base rule gives the input the width `--answer-width`, and `field-sizing: content` and the automatic width appear only inside `@supports (field-sizing: content)`, so a browser without `field-sizing` keeps the fixed width and a long answer scrolls inside it

#### Scenario: web-content-items/R11-S14 A stored, a disabled and a marked input keep the grown width
- **GIVEN** a student lesson page over a stubbed lesson with a gap-fill item whose stored answer is "has never seen the sea", at 1280 CSS px, with the `PUT` of a new send held and then answered 400 at `answer[0]` (a browser test)
- **WHEN** the page is shown, "Send" is pressed, and the 400 arrives
- **THEN** on arrival the stored text is whole inside the input without typing (its width, measured by a probe in the input's font, is at most the input's width less its padding and border (plus 1 CSS px), and the input's `scrollLeft` is at most 2 CSS px) and the input is wider than `--answer-width`
- **AND** while the request is held the disabled input has the same width, and the input marked by the 400 has the same width and left edge within 0.5 CSS px
