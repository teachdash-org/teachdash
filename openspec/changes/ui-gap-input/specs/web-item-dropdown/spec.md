# Spec Delta

## MODIFIED Requirements

### Requirement: R2 Errors: the check before Save and the backend 400 at the text area

The Editor's check (web-content-items R7-S15) SHALL stop Save, before any request, on a markup syntax error and on a gap with fewer than 2 or more than 5 options, no or two correct marks, a blank or a repeated option. One mapper turns the check's errors and a backend 400 at `payload.segments` paths into messages that name the gap by number and quote it, in one list under the text area; `payload.segments` `TOO_LONG` reads as too many gaps. The text area is marked and takes focus.

#### Scenario: web-item-dropdown/R2-S1 Wrong star and option count stop the Save, with a message for each gap
- **GIVEN** a dropdown item with unsaved changes whose text is `The cat [is/was] here and [a*] [b*/c*/d]` (gap 1 has no star, gap 2 has one option, gap 3 has two stars), UI language `en`, in a second run the first Save of a draft with that text, and in a third run the first text with the UI language `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent (no `PATCH`, no `POST`), the check returns the errors `payload.segments` `["NO_CORRECT", "TWO_CORRECT"]` and `payload.segments[3].options` `["TOO_SHORT"]`, and the text area is marked `aria-invalid="true"` and takes focus
- **AND** under the hint and the limits line a list of three messages in text order, each with the alert icon, reads "Gap 1 “[is/was]” has no correct option. Put a star after the correct one, for example was*.", "Gap 2 “[a*]” has fewer than 2 options. Add another option after a slash." and "Gap 3 “[b*/c*/d]” has more than one correct option. Keep the star on one option only." (Russian «В пропуске 1 «[is/was]» не отмечен правильный вариант. Поставьте * после правильного, например идёт*.», «В пропуске 2 «[a*]» меньше 2 вариантов. Добавьте ещё один вариант через косую черту.» and «В пропуске 3 «[b*/c*/d]» отмечено несколько правильных вариантов. Оставьте * только у одного.»)
- **AND** since one control is marked for two payload keys the footer banner "Some of the entered values are not valid." is added (R7-S14) and focus stays on the text area, the typed text stays, "Save" is enabled with its idle label, and the note keeps its text ("Unsaved changes", for a draft "Not saved yet")

#### Scenario: web-item-dropdown/R2-S2 More than five options, a blank option and a repeated option stop the Save
- **GIVEN** a dropdown item with unsaved changes, UI language `en` and in further runs `ru`, and one run for each of the texts `[a*/b/c/d/e/f]` (six options), `[a*//b]` (a blank option), `[ a* / a ]` (a repeated option, typed with spaces) and `[a*/b/c/d/e/f/f]` (seven options, the last repeated) and `[<b>a*/$$a$$/$$a$$]` (a repeated option, with characters a renderer would act on)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, the check returns `payload.segments[0].options` `["TOO_LONG"]` for the first text, `payload.segments[0].options[1]` `["REQUIRED"]` for the second and `payload.segments[0].options[1]` `["INVALID_FORMAT"]` for the third (at the later of the two equal options, the parser having trimmed both), and the messages are "Gap 1 “[a*/b/c/d/e/f]” has more than 5 options. Remove the extra ones.", "Gap 1 “[a*//b]” has an empty option. Write the option or remove the extra slash." and "Gap 1 “[a*/a]” lists an option twice. List each option once." (Russian «В пропуске 1 «[a*/b/c/d/e/f]» больше 5 вариантов. Уберите лишние.», «В пропуске 1 «[a*//b]» есть пустой вариант. Напишите вариант или уберите лишнюю косую черту.» and «В пропуске 1 «[a*/a]» вариант указан дважды. Укажите каждый вариант один раз.»)
- **AND** the quote is the gap's normalized markup, `toMarkup` of the snapshot's segment (the third text, typed `[ a* / a ]`, is quoted `[a*/a]`), except for a missing or a second star, which quote the gap as typed (R2-S1: `[is/was]` and `[b*/c*/d]` are shown as typed, since a star the teacher did not type must not appear in the quote)
- **AND** the fifth text gives `payload.segments[0].options[2]` `["INVALID_FORMAT"]` and the message "Gap 1 “[<b>a*/$$a$$/$$a$$]” lists an option twice. List each option once.", the quote shown as plain text (the row's text holds the characters, no `b` element and no formula)
- **AND** a gap whose option count is wrong reports no blank and no repeated option (the backend skips its structure rules when a limit fails; a missing or a second star is still reported, as the parser finds it): the fourth text gives the message for more than 5 options alone, and the repeat shows after the count is fixed

#### Scenario: web-item-dropdown/R2-S3 A markup syntax error stops the Save as in the gap-fill editor
- **GIVEN** a dropdown item with unsaved changes whose text is `The cat [is*/was here.`, in a second run the first Save of a draft with the text `A] b`, in a third run the text `[a*/b [c]`, and in a fourth and a fifth run the first two with the UI language `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, and the text area is marked `aria-invalid="true"` and takes focus, with no banner, and the check returns the key `payload.segments` with the code `UNCLOSED` in the first run, `STRAY` in the second and `NESTED` in the third
- **AND** the list holds in the first run "Gap 1 “[is*/was here.” is not closed. Add ] after it." (Russian «Пропуск 1 «[is*/was here.» не закрыт. Добавьте ] после него.»), in the second "A ] after “A” has no [ before it. Write \] to use it as text." (Russian «После «A» стоит ] без парной [. Напишите \], чтобы использовать её как текст.») and in the third "Gap 1 “[a*/b [c]” has a second [. Write \[ to use it as text." (Russian «В пропуске 1 «[a*/b [c]» есть вторая [. Напишите \[, чтобы использовать её как текст.»), the messages of the gap-fill editor (`items.gapFill.errors.unclosed`, `.nested` and `.stray`)
- **AND** the quoted snippet of a syntax error is the markup from the opening `[` to the end of its line (for a stray `]` the text before it on its line, and with nothing but spaces there the message of R2-S12, which quotes nothing), as in web-content-items R10-S2; several errors are listed in the order of their offsets

#### Scenario: web-item-dropdown/R2-S4 The first Save of an untouched draft shows the "add a gap" message, against the real backend
- **GIVEN** the real backend, the draft of R1-S7 open and untouched in a part with no item, the UI language `en`, at 1280 CSS px and in a run at 360 CSS px, and in a third run a Russian course and the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** one `POST` is sent with the body `{"type": "dropdown", "payload": {"segments": []}}`, the answer is 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.segments", "code": "REQUIRED"}]`, and the text area shows "Add at least one gap, for example [is/was*/are]." (Russian «Добавьте хотя бы один пропуск, например [идут/идёт*/иду].») with the danger border, the alert icon and no `role="alert"`
- **AND** focus is on the text area, no footer banner is shown, the note still reads "Not saved yet", "Save" is enabled with its idle label, and no row with an id has been added

#### Scenario: web-item-dropdown/R2-S5 A backend 400 is mapped to a gap number and a message
- **GIVEN** the text `I [a*/b] go [c*/d] to [e*/f] and [g*/h] with [i*/j].` of an item with unsaved changes (the gaps 1 to 5 are the segments 1, 3, 5, 7 and 9, the texts the even indexes up to 10), a component test with the `PATCH` answered by a stubbed 400 `VALIDATION_FAILED` with one error in turn (a state the client's own check never lets through, except where scenario R2-S6 says it comes from the real backend), UI language `en`, and each again in `ru`
- **WHEN** the teacher presses "Save" and the `PATCH` is answered with one error of those named below, one run for each
- **THEN** `payload.segments[1].options` `TOO_SHORT` shows "Gap 1 “[a*/b]” has fewer than 2 options. Add another option after a slash."; `payload.segments[3].options` `TOO_LONG` shows "Gap 2 “[c*/d]” has more than 5 options. Remove the extra ones."; `payload.segments[5].options[1]` `REQUIRED` shows "Gap 3 “[e*/f]” has an empty option. Write the option or remove the extra slash."; `payload.segments[7].options[1]` `INVALID_FORMAT` shows "Gap 4 “[g*/h]” lists an option twice. List each option once."; `payload.segments[9].options[0]` `TOO_LONG` shows "An option in gap 5 “[i*/j]” is longer than 100 characters. Shorten it."
- **AND** `payload.segments[1].correct` `REQUIRED` and `INVALID_FORMAT` show "Gap 1 “[a*/b]” has no correct option. Put a star after the correct one, for example was*."; `payload.segments` `REQUIRED` shows "Add at least one gap, for example [is/was*/are]."; `payload.segments` `TOO_LONG` shows "Use at most 25 gaps." (too many gaps); `payload.segments[0].text` `TOO_LONG` shows "The text before gap 1 is longer than 500 characters. Add a gap or shorten it."; `payload.segments[10].text` `TOO_LONG` (the last text) shows "The text after the last gap is longer than 500 characters. Add a gap or shorten it."
- **AND** when the snapshot holds no gap and the `PATCH` is answered 400 with `payload.segments[0].text` `TOO_LONG`, the message is "The text is longer than 500 characters. Add a gap or shorten it." and names no gap
- **AND** in `ru` the messages are those of the key list of design.md "Copy" (the eight keys `items.gapFill.errors.*` for the syntax, too-many-gaps and text-too-long messages, the others `items.dropdown.errors.*`), with the number and the unit of a limit separated by U+00A0 and the quotes «»
- **AND** in every run the gap number is the 1-based count of gaps up to the segment of the path in the payload the Editor snapshotted when the check ran at the Save press, the quote is the gap's normalized markup of that snapshot, except that the no-correct and two-correct messages, also under `.correct`, quote the typed slice (D7; in this text the two are the same), the text area is marked and focused, the typed text stays, and the limit numbers (25, 500, 100, 5, 2) come from one constants module used for message text and the limits line; how a long quote wraps is proved in R2-S6 (a jsdom run measures no layout)

#### Scenario: web-item-dropdown/R2-S6 A limit the client does not check comes back from the real backend
- **GIVEN** the real backend, the draft of R1-S7 open, UI language `en`, one run for each of three texts: `The cat [` followed by 101 letters "a" and `*/b] here.`; 501 letters "a" followed by ` [is*/was]`; and 26 gaps `[a*/b]` written one after the other, each run on `desktop-chromium` (1280 CSS px), `phone-chrome` and `phone-safari` (360 CSS px)
- **WHEN** the teacher presses "Save"
- **THEN** the check finds no error and one `POST` is sent, and the answer 400 `VALIDATION_FAILED` gives `payload.segments[1].options[0]` `TOO_LONG`, `payload.segments[0].text` `TOO_LONG` and `payload.segments` `TOO_LONG` in the runs
- **AND** the text area shows "An option in gap 1 “M” is longer than 100 characters. Shorten it." (M the gap's whole markup), "The text before gap 1 is longer than 500 characters. Add a gap or shorten it." and "Use at most 25 gaps.", is marked and focused, no row with an id is added, and the typed text stays (the client compares no text, option or gap count with its limit)
- **AND** in the first text's run at 360 CSS px (`phone-chrome` and `phone-safari`) the list wraps the quote of 101 letters with no space inside its row (`overflow-wrap: anywhere` on the field error look), the row stays inside the pane, and the page has no horizontal scroll

#### Scenario: web-item-dropdown/R2-S7 The check and a 400 read the same
- **GIVEN** the Editor of R1-S2 over the text `The cat [a*] here` with unsaved changes, UI language `en` (a component test)
- **WHEN** the teacher presses "Save" and the check returns `payload.segments[1].options` `["TOO_SHORT"]`, and in a second run the Editor is given the same `errors` object through its prop as a stubbed 400 would deliver it
- **THEN** both runs show the one message "Gap 1 “[a*]” has fewer than 2 options. Add another option after a slash.": the mapper reads only the `errors` prop and the snapshot, so the same keys and codes give the same list
- **AND** a code with no message of its own at a path (for example `INVALID_TYPE` at `payload.segments[1].options`) falls back to `fieldErrors.<code>` ("This value is not valid. Check it.") under the text area

#### Scenario: web-item-dropdown/R2-S8 Two payload keys add the footer banner, one does not, and the list lives until the next Save
- **GIVEN** the text `[a*/a]` of an item with unsaved changes, and in a second run `[a*/a] [b*]`
- **WHEN** the teacher presses "Save" (the check returns the errors), types in the text area, and presses "Save" again
- **THEN** in the first run the check returns one key, `payload.segments[0].options[1]`, the text area is marked with its one message and no banner is shown; in the second run it returns two keys (`payload.segments[0].options[1]` and `payload.segments[2].options`), the text area is marked with two messages and the banner "Some of the entered values are not valid." is added, and focus is on the text area, not on the banner
- **AND** while the teacher types the messages and the marks stay as they were (the list is built once when the errors arrive, from the snapshot of the Save press, and is not a live check), the text area is described by the hint, the limits line and the list, and the list has no `role="alert"` and is not a live region
- **AND** when the next Save starts the Editor receives `errors` `{}`, so the list and the mark are gone before the check runs and come back only if the check or the backend finds an error again, and a text area with no message shown has no `aria-invalid`

#### Scenario: web-item-dropdown/R2-S9 An error the Editor cannot place falls back to the banner
- **GIVEN** an item with unsaved changes and the text `The cat [is*/was] here`, and the `PATCH` answered (a stubbed response) 400 `VALIDATION_FAILED` with `[{"field": "payload.segments[1].type", "code": "INVALID_FORMAT"}]` in the first run, with `[{"field": "payload.segments[0].text", "code": "UNKNOWN_FIELD"}]` in the second, and with `[{"field": "payload.segments[9].options[0]", "code": "REQUIRED"}]` (a segment index the sent payload does not have) in the third (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in every run the Editor shows no message for the key, the text area is not marked, and the footer banner "Some of the entered values are not valid." is shown with focus on "Save", as web-content-items R7-S13 says

#### Scenario: web-item-dropdown/R2-S10 Twenty-five faulty gaps keep the footer reachable
- **GIVEN** a dropdown item with unsaved changes whose text is 25 gaps `[a*]` one after the other, at 1280 CSS px and at 360 CSS px, against the real backend (the check stops the Save, so no request is made)
- **WHEN** the teacher presses "Save"
- **THEN** the list shows 25 messages "Gap 1 “[a*]” has fewer than 2 options. ..." to "Gap 25 “[a*]” has fewer than 2 options. ...", the footer banner is added (25 keys), focus is on the text area, and no request is sent
- **AND** the page has no horizontal scroll at 360 CSS px, and "Save" and the banner stay reachable: the sticky footer keeps its place and the focused text area is not hidden under it or under the tab bar

#### Scenario: web-item-dropdown/R2-S11 An item stored with an edge space or a no-break space saves unchanged until its text is edited
- **GIVEN** two dropdown items stored through the real API (`POST` of the options `["go", " go"]` with `correct` 0 between the texts "Say " and " now.", and of the options `["\u00A0", "go"]` with `correct` 1 in the same place; item-dropdown stores options raw and accepts both), each opened in the editor at 1280 CSS px (`desktop-chromium`), and the same two payloads served by a stubbed `GET` in a component test, UI language `en`
- **WHEN** the teacher changes only the Title and presses "Save", and in a further run types a character in the text area, deletes it again and presses "Save"
- **THEN** in the first runs the check finds nothing, since it validates the payload Save would send and an untouched item's payload is its stored one: one `PATCH` is sent with the stored `payload` unchanged, `" go"` and U+00A0 included, the answer is 200 and the note reads "Saved"
- **AND** in the further runs the first change made the payload what the text parses to, with the options trimmed at the edges, so the check applies: the first item gives `payload.segments[1].options[1]` `["INVALID_FORMAT"]` and the message "Gap 1 “[go*/go]” lists an option twice. List each option once.", the second gives `payload.segments[1].options[0]` `["REQUIRED"]` and the message "Gap 1 “[/go*]” has an empty option. Write the option or remove the extra slash.", no request is sent, and the teacher fixes the text to save

#### Scenario: web-item-dropdown/R2-S12 A `]` at the start of a line gets the message with no quote
- **GIVEN** a dropdown item with unsaved changes and one run for each of the texts `] b` and `a` + line break + `] b`, UI language `en`, and each again in `ru` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** no request is sent, the text area is marked `aria-invalid="true"` and takes focus, and the list holds the one message "A ] at the start of a line has no [ before it. Write \] to use it as text." (Russian «В начале строки стоит ] без парной [. Напишите \], чтобы использовать её как текст.»), the key of web-content-items R10-S11

### Requirement: R3 The interactive view: one select for each gap

The `View` of `dropdown` SHALL show the projected text with a native `<select>` for each gap, named "Gap n": the first option is the selectable empty "Choose", the others are in the stored order. Without `onAnswer` it keeps its own state, with no request and no result. `project` drops `correct`, and no `correct` reaches the DOM. A select is at least `--answer-width` wide and, with its side margins, at most the line wide, so a long option never scrolls the page.

#### Scenario: web-item-dropdown/R3-S1 The view shows the text with a select for each gap
- **GIVEN** a dropdown content (a component test of the `View`) with the segments text "The cat ", gap "is", "was", "are", text " here and the ", gap "dog", "cat", text " there.", UI language `en`, in a second run the UI language `ru` with a Russian content and the content language `ru`, and in a third run (`en`) the text segment "Use <b>x</b>, **a**, $$a$$ and [l](u): " followed by a gap with the options `<i>a</i>`, `**b**`, `$$c$$` and `[d](u)`
- **WHEN** the `View` is shown with no `answer`, `onAnswer`, `disabled` or `errors` prop
- **THEN** the text is plain, in the reading size, with its spaces and line breaks kept (`white-space: pre-wrap`, wrapping anywhere), and two native selects, "Gap 1" and "Gap 2" (Russian «Пропуск 1»), stand inline in it, each with the content language as `lang`
- **AND** each select holds an empty first option "Choose" («Выберите», with the UI language as its `lang`) which is selected at the start, and then its options in the stored order ("is", "was", "are"; "dog", "cat"), not shuffled and not sorted, in every render; the value of an option is its 0-based index
- **AND** in the third run the text and the four options are shown literally as stored: the text node holds the characters `<b>x</b>`, `**a**`, `$$a$$` and `[l](u)`, the select holds four options with those texts, and the markup has no `b`, `i`, `strong`, `a` or formula element made from them
- **AND** the selects carry no key handler of the page, and the empty option is a real option (not `disabled`, not `hidden`)

#### Scenario: web-item-dropdown/R3-S2 A pick stays local and the empty option takes it back
- **GIVEN** the `View` of R3-S1 in the preview box of a selected dropdown item
- **WHEN** the teacher picks "was" in "Gap 1", then "cat" in "Gap 2", then "Choose" in "Gap 1"
- **THEN** each select shows what was picked, and after the last pick "Gap 1" shows "Choose" and "Gap 2" "cat"
- **AND** no request is sent, no result or mark is shown, there is no check button, the note and the draft do not change, and Enter in a select does nothing of the page's (no dialog, no request, no submit; the browser may still open its own list)

#### Scenario: web-item-dropdown/R3-S3 `project` drops the correct mark and the DOM has no trace of it
- **GIVEN** the `dropdown` entry (a unit test) and the payload `{"segments": [{"type": "text", "text": "The cat "}, {"type": "gap", "options": ["is", "was", "are"], "correct": 1}, {"type": "text", "text": " here."}]}`, and the payloads `null`, `{"segments": "x"}`, and segments holding a `null` and a segment of an unknown type
- **WHEN** `project` is called with each, and the `View` is rendered over the first result
- **THEN** the first result is `{"segments": [{"type": "text", "text": "The cat "}, {"type": "gap", "options": ["is", "was", "are"]}, {"type": "text", "text": " here."}]}`, its JSON holds no key `correct` (the mirror of item-dropdown/R1-S8 and R1-S9), and the other payloads do not throw
- **AND** the markup of the `View` holds no `correct`, no star, no `selected` or `data-*` attribute that tells which option is right: the options differ only in their text and index value, and the empty option is the one selected at the start

#### Scenario: web-item-dropdown/R3-S4 A long option does not widen the page, in English and Russian, at 360 px
- **GIVEN** a dropdown item in the preview whose gap holds the options "no" and one of 100 letters "a" picked, in a second run a Russian option of 100 letters «я» picked, at 360 CSS px and at 1100 CSS px, and in a third run 25 gaps and a text segment of 500 letters with no space at 360 CSS px (a browser test)
- **WHEN** the preview is shown, the long option is picked, and the teacher focuses the last select
- **THEN** the select is at least `--answer-width` wide, with its side margins (`--space-inline` on each side, none at the start of a line, R3-S8) at most as wide as its line (the box's width at 360 CSS px), at least `--control-height` high, and shows the long option on one line cut with an ellipsis (`text-overflow: ellipsis`), and the page has no horizontal scroll
- **AND** the select keeps its width when another option is picked (its width is that of its widest option), the long word of the third run wraps (`overflow-wrap: anywhere`), the selects wrap with the text, and the focused select is not hidden by the sticky footer or the tab bar (WCAG 2.4.11)
- **AND** "Choose" and the other short options are shown whole in a select with short options (a select with only short options is as wide as its widest option, and no wider than the line)

#### Scenario: web-item-dropdown/R3-S5 The select has the look of the other fields
- **GIVEN** the preview of R3-S1 at 1280 CSS px (a browser test with computed styles)
- **WHEN** a select is measured, and then hovered with a pointer and focused with the keyboard
- **THEN** it has `--control-height` as its minimum height, a `--border-width` border in `--color-control-border`, the corner radius `--radius`, an explicit `--color-surface` background and `--color-text` text colour in the `--text-reading` size, the native arrow hidden (`appearance: none`) and the app's own chevron icon inset from the right edge by `--border-width` plus `--space-group`, and a margin of `--space-inline` beside the words (none on the start side of a select at a line start, R3-S8)
- **AND** under a pointer the border is `--color-text-muted` (only under `@media (hover: hover)`), and the keyboard focus shows the global focus ring

#### Scenario: web-item-dropdown/R3-S6 Keyboard order and the accessible name
- **GIVEN** the item of R3-S1 in the editor at 80rem and wider, and in a second run at 360 CSS px
- **WHEN** the teacher tabs from the Title field
- **THEN** the order is the Title field, the text area, "Save", "Discard" when enabled, then "Gap 1" and "Gap 2" of the preview in the order of the text
- **AND** arrows, Home, End and typing a letter change the native select as the browser does it, with no key handler of the page, and Escape and Enter in a select do nothing of the page's: no dialog, no request, no submit of the editor form, since the preview is outside it (the browser may open or close its own list on Enter, Space or Escape)

#### Scenario: web-item-dropdown/R3-S7 A select's text stands on the baseline, and consecutive lines keep the selects apart
- **GIVEN** the preview of the text "The cat " + gap + " here." with "Choose" shown and then an option picked, in a second run a Russian course, and in a third run 25 gaps between short words, at 1280 CSS px and at 360 CSS px (a browser test)
- **WHEN** the baseline of the words on the select's line is read with a zero-size inline box, the baseline of the select's text is computed from the select's box and the ascent and descent of its font, and the selects of consecutive lines are measured
- **THEN** the two baselines differ by at most 1 CSS px
- **AND** the tops of selects on two consecutive lines are `--control-height` plus twice `--space-adjacent` apart within 1 CSS px, so their boxes are at least twice `--space-adjacent` apart, less 1 CSS px

#### Scenario: web-item-dropdown/R3-S8 A select at a line start has no start margin
- **GIVEN** the preview of a text with select A at the start of the text, then " then ", select B, ". Next" + line break, select C, select D directly after C, " and ", and select E with an option of 100 letters, and in a second run a text that starts with E, at 360 CSS px and at 1100 CSS px (a browser test)
- **WHEN** the selects with their side margins are measured, and the long option is picked in E
- **THEN** the left edges of A and C equal the left edge of the paragraph within 0.5 CSS px, B and D have `--space-inline` on both sides, and A and C have no start margin and `--space-inline` at the end
- **AND** E, which wraps onto a new visual line by itself, keeps its start margin, and is as wide as the paragraph less `--space-inline` on each side at most
- **AND** in the second run E, at a line start, is at most as wide as the paragraph less its one end margin of `--space-inline`
- **AND** the page has no horizontal scroll
