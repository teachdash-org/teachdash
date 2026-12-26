# Spec Delta

## ADDED Requirements

### Requirement: R4 A student is told of a running live lesson and can join it

While a live session runs, every signed-in student page but `/student/live` SHALL show a bar at the bottom with the lesson title and "Join", a link there. It SHALL read the session as R15 does: at once, then 15 s after each answer and on focus or return to the tab, one at a time, errors silent. In a very small window it SHALL stand at the end of the page (S31). It SHALL move no content, cover no focused control, be announced once per session and never leave focus on `<body>`.

#### Scenario: web-live-lesson/R4-S1 Which pages show it
- **GIVEN** the setup that every scenario of R4 has unless it says otherwise: a student with the UI in English and a visible tab; "the read" is `GET /api/student/live-session`, answering 200 `{"id":"s1","courseId":"c1","lessonId":"l1","lessonTitle":"Прошедшее время","teacherName":"Анна Петрова","startedAt":"2026-03-02T09:00:00Z"}`; "the bar" is what R4 shows
- **WHEN** the student opens, in separate runs, `/student`, a course, a lesson (with its results), the homework list, a homework, the teachers page, the dictionary, practice, `/profile` and an unknown address
- **THEN** each sends the read at once, without waiting for the page's own requests, and shows the bar below the page's content

#### Scenario: web-live-lesson/R4-S2 The text, the link and the icon
- **WHEN** the read answers
- **THEN** the bar says "Your teacher started a lesson: Прошедшее время" in a neutral status region, and holds a link "Join" with the `play` icon to `/student/live`
- **AND** the title has no `lang` attribute, and there is no heading and no close button

#### Scenario: web-live-lesson/R4-S3 Nothing on the live page
- **WHEN** the student is on `/student/live` while it loads, shows the running lesson, the ended lesson, "There is no live lesson now." or the load error, and 60 s, a window focus and a return to the tab pass
- **THEN** there is no bar, and the bar sends no read: the only reads are the page's own

#### Scenario: web-live-lesson/R4-S4 Nobody else gets it
- **WHEN** a teacher, an admin or a visitor who is not logged in opens a page, and a signed-in student opens `/join`, `/verify-email` or `/set-password`
- **THEN** no read is sent and there is no bar

#### Scenario: web-live-lesson/R4-S5 No live lesson
- **WHEN** the read answers 204
- **THEN** no bar, link, border or background is shown, the empty status region takes no space and nothing is reserved at the bottom

#### Scenario: web-live-lesson/R4-S6 The read is repeated every 15 seconds
- **WHEN** a read answers
- **THEN** the next one is sent 15 s after the answer, and not before

#### Scenario: web-live-lesson/R4-S7 A hidden tab
- **WHEN** the tab is hidden and more than 15 s pass
- **THEN** no read is sent
- **WHEN** the tab is visible again
- **THEN** one read is sent at once
- **AND** a page opened in a hidden tab sends its first read when the tab becomes visible

#### Scenario: web-live-lesson/R4-S8 The window gets focus
- **GIVEN** no read is pending
- **WHEN** the window gets focus
- **THEN** one read is sent at once, and the next one 15 s after its answer

#### Scenario: web-live-lesson/R4-S9 One read at a time
- **GIVEN** a read is pending
- **WHEN** the window gets focus and the tab is reported visible
- **THEN** no second read is sent
- **AND** with no read pending, both events together send one read

#### Scenario: web-live-lesson/R4-S10 A read that gets no answer
- **WHEN** a read has no answer for 10 s
- **THEN** it is aborted, what is shown does not change, and the next read is sent 15 s later

#### Scenario: web-live-lesson/R4-S11 A failed read
- **GIVEN** in one run the bar is shown and in a second it is not
- **WHEN** a read answers 500, fails on the network, or answers 200 with a body that is not a session
- **THEN** what is shown does not change and no error is shown
- **AND** the next read is sent 15 s later and its answer is shown

#### Scenario: web-live-lesson/R4-S12 A read answers 401 or 403
- **WHEN** a read answers 401, and in a second run 403
- **THEN** it is handled as on any other request: sign-in in the first run, the role check in the second

#### Scenario: web-live-lesson/R4-S13 The lesson ends while the page is open
- **GIVEN** the bar is shown
- **WHEN** the next read answers 204
- **THEN** the bar is gone and nothing is reserved for it
- **AND** in a second run with focus on "Join", focus is then on the page's `h1`, or on `main` where there is no `h1`, never on `<body>`, and the page has not scrolled

