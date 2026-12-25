# Spec Delta

## MODIFIED Requirements

### Requirement: R4 The picker, the preview and the pages

The picker SHALL list "Sorting into columns" after "Ordering" in the group "Order and match". The "How students see it" box and the lesson preview page SHALL show the `View` over its own state: nothing is sent, and the picks are lost on Discard and on another item. On the student page the `View` sits in the answer frame, with "Send" (R5, R6).

#### Scenario: web-item-sort/R4-S1 The picker lists "Sorting into columns" after "Ordering" in the group "Order and match"
- **GIVEN** the lesson page of a course with no target language, with the application's registry, at 80rem and wider (a viewport of 1280 x 800 set by the test, so no assertion depends on the panel's inner scroll) and at 360 CSS px, UI language `en`, and in a second run `ru` (a browser test and a component test over the registry); for information the picker panel with ten entries measured 699.1 CSS px high in `en` and 735.5 in `ru` at 320 CSS px wide, so in `ru` at 1280 x 720 (704 usable) it scrolls inside by the rule of web-content-items R2-S4
- **WHEN** the teacher presses "Add item"
- **THEN** the group "Order and match" («Порядок и соответствие») lists "Sorting into columns" (600, with the muted line "The student sorts words into columns.", Russian «Сортировка по столбцам» with «Ученик раскладывает слова по столбцам.») after "Ordering", each a native button with its type icon, `tSort` for "Sorting into columns"; the groups before it and their entries are as web-content-items R2-S2 says, "Questions" with its four entries
- **AND** at 360 CSS px the inline panel has no horizontal scroll and no clipped name or description in either language, and a pick of "Sorting into columns" opens the draft of R1-S5 and sends nothing
- **AND** the Tab order through the picker is that of web-content-items R2-S20, the entry after "Sorting into columns" being "Picture labels"

#### Scenario: web-item-sort/R4-S2 The preview follows the typed columns and keeps the placements while the words are unchanged
- **GIVEN** a selected sort item with the columns of R2-S1, in the editor at 80rem and wider (a component test, the preview delay passed), with "cat" placed in the first column in the preview
- **WHEN** the teacher types in the title of column 1, then adds a word to column 2, then presses "Add column", then places a word in the preview, then presses "Down: Column 1", then clears the title of column 2, and then clears the words of every column
- **THEN** after the preview delay the preview shows the current columns as `project` gives them (R1-S2): the title change keeps the placement (the received words are unchanged), the added word drops every placement (the received list changed, R3-S14), the added column keeps the new placement (the words are unchanged), "Down" swaps the headings and a placement stays at its column's index, a blank title reads "Column 2" («Столбец 2»), and the cleared words leave no usable content, so the preview shows the muted line of R3-S15
- **AND** the preview never shows the stored grouping as a word-to-column mapping: it holds the words in one bank (R1-S2), with no result, no mark and no Send; the shuffle of the preview may differ from the student's

#### Scenario: web-item-sort/R4-S3 The preview of an empty or incomplete item and the resets
- **GIVEN** a selected sort item whose columns are `{"", []}` and `{"", []}` (the texts cleared by the teacher), in a second run two titled columns with one word, and in a third run a draft with whatever is typed
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box and no group, the second shows the bank of one word and the two columns, and the preview of a draft shows the muted line of web-content-items R15-S2 and no box, whatever is typed
- **AND** in further runs with a word placed, the placement is cleared by a confirmed "Discard changes", by "Load saved version" (web-content-items R8-S17) and by opening another item, including another sort item: the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-sort/R4-S4 The lesson preview page shows the columns and sends nothing
- **GIVEN** a lesson with a sort item of three columns, a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher picks a word, places it, takes it back, places two words and presses "Start again"
- **THEN** the item shows its title when it has one, the instruction line, the bank and the columns with their count, "Put here" and "Start again" in the reading column, the words in the order `project` gives them, and the page mounts the `View` for this type where it showed "This item cannot be shown yet." before
- **AND** no request is sent for the presses, nothing but the hidden status of R3-S8 is announced, there is no form and no button of the item besides the word buttons, "Put here" and "Start again", and the DOM holds no `data-*` attribute that tells which column a word belongs to

#### Scenario: web-item-sort/R4-S5 A student sees the answer form with the View and Send
- **GIVEN** the application's registry and a student's lesson page holding a sort item (its `content` the student's shape `{"titles": [...], "words": [...]}` as the backend gives it, the words already sorted and shuffled), a theory item and an item of an unregistered type, in a component test over a stubbed lesson in `en` and in `ru` with no stored answer, and a browser test at 360 CSS px (the phone projects set the viewport to 360) and at 1280 CSS px (the item column measured by the sort change: 336 CSS px at 360 and 640 at 1280)
- **WHEN** the page is shown and the student picks, places and takes back words
- **THEN** the sort item is one form holding the instruction line, its words in exactly the order received (the `View` never shuffles or sorts them), the columns in the order of the titles with their count and "Put here", "Start again" and one "Send" button (web-student-content R4-S1), since its entry has an `AnswerResult`; the placements are shown in the columns, and no request is sent for them
- **AND** at 360 CSS px the columns are stacked and at 1280 CSS px two across (R3-S10), the wrap follows the rule of R3-S11 read from the DOM in the run, with no horizontal scroll, and no scenario asserts a wrap count
- **AND** the preview boxes and the lesson preview page keep their local `View` with no Send (R4-S2 to R4-S4); the line "This item cannot be shown yet." is not shown for this type, the unregistered item keeps its muted line and the theory item is shown as usual
