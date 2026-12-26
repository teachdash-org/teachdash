# Proposal

## Why

The teacher's page of a running live lesson (#504) shows the lesson and who is connected, but nothing of what students answer. Issue #506 asks the page to show answers as they come: counters on the lesson and on the participants list, and a participant's answers with the review controls.

## Clarifications

Unattended run. The questions came from the issue and the research; no question was asked of the engineer in person. Each entry below was **decided by the main agent on the engineer's delegation**. The engineer's standing constraints: no edit under `.agents/design/`, no new dependency, no new or changed token, radius or shadow, `en` and `ru` keys next to the change's own section. #507 (R10-R12) runs in parallel and may touch the same code lines.

The three entries that depart from the issue, change an existing requirement or change an existing test are **3**, **8** and **19**. D, B and X ids are those of the UI research report.

1. **Panel.** D1(a): a participant's detail takes the list's place in the existing side panel, with "Back to students". Reason: a detail under 30 rows is buried, and an overlay or third column needs a shadow or width the page does not have. To undo: one selected-id state. *Decided by the main agent on the engineer's delegation.*
2. **Selecting.** D2(a): a muted "Answers" button per row, named "Answers: {name}"; the selection is component state, not the URL. Reason: the pattern of table row actions; browser Back is not guarded (#666), so a URL state would let Back drop a typed comment. *Decided by the main agent on the engineer's delegation.*
3. **Item counter (DEVIATION from the issue).** D3(a): "Item 3" and "Answered: 2 of 5" under the item title, where the issue writes "answered 3/5". Reason: the page already writes "Connected: 1 of 2", a screen reader reads "/" as "slash", and the number gives "item 3" a meaning on screen. *Decided by the main agent on the engineer's delegation.*
4. **Row.** D4(a): "Answered: 3 of 8", then Correct, Not correct, To check, zeros shown. `unchecked` is never counted as wrong. Reason: the issue; "Waiting for the teacher" reads oddly to the teacher in a count. *Decided by the main agent on the engineer's delegation.*
5. **Announcement.** D5(a): a live region of its own. Only for an item named by an `answer-saved` event whose applied re-read shows a newer `submittedAt` (or a new entry). Nothing on first load (an event during the first read: see 26), restore, retry, reset, restart, verdict, comment (the teacher's own writes come back as `answer-saved`) or for hidden items. No answer text, nothing logged. Reason: the event also means reset or restart; sharing the connection region would overwrite "Connection restored."; a restore would flood. *Decided by the main agent on the engineer's delegation.*
6. **Failure.** D6(a): a compact `ErrorWithRetry` in that participant's row; the counter adds "Not loaded: 1" and never counts that student as unanswered. A failed re-read keeps an open panel's rows and typed text, the error above them. Reason: the issue ("the rest stay"); reuse. *Decided by the main agent on the engineer's delegation.*
7. **Connection lost.** D7(a): the existing notice, values kept. After any interruption, also one shorter than 8 s, the next `state` re-reads all (`onRestored`). Reason: nothing is replayed after a drop; a second notice text would change R3-S11. *Decided by the main agent on the engineer's delegation.*
8. **Session ends (MODIFIES `web-live-lesson` R3).** D8(a): a panel with unsent comment text stays beside the ended state until "Back to students"; otherwise it closes. R3 says the ended state has no list and lesson, so R3 is modified (no open PR's delta touches it, checked 2026-12-26). Reason: no lost work. To undo: always close. *Decided by the main agent on the engineer's delegation.*
9. **A participant leaves the list while open.** D9(a): without typed text the panel closes to the list and the leave is announced; with typed text it stays with that sentence, and a save then fails with the generic error. Reason: no lost work; a disconnect is not a leave. *Decided by the main agent on the engineer's delegation.*
10. **Leaving with typed text.** D10: the results page's discard guard. Reason: reuse; the same text is at risk. *Decided by the main agent on the engineer's delegation.*
11. **What counts.** B1: rows and counters count only the answerable items the page renders (hidden ones left out); the panel shows all entries with their badge. Homework and earlier-day answers count. Reason: rows and counters must agree; the read has no session filter and the issue names this read. *Decided by the main agent on the engineer's delegation.*
12. **Denominator.** B2: all listed participants, connected or not. Reason: the issue says "of participants". *Decided by the main agent on the engineer's delegation.*
13. **Nothing to count.** B3: no answerable items or no participants: no answer reads, no counts, no "Answers" button. Reason: nothing to show. *Decided by the main agent on the engineer's delegation.*
14. **The row alert.** B4: the shared component keeps its "new answer" alert. Reason: changing it is behaviour of `web-course-students` R7/R8; revisit if noisy. *Decided by the main agent on the engineer's delegation.*
15. **Shared edits in scope.** B5: a heading level on `Section` and `AnswerResultItem`, a counts option on `ProgressCounts`, a detail slot on `StateList`, an optional item slot on `LessonParts`, `LessonItemView` and `LessonItem` (named in 25), and the extraction from `StudentResultsPage` with keep-in-place scrolling its own scroll box. The student page, the preview and the results page keep their DOM and behaviour. Reason: reuse instead of a second results component. *Decided by the main agent on the engineer's delegation.*
16. **Reads.** One coalescing store per participant (in flight and dirty: an event during a read causes exactly one more read afterwards; an older result never replaces a newer one); at most 4 reads at once; a read with no answer in 20 s counts as failed; aborted on unmount and on end. The first reads start at the first `state`, or, if the page reports the connection lost before any `state`, then. Reason: 30 participants; no query library; `apiRequest` never times out. *Decided by the main agent on the engineer's delegation.*
17. **404 for one student.** One shared session re-read: the student gone leaves the list (decision 9 if open); session ended or 404 gives the ended state; still listed, or that read failed, gives "could not be loaded" with a retry. Reason: the API answers one 404 body for every cause. *Decided by the main agent on the engineer's delegation.*
18. **Lesson content** is read once, as today; edits during the session show after a reload. Numbers and counts are shown once every part's items read has settled; a failed part's items are left out until its retry succeeds, then totals follow (the numbering part of this entry is replaced by 22). Reason: the accepted limit of #504; totals that grow part by part would mislead. *Decided by the main agent on the engineer's delegation.*
19. **Existing test change.** `pages/LiveTeacherPage.test.tsx`: the expectations built on `statuses()` get the new status region's entry; no assertion is removed. Reason: decision 5 adds a region. A run decision. *Decided by the main agent on the engineer's delegation.*
20. **Room for #507.** #507 (R10-R12) adds part and item buttons to the same render: the item slot is a wrapping row that can take them; its controls are not specified here. *Decided by the main agent on the engineer's delegation.*
21. **Spec-writer findings.** `LiveTeacherPage.test.tsx` gets default `[]` answer routes (setup only); a failed re-read also shows that student as "Not loaded"; the re-read after a save works in a kept panel after the end. *Decided by the main agent on the engineer's delegation.*
22. **Item numbers (critique round 1; option c).** An item's number is its position among the shown items of its part, theory included: the count of #507's "Практика, item 1", so neither change needs a change of the other, and a part that failed to load shifts no number elsewhere (this replaces "numbers follow" of 18; totals still follow). The counter "Item 3" stands inside its part. The announcement is "{name} answered item 3 in “Практика”." and «{name}: получен ответ на элемент 3 в части «Практика».». In the panel the entries stand under their part's title, and a hidden entry has no number. The ru noun is «элемент» («задание» is homework). Rejected: lesson-wide numbers (needs a change in #507's spec) and two schemes. To undo: one numbering function and the texts. *Decided by the main agent on the engineer's delegation.*
23. **A departed student's re-read.** `reread` also reads and applies for a departed student (a 404 resolves ok, with no session check); what it resolves when the 404 check ends the session is defined, so that no row stays pending. Refines 9: a save may succeed after the student has left. *Decided by the main agent on the engineer's delegation.*
24. **Focus targets.** "Answers" replaced by an error: that row's "Try again"; "Try again" replaced by success: that row's "Answers"; the row gone: the list heading; the panel error gone: the panel `h2`; the opener gone at the session end: the `h1`. Only when the removed element had the focus. *Decided by the main agent on the engineer's delegation.*
25. **One item slot with #507.** Its names are used, `itemExtra(item, partId)` on `LessonParts` and the matching `extra` pass-through; the counter comes first, #507's button after it in the same wrapping row. Whichever PR lands second reuses the slot of the first. *Decided by the main agent on the engineer's delegation.*
26. **Other findings of critique round 1.** As the critic's fixes say: a failed first read in the panel shows no empty text or zero counts; event names are kept through the first load and the announcement may be replaced by a newer message (no queue); "Leaving asks first" covers the page's own controls, browser Back being named in "Out of scope" (#666); the shot list gets the three missing states; `--space-group` stands between the two counter texts and `--space-button-gap` only between controls; R8-S6 is verified with the event task. *Decided by the main agent on the engineer's delegation.*
27. **Found while building.** The session check after a 404 has its own 20 s limit, so no row stays pending. An event that arrives during a read is kept for the next read even when that read already shows its answer; the same answer is announced once. On a narrow page "Back to students", directly above the name heading, is scrolled into view and the heading takes the focus. A kept panel whose participant is listed again loses the banner and stays until "Back to students". Reason: no stuck row, no lost answer, the way back stays visible, no lost work. *Decided by the main agent on the engineer's delegation.*

### Research angles

- API (`researcher`): no backend change is needed. `GET .../students/{studentId}/lessons/{lessonId}/answers` returns answered items only (a reset or restarted item has no row), with hidden items marked `teacherOnly` and homework and earlier-day answers included; one 404 body for every refusal; `answer-saved` also follows the teacher's own verdict and comment and is not replayed; a removed participant sends no event.
- UI (`frontend-researcher`): the page already renders the lesson and the list, so an item slot, a third block per row and a detail view in the side panel are enough; the results component is extracted from its page, not rebuilt; all new behaviour is ADDED as R7-R9, and R3 is modified only for decision 8.

## What Changes

- The teacher's live page shows, under each answerable item, its number in its part and "Answered: n of m".
- Each participant row shows the answered count, Correct, Not correct and To check, and an "Answers" button.
- That button opens the participant's answers, under their part titles, in place of the list, with the verdict and comment controls of the results page.
- The page reads answers on the first `state`, re-reads one student on `answer-saved` and all after a restore, and announces a new answer.
- A panel with unsent comment text survives the end of the session; leaving it asks first.
- The list of one lesson's answers is extracted from `StudentResultsPage`; that page does not change.
- New strings in `en` and `ru`.

## Out of scope

- Follow controls and part or item buttons (#507, `web-live-lesson` R10-R12).
- Drafts (`draft-changed`), the student page, the group shortcut (#606).
- Backend changes, including an event for a removed participant or for a lesson edit.
- Counting answers of hidden items, or of items added to the lesson after the page was loaded.
- Asking before browser Back or Forward drops typed text (#666): no page of the app guards them.
- A change of the results page, or of `web-course-students`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-live-lesson`: adds R7 (counters per item and per participant), R8 (updates on events), R9 (a participant's answers); modifies R3 (decision 8). `web-live-lesson` is already in `FRONTEND_CAPABILITIES`.

## Impact

- `frontend/src`: `pages/LiveTeacherPage.tsx`, a new answers store, a new panel and item block in `ui/`, the extraction from `StudentResultsPage.tsx`, small optional props on shared components, `i18n/en.json` and `ru.json`.
- `frontend/e2e/liveLesson.spec.ts`: two tests added.
- Existing endpoints only. No backend change, no migration, no new dependency, no new or changed token.
