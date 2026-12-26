## MODIFIED Requirements

### Requirement: R5 The student sends a sort answer

On the student page the `View` of `sort` SHALL be controlled by the answer frame (`answer`, `onAnswer`, `disabled`, `errors`) over `string[][]`: per stored column, its placed words. "Send" sends `{answer: value}` once every word is in a column; else every loose word is marked under one shared message and the first takes focus, with no request. A 400 at `answer[i]` names column `i` and shows at that column.

#### Scenario: web-item-sort/R5-S1 The controlled View shows the words of the answer and reports each change
- **GIVEN** the `View` of R3-S1 (the first content; a component test) with `answer` `[["cat"], []]`, `onAnswer`, `disabled` false and `errors` `{}`, UI language `en`, in a second run `ru`
- **WHEN** it is shown, the student picks "dog" and presses "Put here: Fruit", presses "cat" in "Animals", presses "Start again", picks "pear", and then `disabled` becomes true
- **THEN** "cat" stands in "Animals" and "pear", "apple", "dog" in the bank, from `answer` alone: with `answer` static the placing calls `onAnswer` with `[["cat"], ["dog"]]`, the take-back with `[[], []]` and "Start again" with `[[], []]` (one list per column, the words as text, in the order of the placing), the `View` keeps showing `answer` until the parent changes it, and a pick alone calls nothing
- **AND** once `disabled` is true every button is natively disabled and the pick of "pear" stays shown
- **AND** with the parent passing each report back, the placements, the focus target and the status of every action are those of R3-S2 to R3-S6, R3-S8, R3-S9 and R3-S16
- **AND** `answer` missing shows every word in the bank, and the `View` reports `[[], []]` when it mounts, so a first Send never posts `{answer: undefined}`; an `answer` that already fits causes no report; a press made before that report is not overwritten by it, and a report writes no status and moves no focus
- **AND** without `onAnswer` it keeps its own state as R3 says, whatever the other props

#### Scenario: web-item-sort/R5-S2 An answer that does not fit the content is fitted by word text and reported
- **GIVEN** the `View` of R3-S1 (the first content; a component test) with `onAnswer`, over these values of `answer`: `[["cat", "bird", "cat"], ["cat", "dog"]]`; `[["cat"]]`; `[["cat"], ["dog"], ["pear"]]`; `[null, ["apple"]]`; `[["pear", 5], "x"]`; and in a further run an `answer` `[["cat"], ["dog"]]` that fits with "apple" picked, after which the word "cat" of the content becomes "cats"; and in another run three columns holding `[["cat"], ["dog"], ["pear"]]`, after which the second column is removed with the words unchanged
- **WHEN** the `View` is shown, and re-rendered in the two further runs
- **THEN** the first value shows "cat" in "Animals" and "dog" in "Fruit" and reports `[["cat"], ["dog"]]` (an unknown word is dropped, a repeated one is kept at its first place); the second reports `[["cat"], []]` and the third `[["cat"], ["dog"]]` with "pear" in the bank (lists are padded or trimmed to the column count); the fourth reports `[[], ["apple"]]` (a `null` list is an empty column) and the fifth `[["pear"], []]`
- **AND** in the run with the changed word the pick is dropped, "dog" stays in "Fruit", "cats" is in the bank and `[[], ["dog"]]` is reported, so a word that no longer exists is never sent
- **AND** in the run with the removed column `[["cat"], ["pear"]]` is reported and "dog" returns to the bank (the removed column is found by its title, the limit of R3-S14)

#### Scenario: web-item-sort/R5-S3 Send sends one list of words per column, and only "Send" sends
- **GIVEN** a lesson with a sort item of the columns "Animals" (`cat`, `dog`) and "Fruit" (`apple`, `pear`), and a student who has placed `cat` and `dog` in "Animals" and `apple` and `pear` in "Fruit" in that order, and in a second run all four words in "Animals" (a component test over stubbed requests, and Playwright against the real backend)
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": [["cat", "dog"], ["apple", "pear"]]}` (the entry has no `answerBody`; one list per column in stored order, the words in the order of the placing), and in the second run the second list is `[]`
- **AND** the page sends nothing else for another item, the 200 is followed by one `GET .../answers`, and with the real backend the answer is stored and read back as the same arrays
- **AND** the word buttons, "Put here" and "Start again" are `type="button"` with no key handler: Enter and Space on them act as a press and never send the form, and only the "Send" button does
- **AND** Tab visits the bank words, then per column its enabled "Put here" and its placed words, then "Start again" when enabled, then "Send" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15, which also gives the order after a right answer, with no "Send"); no message, row, live region or unmarked column is a tab stop

#### Scenario: web-item-sort/R5-S4 Loose words stop the send, every one is marked under one message, and the first takes focus
- **GIVEN** a sort item of R3-S1's first content with nothing placed, a log of every request, UI language `en`, in a second run `ru`, and in a third run "cat" placed (a component test; the border in a browser test); and the `check` of the entry in a unit test over `undefined`, `[null, ["cat"]]`, a value with every word placed, and a corrupt content
- **WHEN** the student presses "Send" from the keyboard
- **THEN** no request is sent; every word of the bank has the strong danger border (`--border-width-strong`, `--color-danger-text`, the padding reduced so its size does not change, kept under hover), `aria-invalid="true"` and `aria-describedby` naming the one message, its name unchanged; no column is marked
- **AND** under the bank stands one message "Put this word in a column." (Russian «Положите это слово в столбец.»), once however many words are marked, with the alert icon and no `role="alert"`; focus is on "pear", the first loose word; "Send" keeps its label and is enabled, no banner is shown and the result live region is not written
- **AND** in the third run "pear", "apple" and "dog" are marked and "cat" is not
- **AND** `check` returns `REQUIRED` under the index of each loose word in the content's word order as shown (all four for `undefined`, the other three for the second value), nothing when every word is placed, and nothing, without throwing, for the corrupt content

