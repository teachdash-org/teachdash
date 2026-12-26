# Spec Delta

## ADDED Requirements

### Requirement: R30 The teacher sets a gap-fill item to ignore punctuation

Besides R9's text area, the gap-fill `Editor` SHALL show a checkbox "Ignore punctuation" with a hint, in a saved item, a new draft and an import region draft, ticked when `ignorePunctuation` is `true`. As exceptions to R9 and R9-S4, it stands between the text field and the footer, and a toggle emits the payload's own segments. A text edit SHALL keep the property as the payload has it. A tick emits `true`; an untick the last other value seen, else no property. The preview does not change.

#### Scenario: web-content-items/R30-S1 The checkbox stands between the text area and the footer
- **GIVEN** a saved gap-fill item whose payload is the segments text "I have a ", gap "kitty", text "." and no `ignorePunctuation`, UI language `en`, from 64rem and in a second run below 64rem, in a third run with `ignorePunctuation` `false`, in a fourth `null`, in a fifth `true` (a component test)
- **WHEN** the editor is shown
- **THEN** after the text area and its hint, and before the footer with "Save", a native checkbox named "Ignore punctuation" is shown (no `role="switch"`), unticked in the first four runs and ticked in the fifth, enabled
- **AND** directly under it the hint reads "Commas, quotes, dashes and other punctuation marks in answers do not count. Hyphens and apostrophes inside a word, and signs and separators in numbers such as -5 or 0.5, still count.", the checkbox is described by it (`aria-describedby`), and neither carries a content `lang`
- **AND** the next control after the text area in the tab order is the checkbox, and after it "Save"
- **AND** in a further run with markup errors listed after a Save (R10-S1), the list stays directly under the text area's hint, the checkbox stands below the list and is not marked invalid

#### Scenario: web-content-items/R30-S2 Ticking makes an unsaved change and Save sends the flag
- **GIVEN** the item of the first run of R30-S1 with the version 3, no title and the `PATCH` held (a component test)
- **WHEN** the teacher ticks the checkbox, then presses "Save", and the `PATCH` is answered 200 with the item holding `ignorePunctuation` `true` and the version 4
- **THEN** the tick sends no request, the note reads "Unsaved changes" and "Discard" is enabled
- **AND** exactly one `PATCH` is sent with `{"version": 3, "title": null, "payload": {"segments": [...], "ignorePunctuation": true}}`, the segments as stored
- **AND** while the request is held the checkbox stays enabled, and after the answer it stays ticked and the note reads "Saved" with "Discard" disabled
- **AND** in a further run, after the tick, choosing another row asks "Discard changes?" first (R8)
- **AND** in a further run where the item is found gone (R8), the checkbox stays enabled, as the text area does

#### Scenario: web-content-items/R30-S3 The saved flag is there after a reload, against the real backend
- **GIVEN** the real backend and a saved gap-fill item `I have a [kitty/cat].` without the flag, at 1280 CSS px
- **WHEN** the teacher ticks "Ignore punctuation", presses "Save" and reloads the page, then changes the text to `I have a [kitty/cat/pet].`, presses "Save" and reloads again
- **THEN** the first `PATCH` body's payload holds `"ignorePunctuation": true`, and after the first reload the checkbox is ticked
- **AND** the second `PATCH` body's payload holds `"ignorePunctuation": true` with the new segments, and after the second reload the checkbox is ticked and the text area holds the new text

#### Scenario: web-content-items/R30-S4 A text edit keeps the property as the payload has it
- **GIVEN** gap-fill items stored with no `ignorePunctuation`, with `null`, with `false` and with `true`, one per run, and a fifth run with a Russian course, the UI language `ru`, the text «Я иду в [школу].» and `true` (a component test)
- **WHEN** the teacher changes the text of the text area and presses "Save"
- **THEN** the `PATCH` payload holds the new segments and the property exactly as stored: no `ignorePunctuation` key in the first run, `null`, `false` and `true` in the next runs, and `true` in the fifth
- **AND** the checkbox keeps its state through the typing: ticked only for `true`

