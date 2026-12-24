# Spec Delta

## MODIFIED Requirements

### Requirement: R8 A student starts one item again, and an item in sent homework is read-only

An answered item that is not locked SHALL have a muted "Answer again" button after its result block. It opens a confirmation dialog; confirming sends `DELETE .../items/<itemId>/answer`, and the item can be answered again. An answers entry with `locked` true, or a 409 `HOMEWORK_LOCKED` on a send or a restart, SHALL make the item read-only, with no "Send" and no "Answer again", and the line "This item is in homework you sent". A failed request shows its error in the dialog.

#### Scenario: web-student-content/R8-S1 "Answer again" stands after the result block of an answered item that is not locked
- **GIVEN** a lesson with a titled gap-fill item "Colours" answered with a stored result, a gap-fill item with no title answered with a stored result, a gap-fill item with no stored answer, a theory item, and a gap-fill item whose entry has `locked` true; at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the page is shown
- **THEN** "Colours" and the untitled item each have one muted word button "Answer again" (Russian «Ответить заново») inside the form, after the result block and `--space-group` below it, start-aligned at its natural width at both widths, with no icon; "Send" stays the only primary button of the item (R4-S1) and its width and place are unchanged
- **AND** the accessible name of the button of "Colours" is "Answer again: Colours" (Russian «Ответить заново: Colours») and that of the untitled item is "Answer again"
- **AND** the item with no stored answer, the theory item and the locked item have no such button, and nor has an item while its send or its answers read is in flight, or while the frames are held (R4-S14)
- **AND** in a run where a send answered 400 `answer` (R4-S11) and the student presses "Reload" with the answers read held, the button is not shown while the read is in flight, and a restart dialog opened before the remount and confirmed during the read reports nothing to the new frame (the lesson button and the item stay in step)

#### Scenario: web-student-content/R8-S2 The dialog names what is removed, and Cancel changes nothing
- **GIVEN** the answered item "Colours" of R8-S1 with its result shown, in `en`
- **WHEN** the student presses "Answer again", and then presses "Cancel", in a second run presses Escape, and in a third run presses the head close button
- **THEN** a modal dialog titled "Answer this item again?" opens with the text "Your answer, the teacher's check and the comment will be removed. This cannot be undone. Then you can answer the item again.", a head close button, a secondary "Cancel" (Russian «Отмена») with the first focus, and after it a danger "Answer again"; no request is sent
- **AND** in each of the three runs the dialog closes, focus returns to the "Answer again" button, the typed answer and the result block are as they were, and no request is sent

#### Scenario: web-student-content/R8-S3 While the delete runs the dialog stays open
- **GIVEN** the dialog of R8-S2 open and the `DELETE` held
- **WHEN** the student presses the danger "Answer again", then presses Escape (twice in Chrome), then presses the head close button and "Cancel"
- **THEN** the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, and the dialog stays open and modal after every Escape, the second included
- **AND** exactly one `DELETE .../items/<itemId>/answer` is sent, with the CSRF header and no body

#### Scenario: web-student-content/R8-S4 A 204 gives the item back unanswered and leaves the rest of the page as it is
- **GIVEN** the dialog of R8-S2 open, the item "Colours" with a stored answer, a result block, marks and right answers, a second answered item with a typed, unsent change, and the `DELETE` answering 204
- **WHEN** the student confirms
- **THEN** the dialog closes, the inputs of "Colours" are empty and editable, its result block and "Answer again" are gone, "Send" is enabled, and focus is on its "Send"
- **AND** the live region of "Colours" reads "Answer removed. You can answer again." (Russian «Ответ удалён. Вы можете ответить снова.»), written after being cleared
- **AND** no `GET` of the lesson or of the answers is sent, and the second item keeps its typed text and its result; sending "Colours" now sends a `PUT` as R4-S4 says

#### Scenario: web-student-content/R8-S5 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 500, and in a second run failing at the network
- **WHEN** the student confirms
- **THEN** in each run the dialog stays open and shows a danger message "The answer could not be removed. Try again." (Russian «Не удалось удалить ответ. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, the danger button is idle again with its label "Answer again" and focus is on it, and "Cancel" and the head close button are enabled
- **AND** the item behind the dialog is unchanged, and a second press on the danger button clears the message and sends the request again; its 204 ends as R8-S4 says

#### Scenario: web-student-content/R8-S6 A 404 on the delete is read again to tell a closed lesson from a lost item
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second (the item is gone or no longer answerable, and the lesson is there) and a server error or a network failure in the third
- **WHEN** the student confirms
- **THEN** in the first run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1
- **AND** in the second run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), the page shows them with the item as the re-read says (or without it), and focus is on the h1; the student is never left in a dialog whose retry cannot succeed
- **AND** in the third run the dialog stays open with the message of R8-S5 (a failed re-read is not read as a closed lesson)

