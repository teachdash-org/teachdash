# Spec Delta

## MODIFIED Requirements

### Requirement: R2 Add an item with the type picker

Each part SHALL offer the quiet button "Add item", opening the type picker: a popover right of it from 64rem, an inline panel under it below. A pick of a type with a starting payload creates it at once, appends it last, selects it and focuses its Title field (unless unsaved, R2-S26); a type with none opens a draft (R15). A failed create shows a banner in the picker; a 404 reloads the parts list; while a create runs the panel is locked and other requests ignored.

#### Scenario: web-content-items/R2-S1 "Add item" is shown once a part's items have loaded
- **GIVEN** the parts "Vocabulary" (loaded), "Dialogues" (items held) and "Quiz" (items failed)
- **WHEN** the teacher opens the lesson page
- **THEN** "Vocabulary" shows the quiet button "Add item" with the `plus` icon after its last row, with `aria-expanded="false"` and `aria-controls` naming the picker panel, and the panel is not rendered
- **AND** "Dialogues" and "Quiz" show no "Add item" until their items have loaded

#### Scenario: web-content-items/R2-S2 The popover opens right of the button
- **GIVEN** the lesson page of a course with no target language (web-item-wordlist R1-S2) at 80rem and wider, "Add item" of a part high enough in the viewport that the panel fits below its top edge
- **WHEN** the teacher presses "Add item"
- **THEN** the button has `aria-expanded="true"`, and a panel named "Item type" opens with its left edge one `--space-adjacent` right of the button and its top edge level with the button's top edge, over the editor pane, with the overlay shadow
- **AND** it holds five groups in this order: the muted group label "Material" (Russian «Материал») over a list with the entries "Theory" (600), "Image" (600), "Audio" (600), "Video" (600), "Link" (600) and "Embed" (600) in that order, the group label "Gaps" («Пропуски») over a list with the entries "Gap fill" (600), "List choice" (600) and "Gap fill with a word box" (600) in that order, the group label "Questions" («Вопросы») over a list with the entries "Multiple choice" (600), "True or false" (600), "Number answer" (600) and "Written answer" (600) in that order, the group label "Order and match" («Порядок и соответствие») over a list with the entries "Matching" (600), "Ordering" (600), "Sorting into columns" (600) and "Picture labels" (600) in that order, and the group label "Recorded answers" («Ответ записью») over a list with the entries "Voice recording" (600) and "Photo answer" (600) in that order, each with its muted line, "Explanation or text to read.", "A picture with a caption.", "A recording to listen to, with an optional script.", "A YouTube video.", "A link to a page on another site.", "A Wordwall game or a LearningApps app inside the lesson.", "The student types the missing words.", "The student picks the word for each gap from a list.", "The student fills the gaps from a box of words.", "Questions with one or more right options.", "Statements the student marks true or false.", "A question with a number as the answer.", "The student writes an answer, the teacher reads it.", "The student matches left and right items.", "The student puts words, sentences or letters in order.", "The student sorts words into columns.", "The student gives each picture its label.", "The student records the answer by voice." and "The student sends photos of written work." (Russian «Теория», «Объяснение или текст для чтения.», «Изображение», «Картинка с подписью.», «Аудио», «Запись для прослушивания, при желании с текстом.», «Видео», «Видео с YouTube.», «Ссылка», «Ссылка на страницу другого сайта.», «Вставка», «Игра Wordwall или приложение LearningApps внутри урока.», «Пропуски», «Ученик вписывает пропущенные слова.», «Выбор из списка», «Ученик выбирает слово для каждого пропуска из списка.», «Пропуски со списком слов», «Ученик заполняет пропуски словами из набора.», «Тест с вариантами», «Вопросы с одним или несколькими верными вариантами.», «Верно или неверно», «Утверждения, которые ученик отмечает верными или неверными.», «Числовой ответ», «Вопрос, ответ на который число.», «Письменный ответ», «Ученик пишет ответ, учитель читает его.», «Соответствие» with «Ученик соотносит элементы левой и правой колонок.», «Расстановка по порядку» with «Ученик расставляет слова, предложения или буквы по порядку.», «Сортировка по столбцам» with «Ученик раскладывает слова по столбцам.», «Подписи к картинкам» with «Ученик подписывает каждую картинку.», «Запись голоса» with «Ученик записывает ответ голосом.» and «Ответ фотографией» with «Ученик присылает фотографии письменной работы.»), each entry a native button with its type icon, and no label for a group with no registered type (R2-S30)
- **AND** focus is on that first entry, shown with the inset focus ring

#### Scenario: web-content-items/R2-S3 The popover flips up when there is no room below
- **GIVEN** the lesson page at 80rem and wider scrolled so that "Add item" is within one panel height of the bottom edge of the viewport
- **WHEN** the teacher presses "Add item"
- **THEN** the panel's bottom edge is level with the button's bottom edge, its left edge is as in R2-S2, and the panel is inside the viewport with the viewport inset `--space-inline` kept

#### Scenario: web-content-items/R2-S4 A panel taller than the viewport scrolls inside
- **GIVEN** the placement function for the popover, given a panel height greater than the viewport height minus twice the viewport inset (the real panel with all its entries and five group labels is taller than one with three entries, so a browser reaches this only with a viewport shorter than the panel plus twice the inset)
- **WHEN** it places the panel
- **THEN** the panel's height is limited to the viewport height minus twice the viewport inset with an inner scroll (`overflow-y: auto`, `overscroll-behavior: contain`), and its top edge is held inside the viewport (proven by a unit test of `placePicker`, as R2-S5; a browser reaches it only with a viewport shorter than the panel, for information the panel with eleven entries measured 765.9 CSS px in `en` and 802.2 in `ru` at 320 CSS px wide, both more than the 704 usable at 1280 x 720, and the twelfth and later entries make it taller)

#### Scenario: web-content-items/R2-S5 A panel that would pass the right edge is clamped
- **GIVEN** the placement function for the popover, given an anchor rectangle, the panel size and a viewport width in which the panel placed right of the anchor would end past the viewport's right edge minus the inset
- **WHEN** it places the panel
- **THEN** the panel's right edge is the viewport's right edge minus the viewport inset `--space-inline`, and its top edge follows R2-S2 or R2-S3 (proven by a unit test of the function: the state is not reachable by resizing a browser from 64rem)

#### Scenario: web-content-items/R2-S6 The popover closes when "Add item" scrolls out of the scroll area
- **GIVEN** the popover open at 80rem and wider and no create running
- **WHEN** the outline is scrolled until "Add item" is outside the visible area
- **THEN** the panel closes, `aria-expanded` is `false`, and focus stays on "Add item" without scrolling it back into view
- **AND** while a create runs the panel does not close (R2-S23)

#### Scenario: web-content-items/R2-S7 On phones the picker is an inline panel
- **GIVEN** the lesson page at 360 CSS px
- **WHEN** the teacher presses "Add item"
- **THEN** the panel is in the page flow directly after the button, one `--space-inline` below it, left-aligned, at most the picker width and the full width of the part on a narrower screen, with no shadow and no flip
- **AND** the content below moves down; focus is on the first entry, and the part, the last element of the outline and the panel clear the fixed tab bar when scrolled to

#### Scenario: web-content-items/R2-S8 Escape closes the picker and returns focus to "Add item"
- **GIVEN** the picker open with focus on its first entry, at 80rem and wider and in a second run at 360 CSS px
- **WHEN** the teacher presses Escape
- **THEN** the panel closes, `aria-expanded` is `false`, and focus is on "Add item", in both runs

