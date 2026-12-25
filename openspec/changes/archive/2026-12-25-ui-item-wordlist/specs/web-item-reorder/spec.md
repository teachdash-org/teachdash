# Spec Delta

## MODIFIED Requirements

### Requirement: R4 The picker, the preview and the pages

The picker SHALL list "Ordering" after "Matching" in the group "Order and match". The "How students see it" box and the lesson preview page SHALL show the `View` over its own state: nothing is sent, and the picks are lost on Discard and on another item. On the student page the `View` sits in the answer frame, with "Send" (R5, R6).

#### Scenario: web-item-reorder/R4-S1 The picker lists "Ordering" after "Matching" in the group "Order and match"
- **GIVEN** the lesson page of a course with no target language, with the application's registry, at 80rem and wider and at 360 CSS px, UI language `en`, and in a second run `ru` (a browser test and a component test over the registry)
- **WHEN** the teacher presses "Add item"
- **THEN** the group "Order and match" («Порядок и соответствие») lists "Ordering" (600, with the muted line "The student puts words, sentences or letters in order.", Russian «Расстановка по порядку» with «Ученик расставляет слова, предложения или буквы по порядку.») after "Matching" (600, with its muted line), each a native button with its type icon, `tReorder` for "Ordering", and the entries after "Ordering" are those of web-content-items R2-S2; the groups "Material", "Gaps" and "Questions" are as web-content-items R2-S2 says, "Questions" with its four entries
- **AND** at 360 CSS px the inline panel has no horizontal scroll and no clipped name or description in either language, and a pick of "Ordering" opens the draft of R1-S5 and sends nothing
- **AND** the Tab order through the picker is that of web-content-items R2-S20

#### Scenario: web-item-reorder/R4-S2 The preview follows the typed entries and keeps the picks while an entry's units are unchanged
- **GIVEN** a selected reorder item with the entries of R2-S1, in the editor at 80rem and wider (a component test, the preview delay passed), with "green" picked in exercise 1 of the preview
- **WHEN** the teacher types in the hint of entry 1, then changes the text of entry 2, then adds a word to entry 1, then checks "Letters (unscramble a word)", then presses "Down: Entry 1", and then clears the text of entry 2
- **THEN** after the preview delay the preview shows the current entries as `project` gives them (R1-S2): the hint change keeps the pick (the units are unchanged), the change of entry 2 keeps the pick of exercise 1, the added word drops the pick of exercise 1 (its list changed), the mode change shows the units in the letters look with no picks, and "Down" swaps the exercises so that the picks stay only where the entry at an index still has the same received units
- **AND** the entry cleared to under 2 units is left out of the preview, the caption "Exercise n" follows the entries shown, and the preview never shows the stored (correct) order of an entry with at least 2 distinct units (R1-S2)
- **AND** the preview holds no result, no mark and no Send; the shuffle of the preview may differ from the student's

#### Scenario: web-item-reorder/R4-S3 The preview of an empty or incomplete item and the resets
- **GIVEN** a selected reorder item whose entries have every text cleared by the teacher, in a second run one complete entry and one entry with one unit, and in a third run a draft with whatever is typed
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box and no group, the second shows the one complete entry only (with no caption), and the preview of a draft shows the muted line of web-content-items R15-S2 and no box, whatever is typed
- **AND** in further runs with a pick made, the picks are cleared by a confirmed "Discard changes", by "Load saved version" (web-content-items R8-S17) and by opening another item, including another reorder item: the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-reorder/R4-S4 The lesson preview page shows the exercises and sends nothing
- **GIVEN** a lesson with a reorder item of two entries (the mode `sentences`), a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher places a unit in each exercise, takes one back and presses "Start again"
- **THEN** the item shows its title when it has one, the instruction line, and each exercise with its line, hint, units and "Start again" in the reading column, the units in the order `project` gives them, and the page mounts the `View` for this type where it showed "This item cannot be shown yet." before
- **AND** no request is sent for the presses, nothing but the hidden status of R3-S9 is announced, there is no form and no button of the item besides the unit buttons and "Start again", and the DOM holds no `data-*` attribute that tells the correct order

#### Scenario: web-item-reorder/R4-S5 A student sees the answer form with the exercises and Send
- **GIVEN** the application's registry and a student's lesson page holding a reorder item (its `content` the student's shape `{"mode": "words", "entries": [{"units": [...], "hint": ...}, ...]}` as the backend gives it, the units already shuffled, and in another item the mode `letters`), a theory item and an item of an unregistered type, in a component test over a stubbed lesson in `en` and in `ru`, and a browser test at 360 CSS px (the phone projects set the viewport to 360) and at 1280 CSS px (the item column measured in this change: 336 CSS px at 360 and 640 at 1280)
- **WHEN** the page is shown and the student places and takes back units
- **THEN** each reorder item is one form that shows its units in exactly the order received (the `View` never shuffles or sorts them), the line, the hint, "Start again" and one "Send" button (web-student-content R4-S1), since its entry has an `AnswerResult`; the picks are shown in the line, and no request is sent for them
- **AND** the wrap follows the rule of R3-S11 read from the DOM in the run, with no horizontal scroll, and no scenario asserts a wrap count
- **AND** since #537 the student sees the answer form with "Send"; the line "This item cannot be shown yet." is not shown for this type, the unregistered item keeps its muted line and the theory item is shown as usual