#### Scenario: web-student-content/R8-S7 A 409 on the delete locks the item
- **GIVEN** the dialog of R8-S2 open for an item whose homework has just been sent from another tab, and the `DELETE` answering 409 `HOMEWORK_LOCKED`
- **WHEN** the student confirms
- **THEN** the dialog closes and the item shows the locked state of R8-S8 with its stored answer and result block as they were, and focus is on the line of that state (R8-S9)
- **AND** the lesson page shows no banner and no other message, and no `GET` is sent

#### Scenario: web-student-content/R8-S8 A locked item is read-only with one line
- **GIVEN** `GET .../answers` holding an entry with `locked` true for a gap-fill item with the result `wrong` and its marks, an entry with `locked` false, an entry without a `locked` property, and a gap-fill item of the same homework with no entry; in `en`, and in a second run in `ru`
- **WHEN** the page is shown
- **THEN** the locked item shows its `View` with every input natively disabled (`--opacity-disabled`) and holding the stored answer, and no "Send" and no "Answer again"; in the place of the send row it shows the neutral status line "This item is in homework you sent" (Russian «Этот элемент входит в отправленное домашнее задание», with U+00A0 after «в») with the info icon, `role="status"`, `--space-block` below the `View`, and its result block `--space-block` below the line
- **AND** the entries with `locked` false and without the property show the normal frame of R4 and "Answer again", and the item with no entry shows the normal frame with "Send", as an unanswered item does
- **AND** the locked item has no tab stop, and when the answers read failed the frames are held as R4-S14 says, with no line

#### Scenario: web-student-content/R8-S9 A 409 on a send switches the item to the locked state
- **GIVEN** a gap-fill item with no stored answer in sent homework, with an answer typed, and a `PUT` answering 409 `HOMEWORK_LOCKED`; in a second run an answered item that was not locked when the page loaded
- **WHEN** the student presses "Send"
- **THEN** the item shows the locked state of R8-S8 at once: the `View` is disabled and holds the typed text, "Send" and "Answer again" are gone, the line "This item is in homework you sent" is shown, and the second run's result block stays; no banner is shown and no `GET` is sent
- **AND** focus moves to the line (a focusable wrapper that is not a tab stop), never to `<body>`, and no second send is possible, as the item has no "Send"
- **AND** a re-read after a 200, or the "Try again" re-read of R4-S9, that returns the entry with `locked` true is treated like the 409: the locked line is shown and focus goes to its wrapper, never to `<body>`
- **AND** the item frame reports its change to the page at once, so that a stored answer the frame has sent or has locked is counted as the lesson button of R9-S1 needs; the page does no read of its own and the frame reports the change

### Requirement: R9 A student starts the lesson again, in Russian, on phones and by keyboard

The lesson page SHALL have a muted "Start the lesson again" button after its last part while at least one stored answer is not locked. It opens a confirmation dialog; confirming sends `DELETE .../lessons/<lessonId>/answers`, then reads the lesson and the answers again; answers of locked items stay. Both restarts (R8, R9) SHALL read in Russian, fit 360 CSS px and work by keyboard. A failed request shows its error in the dialog.

#### Scenario: web-student-content/R9-S1 The lesson button shows only when there is an answer that can be removed
- **GIVEN** a lesson with two answered items, in runs: (a) both unlocked, (b) one unlocked and one locked, (c) both locked, (d) no stored answer, (e) the answers read failed, (f) as (a) after the student removed the first answer by R8-S4 and then the second, (g) as (d) after the student sent one answer (200) and then removed it by R8-S4, and (h) as (b) after a 409 on a send or on a restart locked the unlocked item; at 1280 CSS px and in a second run of (a) at 360 CSS px
- **WHEN** the page is shown
- **THEN** in (a) and (b) one muted word button "Start the lesson again" (Russian «Начать урок заново») stands after the last part, `--space-section` below it, start-aligned at its natural width, with no icon and no other button of the page changed
- **AND** in (c), (d) and (e) the button is not rendered, and in (f) it is there after the first removal and gone after the second, in (g) it is absent at first, there once the answer is sent and gone after the removal, and in (h) it is there at first and gone after the 409, each with no reload
- **AND** an empty lesson (R3-S2) shows no such button

#### Scenario: web-student-content/R9-S2 The dialog says what is kept, and Cancel changes nothing
- **GIVEN** the lesson of R9-S1 (b), in `en`
- **WHEN** the student presses "Start the lesson again", and then presses "Cancel", in a second run Escape, and in a third run the head close button
- **THEN** a modal dialog titled "Start the lesson again?" opens with the text "All your answers in this lesson, the teacher's checks and comments will be removed. Answers of items in homework you sent are kept. This cannot be undone.", a head close button, a secondary "Cancel" with the first focus, and after it a danger "Start the lesson again"
- **AND** in each run the dialog closes, focus returns to the lesson button and nothing has changed and no request is sent

