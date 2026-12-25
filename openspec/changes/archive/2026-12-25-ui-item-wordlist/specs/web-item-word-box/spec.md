# Spec Delta

## MODIFIED Requirements

### Requirement: R4 The picker, the preview and the pages

The picker SHALL list "Gap fill with a word box" after "List choice" in the group "Gaps". The "How students see it" box and the lesson preview page SHALL show the `View` over its own state: nothing is sent, and the picks are lost on Discard and on another item. On the student page the `View` sits in the answer frame, with "Send" (R5, R6).

#### Scenario: web-item-word-box/R4-S1 The picker lists "Gap fill with a word box" after "List choice" in the group "Gaps"
- **GIVEN** the lesson page of a course with no target language, with the application's registry, at 80rem and wider (a viewport height set by the test, high enough that the panel does not scroll inside in either language; no assertion depends on the number) and at 360 CSS px, UI language `en`, and in a second run `ru` (a browser test and a component test over the registry); for information the picker panel with eleven entries measured 765.9 CSS px high in `en` and 802.2 in `ru` at 320 CSS px wide, the word-box row 66.8, so at 1280 x 720 (704 usable) the panel scrolls inside by the rule of web-content-items R2-S4 in both languages, and the entries added since, "Video", "Link", "Embed" and "Picture labels", only add to it
- **WHEN** the teacher presses "Add item"
- **THEN** the group "Gaps" («Пропуски») lists "Gap fill with a word box" (600, with the muted line "The student fills the gaps from a box of words.", Russian «Пропуски со списком слов» with «Ученик заполняет пропуски словами из набора.») after "List choice", each a native button with its type icon, `tWordBox` for this entry (the existing icon of R1-S7); the other groups and their entries are as web-content-items R2-S2 says
- **AND** at 360 CSS px the inline panel has no horizontal scroll and no clipped name or description in either language, and a pick of "Gap fill with a word box" opens the draft of R1-S5 and sends nothing
- **AND** the Tab order through the picker is that of web-content-items R2-S20, the entry coming after "List choice" and before "Multiple choice"

#### Scenario: web-item-word-box/R4-S2 The preview follows the typed item and keeps the placements while the received box is unchanged
- **GIVEN** a selected word-box item with the payload of R2-S1, in the editor at 80rem and wider (a component test, the preview delay passed), with "dog" placed in the first gap in the preview
- **WHEN** the teacher types a letter into the text before the first gap, then adds a text after the last gap, then changes the answer `cat` to `cats`, then adds the extra word `fox`, then clears the text and the extra words
- **THEN** after the preview delay the preview shows the current item as `project` gives it (R1-S2): the typed text before the first gap keeps the placement (the received box is the same list), the added text after the last gap keeps it, the changed answer drops every placement and the pick (the received box changed, R3-S13), the added extra word drops them too, and the cleared text leaves no usable content, so the preview shows the muted line of R3-S14
- **AND** the preview never shows an answer as the answer of a gap: it holds the words in one box (R1-S2), with no result, no mark and no Send; the shuffle of the preview may differ from the student's

#### Scenario: web-item-word-box/R4-S3 The preview of an empty or incomplete item and the resets
- **GIVEN** a selected word-box item whose payload is `{"segments": [], "extraWords": []}` (the texts cleared by the teacher), in a second run a text with one gap and no extra words, and in a third run a draft with whatever is typed
- **WHEN** the preview is shown
- **THEN** the first run shows the muted line "The text appears here as students will see it." («Здесь появится текст так, как его увидят ученики.») in the box and no gap, the second shows the box of one word and one gap, and the preview of a draft shows the muted line of web-content-items R15-S2 and no box, whatever is typed
- **AND** in further runs with a word placed, the placement is cleared by a confirmed "Discard changes", by "Load saved version" (web-content-items R8-S17) and by opening another item, including another word-box item: the preview is keyed by the item id and its resets, as the preview of a gap-fill item is (web-content-items R11-S3)

#### Scenario: web-item-word-box/R4-S4 The lesson preview page shows the text and the box and sends nothing
- **GIVEN** a lesson with a word-box item of three gaps and two extra words, a theory item and a log of every request the page makes, the lesson preview page (web-content-items R21, R22) at 1280 CSS px and at 360 CSS px, UI language `en`
- **WHEN** the page is shown and the teacher picks a word, puts it in a gap, empties the gap, fills two gaps and presses "Start again"
- **THEN** the item shows its title when it has one, the instruction line, the word box, the text with its gaps and "Start again" in the reading column, the box in the order `project` gives it, and the page mounts the `View` for this type where it showed "This item cannot be shown yet." before
- **AND** no request is sent for the presses, nothing but the hidden status of R3-S9 is announced, there is no form and no button of the item besides the box words, the gaps and "Start again", and the DOM holds no `data-*` attribute that tells which word belongs to which gap

#### Scenario: web-item-word-box/R4-S5 A student sees the answer form with the View and Send
- **GIVEN** the application's registry and a student's lesson page holding a word-box item (its `content` the student's shape `{"segments": [...], "wordBox": [...]}` as the backend gives it, the box already sorted and shuffled), a theory item and an item of an unregistered type, in a component test over a stubbed lesson in `en` and in `ru` with no stored answer, and a browser test at 360 CSS px (the phone projects set the viewport to 360) and at 1280 CSS px (the item column measured in this change: 336 CSS px at 360 and 640 at 1280)
- **WHEN** the page is shown and the student picks, puts and empties words
- **THEN** the word-box item is one form holding the instruction line, its box in exactly the order received (the `View` never shuffles or sorts it), the text with its gaps, "Start again" and one "Send" button (web-student-content R4-S1), since its entry has an `AnswerResult`; the filled gaps are shown in the text, and no request is sent for them
- **AND** at 360 and at 1280 CSS px the box wraps by the rule of R3-S10 read from the DOM in the run, with no horizontal scroll, and no scenario asserts a wrap count
- **AND** the preview boxes and the lesson preview page keep their local `View` with no Send (R4-S2 to R4-S4); the line "This item cannot be shown yet." is not shown for this type, the unregistered item keeps its muted line and the theory item is shown as usual
