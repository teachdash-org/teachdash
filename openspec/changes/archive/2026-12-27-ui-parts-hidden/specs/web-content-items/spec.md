## MODIFIED Requirements

### Requirement: R22 The preview page shows the lesson through the registry views with local state only

The preview page SHALL show the lesson as students see it (web-student-content R3): parts not hidden are `h2` sections, their items not hidden from students have title and registry `View` over the saved `project(payload)`, in the course language, without `onAnswer`: local state only, no Send, result or answer request. A notice SHALL say nothing is saved or sent, and a line that hidden parts are left out. It SHALL show loading, error, not-found, empty and unsupported states, and fit a phone.

#### Scenario: web-content-items/R22-S1 The saved lesson is shown in order through the registry views
- **GIVEN** the lesson "Present Simple" of the course "English B1" with the part "Warm-up" holding a theory item titled "Hello" (text "Say **hello**.") and the part "Practice" holding an untitled gap-fill item (text "I have a ", gap with the accepted answer "cat", text "."), the editor of the lesson page open on the theory item with an unsaved change, and in a second run the UI language `ru` with the Cyrillic lesson "Простое настоящее" and a gap-fill item whose accepted answer is «кот»
- **WHEN** the teacher opens the preview page from the "Preview" link
- **THEN** the `h1` is "Present Simple", the sections "Warm-up" and "Practice" are `h2` headings in the order the parts request returned, and each item stays in its part in the order the items request returned
- **AND** the theory item shows an `h3` "Hello" and its Markdown rendered by its `View`, the unsaved change is not shown (the saved text is), the gap-fill item shows no heading and its text with one input "Gap 1" («Пропуск 1» in the second run), and no accepted answer appears in the page's text, in an input value or in an attribute of its DOM
- **AND** the requests sent are the course, the lesson list, the parts list and one items request per part, each once, no request to `/api/student/` and no answers request

#### Scenario: web-content-items/R22-S2 The page is the reading column with the back link, the notice and no side panel
- **GIVEN** the preview page loaded at 1280 and at 1920 CSS px, UI language `en`, with a gap-fill item and a theory item
- **WHEN** it is shown
- **THEN** the page area beside the rail is white (`--color-surface`), the text column is `--reading-width` (40rem) wide and centred in it at `--text-reading` on `--line-height-reading`, and no lesson tree, side panel or progress bar is shown
- **AND** the order in the column is the back link, the `h1`, the notice, the parts; the part headings are `--text-large` at weight 600 and the item titles `--text-reading` at weight 600, as web-student-content/R3-S11 says
- **AND** the page has one `main`, one `h1`, `h2` for parts and `h3` for titled items, and the rail item "Courses" has `aria-current="page"`

#### Scenario: web-content-items/R22-S3 One neutral notice says what the preview is
- **GIVEN** the preview page, UI language `en`, and in a second run `ru`
- **WHEN** it is shown loading, loaded, with no part, and with the load error of R22-S8
- **THEN** one notice with the `info` icon and `role="status"` stands under the `h1` and reads "Preview: this is how students see the lesson. What you enter here is not saved or sent." («Предпросмотр: так урок видят ученики. Всё, что вы вводите здесь, не сохраняется и не отправляется.» in Russian), in the neutral banner look with no shadow
- **AND** the notice holds exactly that text and no other sentence, and the not-found state of R22-S9 shows no notice

#### Scenario: web-content-items/R22-S4 A typed answer stays local and nothing is sent
- **GIVEN** the preview page with a gap-fill item of two gaps, a log of every request the page makes (`fetch`, XHR and `sendBeacon`, from the first paint to the end of the run, the `/api/student/` and answers paths included), and the lesson also holding a theory item
- **WHEN** the teacher types "cat" into "Gap 1", presses Enter in the field, and types a second value into "Gap 2"
- **THEN** both inputs hold what was typed, and `main` holds no `form`, no button "Send" or "Sending…", no result line or mark, no right-answer text and no live region other than the notice, whose text is unchanged
- **AND** the request log holds no entry after the page has loaded
- **AND** after a reload the inputs are empty again

#### Scenario: web-content-items/R22-S5 Empty lesson, empty part and an untitled item
- **GIVEN** a lesson with no part, in a second run a lesson with a part holding no item, and in a third run a part holding an item whose title is empty
- **WHEN** the preview page is shown
- **THEN** the lesson with no part shows under the notice the muted `--text-base` line "This lesson has no content yet." (Russian «В этом уроке пока нет материалов.») and no list or button
- **AND** the empty part shows its `h2` and under it the muted line "Nothing in this part yet." (Russian «В этой части пока ничего нет.»), and the untitled item shows no heading element