#### Scenario: web-student-content/R9-S3 A 204 reads the lesson and the answers again
- **GIVEN** the lesson of R9-S1 (b) with an unlocked answered item, a locked answered item, an unanswered item with a typed, unsent text, the dialog open and the `DELETE` held, then answering 204
- **WHEN** the student confirms, and the lesson and answers reads that follow answer
- **THEN** while held the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"`, natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, the dialog stays open after Escape (twice in Chrome), and exactly one `DELETE .../lessons/<lessonId>/answers` is sent
- **AND** after the 204 the dialog closes, one `GET` of the lesson and one of the answers are sent, the frames are shown again from them: the unlocked item is empty and answerable with its "Answer again" and result gone, the locked item keeps its answer, result block and line, and the typed, unsent text is gone
- **AND** the lesson button is gone when no unlocked answer is left (R9-S1), focus is on the h1, and a page-level status region, always rendered, reads "Your answers are removed." (Russian «Ваши ответы удалены.»)
- **AND** a re-read that fails shows the failure state of R3-S10, with focus on its "Try again"

#### Scenario: web-student-content/R9-S4 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R9-S2 open, the `DELETE` answering 500, in a second run failing at the network, in a third run answering 404 while the lesson read answers 200, in a fourth run answering 404 while the lesson read answers 404, and in a fifth run answering 404 while the lesson read fails with a server error
- **WHEN** the student confirms
- **THEN** in the first, second and fifth runs the dialog stays open and shows the danger message "The answers could not be removed. Try again." (Russian «Не удалось удалить ответы. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, and focus is on the danger button, which is idle again with its label; nothing behind the dialog has changed, and a second press sends the request again
- **AND** in the third run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), and focus is on the h1
- **AND** in the fourth run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1

#### Scenario: web-student-content/R9-S5 Both restarts read in Russian
- **GIVEN** the UI language `ru`, the lesson of R9-S1 (a) with "Colours" titled, and the `DELETE` answering 500 in a second run
- **WHEN** the student opens and confirms the item restart, and then the lesson restart
- **THEN** the buttons read «Ответить заново» (name «Ответить заново: Colours») and «Начать урок заново»; the item dialog reads «Ответить на этот элемент заново?», «Ваш ответ, проверка учителя и комментарий будут удалены. Это нельзя отменить. После этого вы сможете ответить на элемент снова.», «Отмена» and «Ответить заново»; the lesson dialog reads «Начать урок заново?», «Все ваши ответы в этом уроке, проверки и комментарии учителя будут удалены. Ответы на элементы из отправленного домашнего задания сохранятся. Это нельзя отменить.», «Отмена» and «Начать урок заново», each with U+00A0 after «и», «в», «на» and «из»; the busy label reads «Удаление…»
- **AND** the messages read «Ответ удалён. Вы можете ответить снова.», «Ваши ответы удалены.», «Не удалось удалить ответ. Попробуйте ещё раз.» and «Не удалось удалить ответы. Попробуйте ещё раз.», and no text of the restarts is English

#### Scenario: web-student-content/R9-S6 Both restarts fit a phone in both languages
- **GIVEN** the lesson of R9-S1 (a) with an item title of 100 characters and a result, in `en` and in `ru`, at 360 CSS px and 320 CSS px, with the tab bar below
- **WHEN** the page is shown, each dialog is opened, and the dialog error of R8-S5 and R9-S4 is shown
- **THEN** each dialog fits the screen with its text and error wrapping and not clipped, its buttons stacked, "Cancel" first and the danger button after it, `--space-button-gap` apart and not touching the text, and the page has no horizontal scroll
- **AND** "Answer again" and "Start the lesson again" are not hidden by the tab bar when focused (WCAG 2.4.11), the item button wraps its name rather than overflow, and the locked line of R8-S8 wraps in `ru`

#### Scenario: web-student-content/R9-S7 Both restarts work by keyboard
- **GIVEN** the lesson of R9-S1 (a) with a result shown for one gap-fill item, in `en`
- **WHEN** the student tabs through the page, presses Enter on "Answer again", tabs inside the dialog, presses Escape, opens it again and confirms, and later opens the lesson dialog and presses Escape twice with a request held
- **THEN** the order on the page is the back link (wide only), then for the answered item its inputs, its "Send" and its "Answer again", then the next items, and last "Start the lesson again"; no result row, message, live region or locked line is a tab stop
- **AND** in a dialog Tab goes from the head close button to "Cancel" to the danger button and back, focus cannot leave the dialog, and Escape on an idle dialog closes it and returns focus to the button that opened it
- **AND** a failure leaves focus on the danger button, a success of the item restart puts it on that item's "Send" (R8-S4) and a success of the lesson restart on the h1 (R9-S3), never on `<body>`, and a second Escape while the request is held keeps the dialog open