#### Scenario: web-item-sort/R5-S5 A word's mark clears when it is placed, and no mark returns before the next Send
- **GIVEN** the refused send of R5-S4 with the four words marked (a component test)
- **WHEN** the student picks "pear", places it in "Animals", presses "Start again", places the four words, takes "dog" back, and presses "Send"
- **THEN** the pick clears no mark, and the picked marked word keeps the accent fill under the danger border (in a browser test: its background is that of a picked unmarked word and its border the strong danger border); placing "pear" removes its mark only and the message stays for the other three; "Start again" returns "pear" to the bank unmarked while the other three stay marked
- **AND** when the last marked word is placed the message is gone, and "dog" taken back is not marked again
- **AND** the next "Send" marks "dog" only, shows the message and focuses "dog", also when the same codes repeat, with no request and no banner

#### Scenario: web-item-sort/R5-S6 While busy or held the View is disabled and focus comes back
- **GIVEN** a sort item with every word placed, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held, in a third run the stored answers failing to load (web-student-content R4-S14), (a component test; the look in a browser test)
- **WHEN** the student presses "Send", and in the first runs a second submit of the form is dispatched in code while the first is in flight
- **THEN** every bank word, placed word, "Put here" and "Start again" is natively disabled with `--opacity-disabled` and `cursor: not-allowed` and no change of border under a hover, the placements stay shown, "Send" reads "Sending…" (Russian «Отправка…») with its width kept (web-student-content R4-S5), and one `PUT` only is sent
- **AND** after the re-read the controls are enabled again as R3 says, with the same placements, and focus is on "Send" when it had it at the send
- **AND** the third run shows every word, "Put here", "Start again" and "Send" natively disabled and a press sends nothing

#### Scenario: web-item-sort/R5-S7 A 400 at a column is shown at that column, not at a word
- **GIVEN** a sort item with every word placed and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[1]", "code": "INVALID_TYPE"}]` (a component test), in a second run `[{"field": "answer[1]", "code": "NO_SUCH_CODE"}]` and in a third `[{"field": "answer[1]", "code": "TOO_LONG"}]`
- **WHEN** the student sends, and in the first run then picks nothing, takes a word out of "Animals" and presses "Start again"
- **THEN** each column named by the errors has `tabindex="-1"`, `aria-invalid="true"`, `aria-describedby` naming its message and the strong danger border (its size unchanged), with the message below its box: "These words are not valid here. Reload the lesson and place the words again." (Russian «Эти слова здесь недопустимы. Загрузите урок заново и снова разложите слова.»), with the alert icon and no `role="alert"`; focus is on the first marked column, no banner is shown, and no word is marked, although index 0 is also a word's index
- **AND** in a browser test at 360 CSS px with a stubbed 400 as in the first run, the border of each named column's box is `--border-width-strong` `--color-danger-text` and the box keeps the width and height it had before the send
- **AND** the second run shows the same text on "Fruit", never the raw key, and the third shows the text of `fieldErrors.TOO_LONG`
- **AND** a column's mark and message clear when its list of words changes and only then: the take-back clears "Animals" and keeps "Fruit", and "Start again" clears "Fruit"

#### Scenario: web-item-sort/R5-S8 The other failures are the frame's banners, and nothing is marked
- **GIVEN** a sort item with every word placed and a `PUT` answering 400 with `errors` `[{"field": "answer", "code": "TOO_SHORT"}]`, and further runs answering 404 (the lesson still there), 409 `HOMEWORK_LOCKED`, 413 `FILE_TOO_LARGE`, 500 and a network failure (a component test)
- **WHEN** the student sends
- **THEN** the first run shows the banner "This item changed. Reload the lesson and answer again." with "Reload" (web-student-content R4-S11), and each further run the outcome of web-student-content R4-S12 and R4-S13
- **AND** the words stay in their columns, no word and no column is marked, and the banner clears when the next send starts

#### Scenario: web-item-sort/R5-S9 Focus after a pointer press never scrolls in the answer form
- **GIVEN** the controlled `View` under a parent that passes each report back (a component test over the `focus` call)
- **WHEN** the student presses "Put here", a placed word and "Start again" with a pointer, and then each from the keyboard
- **THEN** every focus move that follows a pointer press is made with `preventScroll`, and none that follows a key press is

#### Scenario: web-item-sort/R5-S10 The marks, the messages and Send fit a phone in English and Russian
- **GIVEN** a sort item of 10 columns and 50 words with a 100-letter word and a 100-letter title, nothing placed, at 360 CSS px and in a second run at 320 CSS px, UI language `en` and in further runs `ru` (a browser test against the real backend); and in a further run every word placed with a stubbed 400 at `answer[9]`
- **WHEN** the student presses "Send" with the page scrolled to it
- **THEN** every word, the message and the columns wrap, none is clipped, and the page has no horizontal scroll
- **AND** focus is on the first loose word, and in the further run on the marked column, scrolled into view and not hidden by the tab bar (WCAG 2.4.11), and "Send" is full width