#### Scenario: web-content-items/R22-S6 An item of an unregistered type is a muted line
- **GIVEN** a lesson holding an item of a type with no registry entry, titled "Odd", followed by a theory item, and in a second run the registered type `theory`
- **WHEN** the preview page is shown
- **THEN** the unregistered item shows its `h3` "Odd" and under it the muted `--text-base` line "This item cannot be shown yet." (Russian «Этот элемент пока нельзя показать.») in the UI language, with no control
- **AND** the theory item after it is shown as usual

#### Scenario: web-content-items/R22-S7 A `project` or a `View` that throws does not take the page down
- **GIVEN** a registry with an entry whose `project` throws, one whose `View` throws, and the working theory entry, a lesson holding one item of each, and a gap-fill item whose payload is `null`
- **WHEN** the preview page is shown
- **THEN** each item that throws shows its title and the line "This item cannot be shown yet." and the other items are shown as usual, with the `h1`, the notice and the back link still there
- **AND** `project` runs inside the item's boundary, so the throw of one item does not reach another, and nothing of the item's content is written to the console or a log (constitution section 5)

#### Scenario: web-content-items/R22-S8 Loading and a failed load with "Try again"
- **GIVEN** the course, lesson list and parts requests held, in a second run the parts request failing with a server error, in a third run the lesson list answering 200 with a body that is not a list, and in a fourth run only the course request failing with a server error while the lesson list and the parts answer
- **WHEN** the teacher opens the preview page
- **THEN** while held the `h1` (the router-state title, else "Lesson") and the notice are shown with the plain loading text "Loading…" under them, and no part, no item, no empty text and no error text
- **AND** in the second and third runs an alert "The parts could not be loaded." and a separate secondary "Try again" button are shown under the notice, with no part
- **AND** while the retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry shows the lesson and a failed retry keeps the alert; when the teacher has not moved focus meanwhile, a success moves it to the `h1` and a failure keeps it on "Try again"
- **AND** in the fourth run the page shows the lesson as in R22-S1 with no alert (a course failure other than 404 is tolerated, as on the lesson page), the phone parent line reads "Course" («Курс»), the `View` of each item receives no content language (an empty `lang`), the item's text and inputs carry no `lang` attribute, not even an empty one, so they inherit the document's UI language, and the code names no language (constitution section 9)

#### Scenario: web-content-items/R22-S9 A missing lesson shows the teacher's not-found state
- **GIVEN** a lesson list that does not hold the lesson `l1`, in a second run the parts request answering 404, in a third run the course request answering 404, in a fourth run a retry that answers 404, and in a fifth run, on the real backend with two teachers, teacher B opening the address of teacher A's course and lesson, and in a sixth run B opening A's lesson id under B's own course id
- **WHEN** the teacher opens the preview page
- **THEN** in every run the `h1` reads "Lesson" (Russian «Урок»), also when the title came in the router state, and in the fifth and sixth runs no title, part or item of A's lesson appears anywhere in the page, a danger status message "This lesson could not be found. Go back to the course and pick another lesson." with `role="alert"` and a link "Go to the course" to `/teacher/courses/c1` are shown, with no notice, no part and no item
- **AND** the back link above the `h1` stays at 1024 CSS px and wider, and in the fourth run, when the teacher has not moved focus meanwhile, focus is on the `h1`

#### Scenario: web-content-items/R22-S10 One part's items fail or load slowly while the others show
- **GIVEN** a lesson with three parts, the items request of the second held, in a second run answering 500, in a third run the items request of the third answering 404 while the parts list read again no longer holds that part, in a fourth run the same 404 while the parts list read again answers 404, in a fifth run the "Try again" of the second part ending with that part gone from the parts list read again, and in a sixth run the "Try again" of the second part answering 404 while the parts list read again still holds it
- **WHEN** the teacher opens the preview page
- **THEN** the first part shows its items, the second shows its `h2` and "Loading…" under it until its request answers, and the page shows no whole-page error
- **AND** in the second run the second part shows an alert "The items could not be loaded." with its own "Try again", the other parts stay as they are, while its retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it, and a successful "Try again" shows the items of that part and, when the teacher has not moved focus meanwhile, moves focus to that part's `h2` (`tabindex="-1"`), never to `<body>`
- **AND** in the third run an items request answered 404 makes the page read the parts list again (as the lesson page does, R1-S38): the part is dropped, the other parts stay as they are and the page shows no error
- **AND** in the fourth run the parts list read again answers 404, so the lesson is gone and the page shows the not-found state of R22-S9
- **AND** in the fifth run the pressed "Try again" and its part are gone, so, when the teacher has not moved focus meanwhile, focus goes to the page `h1` (a named target, never `<body>`)
- **AND** in the sixth run the part stays failed with its alert and its "Try again", which keeps focus when the teacher has not moved it meanwhile; no focus move happens