#### Scenario: web-content-items/R2-S9 Tab out of the picker closes it
- **GIVEN** the picker open with focus on its last entry (the last button of the panel) in the first run, and on its first entry, "Theory", in the second
- **WHEN** the teacher presses Tab in the first run, and Shift+Tab in the second
- **THEN** the panel closes and focus continues from where the key leads (the next control after the panel, and "Add item" for Shift+Tab), never to `<body>`

#### Scenario: web-content-items/R2-S10 A click outside the picker closes it
- **GIVEN** the picker open
- **WHEN** the teacher presses the pointer on a row outside the panel, and in a second run on blank page space
- **THEN** the panel closes, no request is sent for the entry, and the press is not consumed: the same click selects the row (web-content-items/R1-S15) in the first run
- **AND** focus is where the press put it (on the row, which the page focuses; the page for blank space), and Safari and Firefox on macOS focus no clicked button themselves

#### Scenario: web-content-items/R2-S11 Pressing "Add item" again closes the picker
- **GIVEN** the picker open
- **WHEN** the teacher presses "Add item"
- **THEN** the panel closes, `aria-expanded` is `false` and focus stays on "Add item"

#### Scenario: web-content-items/R2-S12 Only one picker is open at a time
- **GIVEN** the picker of "Vocabulary" open and idle and a second part "Dialogues" with its "Add item"
- **WHEN** the teacher presses "Add item" of "Dialogues"
- **THEN** the first panel closes, only the second is open, and focus is on the second panel's first entry
- **AND** while a create runs the press on another part's "Add item" is ignored (R2-S26)

#### Scenario: web-content-items/R2-S13 Picking Theory sends the placeholder and shows the busy state
- **GIVEN** the picker open in an English UI, the create request held, and in a second run the UI language `ru`
- **WHEN** the teacher activates the entry "Theory"
- **THEN** one `POST` is sent with the body `{"type":"theory","payload":{"text":"Theory text goes here."}}` and no `title` (Russian «Здесь будет текст теории.»)
- **AND** while held the pressed entry reads "Adding…" (Russian «Добавление…») with `aria-busy="true"` and its width kept, every entry is natively disabled, and the panel stays open

#### Scenario: web-content-items/R2-S14 A created item is appended, selected and focused
- **GIVEN** the part "Vocabulary" with two items and the create answering 201 with the new item, at 80rem and wider
- **WHEN** the teacher picks "Theory"
- **THEN** the panel closes, a third row is appended last, the part's count reads "3 items", and the new row is selected with `?item=` set by replacing the history entry
- **AND** the editor pane shows the head "Item 3 of 3 in “Vocabulary”", the empty field "Title (optional)", the placeholder text in the textarea and the footer note "Saved", and focus is on the Title field
- **AND** a hidden status "Item added." (Russian «Элемент добавлен.») is announced, with no visible success banner, and the part is the part of the last action (web-content-structure/R9-S24)
- **AND** a type with a starting payload always focuses the Title field: the entry field `draftFocus` is read only for a draft (R15-S9), and no such type sets it

#### Scenario: web-content-items/R2-S15 On phones a created item opens the editor view
- **GIVEN** the picker open at 360 CSS px and the create answering 201
- **WHEN** the teacher picks "Theory"
- **THEN** `?item=` is set by adding a history entry, the editor view replaces the outline, and focus is on the item's Title field in the editor view
- **AND** the browser's Back returns to the outline with focus on the new item's row

#### Scenario: web-content-items/R2-S16 A failed create keeps the picker open with a banner
- **GIVEN** the picker open and the create answering 500, and in a second run a network error (a create answered 404 is R2-S27)
- **WHEN** the teacher activates "Theory"
- **THEN** in every run the panel stays open, a danger banner with `role="alert"` and the text "Something went wrong. Please try again." is shown under the entries, the entries are enabled again, and focus is on the pressed entry
- **AND** no row is added and the count is unchanged

#### Scenario: web-content-items/R2-S17 The item limit is shown as a banner, against the real backend
- **GIVEN** a part that already holds 50 items, created through the backend
- **WHEN** the teacher picks "Theory"
- **THEN** the backend answers 409 `ITEM_LIMIT_REACHED` and the banner in the picker reads "You have reached the item limit for this part." (Russian «Достигнут предел числа элементов в этой части.»), the panel stays open and focus is on the pressed entry
- **AND** in the same state a second press of the entry sends a request again, and the part still shows 50 items

#### Scenario: web-content-items/R2-S18 The session ends during a create
- **GIVEN** a logged-in teacher and the picker open
- **WHEN** the create request is answered with 401
- **THEN** the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-items/R2-S19 The picker in Russian and on a phone fits
- **GIVEN** a course with no target language, the UI language `ru` at 360 CSS px, and in a second run at 80rem and wider
- **WHEN** the teacher opens the picker
- **THEN** "Add item" reads «Добавить элемент», the panel is named «Тип элемента», and the group labels read «Материал», «Пропуски», «Вопросы», «Порядок и соответствие» and «Ответ записью» and the entries show «Теория» with «Объяснение или текст для чтения.», «Изображение» with «Картинка с подписью.», «Аудио» with «Запись для прослушивания, при желании с текстом.», «Видео» with «Видео с YouTube.», «Ссылка» with «Ссылка на страницу другого сайта.», «Вставка» with «Игра Wordwall или приложение LearningApps внутри урока.», «Пропуски» with «Ученик вписывает пропущенные слова.», «Выбор из списка» with «Ученик выбирает слово для каждого пропуска из списка.», «Пропуски со списком слов» with «Ученик заполняет пропуски словами из набора.», «Тест с вариантами» with «Вопросы с одним или несколькими верными вариантами.», «Верно или неверно» with «Утверждения, которые ученик отмечает верными или неверными.», «Числовой ответ» with «Вопрос, ответ на который число.», «Письменный ответ» with «Ученик пишет ответ, учитель читает его.» and «Соответствие» with «Ученик соотносит элементы левой и правой колонок.», «Расстановка по порядку» with «Ученик расставляет слова, предложения или буквы по порядку.», «Сортировка по столбцам» with «Ученик раскладывает слова по столбцам.», «Подписи к картинкам» with «Ученик подписывает каждую картинку.», «Запись голоса» with «Ученик записывает ответ голосом.» and «Ответ фотографией» with «Ученик присылает фотографии письменной работы.» without clipping or horizontal scroll
- **AND** the banner of R2-S16 and R2-S17 wraps inside the panel

#### Scenario: web-content-items/R2-S20 Keyboard order around the picker
- **GIVEN** the lesson page of a course with no target language at 80rem and wider with focus on the last row of a part
- **WHEN** the teacher presses Tab, then Enter, then Tab, and so on
- **THEN** focus goes to "Add item", Enter opens the picker with focus on its first entry, "Theory" (the panel follows the button in the DOM), the next Tab moves to "Image", the next to "Audio", the one after it to "Video", the next to "Link", the next to "Embed", the one after that to "Gap fill", then to "List choice", the next to "Gap fill with a word box", the one after that to "Multiple choice", the next to "True or false", the next to "Number answer", the one after that to "Written answer", the next to "Matching", the one after that to "Ordering", the one after that to "Sorting into columns", the next to "Picture labels", the one after that to "Voice recording" and the next to "Photo answer" with the panel still open, and the Tab after that, from the last entry, closes the panel and moves on to the next control after the panel: the next part's first row when its head is hidden (web-content-structure/R9-S33), its "Delete" when the head is revealed, and "Add part" after the last part
- **AND** no key handler other than Escape exists on the entries: Enter and Space activate the native button

#### Scenario: web-content-items/R2-S21 A panel that fits neither below nor above is clamped to the top inset
- **GIVEN** the placement function for the popover, given an anchor in the middle of a 200 CSS px high viewport and a panel 150 CSS px high
- **WHEN** it places the panel
- **THEN** the panel is flipped up and its top edge is then held at the viewport inset `--space-inline`, so it is inside the viewport (proven by a unit test of `placePicker` with the sizes given; the real panel with all its entries and five group labels reaches this state only on a viewport of a few hundred CSS px or less)