#### Scenario: web-content-items/R30-S5 Toggling back returns to the saved state
- **GIVEN** gap-fill items with no `ignorePunctuation`, with `null`, with `false` and with `true`, one per run, a gap of one holding the answers " go " and "GO" (a component test)
- **WHEN** the teacher toggles the checkbox twice (tick then untick, or for `true` untick then tick)
- **THEN** after the first toggle the note reads "Unsaved changes", after the second "Saved" with "Discard" disabled, and no request was sent
- **AND** "Save" after the two toggles sends the stored payload exactly, the edge spaces of " go " included
- **AND** in a further run the stored `false` item is ticked, its text edited and the box unticked: "Save" sends `"ignorePunctuation": false`
- **AND** in a further run the stored `true` item is unticked and saved: the `PATCH` payload has no `ignorePunctuation` key

#### Scenario: web-content-items/R30-S6 Discard, "Load saved version" and another item reset the checkbox
- **GIVEN** a part with a gap-fill item stored with `ignorePunctuation` `true` and one stored without it (a component test)
- **WHEN** in a first run the teacher unticks the first item's box and confirms "Discard changes"; in a second run ticks the second item's box, saves, gets 409 and confirms "Load saved version" for a saved version without the flag; and in a third run unticks the first item's box, chooses the second row, confirms "Discard changes" and then chooses the first row again
- **THEN** in the first run the box is ticked again, and in the second it is unticked, both with the note "Saved"
- **AND** in the third run the second item's box is unticked and then the first item's box is ticked

#### Scenario: web-content-items/R30-S7 A draft creates the item with the flag only when ticked
- **GIVEN** a new gap-fill draft with the text `I have a [kitty/cat].`, one run each: never ticked, ticked, and ticked then unticked (a component test)
- **WHEN** the draft is shown and then the teacher presses "Save"
- **THEN** the draft shows the checkbox unticked, with the note "Not saved yet", and ticking it sends no request
- **AND** in the ticked run the `POST` payload holds `"ignorePunctuation": true`, and after the 201 answer the box is ticked
- **AND** in the other two runs the `POST` payload has no `ignorePunctuation` key, the body being that of R9-S7

#### Scenario: web-content-items/R30-S8 The import region draft has the checkbox
- **GIVEN** an import region draft of the type gap fill (a component test)
- **WHEN** the teacher ticks "Ignore punctuation" and saves the draft, and in a second run saves it without ticking
- **THEN** the checkbox with its hint stands under the text area, unticked at the start
- **AND** the create request's payload holds `"ignorePunctuation": true` in the first run and has no `ignorePunctuation` key in the second
- **AND** while the create request is held the editor is `inert`, the checkbox with its other fields

#### Scenario: web-content-items/R30-S9 Toggling does not change the preview
- **GIVEN** a saved gap-fill item with two gaps, its preview shown with "puppy" typed into "Gap 1" (a component test)
- **WHEN** the teacher ticks the checkbox and then unticks it, and the preview delay passes
- **THEN** "puppy" stays in "Gap 1", the preview box shows the same text and inputs with no note or marker about punctuation, and no request is sent
- **AND** `project` of the flagged payload, which is the `View`'s `content`, holds no `ignorePunctuation`

#### Scenario: web-content-items/R30-S10 Toggling keeps the typed text and the shown messages
- **GIVEN** an item with unsaved changes and the typed text `I have a [kitty / cat].`, and in a second run the text of R10-S1 after a failed Save with its list shown (a component test)
- **WHEN** the teacher toggles the checkbox
- **THEN** the text area holds the typed text with its spacing
- **AND** in the second run the list, its messages and the text area's mark stay as they were (R10-S7)