#### Scenario: web-content-items/R22-S11 The content language is the course's target language, else its instruction language
- **GIVEN** the course request returns `instructionLanguage` `ru` and `targetLanguage` `en`, in a second run `targetLanguage` `null`, and the UI language is `en`
- **WHEN** the preview page is shown with a gap-fill item and a theory item
- **THEN** in the first run the `View` of each item receives the `lang` `en` and the item's text and inputs carry `lang="en"`, while the notice, the headings and the controls carry the UI language, and in the second run the `lang` is `ru`
- **AND** the code names no language: the two codes come from the course response (constitution section 9)
- **AND** when the course request failed with a server error there is no course language: the `View` receives no content language (an empty `lang`) and the item's text and inputs carry no `lang` attribute, not even an empty one (R22-S8)

#### Scenario: web-content-items/R22-S12 The preview fits a phone screen in both languages
- **GIVEN** a lesson with a 200-character title without spaces, a part title of 100 characters, a gap-fill item of 25 gaps and a text segment of 500 letters with no space, a theory item with a formula, a wide table and a long word, in `en` and in `ru`
- **WHEN** the preview page is shown 360 and 320 CSS px wide with the tab bar below
- **THEN** the titles, the notice and the long word wrap and are not clipped, the inputs wrap with the text, and the page has no horizontal scroll
- **AND** the title bar shows the back button and the parent line, and a focused gap input is not hidden by the tab bar (WCAG 2.4.11)

#### Scenario: web-content-items/R22-S13 A retry on the preview leaves focus where the teacher moved it
- **GIVEN** the preview page whose load failed (first two runs) or whose one part's items failed (last two), with the retried requests held: the page load answering with the lesson in one run and 404 in a second; one part's items answering 200 in a third, and in a fourth 404 while the parts list read again no longer holds that part
- **WHEN** the teacher presses "Try again" (of the page in the first two runs, of the part in the others), moves focus to the back link above the `h1` while the request runs, and the answer then arrives
- **THEN** focus stays on the back link
- **AND** the first run shows the lesson, the second the not-found state of R22-S9, the third that part's items, and the fourth the other parts without that part

#### Scenario: web-content-items/R22-S14 Items hidden from students are left out of the preview
- **GIVEN** the lesson with the part "Warm-up" holding a theory item titled "Hello" and a hidden theory item titled "Teacher note" (text "Do not read aloud."), followed by the part "Notes" whose only item is hidden, titled "Answers" (text "Key: cat."), and then the part "Practice" with an item that is not hidden
- **WHEN** the teacher opens the preview page, and in a second run presses "Try again" of a part whose items failed and whose retry answers with one item hidden and one not
- **THEN** neither the hidden titles nor their texts are anywhere in the page's DOM, in text or in an attribute, and in the second run the retried part shows only the item that is not hidden
- **AND** the part "Notes" keeps its `h2` and shows "Nothing in this part yet.", the other parts and items keep their order, and the requests are those of R22-S1
- **AND** the lesson page of the same lesson still lists the hidden items, with their badge (R23)

#### Scenario: web-content-items/R22-S15 Hidden parts are left out with one line
- **GIVEN** a lesson with a visible part "Warm-up", a hidden part "Page 1" with items (one request of its items failing in a second run) and a visible empty part "Notes", in `en` and in `ru`
- **WHEN** the preview page is shown
- **THEN** one muted line "Hidden parts are not shown here." («Скрытые части здесь не показаны.») stands under the notice, with no live region role
- **AND** neither the title, the items nor an alert of "Page 1" is in the page's DOM, "Warm-up" and "Notes" keep their order, "Notes" shows "Nothing in this part yet.", and the requests are those of R22-S1

#### Scenario: web-content-items/R22-S16 All parts hidden, and none
- **GIVEN** a lesson whose parts are all hidden, and in a second run a lesson with no hidden part
- **WHEN** the preview page is shown
- **THEN** the first shows the line "Hidden parts are not shown here." and then "This lesson has no content yet."
- **AND** the second has no such line, also while loading and with the load error

#### Scenario: web-content-items/R22-S17 A part shown elsewhere appears after a reload
- **GIVEN** the preview page loaded with a hidden part, which another tab then shows
- **WHEN** the page stays open, and is then reloaded
- **THEN** before the reload the part is still left out
- **AND** after it the part and its items are shown and the line is gone