#### Scenario: web-content-items/R2-S22 The popover follows its button while the page scrolls
- **GIVEN** the popover open at 80rem and wider with "Add item" still in view
- **WHEN** the page scrolls by 40 CSS px, and in a second run the window is resized
- **THEN** the panel stays beside the button as in R2-S2 or R2-S3 (placed again), and it closes only when the button leaves the visible area (R2-S6)

#### Scenario: web-content-items/R2-S23 While a create runs the panel is locked
- **GIVEN** the picker open and the create request held (R2-S13)
- **WHEN** the teacher presses Escape, then presses the pointer on blank page space, then presses "Add item", then presses Tab, and in further runs scrolls the outline until "Add item" is outside the visible area, and resizes the window across 64rem
- **THEN** in every run the panel stays open with `aria-expanded="true"` and no second request is sent; after the crossing it is shown in the placement of the new width (popover or inline panel) and still busy
- **AND** the panel closes only when the create succeeds (R2-S14); a press outside on a row or a button acts only as R2-S26 allows
- **AND** when it fails the panel is still there with the banner of R2-S16 and focus on the pressed entry, not on `<body>` (the focus brings a panel whose button had scrolled out back into view)

#### Scenario: web-content-items/R2-S24 A reopened panel after a failure is clean
- **GIVEN** a failed create (R2-S16) and the panel then closed with Escape
- **WHEN** the teacher presses "Add item" again
- **THEN** the panel opens with no banner and with every entry idle and enabled, and focus on the first entry

#### Scenario: web-content-items/R2-S25 Crossing 64rem with the panel open closes it
- **GIVEN** the popover open and idle at 1100 CSS px, and in a second run the inline panel open and idle at 1000
- **WHEN** the window is resized across 64rem
- **THEN** the panel closes in both runs, `aria-expanded` is `false` and focus is on "Add item"
- **AND** while a create runs it does not close (R2-S23)

#### Scenario: web-content-items/R2-S26 While a create runs, every other request is ignored
- **GIVEN** the parts "Vocabulary" (items A and B, B selected) and "Dialogues", the picker of "Vocabulary" busy with the create held, at 80rem and wider
- **WHEN** the teacher presses "Down", "Up" and "Delete" in the editor head, "Add item" of "Dialogues", "Rename", "Up", "Down" and "Delete" of a part head and "Add part", and then presses a row of "Dialogues"
- **THEN** no request besides the held create is sent and no dialog or second picker opens; the buttons are not disabled, so focus is not lost
- **AND** the row press only selects its item (a selection is not a request)
- **AND** when the create answers 201 the new item is placed last and selected, so the new item wins over the row chosen meanwhile, and no item appears twice; but when the item open in the editor has unsaved changes at the 201 (web-content-items/R8), the new item is placed last and announced as added and is not selected, and the item with unsaved changes stays open with its draft and focus where it was; when it fails the chosen row stays selected and the banner of R2-S16 shows
- **AND** on phones (below 64rem) a row press is ignored while a create runs, so the view stays on the outline and a failure shows its banner and focus there
- **AND** the guard is the one of R3-S10 and R3-S26: it covers every item request of any part and excludes part actions