#### Scenario: web-content-items/R30-S11 A 400 at the flag shows the footer banner only
- **GIVEN** a gap-fill item with the box ticked and the `PATCH` answered 400 `VALIDATION_FAILED` with `[{"field": "payload.ignorePunctuation", "code": "INVALID_TYPE"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the footer banner "Some of the entered values are not valid." is shown (R7-S13), and neither the text area nor the checkbox is marked or gets a message of its own
- **AND** the box stays ticked

#### Scenario: web-content-items/R30-S12 A toggle around a Save
- **GIVEN** the item of the first run of R30-S1 with the version 3, no title and the `PATCH` held, and in a second run the same item with its `PATCH` requests answered at once (a component test)
- **WHEN** in the first run the teacher ticks the box, presses "Save", unticks it while the request is held, the request is answered 200 with `ignorePunctuation` `true` and the version 4, and the teacher presses "Save" again; in the second run the teacher ticks the box, saves (200 with `true`, version 4), unticks it and saves again (200 without the property, version 5)
- **THEN** in the first run, after the answer the box is unticked, the note reads "Unsaved changes" and "Discard" is enabled, and the second `PATCH` sends the version 4 and a payload with no `ignorePunctuation` key
- **AND** in the second run the untick after the saved tick reads "Unsaved changes", the second `PATCH` payload has no `ignorePunctuation` key, and after its answer the note reads "Saved"

### Requirement: R31 The punctuation checkbox in Russian, on phones and by keyboard

The checkbox of R30 SHALL have its label and hint in `ru`, wrap them at 360 CSS px without a horizontal scroll, be one hit target of label and box, and be usable by keyboard with a visible focus that the sticky footer does not cover.

#### Scenario: web-content-items/R31-S1 The Russian label and hint
- **GIVEN** a Russian course, the UI language `ru` and a saved gap-fill item with the text «У меня есть [котёнок/кот].» (a component test)
- **WHEN** the editor is shown
- **THEN** the checkbox is named «Не учитывать знаки препинания» and described by «Запятые, кавычки, тире и другие знаки препинания в ответах не учитываются. Дефис и апостроф внутри слова и знаки в числах, например -5 или 0,5, учитываются.», the rendered text compared with plain spaces

#### Scenario: web-content-items/R31-S2 Label and hint fit at 360 CSS px
- **GIVEN** a saved gap-fill item at 360 CSS px, UI language `en`, and in a second run `ru` (a browser test)
- **WHEN** the teacher scrolls the editor to the checkbox
- **THEN** the label stands beside the box, wrapping only if it must, and the hint wraps under it, neither clipped, the page has no horizontal scroll, and neither is covered by the sticky footer or the tab bar

#### Scenario: web-content-items/R31-S3 Keyboard use of the checkbox
- **GIVEN** a saved gap-fill item at 1280 CSS px and at 360 CSS px, with focus in the text area (a browser test)
- **WHEN** the teacher presses Tab and then Space, and then Space again
- **THEN** focus is on the checkbox, whose accessible name is "Ignore punctuation" and whose accessible description is the hint, with a visible focus ring not covered by the sticky footer or the tab bar
- **AND** the first Space ticks it and the second unticks it, and neither sends a request

#### Scenario: web-content-items/R31-S4 The label and the box are one hit target
- **GIVEN** a saved gap-fill item at 1280 CSS px with a mouse, and at 360 CSS px on a touch screen (a browser test)
- **WHEN** the teacher presses the words of the label
- **THEN** the checkbox toggles
- **AND** the label with its box is at least 2rem high with a mouse and at least 2.75rem high on touch, within 0.5 CSS px

## MODIFIED Requirements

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
- **THEN** the order is the Title field, the text area, the checkbox "Ignore punctuation" (web-content-items/R30), "Save", "Discard" when enabled, the select "Number of attempts", the textarea "Hint for students (optional)", the button "Save hint and attempts" (R25), then the inputs "Gap 1" and "Gap 2" of the preview in the order of the text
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