#### Scenario: web-live-lesson/R4-S14 The bar takes no focus
- **GIVEN** focus is on a control of the page that the bar does not cover
- **WHEN** the bar appears, and later disappears
- **THEN** focus stays where it was

#### Scenario: web-live-lesson/R4-S15 Announced once for each session
- **GIVEN** the bar's status region is in the page before the read answers
- **WHEN** the read answers with `s1`
- **THEN** the text arrives in that region
- **AND** a later read with `s1` changes nothing in the region, so nothing is announced again
- **AND** a read with another session `s2` puts new content into the same region, with the new lesson title, and also when the title is the same as before

#### Scenario: web-live-lesson/R4-S16 A page change keeps the bar
- **GIVEN** the bar is shown on `/student`
- **WHEN** the student goes to the homework list, and the window then changes between below and at or above 64rem
- **THEN** the bar is the same element with the same text, no read is sent for either change and nothing is announced again
- **AND** the next read is sent 15 s after the last answer

#### Scenario: web-live-lesson/R4-S17 Leaving the live page
- **GIVEN** the student is on `/student/live` and the lesson runs
- **WHEN** the student goes to `/student`
- **THEN** one read of the bar is sent at once, and the bar appears with its text announced again

#### Scenario: web-live-lesson/R4-S18 Another student signs in
- **GIVEN** the bar of student A is shown
- **WHEN** student B is the signed-in user of the same tab, after a sign-out or after a role check that finds B
- **THEN** A's lesson title is shown nowhere, also before B's read answers
- **AND** B's read is sent at once, and its answer alone decides what B sees

#### Scenario: web-live-lesson/R4-S19 No content moves
- **GIVEN** a page longer than the window, scrolled to its middle
- **WHEN** the bar appears, and later disappears
- **THEN** it stands at the bottom of the window above the tab bar below 64rem, and no element of the page above it changes place or size
- **AND** the scroll position does not change, and the page grows at its end only, so its last line can be scrolled clear of the bar

#### Scenario: web-live-lesson/R4-S20 Above the tab bar and under the homework bar
- **GIVEN** a homework that can be sent, with its side panel, below 64rem and in a second run at 64rem and wider
- **WHEN** the bar appears
- **THEN** from the bottom of the window stand the tab bar (below 64rem), the live bar and the homework bar, none covering another, and no content of the side panel is under the live bar, below 64rem also with the page at its top, under the title bar
- **AND** only in a window at most 30rem high may the live bar with a very long title cover the homework bar, until the page is scrolled
- **AND** the height reserved for scrolling is the sum of the two bars, plus the tab bar's below 64rem
- **AND** when the shown live bar's height changes (a longer title, a narrower window), what is set, what is reserved and what stands above it follow
- **WHEN** the bar goes
- **THEN** the homework bar and the panel are where they were, and only the homework bar's height and the tab bar's are reserved

#### Scenario: web-live-lesson/R4-S21 The translate button stands above the highest bar
- **GIVEN** a homework page at 64rem and wider with the live bar and the homework bar
- **WHEN** words are selected where the translate button would reach the homework bar and there is room above them
- **THEN** the button stands above the selection and covers neither bar

#### Scenario: web-live-lesson/R4-S22 A covered focused field is scrolled clear once
- **GIVEN** focus is in a field of the page's content at the bottom of the window, where its box overlaps the place of the bar
- **WHEN** the bar appears
- **THEN** the page scrolls the field into view once, by no more than is needed, and focus and the caret stay in the field
- **AND** later reads scroll nothing, also when the session changes
- **AND** in a homework run with focus in a field just above the homework bar and clear of the live bar's place, the homework bar moves up over the field, and the field is scrolled clear of both bars once
- **AND** nothing is scrolled when the focused element overlaps no bottom bar, as a field that was scrolled out of the window; when focus is on nothing, on `main` (after the skip link), on a rail or tab bar item, or in a sticky or fixed box such as the homework side panel; or while a modal dialog is open, and in that run the bar is there when the dialog closes

#### Scenario: web-live-lesson/R4-S23 A press already in progress does not join
- **GIVEN** a finger or pointer is down on the page where the bar will stand
- **WHEN** the bar appears and the press ends as a click on "Join"
- **THEN** no navigation happens
- **AND** a press that starts after the bar appeared opens `/student/live`, and so does an activation by keyboard or assistive technology
- **AND** a click whose press the page never saw opens it, whatever its click count, as a screen reader, voice control or an extension may send it
- **AND** a press that ended before the bar appeared, and one under way at that moment that ended elsewhere (a click outside the bar, a cancelled pointer, a key), stops no later click

