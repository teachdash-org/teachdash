# web-item-dropdown Specification

## Purpose
The List choice (dropdown) item in the web client: the teacher's editor, where gaps with 2 to 5
options and one starred correct option are typed in a text area, the check before Save and the
backend 400 shown at the text area, the interactive view with one select for each gap in the
item preview, the lesson preview and the student page, the result marked in place at each gap on
the student page and as rows on the teacher's page, and the item's row in the lesson outline, in
English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 The List choice type and its editor

The client SHALL register the item type `dropdown` (full name "List choice", short name "List"). Its `Editor` is one text area of gap markup in the dropdown form `[is/was*/are]`, with a hint and a limits line that shows the typed gaps as "n of 25". The Editor emits the parsed segments on each change, never on mount. A new item opens as a local draft: `initialPayload` returns `null`, `draftPayload` returns `{segments: []}`.

#### Scenario: web-item-dropdown/R1-S1 The dropdown entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the entry of the code `dropdown` is read and its functions are called
- **THEN** it is the third entry of the registry, after Theory and gap fill, its names are the keys `items.types.dropdown.short`, `.full` and `.description` of the catalogue ("List", "List choice", "The student picks the word for each gap from a list."; «Выбор», «Выбор из списка», «Ученик выбирает слово для каждого пропуска из списка.»), and its icon is `tPick`
- **AND** `initialPayload("en")` and `initialPayload("ru")` return `null`, and `draftPayload("en")` and `draftPayload("ru")` return `{"segments": []}`
- **AND** the entry has an `AnswerResult` and a `check`, and no `answerBody` (the default body `{answer: value}` carries the option indexes): the student's answer and result are R5 and R6 of this capability

#### Scenario: web-item-dropdown/R1-S2 The editor is a labelled text area of markup with a hint and a limits line
- **GIVEN** a selected dropdown item whose payload is the segments text "The cat ", gap with the options "is", "was", "are" and `correct` 1, text " here.", at 80rem and wider, in a second run at 360 CSS px, and in a third run a Russian course with the UI language `ru` and the payload text «Кошка », gap «спят», «спит», «спать» with `correct` 1, text « дома.»
- **WHEN** the editor is shown
- **THEN** below the Title field there is a native `textarea` labelled "Text with gaps" («Текст с пропусками»), 12 visible rows, vertically resizable, in the body font and size, with no `maxlength`, holding `The cat [is/was*/are] here.` (in the third run «Кошка [спят/спит*/спать] дома.») and carrying the content language as `lang`
- **AND** directly under it the muted `--text-small` hint reads "Write each gap in square brackets, separate its options with a slash and put a star after the correct one, for example: The cat [is/was*/are] here. To use [ ] / * or \ as plain text, put a backslash before it." (Russian «Пропуск пишите в квадратных скобках, варианты разделяйте косой чертой, а после правильного поставьте *, например: Кошка [спят/спит*/спать] дома. Чтобы использовать [ ] / * или \ как обычный текст, поставьте перед ним обратную косую черту.»)
- **AND** under the hint a muted `--text-small` limits line reads "Gaps: 1 of 25. Each gap has 2 to 5 options of up to 100 characters. Text between gaps: up to 500 characters." (Russian «Пропусков: 1 из 25. В каждом пропуске от 2 до 5 вариантов, каждый не длиннее 100 символов. Текст между пропусками: не больше 500 символов.», the space before each unit U+00A0), the count in tabular figures, and "51 segments" is not shown
- **AND** the text area is described by the hint and the limits line (`aria-describedby`, always, not only on an error), the limits line is not a live region and has no `role`, both wrap without clipping or a horizontal scroll at 360 CSS px, and the page adds no key handler to the text area (Tab moves on); the layout, the footer and the preview area are those of the Theory editor