#### Scenario: web-content-items/R2-S27 A create answered 404 reloads the parts list
- **GIVEN** the parts "Vocabulary", "Words" and "Dialogues" at 80rem and wider, the picker of "Words" open and idle, and "Words" deleted in another tab, so the create answers 404 `NOT_FOUND`; in a second run the whole lesson deleted in another tab, so the parts request after the create answers 404 too
- **WHEN** the teacher picks "Theory"
- **THEN** the parts list is requested again and no longer holds "Words", so "Words" leaves the outline with its rows and its picker, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and focus is on the head of "Dialogues", the next part (else the previous part's head, else "Add part"), as in web-content-structure/R11-S11
- **AND** in the second run the page shows the lesson not-found state of web-content-structure/R9-S6 with focus on its `h1`
- **AND** in neither run is a banner or a "Try again" left that can never succeed

#### Scenario: web-content-items/R2-S28 A create under the stale-list alert keeps the alert
- **GIVEN** the part "Vocabulary" with the items A, B, C at 80rem and wider, and B moved down with the move answered 200 and the list request after it failing, so the rows still read A, B, C under the alert "The items could not be loaded." with "Try again" (R3-S12) while the backend holds A, C, B
- **WHEN** the teacher picks "Theory" in the picker of "Vocabulary" and the create answers 201 with the item D
- **THEN** the alert and its "Try again" stay above the rows, and the row of D is added last under them, so the rows read A, B, C, D, the count reads "4 items", and D is selected and focused as in R2-S14
- **AND** pressing "Try again" requests the list again and shows the backend's order A, C, B, D, as in R3-S12

#### Scenario: web-content-items/R2-S29 The pick branches on the entry's `initialPayload`
- **GIVEN** the test registry of web-content-items/R15-S1, with "Stub ready" returning a payload and "Stub draft" returning `null`, the picker open at 80rem and wider, and the create held
- **WHEN** the teacher activates "Stub ready", and in a second run "Stub draft"
- **THEN** in the first run one `POST` is sent with the entry's `code` and `initialPayload(lang)` and no `title`, and the busy state of R2-S13 is shown
- **AND** in the second run no request is sent, the entry shows no busy state, and the draft opens as R15-S1 says
- **AND** the page never sends a `null` payload

#### Scenario: web-content-items/R2-S30 The picker lists only the registered types, under their group labels in catalogue order
- **GIVEN** a test registry with the entries of the types `voice-recording`, `gap-fill`, `theory` and `test`, given in that order (a component test), the picker open at 80rem and wider, and in a second run the UI language `ru`
- **WHEN** the teacher opens the picker
- **THEN** four groups are shown in the catalogue's order, each a label over its own list: "Material" with "Theory", "Gaps" with "Gap fill", "Questions" with "Multiple choice", "Recorded answers" with "Voice recording" («Материал», «Пропуски», «Вопросы», «Ответ записью»); within a group the entries are in the catalogue's order
- **AND** no label "Order and match" («Порядок и соответствие») and no button for a type with no registered entry is shown: nothing is shown disabled
- **AND** the panel stays the one list named "Item type" with one item per group, each group's nested list is named by its label (`aria-labelledby`), a label is no button and takes no focus, and focus is on the first entry, "Theory"

#### Scenario: web-content-items/R2-S31 The group labels stay while a create runs and after a failure
- **GIVEN** the picker of R2-S30 with the create held, and in a second run the create answered 500
- **WHEN** the teacher activates "Theory", and in the second run the answer arrives
- **THEN** in both runs the four group labels and their lists stay in place, the pressed entry reads "Adding…" while held (R2-S13) and every entry is natively disabled, and a label is not a button and carries no `disabled` and no `aria-busy`
- **AND** after the failure the banner of R2-S16 is under the last group, and the labels and entries are as in R2-S30

#### Scenario: web-content-items/R2-S32 Picking Voice recording creates the item at once with its starting payload
- **GIVEN** the picker open in an English UI at 80rem and wider, the create request held, and in a second run the UI language `ru` (a component test with the application's registry)
- **WHEN** the teacher activates the entry "Voice recording" («Запись голоса»)
- **THEN** one `POST` is sent with the body `{"type":"voice-recording","payload":{"prompt":"Describe what students should record.","timeLimitSeconds":60}}` and no `title` (Russian prompt «Опишите, что ученикам нужно записать.»), the starting prompt being in the UI language whatever the content language is, and the busy state of R2-S13 is shown
- **AND** after the 201 the item is appended last, selected, with the Title field focused as R2-S14 says, and no draft opens (R15 is not used): the entry has `initialPayload`, no `draftPayload` and no `draftFocus`
- **AND** the types with a starting payload are Theory, Written answer, Voice recording and Photo answer, and the rest of the picker is as R2-S2 says

#### Scenario: web-content-items/R2-S33 Picking Photo answer creates the item at once with its starting payload
- **GIVEN** the picker open in an English UI at 80rem and wider, the create request held, and in a second run the UI language `ru` (a component test with the application's registry)
- **WHEN** the teacher activates the entry "Photo answer" («Ответ фотографией»)
- **THEN** one `POST` is sent with the body `{"type":"photo-answer","payload":{"prompt":"Describe what students should photograph.","maxPhotos":1}}` and no `title` (Russian prompt «Опишите, что ученикам нужно сфотографировать.»), the starting prompt being in the UI language whatever the content language is, and the busy state of R2-S13 is shown
- **AND** after the 201 the item is appended last, selected, with the Title field focused as R2-S14 says, and no draft opens (R15 is not used): the entry has `initialPayload`, no `draftPayload` and no `draftFocus`
- **AND** the entry "Photo answer" stands after "Voice recording" in the group "Recorded answers" and is the last button of the picker

### Requirement: R7 Item type registry, editor contract and the Theory editor

The client SHALL keep a registry of item types, each with `code`, names, icon, `initialPayload(lang)` (or `null` and `draftPayload(lang)`, sent only by the first Save), `draftFocus` (optional, R15), `outlineText`, `Editor`, `project`, `View`, an optional `answerBody` and, for answerable types, `AnswerResult`. An `Editor` may register a check that stops Save with payload errors. A payload error shown by fewer controls than keys also shows the footer banner. The entries are the registered types.

#### Scenario: web-content-items/R7-S1 The picker lists the registered types
- **GIVEN** the picker rendered with a test registry of two entries, "Stub A" and "Stub B" in that order, whose codes are in no catalogue group, each with an icon, a full name and a description (a component test), and in a second run the application's registry in a course with no target language (web-item-wordlist R1-S2 covers one with a target language)
- **WHEN** the teacher opens the picker, and in the first run picks "Stub B"
- **THEN** the first run shows two entries in the registry's order under no group label (R7-S17), each with its icon, its full name and its description, and the pick sends one `POST` whose `type` is the entry's `code` and whose `payload` is the entry's `initialPayload(lang)` called with the content language (R1-S22)
- **AND** in the second run the picker holds the group "Material" with the entries "Theory", "Image", "Audio", "Video", "Link" and "Embed", the group "Gaps" with the entries "Gap fill", "List choice" and "Gap fill with a word box", the group "Questions" with the entries "Multiple choice", "True or false", "Number answer" and "Written answer", the group "Order and match" with the entries "Matching", "Ordering", "Sorting into columns" and "Picture labels" and the group "Recorded answers" with the entries "Voice recording" and "Photo answer", as web-content-items/R2-S2 says, the picker taking its order from the catalogue
- **AND** in the second run the registry holds exactly the entries Theory, gap fill, List choice, Matching, Multiple choice, Number answer, Written answer, True or false, Ordering, Sorting into columns, Gap fill with a word box, Video, Link, Embed, Picture labels, Image, Audio, Voice recording, Photo answer and Word list (codes `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer`, `wordlist`, in that order), and no other

#### Scenario: web-content-items/R7-S2 A row takes its icon, short name and outline text from the entry
- **GIVEN** a part holding an item of the type `stub`, with a test registry entry `stub` whose icon is the Theory type icon, whose short name is "Stub" and whose `outlineText` returns "3 gaps" for the item's payload (a component test), and a theory item whose text is "\n\nFirst line\nSecond line"
- **WHEN** the rows are shown and the untitled `stub` item is chosen
- **THEN** the `stub` row shows the entry's icon, the short name "Stub" and the text "3 gaps", and its accessible name is "Stub, 3 gaps"
- **AND** the theory row shows the Theory icon, "Theory" and "First line" (R1-S3)
- **AND** the editor heading of the `stub` item is the entry's full name, as R1-S20 says for a type name

#### Scenario: web-content-items/R7-S3 A type with no entry keeps the "Other" fallback and is not editable
- **GIVEN** an item of the type `unregistered-type`, which has no registry entry, with the payload `{"text": "Fill in"}`, and in a second run a payload with no `text`
- **WHEN** its row is shown and chosen
- **THEN** the row has an empty icon slot and the short name "Other" («Другое»), with the text line "Fill in" in the first run and none in the second, as R1-S4 says
- **AND** the editor pane shows the head alone with the heading "Other item": no Title field, no editor, no footer, no "How students see it" section and no box, and nothing in the pane sends a `PATCH`
- **AND** choosing another item or leaving the page from it never asks "Discard changes?"

#### Scenario: web-content-items/R7-S4 The pane renders the entry's Editor with the contract props
- **GIVEN** a test registry entry `stub` whose `Editor` records its props and offers a button "Change" that calls `onChange({"value": 2})`, and a selected untitled `stub` item with the payload `{"value": 1}` and the version 4, in a course whose target language is `en` (a component test)
- **WHEN** the pane is shown, the teacher presses "Change", and then presses "Save"
- **THEN** the `Editor` first receives `payload` `{"value": 1}`, `errors` `{}`, `lang` `"en"`, an `onBusy` function and a `registerCheck` function, and after "Change" it receives `payload` `{"value": 2}`
- **AND** after "Change" the footer note reads "Unsaved changes" and the "How students see it" box shows the entry's `View` over `project({"value": 2})` once the preview delay has passed
- **AND** "Save" sends one `PATCH` with the body `{"version": 4, "title": null, "payload": {"value": 2}}`

#### Scenario: web-content-items/R7-S5 `onBusy` holds Save until the editor is ready
- **GIVEN** the `stub` entry of R7-S4 whose `Editor` also offers the buttons "Start upload", which calls `onBusy(true)`, and "End upload", which calls `onBusy(false)`, and the item with unsaved changes (a component test)
- **WHEN** the teacher presses "Start upload", then "Save", then "End upload", then "Save"
- **THEN** after "Start upload" "Save" is natively disabled with the disabled opacity, the note reads "Wait for the upload to finish" («Дождитесь окончания загрузки»), and the press of "Save" sends nothing
- **AND** after "End upload" "Save" is enabled, the note reads "Unsaved changes", and the second press sends one `PATCH`
- **AND** while the editor is busy its fields stay editable and "Discard" stays enabled, since there are unsaved changes
- **AND** in a second run, after "Start upload" the teacher chooses another item and confirms "Discard changes" (R8-S22), and the stub then calls the `onBusy(true)` and the `onChange({"value": 3})` it kept from before: the busy state ends when the item changes or the `Editor` unmounts, so the other item's "Save" is enabled, its note reads "Saved", and the late calls change nothing; choosing the `stub` item again shows its saved payload `{"value": 1}` with "Save" enabled

#### Scenario: web-content-items/R7-S6 The Editor receives the errors at its payload paths and shows them
- **GIVEN** the `stub` entry, whose `Editor` marks a control invalid for each key it receives, and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.items.0.text", "code": "REQUIRED"}, {"field": "payload.items.1.text", "code": "TOO_LONG"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.items.0.text": ["REQUIRED"], "payload.items.1.text": ["TOO_LONG"]}`, the key being the backend field path as sent (in this stub `payload.items.0.text`; a real path reads `payload.segments[1].answers[0]`), and focus is on the first control in document order that the `Editor` marks invalid (`aria-invalid="true"`)
- **AND** no banner is shown in the footer and the Title field is not marked invalid
- **AND** when the next Save starts the `Editor` receives `errors` `{}` again

#### Scenario: web-content-items/R7-S7 The preview gives the View the projected content and no answer props
- **GIVEN** the `stub` entry whose `project` returns `{"shown": 1}` for the payload `{"value": 1}`, and whose `View` records its props, shows the projected value and offers a button "Pick" that changes the `View`'s own state (a component test)
- **WHEN** the "How students see it" box is shown and the teacher presses "Pick"
- **THEN** the `View` receives `content` `{"shown": 1}` and the content language as `lang`, and no `onAnswer`, `answer`, `disabled` or `errors` prop
- **AND** the press changes only the `View`'s own state: no request is sent, no result or mark is shown, and the draft and the footer note do not change

#### Scenario: web-content-items/R7-S8 The entry type accepts every part of the contract
- **GIVEN** the registry entry type, checked by a type test (`expectTypeOf` and `@ts-expect-error` in Vitest)
- **WHEN** test entries are type-checked
- **THEN** an entry whose `initialPayload` returns a payload, an entry whose `initialPayload` may return `null` and that has a `draftPayload`, with or without `draftFocus: 'editor'`, an entry with an `answerBody` and an `AnswerResult`, and the Theory entry are accepted
- **AND** an entry whose `initialPayload` may return `null` and that has no `draftPayload` is rejected
- **AND** the `View` props take `content` and `lang` and the optional `answer`, `onAnswer`, `disabled` and `errors` (the error codes of each unit, by the unit's index: `Readonly<Record<number, readonly string[]>>`); the `Editor` props are `payload`, `onChange`, `errors`, `lang`, `onBusy` and `registerCheck`; the `AnswerResult` props are `content`, `answer`, `marks`, `acceptedAnswers` and `lang`

#### Scenario: web-content-items/R7-S9 The Theory entry
- **GIVEN** the application's registry, the UI language `en` and in a second run `ru` (unit tests of the entry)
- **WHEN** the Theory entry is read and its functions are called
- **THEN** its `code` is `theory`, its names are the keys `items.types.theory.short`, `items.types.theory.full` and `items.types.theory.description` ("Theory", "Theory", "Explanation or text to read."; «Теория», «Теория», «Объяснение или текст для чтения.»), taken from the catalogue (web-content-items/R12-S6), and its icon is the Theory type icon
- **AND** `initialPayload("ru")` and `initialPayload("en")` both return `{"text": "Theory text goes here."}` in the first run and `{"text": "Здесь будет текст теории."}` in the second: the starting text is in the UI language whatever `lang` is (R2-S13)
- **AND** `outlineText({"text": "\n\nFirst line\nSecond line"})` returns "First line", and `project({"text": "a"})` returns `{"text": "a"}`, the student content of a theory item being its payload unchanged
- **AND** it has no `draftPayload`, no `answerBody` and no `AnswerResult`

#### Scenario: web-content-items/R7-S10 The Theory editor is a plain textarea of the Markdown text
- **GIVEN** a selected theory item with the text "Hello" at 80rem and wider, and in a second run at 360 CSS px, UI language `en`, and in a third run `ru`
- **WHEN** the editor is shown and the teacher types " world" at the end of the text, presses Enter, and pastes a text of 300 characters
- **THEN** the editor is a native `textarea` labelled "Text" («Текст») that held "Hello", with 12 visible rows, resizable vertically only, in the body font and size, with no `maxlength`
- **AND** the typed and pasted characters and the line break are in the textarea and in the draft, nothing is cut, and the note reads "Unsaved changes"
- **AND** the page adds no key handler to the textarea: Tab moves focus on to the next control

#### Scenario: web-content-items/R7-S11 Errors at the theory text are shown at the textarea per code
- **GIVEN** the `PATCH` of a theory item answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.text", "code": "REQUIRED"}]` after the teacher emptied the textarea; in a second run `TOO_LONG` after a text of 20001 characters; in a third run `INVALID_TYPE`; in a fourth and a fifth run the first two again with the UI language `ru`
- **WHEN** the teacher presses "Save"
- **THEN** the textarea is marked invalid as web-client R30 says (`aria-invalid="true"`, the danger border that moves no text, described by the message under it with the alert icon and no `role="alert"`), the message reading "Enter the text." in the first run, "The text is too long: at most 20,000 characters." in the second, "This value is not valid. Check it." in the third, «Введите текст.» in the fourth and «Текст слишком длинный: не больше 20 000 символов.» in the fifth (both spaces of the Russian number and unit are U+00A0)
- **AND** focus is on the textarea, the typed text stays, no banner is shown and the note reads "Unsaved changes"
- **AND** the client sent the empty text and the 20001-character text as typed: it checks neither blankness nor length itself, so a text of only U+00A0 characters, which the backend accepts, is saved

#### Scenario: web-content-items/R7-S12 The Title field
- **GIVEN** a selected theory item titled "Greetings", in a second run an untitled one, UI language `en`, and in a third run `ru`
- **WHEN** the editor is shown and the teacher types "!" at the end of the title
- **THEN** above the type's editor a single-line text field labelled "Title (optional)" («Название (необязательно)») held "Greetings" in the first run and was empty in the second, with no `maxlength` and no placeholder standing in for the label
- **AND** after the typing the note reads "Unsaved changes", and the head's heading keeps the saved title (or the type's full name) until a Save succeeds (R8-S5)
- **AND** Enter in the Title field submits the editor form: it saves as a press of "Save" does (one `PATCH`, R8-S3), and while "Save" is disabled (a Save in flight, R8-S3, or an `Editor` busy, R7-S5) it sends nothing

#### Scenario: web-content-items/R7-S13 A payload error the Editor does not show falls back to the footer banner
- **GIVEN** the `stub` entry of R7-S6, whose `Editor` renders a control only for `payload.items.0.text`, with unsaved changes and the focus on "Save", and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.items.5.text", "code": "REQUIRED"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.items.5.text": ["REQUIRED"]}`, and since after that render no control inside the `Editor`'s own region (the Title field and the footer are outside it) is marked invalid (`aria-invalid="true"`), the footer banner of R8-S14 reads "Some of the entered values are not valid." with `role="alert"`
- **AND** focus is on "Save", not on `<body>`, the typed payload stays and the note reads "Unsaved changes"

#### Scenario: web-content-items/R7-S14 A payload error shown by some controls and not by others adds the footer banner
- **GIVEN** the `stub` entry of R7-S6, whose `Editor` renders controls for `payload.items.0.text` and `payload.items.1.text` only, a selected `stub` item with unsaved changes and focus on "Save", and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.items.0.text", "code": "REQUIRED"}, {"field": "payload.items.5.text", "code": "REQUIRED"}]`; in a second run the same errors for the first Save of a draft; in a third run the errors `[{"field": "payload.items.0.text", "code": "REQUIRED"}, {"field": "payload.items.1.text", "code": "TOO_LONG"}]`; in a fourth run a draft's first Save answered 400 with `[{"field": "title", "code": "TOO_LONG"}, {"field": "payload.items.5.text", "code": "REQUIRED"}]` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** in the first and second runs the `Editor` receives both keys, one control inside the `Editor`'s own region is marked invalid (`aria-invalid="true"`) with its message, and the footer banner of R8-S14 "Some of the entered values are not valid." with `role="alert"` is added to that mark, since fewer controls of that region are marked than payload keys were given (the Title field is not counted and its error is not a payload key)
- **AND** focus is on the first marked control, not on the banner, the typed values stay and the note is unchanged
- **AND** in the third run both controls are marked and no banner is shown, as R7-S6 says: the banner is added only in the mixed case, and the marks of the normal case are the ones web-client/R17 describes for the forms it names, which this scenario does not change
- **AND** in the fourth run the Title field is marked and shows its message, the `Editor` marks no control for `payload.items.5.text`, so the count over the `Editor`'s region (0 marked against 1 key) gives the banner: a marked Title field does not hide the unshown payload error
- **AND** the rule is that of the page: it holds for a saved item's `PATCH`, for the first Save of a draft (R16) and for any `Editor`, and the count compares the controls of the `Editor`'s region with the payload keys; one control that shows two keys also gives the banner, true but redundant, while an `Editor` that marks two elements for one key (a control and its container) reaches or passes the key count and hides a missing one, a known limit that decision D14 of the change `ui-item-draft-create` (#578) accepts

#### Scenario: web-content-items/R7-S15 A check the Editor registers stops the Save before any request
- **GIVEN** a test registry entry `stub` whose `Editor` calls `registerCheck` once with a function that returns `{"payload.value": ["BAD"]}` while the value is "x" and `{}` otherwise, and marks a control invalid for each key it receives; a saved `stub` item with the value "x" typed, and in a second run the first Save of a `stub` draft with the value "x", in a third run Enter pressed in the Title field of the saved item, and in a fourth run a saved `stub` item after a 409 conflict (R8-S15) whose value is then changed to "x" and "Save again" pressed (a component test)
- **WHEN** the teacher presses "Save" (in the fourth run "Save again", R8-S16)
- **THEN** the check runs before `onSave`, no `PATCH` and no `POST` is sent, and the `Editor` receives `errors` `{"payload.value": ["BAD"]}` through the same prop as a backend 400: focus is on the first control the `Editor` marks invalid, no banner is shown when the marked controls are as many as the keys (R7-S14 otherwise), the typed values stay, and the note is unchanged ("Unsaved changes", for a draft "Not saved yet")
- **AND** "Save" is enabled with its idle label and never shows "Saving…", and the in-flight guard is not taken, so another request of the page is not ignored
- **AND** when the next Save starts the `Editor` receives `errors` `{}` first and the check runs again; once it returns `{}` or `null` the request is sent once, as R8-S3 and R16-S1 say
- **AND** the guard of R8-S7 is tested first: while another item request is held a press of "Save" or "Save again" is ignored and the check does not run, so no message appears
- **AND** in the fourth run the conflict banner of R8-S15 stays with "Save again" and "Load saved version", because no Save started (R8-S14)

#### Scenario: web-content-items/R7-S16 A registered check belongs to its Editor
- **GIVEN** the `stub` entry of R7-S15 with an item whose check returns an error, and a second selected item of the type `theory` (a component test)
- **WHEN** the teacher chooses the theory item (and confirms "Discard changes" if asked), and presses "Save" of the theory item
- **THEN** the check of the `stub` Editor is not called, since it was removed when that `Editor` unmounted, and the theory item's `PATCH` is sent once
- **AND** an `Editor` that registers no check, as Theory's, saves as before, and `registerCheck(null)` removes a check

#### Scenario: web-content-items/R7-S17 An entry whose code is in no catalogue group is listed after the groups, under no label
- **GIVEN** a test registry with the entries of the types `theory` and `gap-fill` and one stub entry whose code is in the catalogue of no group (a component test)
- **WHEN** the teacher opens the picker
- **THEN** the groups "Material" and "Gaps" are shown as in R2-S30, and the stub entry follows them as one more item of the outer list, in a nested list under no label
- **AND** the application's registry holds no such entry: it is a way of testing only (R12-S9)

#### Scenario: web-content-items/R7-S18 An entry may ask for the Editor's first control to take the focus of its draft
- **GIVEN** the application's registry (a unit test) and the test registry of web-content-items/R15-S9
- **WHEN** the entries are read for `draftFocus`
- **THEN** the only entry of the application's registry with `draftFocus` is `image`, whose value is `'editor'`, and every other entry has none
- **AND** the field is read only when the entry's type is picked as a draft (R15-S9): picking a type with a starting payload never reads it (R2-S14), and an entry with no `draftFocus` has the draft behaviour of R15-S1 unchanged

#### Scenario: web-content-items/R7-S19 The Voice recording Editor receives the errors at its three payload paths
- **GIVEN** the application's registry with the `voice-recording` entry, a selected item of that type with unsaved changes, and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.timeLimitSeconds", "code": "INVALID_FORMAT"}, {"field": "payload.prompt", "code": "TOO_LONG"}]`; in a second run `payload.text` `TOO_LONG` and `payload.extra` `UNKNOWN_FIELD` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.timeLimitSeconds": ["INVALID_FORMAT"], "payload.prompt": ["TOO_LONG"]}`, marks the Task field and the Time limit input (`aria-invalid="true"`) with their messages, focus is on the first marked control in document order, the Task field, and no footer banner is shown, as R7-S6 and R7-S14 say
- **AND** in the second run the text area "Text to read aloud" is marked and the path `payload.extra`, which no control shows, adds the footer banner of R8-S14, with focus on the marked text area

#### Scenario: web-content-items/R7-S20 The Photo answer Editor receives the errors at its two payload paths
- **GIVEN** the application's registry with the `photo-answer` entry, a selected item of that type with unsaved changes, and the `PATCH` answered 400 `VALIDATION_FAILED` with `errors` `[{"field": "payload.maxPhotos", "code": "INVALID_FORMAT"}, {"field": "payload.prompt", "code": "TOO_LONG"}]`; in a second run `payload.prompt` `REQUIRED` and `payload.extra` `UNKNOWN_FIELD` (a component test)
- **WHEN** the teacher presses "Save"
- **THEN** the `Editor` receives `errors` `{"payload.maxPhotos": ["INVALID_FORMAT"], "payload.prompt": ["TOO_LONG"]}`, marks the Task field and the "Number of photos" select (`aria-invalid="true"`) with their messages, focus is on the first marked control in document order, the Task field, and no footer banner is shown, as R7-S6 and R7-S14 say
- **AND** in the second run the Task field is marked "Enter the task." and the path `payload.extra`, which no control shows, adds the footer banner of R8-S14, with focus on the marked Task field

### Requirement: R12 The catalogue of item types, their names and icons

The client SHALL keep one catalogue of the 20 item types in the picker's order, each with its group, full name, short name, a one-sentence description ending in a full stop and a type icon, in `en` and `ru`; a type's registry entry takes them from it. The picker groups registered types under the catalogue's group labels. Each of the 14 new type icons SHALL have a row in the design-code icon table.

#### Scenario: web-content-items/R12-S1 The catalogue lists the 19 codes in order with their groups
- **GIVEN** the catalogue (a unit test)
- **WHEN** its codes are read in order
- **THEN** they are `theory`, `image`, `audio`, `video`, `link`, `embed`, `wordlist` (group Material), `gap-fill`, `dropdown`, `gap-fill-word-box` (Gaps), `test`, `true-false`, `numeric`, `free-text` (Questions), `matching`, `reorder`, `sort`, `label-pictures` (Order and match), `voice-recording`, `photo-answer` (Recorded answers)
- **AND** the five groups are in that order, each with a label key in `en` and `ru`, and no code appears twice

#### Scenario: web-content-items/R12-S2 Every code has all its parts in both languages and the keys exist
- **GIVEN** the catalogue, `en.json` and `ru.json` (a unit test)
- **WHEN** each of the 20 codes is read in each language
- **THEN** it has a full name, a short name and a description, each a key present in `en.json` and in `ru.json` with a non-empty text, a group whose label key is present in both, and an icon that exists in the icon set
- **AND** every description ends in a full stop, and the 20 icons are 20 different icons
- **AND** the keys of a type other than Theory and Gap fill read `items.types.<code in camelCase>.short`, `.full` and `.description`, and the group keys `items.groups.material`, `.gaps`, `.questions`, `.orderMatch` and `.recorded`

#### Scenario: web-content-items/R12-S3 The names are those of the table, nouns, with two shortened short names
- **GIVEN** the UI language `en`, and in a second run `ru`
- **WHEN** the full and short names of the catalogue are read
- **THEN** in `en` they are (full / short) `theory` "Theory" / "Theory"; `image` "Image" / "Image"; `audio` "Audio" / "Audio"; `video` "Video" / "Video"; `link` "Link" / "Link"; `embed` "Embed" / "Embed"; `wordlist` "Word list" / "Vocab"; `gap-fill` "Gap fill" / "Gaps"; `dropdown` "List choice" / "List"; `gap-fill-word-box` "Gap fill with a word box" / "Words"; `test` "Multiple choice" / "Test"; `true-false` "True or false" / "T / F"; `numeric` "Number answer" / "Value"; `free-text` "Written answer" / "Text"; `matching` "Matching" / "Match"; `reorder` "Ordering" / "Order"; `sort` "Sorting into columns" / "Sort"; `label-pictures` "Picture labels" / "Labels"; `voice-recording` "Voice recording" / "Voice"; `photo-answer` "Photo answer" / "Photo"
- **AND** in `ru` they are (full / short) `theory` «Теория» / «Теория»; `image` «Изображение» / «Картинка»; `audio` «Аудио» / «Аудио»; `video` «Видео» / «Видео»; `link` «Ссылка» / «Ссылка»; `embed` «Вставка» / «Вставка»; `wordlist` «Список слов» / «Лексика»; `gap-fill` «Пропуски» / «Пропуски»; `dropdown` «Выбор из списка» / «Выбор»; `gap-fill-word-box` «Пропуски со списком слов» / «Слова»; `test` «Тест с вариантами» / «Тест»; `true-false` «Верно или неверно» / «Верно?»; `numeric` «Числовой ответ» / «Число»; `free-text` «Письменный ответ» / «Текст»; `matching` «Соответствие» / «Пары»; `reorder` «Расстановка по порядку» / «Порядок»; `sort` «Сортировка по столбцам» / «Группы»; `label-pictures` «Подписи к картинкам» / «Подписи»; `voice-recording` «Запись голоса» / «Голос»; `photo-answer` «Ответ фотографией» / «Фото»
- **AND** the short names "Value" (full name "Number answer") and «Картинка» (full name «Изображение») stand in place of "Number" and «Изображение», which did not fit the type column with a margin (R13-S1); a full name is never shortened

#### Scenario: web-content-items/R12-S4 The descriptions are one sentence each, with a final full stop
- **GIVEN** the UI language `en`, and in a second run `ru`
- **WHEN** the descriptions of the catalogue are read
- **THEN** in `en` they are `theory` "Explanation or text to read."; `image` "A picture with a caption."; `audio` "A recording to listen to, with an optional script."; `video` "A YouTube video."; `link` "A link to a page on another site."; `embed` "A Wordwall game or a LearningApps app inside the lesson."; `wordlist` "Words with translations the student can add to the dictionary."; `gap-fill` "The student types the missing words."; `dropdown` "The student picks the word for each gap from a list."; `gap-fill-word-box` "The student fills the gaps from a box of words."; `test` "Questions with one or more right options."; `true-false` "Statements the student marks true or false."; `numeric` "A question with a number as the answer."; `free-text` "The student writes an answer, the teacher reads it."; `matching` "The student matches left and right items."; `reorder` "The student puts words, sentences or letters in order."; `sort` "The student sorts words into columns."; `label-pictures` "The student gives each picture its label."; `voice-recording` "The student records the answer by voice."; `photo-answer` "The student sends photos of written work."
- **AND** in `ru` they are `theory` «Объяснение или текст для чтения.»; `image` «Картинка с подписью.»; `audio` «Запись для прослушивания, при желании с текстом.»; `video` «Видео с YouTube.»; `link` «Ссылка на страницу другого сайта.»; `embed` «Игра Wordwall или приложение LearningApps внутри урока.»; `wordlist` «Слова с переводом, которые ученик может добавить в словарь.»; `gap-fill` «Ученик вписывает пропущенные слова.»; `dropdown` «Ученик выбирает слово для каждого пропуска из списка.»; `gap-fill-word-box` «Ученик заполняет пропуски словами из набора.»; `test` «Вопросы с одним или несколькими верными вариантами.»; `true-false` «Утверждения, которые ученик отмечает верными или неверными.»; `numeric` «Вопрос, ответ на который число.»; `free-text` «Ученик пишет ответ, учитель читает его.»; `matching` «Ученик соотносит элементы левой и правой колонок.»; `reorder` «Ученик расставляет слова, предложения или буквы по порядку.»; `sort` «Ученик раскладывает слова по столбцам.»; `label-pictures` «Ученик подписывает каждую картинку.»; `voice-recording` «Ученик записывает ответ голосом.»; `photo-answer` «Ученик присылает фотографии письменной работы.»

#### Scenario: web-content-items/R12-S5 The 14 new type icons exist, match the icon table and are decorative
- **GIVEN** the shared icon set (web-client/R21) and the icon table that `icons.test.tsx` holds as its hand-made copy of the design-code icon table, with a row for each of t-video, t-link, t-embed, t-word-box, t-test, t-true-false, t-numeric, t-free-text, t-matching, t-reorder, t-sort, t-label-pictures, t-voice-recording, t-photo-answer besides the five type icons it already has (task 1.4 keeps the copy equal to `design-code.md`; the code-gate reviewer checks it by a grep of the 19 `t-*` names in both)
- **WHEN** a test of its own (a unit test) renders the 20 icons of the catalogue: the 14 new, the 5 existing and `book`, which `wordlist` reuses
- **THEN** the `t-*` rows of the table are exactly the icon names of the catalogue without `book`, `book` is checked on its own row, and the set holds one component for each row of the table and none beyond it, each of the 14 with the shared attributes (`viewBox` `0 0 20 20`, `fill="none"`, `stroke="currentColor"`, `stroke-width` 1.75, round caps and joins) and the shapes of its row, and no new icon package is used
- **AND** each icon is `aria-hidden="true"` with `focusable="false"` and has no title or accessible name
- **AND** each icon has the name its table row gives (`t-video`, `t-link`, `t-embed`, `t-word-box` for `gap-fill-word-box`, `t-test`, `t-true-false`, `t-numeric`, `t-free-text`, `t-matching`, `t-reorder`, `t-sort`, `t-label-pictures`, `t-voice-recording`, `t-photo-answer`; `dropdown` and `gap-fill` keep the existing `t-pick` and `t-type`) and no two codes of the catalogue share one (design-code "Icons": `t-*` are item types)

#### Scenario: web-content-items/R12-S6 The registry entries take their parts from the catalogue
- **GIVEN** the application's registry (a unit test), the UI language `en` and in a second run `ru`
- **WHEN** the entries of `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer` and `wordlist` are read
- **THEN** each entry's name keys, description key and icon are the catalogue's for its code, so the full name, short name and description are the texts of R12-S3 and R12-S4 ("Theory", "Theory", "Explanation or text to read."; "Gap fill", "Gaps", "The student types the missing words."; "List choice", "List", "The student picks the word for each gap from a list."; "Matching", "Match", "The student matches left and right items."; "Multiple choice", "Test", "Questions with one or more right options."; "Number answer", "Value", "A question with a number as the answer."; "Written answer", "Text", "The student writes an answer, the teacher reads it."; "True or false", "T / F", "Statements the student marks true or false."; "Ordering", "Order", "The student puts words, sentences or letters in order."; "Sorting into columns", "Sort", "The student sorts words into columns."; "Gap fill with a word box", "Words", "The student fills the gaps from a box of words."; "Video", "Video", "A YouTube video."; "Link", "Link", "A link to a page on another site."; "Embed", "Embed", "A Wordwall game or a LearningApps app inside the lesson."; "Picture labels", "Labels", "The student gives each picture its label."; "Image", "Image", "A picture with a caption."; «Изображение», «Картинка», «Картинка с подписью.» in `ru`; "Audio", "Audio", "A recording to listen to, with an optional script."; «Аудио», «Аудио», «Запись для прослушивания, при желании с текстом.» in `ru`; "Voice recording", "Voice", "The student records the answer by voice."; «Запись голоса», «Голос», «Ученик записывает ответ голосом.» in `ru`; "Photo answer", "Photo", "The student sends photos of written work."; «Ответ фотографией», «Фото», «Ученик присылает фотографии письменной работы.» in `ru`; "Word list", "Vocab", "Words with translations the student can add to the dictionary."; «Список слов», «Лексика», «Слова с переводом, которые ученик может добавить в словарь.» in `ru`)
- **AND** the keys of Theory and Gap fill stay `items.types.theory.*` and `items.types.gapFill.*`, those of the list choice are `items.types.dropdown.*`, those of the matching are `items.types.matching.*` and those of the multiple choice are `items.types.test.*` and those of the number answer are `items.types.numeric.*` and those of the written answer are `items.types.freeText.*` and those of the true or false are `items.types.trueFalse.*` those of the ordering are `items.types.reorder.*` and those of the sorting are `items.types.sort.*` and those of the word box are `items.types.gapFillWordBox.*` and those of the video are `items.types.video.*` and those of the link are `items.types.link.*` and those of the embed are `items.types.embed.*` and those of the picture labels are `items.types.labelPictures.*` and those of the image are `items.types.image.*` and those of the audio are `items.types.audio.*` and those of the voice recording are `items.types.voiceRecording.*` and those of the photo answer are `items.types.photoAnswer.*` and those of the word list are `items.types.wordlist.*`

#### Scenario: web-content-items/R12-S7 The picker shows the group names in both languages
- **GIVEN** the picker with an entry for a type of each of the five groups (a component test), in an English UI and in a second run in Russian
- **WHEN** the teacher opens the picker
- **THEN** the five group labels read "Material", "Gaps", "Questions", "Order and match", "Recorded answers" (Russian «Материал», «Пропуски», «Вопросы», «Порядок и соответствие», «Ответ записью») in the catalogue's order, each naming its list
- **AND** every entry shows its type's icon, its full name (600) and its description

#### Scenario: web-content-items/R12-S8 An item of a catalogue type with no registry entry still reads "Other"
- **GIVEN** a test registry with no entry for `photo-answer` (the application's registry has an entry for every catalogue type, so a test registry stands in, as R12-S9 uses one), and an item of the type `photo-answer`, which the catalogue names but that registry has no entry for, with the payload `{"text": "Pairs"}` (a component test)
- **WHEN** its row is shown and chosen
- **THEN** the row reads as R7-S3 says: an empty icon slot, the short name "Other" («Другое») and the text "Pairs", and the pane shows the head "Other item" alone
- **AND** the catalogue's name «Ответ фотографией» or "Photo answer" is shown nowhere for it

#### Scenario: web-content-items/R12-S9 A later type issue only adds its registry entry
- **GIVEN** a test registry of the entries of `theory` and `gap-fill` and, in a second run, one more entry for `video` made from the catalogue's parts for that code (a component test)
- **WHEN** the teacher opens the picker
- **THEN** the first run shows "Material" with "Theory" and "Gaps" with "Gap fill"
- **AND** the second run shows "Video" in "Material" after "Theory", with its catalogue description, its icon and no other change: no group, label, string or order was edited for it
- **AND** the application's registry holds the entries of `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer` and `wordlist` only, in that order, so no test entry reaches the production picker

### Requirement: R13 Short names, full names and group labels fit at 360 px and wider in both languages

Every type's short name SHALL fit on one line in the type column of an outline row, every full name with its description SHALL fit in a picker entry and every full name SHALL wrap in the editor head, in `en` and `ru`, at 360 CSS px and wider, with no overflow, no truncation and no word broken inside. The column widths (`--type-label-width`) and every other token are unchanged.

#### Scenario: web-content-items/R13-S1 Every short name fits the type column with a margin
- **GIVEN** the lesson page's outline row rendered for each of the 20 types by a test-only setup that registers all of them outside the production registry, in `en` and in `ru`, at 360 CSS px and at 1280 CSS px (a browser test)
- **WHEN** the row's type label is measured
- **THEN** every short name sits on one line (one line box high), its text width is at least 2 CSS px less than the column's width in that language, its text is not wider than its box and it has no word broken inside
- **AND** a name that fails this (the old "Number" in `en`, the old «Изображение» in `ru`) is shortened in the catalogue as R12-S3 says, never by a change of `--type-label-width`
- **AND** the margin is measured with the fonts of each Playwright project on its own machine, CI included: widths measured on macOS (for example "Theory" 42.6 of 48 px) are only a first measure, and a name that passes there but fails in CI is shortened as R12-S3 says

#### Scenario: web-content-items/R13-S2 Every full name with its description fits a picker entry
- **GIVEN** the picker rendered with an entry for each of the 20 types by the same test-only setup, in a course with a target language, in `en` and in `ru`, at 360 CSS px (the inline panel) and at 1280 CSS px (the popover)
- **WHEN** the entries are measured
- **THEN** no entry's text, icon or button overflows the panel, the panel has no horizontal scroll and the page has none, the full name and the description wrap only between words, and no word is split across two lines
- **AND** every entry keeps a height of at least `--control-height`

#### Scenario: web-content-items/R13-S3 The five group labels fit the panel
- **GIVEN** the picker of R13-S2 with its five group labels, in `en` and in `ru`, at 360 CSS px and at 1280 CSS px
- **WHEN** the labels are measured
- **THEN** each label is inside the panel without clipping or horizontal scroll, and «Порядок и соответствие» wraps between words when it must, never inside a word
- **AND** a label is no wider than its list, and its computed style is `--text-small`, `--weight-strong` and `--color-text-muted` (the values of the tokens)
- **AND** the distance between the boxes of two neighbouring groups equals `--space-block` and is larger than the distance between two entries of one group

#### Scenario: web-content-items/R13-S4 The test-only setup does not reach production
- **GIVEN** the production registry, the sources under `frontend/src` and the built application (`frontend/dist` after `npm run build`)
- **WHEN** the registry's codes are listed, the imports of `frontend/src` are read and `dist` is searched for the marker string of the fixture registry
- **THEN** the codes are `theory`, `gap-fill`, `dropdown`, `matching`, `test`, `numeric`, `free-text`, `true-false`, `reorder`, `sort`, `gap-fill-word-box`, `video`, `link`, `embed`, `label-pictures`, `image`, `audio`, `voice-recording`, `photo-answer` and `wordlist` only, and no file under `frontend/src` imports from `frontend/e2e/` (a unit test)
- **AND** the search of `dist` finds no marker (a grep step run after the build), so the fixture registry, which lives under `frontend/e2e/` and registers every catalogue type with a stub, is not part of the application bundle

#### Scenario: web-content-items/R13-S5 Every full name wraps in the editor head
- **GIVEN** the editor head of a title-less item of each of the 20 types, mounted through the same test-only setup (a stub editor), in `en` and in `ru`, at 360 CSS px and at 1280 CSS px (a browser test)
- **WHEN** the head's heading, which shows the full name (R1-S20), is measured
- **THEN** the full name is shown whole (no ellipsis, no clipping, its text no wider than its box), wraps only between words, and the head and the page have no horizontal scroll
- **AND** the type icon beside it keeps its size and does not overlap the text
