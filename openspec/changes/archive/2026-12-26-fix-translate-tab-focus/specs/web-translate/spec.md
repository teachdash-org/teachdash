# Spec Delta

## MODIFIED Requirements

### Requirement: R4 The panel works on a phone, by keyboard, with assistive technology and in Russian

Below 64rem the panel SHALL be a sheet above the tab bar, at most half the window high, with its own scroll; from 64rem a popover. The button is reachable by Tab after its text and stays while its panel is open or it has focus. Focus moves into the panel on open; Escape, close and Tab out return it to the button or the item, never to `<body>`; a completed outside press closes it, leaving focus there. One panel at a time. Results and errors are announced; every UI string is in `en` and `ru`.

#### Scenario: web-translate/R4-S1 A sheet on a phone and a popover on a desktop
- **GIVEN** the lesson page with a long translation and the UI language `ru`, at 360 CSS px and at 1280
- **WHEN** the panel is open
- **THEN** at 360 it spans the width, its bottom edge is the top of the tab bar, it is at most half the window high and scrolls inside, and the page has no horizontal scroll and no clipped button
- **AND** at 1280 it is a box of at most `--picker-width` near the selection, wholly inside the window
- **AND** where the window has room for it below or above the button, it stands beyond "Translate" and does not cover it

#### Scenario: web-translate/R4-S2 The homework bar and the tab bar do not hide the button or the sheet
- **GIVEN** a homework page at 360 CSS px with a selection in the lowest visible line above the sticky bar
- **WHEN** the button is shown and then pressed
- **THEN** the button and the whole sheet are on top: neither the tab bar nor the homework bar covers any part of them
- **AND** where the room under the selection does not hold the button, it may cover the selection or the homework bar, never the tab bar

#### Scenario: web-translate/R4-S3 The button follows its text in the tab order
- **GIVEN** a selection in an item's paragraph, and in a second run in a test option
- **WHEN** the reader presses Tab from the selection
- **THEN** "Translate" is the next element after the marked text in the document (after the whole label for an option), reached by Tab and shown with the focus ring
- **AND** it did not take focus when it appeared
- **AND** this holds when focus is on the page or on a container of the text, which is what a mouse selection leaves, in an option too: one Tab, also with Alt held (Option+Tab), then focuses "Translate" with the focus ring and without scrolling the page

#### Scenario: web-translate/R4-S4 Focus on open, Escape and close
- **GIVEN** the button shown
- **WHEN** the reader presses it, and then presses Escape, and in a second run the close button
- **THEN** on open focus is on the dialog, whose controls follow in the order close, then "Try again" or "Add to dictionary"
- **AND** Escape and close remove the dialog and put focus on "Translate"
- **AND** in a third run the browser selection collapses at the press: "Translate" stays while the panel is open, gets focus on Escape and stays while it has it

#### Scenario: web-translate/R4-S5 Tab out closes the panel
- **WHEN** Tab is pressed on the last control of the dialog, and in a second run Shift+Tab on the dialog or its first control
- **THEN** the dialog closes and focus is on "Translate"

#### Scenario: web-translate/R4-S6 A press outside closes and keeps the focus there
- **GIVEN** an open panel
- **WHEN** the reader presses on an input of another item, and in a second run presses inside the panel and selects its text
- **THEN** the panel closes and focus is in the input; in the second run the panel stays open and no new button is offered

#### Scenario: web-translate/R4-S7 Focus is never lost to the page
- **GIVEN** an open panel whose "Translate" button is gone because the item was read again
- **WHEN** the reader presses Escape
- **THEN** focus is on the item, not on `<body>`
- **AND** before that, the captured words being gone, the open panel keeps its last position
- **AND** with only the button shown, Escape hides it, and if it had focus, focus is on the item

#### Scenario: web-translate/R4-S8 One panel at a time
- **GIVEN** an open panel
- **WHEN** other words are selected with the keyboard and "Translate" is pressed
- **THEN** at every moment at most one dialog exists, and the new one quotes the new words
- **AND** if focus was in the panel when the new words were selected, that panel closes and focus is on "Translate", not on `<body>`

#### Scenario: web-translate/R4-S9 The result is announced in its language
- **GIVEN** an open panel with a held request
- **WHEN** the answer arrives, and in other runs an error or "In your dictionary" appears
- **THEN** a status region that was in the dialog before the answer then holds the translation in an element with `lang` of the native language; an error is a `role="alert"`
- **AND** a student's "In your dictionary" appears, in the UI language, in a status region of its own that was in the dialog since it opened
- **AND** the lesson page with no selection has no live region that it did not have before

#### Scenario: web-translate/R4-S10 Russian interface
- **GIVEN** the UI language `ru`
- **WHEN** the button, the hints, the loading state, the result, each error and the add states are shown
- **THEN** they read «Перевести», «Выделите не больше 10 слов.», «Выделите фрагмент короче.», «Перевод», «Перевод…», «Закрыть перевод», «Английский – Русский», «Переводы на сегодня закончились. Лимит обновится в полночь по UTC.», «Перевод сейчас недоступен.», «Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.», «Для этого курса перевод недоступен.», «Не удалось перевести эти слова. Выделите другие слова. Если урок изменился, обновите страницу.», «Этот элемент больше недоступен.», «Добавить в словарь», «Добавление…», «В вашем словаре», «Словарь заполнен. Удалите ненужные слова и повторите попытку.», «Не удалось добавить в словарь. Попробуйте ещё раз.» and «Повторить попытку», with no English string

#### Scenario: web-translate/R4-S11 A scroll that starts outside does not close the panel
- **GIVEN** an open panel with a held request
- **WHEN** a touch `pointerdown` outside it ends with `pointercancel`, or the page scrolls before the `pointerup`, and in a second run a press outside is completed on "Translate"
- **THEN** the panel stays open and the request is not aborted

#### Scenario: web-translate/R4-S12 Where Tab stays native
- **GIVEN** a selection in item text with "Translate" shown
- **WHEN** Tab is pressed with focus in a control that does not contain all the selected words (a link, an input, the radio of the option), and in other runs, with focus on the page or a container of the text, with Shift, Ctrl or Meta held
- **THEN** the key keeps its native behaviour: it is not suppressed and the app does not move focus
- **AND** the same with no button shown (nothing selected, or hidden by Escape) and focus on the page or a container of the text
- **AND** with the panel open and focus on the page or a container of the text, the rule of R4-S3 for such a focus does not apply; Tab inside the dialog stays as R4-S5 says
- **AND** with focus on the page or a container of the text, where another handler has already taken the Tab, focus is not moved to "Translate", and where the button cannot take focus the Tab is not suppressed