#### Scenario: web-live-lesson/R4-S24 Join by keyboard
- **GIVEN** a lesson page with typed text that is not sent
- **WHEN** the student reaches "Join" with Tab, after the page's content, and presses Enter
- **THEN** `/student/live` opens with no leave question, its `h1` has focus and the bar is gone
- **AND** a press with a modifier key opens `/student/live` in a new tab and leaves this page as it is

#### Scenario: web-live-lesson/R4-S25 Join after the lesson ended
- **GIVEN** the bar is shown and the teacher has ended the lesson since the last read
- **WHEN** the student presses "Join"
- **THEN** `/student/live` shows "There is no live lesson now." and "Go to Home"

#### Scenario: web-live-lesson/R4-S26 The bar in Russian
- **GIVEN** the UI is in Russian
- **WHEN** the bar is shown
- **THEN** it reads «Учитель начал онлайн-урок: Прошедшее время» with the link «Присоединиться»

#### Scenario: web-live-lesson/R4-S27 A long title on a phone
- **GIVEN** a window 360 CSS px wide, the UI in Russian and a lesson title of 200 characters, one of its words longer than the line
- **WHEN** the bar is shown
- **THEN** the title wraps in full, never cut or clamped, "Join" stands full width under it and the page has no horizontal scroll
- **AND** at 64rem and wider, on every page, also a lesson and a homework with centred text, the bar's banner starts at the same left edge as the content of a left-aligned page (Home, teachers, lists), is at most `--reading-width` wide, and "Join" follows it after `--space-button-gap`, not at the far right, wrapping when they do not fit one row
- **AND** from 40rem to below 64rem wide in a window at most 30rem high (a phone held sideways) the text, wrapping in full, and "Join" beside it share one row, and the homework bar there is one row too: the counts and "Send to"

#### Scenario: web-live-lesson/R4-S28 A student joins from Home on the real application
- **GIVEN** a teacher's course with one student, who is on `/student`
- **WHEN** the teacher starts a live lesson for the student through the API
- **THEN** the bar appears within 15 s of the start, without a reload, at the bottom of the window, above the tab bar where there is one
- **WHEN** the student presses "Join"
- **THEN** `/student/live` shows the lesson title as its `h1`
- **WHEN** the student returns to `/student`
- **THEN** the bar is shown on Home again
- **WHEN** the teacher ends the session
- **THEN** the bar is gone from Home without a reload

#### Scenario: web-live-lesson/R4-S29 Focus moves under a shown bar
- **GIVEN** the bar is shown on a lesson page, and in a second run on a homework page with its homework bar, with focus in a field and another field under a bar
- **WHEN** focus moves to that field by Tab, or by the on-screen keyboard's next-field control
- **THEN** the field is scrolled clear of the bars, by no more than is needed, and keeps focus
- **AND** on every student page a control scrolled to stops short of the shown bar, with room for its focus ring
- **AND** focus given by a press that is still under way scrolls nothing, also when the press began before the bar appeared, a control in a sticky or fixed box is not scrolled, and on a lesson page with no bar the frame scrolls nothing

#### Scenario: web-live-lesson/R4-S30 A page shorter than the window
- **GIVEN** Home with one course, shorter than the window by more than the bar's height, below 64rem and in a second run at 64rem and wider
- **WHEN** the bar appears
- **THEN** it stands at the bottom of the window, not directly under the content: above the tab bar below 64rem, and right of the rail across the main column from 64rem
- **AND** no element of the page changes place, width or height, and the page does not become scrollable
- **AND** so it is on a short lesson page and a short homework page, whose white reading area ends where the bar begins

#### Scenario: web-live-lesson/R4-S31 A very small window
- **GIVEN** a window below 40rem wide and at most 30rem high, as 1280x1024 at 400% zoom
- **WHEN** the bar is shown
- **THEN** it stands at the end of the page, after its content, not fixed to the window; its text is announced as elsewhere
- **AND** nothing is reserved or added for it (no `--live-bar-height`), the translate button and the check of a covered focused control do not count it, and it scrolls nothing
- **WHEN** a resize or a rotation changes the window across this limit while the bar is shown
- **THEN** the same bar moves between the end of the page and the bottom of the window, with no read and no second announcement, and at the end of the page nothing is left reserved
- **AND** when it is fixed again it is as S19 to S22 say, a covered focused control scrolled clear once