#### Scenario: web-item-dropdown/R1-S3 The gap counter follows the typed text
- **GIVEN** the editor of R1-S2 over an item with unsaved changes, UI language `en`, and in a second run `ru` (a component test)
- **WHEN** the text is cleared, then `a [b*/c] [d*/e]` is typed, then ` [x` is added, then the text becomes 25 gaps `[a*/b]`, and then 26
- **THEN** the counter reads "Gaps: 0 of 25", then "Gaps: 2 of 25", then "Gaps: 2 of 25" (an unclosed `[` is not a gap), then "Gaps: 25 of 25", then "Gaps: 26 of 25" (Russian «Пропусков: 26 из 25»), the number being the gaps of the parsed text
- **AND** at "26 of 25" the line has the same look as at 25: no colour, icon or role changes, nothing is announced, and the client neither blocks typing nor stops Save for it (the backend's 400 says the rule, R2-S6)

#### Scenario: web-item-dropdown/R1-S4 Typing emits the parsed segments, mounting emits nothing, a gap with no star keeps its text
- **GIVEN** the editor of R1-S2 shown over a saved item with no unsaved changes (a component test)
- **WHEN** it mounts, then the teacher types " Go" at the end of the text and deletes it again, then replaces the text with `The cat [is/was/are] here.` (no star), then with `The cat [ is * / was / are ] here.`
- **THEN** the mount calls no `onChange` and the note reads "Saved" with "Discard" disabled; each typed character calls `onChange` once with `{"segments": ...}` equal to `parseGapMarkup(text, "dropdown")` of the whole text, so after " Go" the note reads "Unsaved changes" and after the deletion the payload equals the saved one, the note reads "Saved" and "Discard" is disabled again
- **AND** the text with no star emits a gap with the options "is", "was", "are" and `correct` 0, and the text area keeps `The cat [is/was/are] here.` as typed (the text is not rewritten to `[is*/was/are]`, since the payload equals what the text parses to); the third text emits the same payload as the one with the star after "is", and keeps its spaces

#### Scenario: web-item-dropdown/R1-S5 The text area is rewritten from the payload only when it no longer matches
- **GIVEN** the editor of R1-S2 over a saved item whose payload is the text "The cat ", gap "is", "was", "are" with `correct` 1, text " here.", in which the teacher has typed the text `The cat [ is / was* / are ] here.` (the same payload) with the caret in the middle, and a component test over a stubbed save
- **WHEN** the teacher types a character, then a Save succeeds with the answer's payload equal to what was sent, then in a second run presses "Discard" and confirms "Discard changes", and in a third run the draft is reset by "Load saved version" (R8-S17)
- **THEN** while typing and after the Save the text and the caret stay as typed, spaces included
- **AND** after "Discard changes" or "Load saved version" the text area shows `toMarkup` of the saved payload, `The cat [is/was*/are] here.`

#### Scenario: web-item-dropdown/R1-S6 `toMarkup` writes the star after the correct option and parsing it back gives the same payload
- **GIVEN** the dropdown form of `parseGapMarkup` and `toMarkup` (a Vitest table, one case per row; the parser module is not changed by this change)
- **WHEN** payloads of gaps with two and with five options, with `correct` 0, 2 and 4, options holding `/`, `*`, `[`, `]` and `\` (written escaped), Cyrillic options with ё and е, an emoji option and a text segment holding a newline are written with `toMarkup(segments, "dropdown")` and read with `parseGapMarkup(markup, "dropdown")`
- **THEN** each markup has one unescaped star, at the end of the correct option (`[is/was*/are]` for `correct` 1), and the parsed segments equal the written ones with no error
- **AND** a payload whose `correct` is outside the options is written with no star, and `toMarkup` of a payload that is not `{segments: array}` returns the empty string and does not throw

#### Scenario: web-item-dropdown/R1-S7 A pick of "List choice" opens the draft and the first Save creates the item, against the real backend
- **GIVEN** the real backend, a teacher with a course whose target language is `en`, a lesson with a part holding no item, and the picker open, at 1280 CSS px (`desktop-chromium`) and in a second and a third run at 360 CSS px (`phone-chrome` and `phone-safari`)
- **WHEN** the teacher activates the entry "List choice", types `The cat [is/was*/are] here.` into the text area, and presses "Save" once
- **THEN** after the pick no request of any kind has been sent, the editor shows the empty text area with the counter "Gaps: 0 of 25", and the muted preview line "Appears here after you save the item." stands in place of the box (R15-S1, R15-S2)
- **AND** at 1280 CSS px the part holds one row "List, Not saved yet" with `?item=new`; at 360 CSS px no draft row is shown, since the outline is not shown (R15-S3), and `?item=new` is in the address
- **AND** after "Save" exactly one `POST` is sent with the body `{"type": "dropdown", "payload": {"segments": [{"type": "text", "text": "The cat "}, {"type": "gap", "options": ["is", "was", "are"], "correct": 1}, {"type": "text", "text": " here."}]}}` and no `title` key (R16-S1)
- **AND** the answer 201 gives the new id in the address, the note "Saved", the preview box with the text and one select "Gap 1", and focus on the editor heading (R16-S2); at 1280 CSS px the part holds exactly one row "List, The cat ___ here." with the new id, and at 360 CSS px the editor view stays (R16-S3), and after the title bar's back button the outline shows that one row

#### Scenario: web-item-dropdown/R1-S8 Discarding an edited dropdown draft sends nothing, against the real backend
- **GIVEN** the draft of R1-S7 open and edited with the text `The cat [is*/was`, at 1280 CSS px and in two runs at 360 CSS px
- **WHEN** the teacher presses "Discard", and then "Discard changes"
- **THEN** "Discard changes?" is asked first (R17-S1), and after "Discard changes" focus is on the part's "Add item" and the part holds no item: at 1280 CSS px the draft row is gone, at 360 CSS px the outline is shown (R17-S7) with no draft row
- **AND** no `POST` and no other request of the item was sent during the run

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

The `View` of `dropdown` SHALL show the projected text with a native `<select>` "Gap n" per gap: the empty "Choose" first, then the options in stored order. Without `onAnswer` it keeps its own state, with no request or result. `project` drops `correct`; none reaches the DOM. A select SHALL stand on the text's baseline and take block margins, with no start margin at a line start. It is at least `--answer-width` wide and, with side margins, at most the line.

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

### Requirement: R4 The preview, the lesson preview, the student page and the outline row

The "How students see it" box and the lesson preview page SHALL show the `View` over its own state: nothing is sent, a pick is lost on Discard, on "Load saved version" and on another item. On the student page the `View` sits in the answer frame, with "Send" (R5, R6). `outlineText` SHALL return the first non-blank line of the text with each gap written as `___`, which the row shows wrapped and never clamped.

#### Scenario: web-item-dropdown/R4-S1 The preview follows the typed text and keeps the picks by gap index
- **GIVEN** a selected dropdown item with the text `The cat [is*/was/are] here and the [dog*/cat].`, in the editor at 80rem and wider (a component test, the preview delay passed), with "was" picked in the first preview select
- **WHEN** the teacher adds a gap at the end of the markup, and in a second run adds a gap before the first one, and in a third run changes the first gap to `[is*/was]` after picking "are"
- **THEN** after the preview delay the preview shows three selects "Gap 1", "Gap 2" and "Gap 3"; in the first run "was" stays in "Gap 1"
- **AND** in the second run the pick stays with its select's index, so it shows in the new "Gap 1" if that gap has an option at that index and as "Choose" if it has not; in the third run "Gap 1" shows "Choose", not the option now at another place (a pick whose index no option has counts as no pick)
- **AND** in further runs the picks are cleared by a confirmed "Discard changes", by "Load saved version" (R8-S17) and by opening another item, including another dropdown item, whose selects show "Choose": the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-dropdown/R4-S2 The preview of an empty or gap-less text
- **GIVEN** a selected dropdown item whose payload is `{"segments": []}` (the text cleared by the teacher), and in a second run the text "Only text" with no gap
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box, and the second run shows the text with no select
- **AND** the preview of a draft shows the muted line of R15-S2 and no box, whatever is typed

#### Scenario: web-item-dropdown/R4-S3 `outlineText` writes each gap as ___ and gives the first non-blank line
- **GIVEN** the `dropdown` entry (a unit test), and the payloads: text "\n\nThe cat ", gap "is", "was" with `correct` 0, text " here.\nSecond line"; gap "a", "b" and gap "c", "d"; text "Hello"; `{"segments": []}`; `null`; `{"segments": "x"}`; `{"segments": [null, {"type": "text", "text": "Hi"}]}`; and a Russian payload text «Кошка », gap «спит», «спят», text « дома.»
- **WHEN** `outlineText` is called with each
- **THEN** the results are "The cat ___ here.", "______", "Hello", "", "", "", "Hi" (a null segment is skipped), and «Кошка ___ дома.»
- **AND** the result is never clamped or ended with an ellipsis, and the function never throws, since the rows call it for every item, a corrupt one too

#### Scenario: web-item-dropdown/R4-S4 The row shows the icon, the short name and the text, wrapped
- **GIVEN** a part with a theory item "Hello, my name is Anna." and a dropdown item "The cat ___ here and the ___ there, and then they all went home together, even on holidays.", at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` with the dropdown item «Кошка ___ дома, а собака ___ во дворе каждый день недели, даже в праздники.»
- **WHEN** the teacher opens the lesson page, and chooses the dropdown row
- **THEN** the row has the muted icon `tPick` and the short name "List" (Russian «Выбор») in the type column, which fits `--type-label-width` (3rem; 5.5rem in Russian) without breaking the word, and the text wrapped on as many lines as it needs, never clamped
- **AND** the accessible name of the row is "List, The cat ___ here and the ___ there, and then they all went home together, even on holidays." and the selected row is marked as the other rows are, the editor heading of the item is "List choice" («Выбор из списка»), and the page has no horizontal scroll at 360 CSS px

#### Scenario: web-item-dropdown/R4-S5 The lesson preview page shows the selects and sends nothing
- **GIVEN** a lesson with a dropdown item of two gaps, a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher picks an option in each select
- **THEN** the item shows its text with the selects "Gap 1" and "Gap 2" in the reading column, each holding "Choose" at the start and then the picked option, and no heading when the item has no title
- **AND** no request is sent for the picks, nothing is announced, there is no form and no button of the item, and the DOM holds no `correct` of any gap

#### Scenario: web-item-dropdown/R4-S6 A student sees the answer form with the selects and Send
- **GIVEN** the application's registry and a student's lesson page holding a dropdown item (its `content` the student's shape `{"segments": [... {"type": "gap", "options": [...]}]}`, with no `correct`), a theory item and an item of an unregistered type, in a component test over a stubbed lesson, in `en` and in `ru`
- **WHEN** the page is shown and the student picks an option in a select
- **THEN** the dropdown item is one form holding its text, the selects "Gap n" and one "Send" button (web-student-content R4-S1), since its entry has an `AnswerResult`, the pick stays in the select, and no request is sent for the pick alone
- **AND** the preview boxes and the lesson preview page keep their local `View` with no Send (R4-S5); the unregistered item keeps its muted line and the theory item is shown as usual

### Requirement: R5 The student sends a dropdown answer

On the student page the `View` of `dropdown` SHALL be controlled by the answer frame (`answer`, `onAnswer`, `disabled`, `errors`) over `(number | null)[]`: per gap the 0-based option index in the stored order, `null` for "Choose". "Send" sends `{answer: value}` once every gap is chosen; else each empty gap is marked and the first takes focus, with no request. A 400 at `answer[i]` shows at gap `i`.

#### Scenario: web-item-dropdown/R5-S1 The controlled View shows the answer by option index
- **GIVEN** the `View` of a dropdown content with two gaps, "is", "was", "are" and "dog", "cat" (a component test), with `answer` `[2, 0]`, `onAnswer`, `disabled` false and `errors` `{}`, UI language `en`, in a second run `ru`
- **WHEN** it is shown, the student picks "was" in "Gap 1" and then "Choose" in "Gap 2", then `disabled` becomes true
- **THEN** "Gap 1" shows "are" and "Gap 2" shows "dog" from `answer`, and they keep no value of their own: with `answer` static, the first pick calls `onAnswer` with `[1, 0]` and the second with `[2, null]` (each report is the fitted `answer` with that one gap replaced, an index or `null`, never an option text; the report on mount is not counted) and the selects keep showing `[2, 0]` until the parent changes `answer`; with `disabled` both selects are natively disabled
- **AND** `answer` missing, `[]` or `[2]` shows "Choose" in the gaps it does not cover, `[2, 0, 1]` ignores the extra, and an index with no option (`[7, -1]`, `[1.5, null]`) shows "Choose"; the `View` reports the fitted array of one value per gap, `null` where nothing is chosen, through `onAnswer` when it mounts and when the gap count changes
- **AND** without `onAnswer` it keeps its own state as R3-S2 says, whatever the other props, and the markup holds no `correct`

#### Scenario: web-item-dropdown/R5-S2 Send sends the option index of each gap, in the stored order
- **GIVEN** a lesson with a dropdown item of two gaps, "is", "was", "are" and "dog", "cat", and the student has picked "are" in "Gap 1" and "dog" in "Gap 2" (a component test over stubbed requests, and Playwright against the real backend)
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": [2, 0]}` (the entry has no `answerBody`, the default is used, and the indexes are the stored order, never an option text)
- **AND** the page sends nothing else for another item, the 200 is followed by one `GET .../answers`, and with the real backend the answer is stored and read back as `[2, 0]`
- **AND** Enter in a select does not send the form, only the "Send" button does

#### Scenario: web-item-dropdown/R5-S3 Empty gaps stop the send and every empty gap is marked
- **GIVEN** a dropdown item of three gaps with "Gap 2" chosen and "Gap 1" and "Gap 3" left on "Choose", a log of every request, UI language `en`, in a second run `ru`, and in a third run all three gaps empty
- **WHEN** the student presses "Send" from the keyboard (Tab to it, then Space; with a mouse click the danger border and the messages carry the state, and no focus ring is drawn)
- **THEN** no request is sent, "Gap 1" and "Gap 3" have the strong danger border (`--border-width-strong`, `--color-danger-text`, the padding reduced by one border width, the chevron not moving) that a hover does not change, `aria-invalid="true"` and `aria-describedby` naming their message, and "Gap 2" is not marked
- **AND** under the text, in one block, stand the messages "Gap 1: choose an option." and "Gap 3: choose an option." (Russian «Пропуск 1: выберите вариант.» and «Пропуск 3: выберите вариант.»), each with the alert icon and no `role="alert"`, and focus is on "Gap 1", the first empty gap in document order, with its focus ring
- **AND** "Send" stays enabled with its label, no banner is shown, the live region is not written, the chosen answers stay, and the third run marks all three gaps

#### Scenario: web-item-dropdown/R5-S4 A choice clears the mark of its gap only, and the next send checks everything again
- **GIVEN** the item of R5-S3 after a failed send, with "Gap 1" and "Gap 3" marked
- **WHEN** the student picks "was" in "Gap 1", and then presses "Send" with "Gap 3" still empty
- **THEN** after the pick "Gap 1" has no strong border, no `aria-invalid` and no `aria-describedby`, its message is gone and "Gap 3" stays marked with its message; no request is sent by the pick
- **AND** the second send finds "Gap 3" empty, sends nothing, marks it again and moves focus to it; a pick in "Gap 3" and a third send then sends the body of R5-S2
- **AND** the same holds for a message that came from a 400 (R5-S6): it goes as soon as the choice of its gap changes
- **AND** a gap picked so its message is hidden, then emptied again ("Choose"), then "Send": `check` returns the same errors again, the frame gives the `View` a new `errors` value, the `View` resets its changed-set on that new value (not on different content), so "Gap 1" is marked again with its message and focus goes to it; a 400 repeating the same codes does the same
- **AND** the reset happens in the render that receives the new `errors` (derived from the identity, not in an effect), so in an item of one gap, marked, picked (mark hidden), emptied again and sent, the first commit after the check already draws the marked select: focus goes to it, and no banner "The answer could not be sent. Try again." is shown and no request is sent; with two gaps focus goes to the first marked one, not to the other

#### Scenario: web-item-dropdown/R5-S5 While busy or held the selects are disabled and focus comes back
- **GIVEN** a dropdown item with every gap chosen, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held, and in a third run the stored answers failing to load (web-student-content R4-S14)
- **WHEN** the student presses "Send", and in the first runs a second submit of the form is dispatched in code while the first is in flight
- **THEN** every select is natively disabled with `--opacity-disabled` and `cursor: not-allowed`, its chevron dimmed with it and its border unchanged by a hover, "Send" reads "Sending…" (Russian «Отправка…») with its width kept (web-student-content R4-S5), and one `PUT` only is sent
- **AND** after the re-read the selects are enabled again and focus is on "Send" when it had it at the send, and on the select that had it at the send when the submit came from a select (the frame restores it once the select is enabled); the third run shows every select and "Send" natively disabled and a press sends nothing
- **AND** a select picked while the item shows its result is enabled and editable (R6-S3)

#### Scenario: web-item-dropdown/R5-S6 A 400 at a gap is shown at that gap, a 400 at the answer is the changed item
- **GIVEN** a dropdown item of three gaps and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[2]", "code": "INVALID_TYPE"}]` (a component test; with the real backend, a teacher having removed an option the student picked after the page loaded), in a second run `[{"field": "answer[1]", "code": "TOO_LONG"}]`, and in a third run `[{"field": "answer", "code": "TOO_SHORT"}]` after the teacher added a gap
- **WHEN** the student sends
- **THEN** in the first run "Gap 1" and "Gap 3" are marked as R5-S3 says, with the messages "Gap 1: this option is not valid. Reload the lesson and choose again." and "Gap 3: this option is not valid. Reload the lesson and choose again." (Russian «Пропуск 1: этот вариант недопустим. Загрузите урок заново и выберите снова.» and «Пропуск 3: …»), focus is on "Gap 1", and the picks stay
- **AND** in the second run any other code reads "Gap 2: " followed by the text of `fieldErrors.<code>`, and a code with no `fieldErrors` key (a fourth run, `answer[1]` with `NO_SUCH_CODE`) reads "Gap 2: " followed by the tailored not-valid text of the first run, never the raw key
- **AND** the third run shows the danger banner "This item changed. Reload the lesson and answer again." with "Reload" and no select marked (web-student-content R4-S11 and R4-S16), focus stays on "Send", and "Reload" shows the lesson with the new content and the stored answers
- **AND** the marks and messages are cleared when the next send starts, and an `answer[i]` at or past the current gap count marks nothing (web-student-content R4-S17)

#### Scenario: web-item-dropdown/R5-S7 A missing item, a locked answer, a too large body and any other failure are the frame's banners
- **GIVEN** a dropdown item with every gap chosen and a `PUT` answering 404 (the re-read of the lesson answering 404 in the first run and 200 in the second), in a third run 409 `HOMEWORK_LOCKED`, in a fourth 413 `FILE_TOO_LARGE`, in a fifth 500 and in a sixth a network failure
- **WHEN** the student sends
- **THEN** each outcome is the one web-student-content R4-S12 and R4-S13 give (the not-available state; in the third run the locked state of web-student-content R8, the line "This item is in homework you sent" with focus as R4-S13 says; then the banners "The answer could not be sent. Try again." and "The answer is too large to send. Shorten it and send again."), with focus as they say
- **AND** the chosen options stay in the selects, no select is marked, and the banner clears when the next send starts

#### Scenario: web-item-dropdown/R5-S8 The messages and Send fit a phone in English and Russian
- **GIVEN** a dropdown item of 25 gaps with a long option (100 letters) among the options and a text segment holding a 500-letter word, all gaps left empty, at 360 CSS px and in a second run at 320 CSS px, UI language `en` and in further runs `ru` (a browser test against the real backend)
- **WHEN** the student presses "Send"
- **THEN** the 25 messages wrap inside the block under the text (`overflow-wrap: anywhere`) and none is clipped, the selects wrap with the text, no select is wider than the line, and the page has no horizontal scroll
- **AND** focus is on the first select, not hidden by the tab bar (WCAG 2.4.11), "Send" is full width and not hidden when focused, and the chevron of a marked select stays at its inset

### Requirement: R6 The result and the stored answer of a dropdown item

After a send and after a reload a dropdown item SHALL show its stored answer in the selects and its result under "Check": the item result once and no rows. Each gap is marked in place (web-student-content R5), a wrong one followed by "Right answer: <text>". Nothing is marked when `answer`, `marks` or `acceptedAnswers` do not line up with the gap count, or for a changed item. The teacher's results page keeps a row per gap: mark, "Gap n", option sent and right answer.

#### Scenario: web-item-dropdown/R6-S1 A correct result has a row for every gap
- **GIVEN** a dropdown item of two gaps, "is", "was", "are" and "dog", "cat", answered `[1, 0]` with `marks` `["correct", "correct"]` and `acceptedAnswers` `[["was"], ["dog"]]`, `itemChanged` false, content language `en`, UI language `en`, in a second run `ru` (a component test of the `AnswerResult`, and the page over stubbed requests)
- **WHEN** the result is shown
- **THEN** on the lesson page the item result is "Correct" (Russian «Верно») and there is no list "Result per gap": each select is marked correct as web-student-content R5-S2 says (success border and fill, the `right` icon after it), its description the hidden word "Correct", its name "Gap n" as before, and no "Right answer" text; the item result word is the only visible word of the result and no mark is a tab stop
- **AND** the `AnswerResult` of the teacher's results page is an ordered list named "Result per gap" (Russian «Результат по пропускам») with two rows: the `right` icon at `--icon-size-small` (`aria-hidden`), the hidden word "Correct", the label "Gap 1" or "Gap 2" in weight 600 and the option sent, "was" and "dog", looked up by its index in the current content and shown in a span with the content `lang`, with no "Right answer" line and no tab stop

#### Scenario: web-item-dropdown/R6-S2 A wrong result marks each gap and gives the right answer under a wrong gap
- **GIVEN** a dropdown item of three gaps with the options "is", "was", "are"; "dog", "cat"; "was", "were", answered `[0, null, 1]` with the result `wrong`, `marks` `["correct", "wrong", "wrong"]` and `acceptedAnswers` `[["is"], ["dog"], ["was"]]`
- **WHEN** the result is shown, in `en` and in `ru`
- **THEN** on the lesson page, under "Not correct" («Неверно») and with no list, the first select is marked correct; the second, showing "Choose", is marked wrong and followed by "Right answer: dog" (Russian «Правильный ответ: dog»); the third, showing "were", is marked wrong and followed by "Right answer: was"
- **AND** in the `AnswerResult` of the teacher's results page the first row has the `right` icon and "is", the second the `wrong` icon, the hidden word "Not correct", the label "Gap 2" alone and the muted line "Right answer: dog", the third the `wrong` icon, "Gap 3", "were" and "Right answer: was"
- **AND** the right answer, in both places, is in a span with the content `lang` as plain text, never clipped or ended with an ellipsis; a correct gap shows none; the strings are the keys `items.dropdown.result.perGap` and `items.dropdown.result.rightAnswer`, not the keys of gap fill

#### Scenario: web-item-dropdown/R6-S3 After a result the selects stay editable, the rows belong to the stored answer and a new send replaces them
- **GIVEN** the item of R6-S2 shown with its result
- **WHEN** the student picks "cat" in "Gap 2" without sending, picks "Choose" again, picks "cat", and then presses "Check"
- **THEN** after a pick of "cat" "Gap 2" has no mark and no right answer and the other two keep theirs; after "Choose" its mark and right answer are back; the item result does not change, the live region is not written, the selects hold what is picked, and "Check" has the same label and is enabled
- **AND** the `PUT` carries the new choices (`[0, 1, 1]`), the old result block stays under the `View` with `aria-busy="true"` while it is held, "Gap 1" and "Gap 3" keep their marks, and when the re-read returns, the item result and all marks and right answers come from it and the result word is announced again, also when it is the same

#### Scenario: web-item-dropdown/R6-S4 Rows that do not line up are not drawn, and a missing option shows the label alone
- **GIVEN** `dropdown` over content with two gaps (component and unit tests, one case per row): `marks` null; `marks` of one element; `acceptedAnswers` of three arrays; checked `answer` of one element; `marks` not an array; `marks` `["correct", 5]`; `acceptedAnswers` `[["a"], "b"]`; `answer` null; all of them null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** the `AnswerResult` renders nothing and the `View` marks no gap, and neither throws, so the page shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with data that lines up the rows and the marks are drawn, and an `answer` element that is out of range, not an integer or not a number shows the label alone in its row, with the right answer under it when wrong; on the lesson page its select shows "Choose" and has no mark

#### Scenario: web-item-dropdown/R6-S5 A reload shows the stored choices and the result
- **GIVEN** a lesson with a dropdown item of two gaps whose `GET .../answers` entry holds `answer` `[2, null]` with the result `wrong`, `marks` and `acceptedAnswers`, and a second dropdown item with no entry, and `[]` in a second run (a component test, and Playwright against the real backend after a send and a reload)
- **WHEN** the page is shown
- **THEN** the first item's "Gap 1" shows "are" and "Gap 2" shows "Choose", each marked as the entry's `marks` say with the right answer after a wrong one; the second item shows "Choose" everywhere, no mark and no result, with no "unsaved" marker
- **AND** the second run gives "Choose" in every select of every item, no mark and no result, and with the stored answers failing to load the selects and "Check" are held as web-student-content R4-S14 says

#### Scenario: web-item-dropdown/R6-S6 A changed item shows the note and the choices that no longer exist as unchosen
- **GIVEN** a dropdown item answered `[2, 1]` with `itemChanged` true, `marks` and `acceptedAnswers` of two gaps, while the teacher has since removed the third option of the first gap (a component test; with the real backend the teacher edits the item through the API), and in a second run the item now has three gaps, in a third run one gap
- **WHEN** the page is shown
- **THEN** the neutral status message with the `info` icon and `role="status"`, "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.»), stands above the result block, and "Gap 1" shows "Choose" (the stored index has no option) while "Gap 2" shows its option, and the item result line is shown with no rows and no marks, although the units line up
- **AND** the second run shows "Gap 3" as "Choose", no rows and no marks, and the third run shows the one gap fitted, with no rows and no marks
- **AND** an index that still exists keeps pointing at the option now at that place, the one text the `View` can show, and the note is the only warning

#### Scenario: web-item-dropdown/R6-S7 The rows fit a phone screen in English and Russian
- **GIVEN** a dropdown item of 25 gaps all wrong, the sent option of one gap 100 letters long, accepted answers of 100 letters each, in `en` and in `ru` (a browser test against the real backend)
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every select is marked wrong with its icon inside the column, the lines "Right answer: …" («Правильный ответ: …») wrap and are not clipped, the item result «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** the selects and the messages keep the spacing of R5-S8, and no mark or right answer is a tab stop
- **AND** on the teacher's results page for that answer at 360 CSS px the rows' labels, sent options and right-answer lines wrap and are not clipped, no row is a tab stop, and the page has no horizontal scroll

#### Scenario: web-item-dropdown/R6-S8 The teacher's results page shows the same rows, with no content language
- **GIVEN** a teacher's results page (web-course-students R6) over an answers payload with a dropdown item with the options "is", "was"; "dog", "cat", answered `[1, 0]` with `marks` `["wrong", "correct"]` and `acceptedAnswers` `[["is"], ["dog"]]`, the item's payload snapshot holding `correct`, a course whose content language cannot be read (`lang` is `''`) and in a second run a content language `en`, UI language `en`
- **WHEN** the page is shown
- **THEN** the item shows its `h2`, the result line "Not correct" and a row per gap through `AnswerResultItem` (the wrong one with "Right answer: is"), the options ("was" and "dog") looked up in the projected content, with no `correct` in the DOM
- **AND** with `lang` `''` no span carries a `lang` attribute and the rows use the UI language for formatting, and in the second run the spans carry `en`

#### Scenario: web-item-dropdown/R6-S9 A gap with an error shows no mark
- **GIVEN** a dropdown item of two gaps answered `[0, null]` with `marks` `["correct", "wrong"]` (stored by an API client), and in a second run a stored answer `[0, 1]` with `marks` `["correct", "wrong"]` and a `PUT` answering 400 with `errors` `answer[0]` `INVALID_FORMAT`
- **WHEN** in the first run the student presses "Check", picks an option in "Gap 2" and picks "Choose" again; in the second presses "Check", picks another option in "Gap 1" and picks the checked one again
- **THEN** in the first run the refused send shows "Gap 2" its message and no mark or right answer while "Gap 1" keeps its mark, and once the pick has removed the message, "Choose" brings the mark and right answer back
- **AND** in the second run "Gap 1" shows its message and no mark; the other pick removes the message and leaves no mark; the checked option brings the mark back
