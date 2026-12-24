# Proposal

## Why

The backend can move an item to another part, lesson or course (`items` R10, R11), but the web client can only move an item up and down inside its part (issue #595).

## Clarifications

No question was put to the engineer. Decisions 1-12 are **decided by the main agent on the engineer's delegation** (2026-12-24); decisions 13-24 are **decided by the orchestrator in the unattended run** (17-24 after the spec critique).

1. The recommendations 1-10 and D1-D6 of the first research report are accepted, with the exceptions below:
   - a word button "Move" (muted) in the editor head, on every saved item, never disabled, none on a draft, none in outline rows;
   - one dialog with three selects, no tree or search picker (D2);
   - a part is preselected only when it is the single candidate;
   - a confirm step only when the lesson differs, "Back" focused, danger "Move item" (D3);
   - the issue's sentence is the count line, plus a fixed line about homework and closed lessons shown for every count (D4);
   - unsaved changes: the existing "Discard changes?" before the dialog (D5);
   - after a move to another lesson the page stays, with a banner and link (D6); no navigation;
   - after a move inside the lesson the item stays selected;
   - a gone source and a gone target are told apart by re-reading the lists;
   - the code of #484 is reused, not refactored; new key `errors.LANGUAGE_PAIR_MISMATCH`;
   - D1: the button reads "Move" («Переместить»); its place is decision 2.
2. **Engineer must look.** Head order: from 64rem "Up", "Down", "Delete", "Move"; on phones "Delete" stays on the title line and the line below holds "Up", "Down", "Move". Reason: the open PR #987 (`ui-homework-pick`) MODIFIES `web-content-items` R1, R14, R21 and `web-content-structure` R9, R20, and changes of one requirement may not run in parallel. With "Move" last, R14 stays true word for word. R14, R1, R21, R9 and R20 are not modified.
3. **Engineer must look.** Spec deltas: ADDED `web-content-structure` R17 and R26 (the issue says R24, which is taken); MODIFIED `web-content-items` R3 only. (Decision 17 adds two more MODIFIED requirements.)
4. One dialog with native selects Course, Lesson, Part, reusing `useMatchingCourses` and `coursePicker.*` from #484. The current course and lesson are preselected; a part only if it is the single candidate; the item's own part is not offered.
5. A confirm step only when the lesson changes: "Back" focused, danger "Move item". The issue's warning sentence is kept word for word, with plural forms: "The lesson is open for N students. Their answers to this item will be deleted." Changing it is a stop-list item.
6. The existing "Discard changes?" runs before the dialog when there are unsaved changes.
7. After a move to another lesson: a banner with a link, focus as after a delete. After a move inside the lesson: the item stays selected, focus on "Move".
8. 404s are told apart by re-reading the lists, the target first. New `errors.LANGUAGE_PAIR_MISMATCH`; the copy dialog then shows it too (accepted).
9. **Decisions to check.** #1006 is on main: `web-client` R50 "Confirmation dialogs" and the `body`, `describeBody`, `error` props of `Dialog`. The confirm step follows R50 from the start. `ConfirmCloseDialog` (`pages/CloseAllLessonsDialog.tsx`, #999) is brought in line in this change, as decision 7 of `ui-dialog-and-row-hover-decisions` says: it passes `body` and `error` to `Dialog` and drops its own text and banner, for both confirmations. A small separate task with its own test. The `web-course-students` specs do not change unless a scenario contradicts R50 (none does). (For the dialog lists of R50 see decision 17.)
10. Four head buttons may not fit on the title line at 1280 px with the tree; then R3-S27 changes. It is measured first in the code phase, and the scenario is written so that it is true for what is built.
11. Files shared with #987 (`LessonPage.tsx`, `LessonPage.test.tsx`, `items.spec.ts`, `Select.tsx`, `ItemRows`, `en.json`, `ru.json`): small, local edits; new code in new files where possible.
12. New follow-up issues go to the milestone `14 Teaching comfort`, unless they stop a user from doing what the change's milestone is for.
13. **Decisions to check.** Decision 10 also covers R3-S2 and both runs of R3-S27: "Move" is the rightmost button, so the right-edge clause at 1440 names "Move"; at 1280 with the tree the group is expected under the title; in `ru` the group wraps in the 40rem single column also with the tree hidden. All widths are estimates and are measured first in the code phase; a scenario that proves false is corrected before the code review.
14. **Decisions to check.** The two steps are two separate `Dialog` mounts (the selections live in the parent), so that R50's description is read and the first focus is set. The box moves from centred to anchored on "Continue"; accepted, R50 demands it. No new `Dialog` prop. The confirm step uses `body` (target line, fixed warning) and `error`; `DeleteImpactLine` in the normal colour is its child.
15. **Decisions to check.** Existing tests change because the head has a fourth button: `ui/EditorPane.test.tsx` (two exact name lists), `e2e/items.spec.ts` R3-S1, R3-S2, R3-S27, and the R8 tab-order step that starts from "Delete" now starts from "Move". No assertion is dropped.
16. The issue's #484 dependency is merged; nothing is stacked.
17. **Decisions to check.** Two more existing requirements are MODIFIED; no open PR touches them (#987, #1019, #1016, #1013, #1017 checked): `web-content-structure` R21 (the statement allows the target lesson's row to count one item more after a move to it, plus one new scenario) and `web-client` R50 (only the dialog lists of S1 and S4 get "Close all", "Close for all" and the move's confirm step).
18. **Decisions to check.** In the whole "item is gone" state a press on "Move" is ignored: the item cannot move and the "Discard changes?" question would destroy the text the banner asks to copy.
19. **Decisions to check.** A move inside the lesson follows the item only when the target part's items are loaded at the answer. If they are still loading or failed, the page behaves as after a move to another lesson: the row leaves, `?item` is dropped, focus follows the delete rule, a visible status "Item moved to “Dialogues”." without a link, and the target's items are requested again. When the target was loaded and only the reload after the move fails, the rows stay under the existing reload-failed notice and the item stays selected.
20. The current lesson missing when the dialog opens or loads its lists (404 of its parts, or not in the current course's lesson list): the dialog closes and the page shows its not-found state (R9-S6; the page has no course not-found state). After a move 404 the rule applies only when the chosen course is the current one.
21. After a gone target the select goes back to its placeholder even when one candidate is left, so the teacher chooses knowingly.
22. The status link asks "Discard changes?" through an optional `onClick` on `ui/TextLink`.
23. **Decisions to check.** The Russian count sentence is «Урок открыт для N ученика/учеников. Ответы на этот элемент будут удалены.» in every form: «Их» is wrong after one student. The English sentence stays word for word.
24. Accepted from the spec-writer: returning to the current course resets the lesson; with no lesson chosen the primary reads "Continue"; opening a move dialog clears the status of the last move.
25. "Lesson" is disabled while no course is chosen, as "Part" is while no lesson is chosen. After a move 404 a current course that is gone shows the lesson page's not-found state whatever course is chosen, because the page itself is gone.
26. **Decisions to check.** A 404 of the current course's lessons request (the teacher returns to a current course deleted elsewhere) is shown as a gone course, not as the not-found state. It is the third finding of one class in the critique, so by the workflow's rule it is not fixed here but filed with its root cause as #1024.
27. **Decisions to check.** Existing tests changed beyond decision 15, all because of the fourth head button and with no assertion dropped: `ui/EditorPane.test.tsx` R3-S5 (a fourth `false`), `LessonPage.test.tsx` R3-S3 and three head loops, `e2e/itemsPhone.spec.ts` R3-S3 and S4, `e2e/items.spec.ts` R3-S10, S24, S26 and S31. In `items.spec.ts` R3-S2 "ru, tree hidden, fits" became "wraps" (with `en`, tree hidden, as the run that fits) and in R3-S27 "level with the right edge at 1280" became "under the title", as the approved delta of R3 says. A fresh reviewer checks this diff.
28. Measured in the code phase (decision 10): the head needs 598 px in `en` and 701 px in `ru`. It wraps in `en` at 1024 and at 1280 with the tree, in `ru` also at 1280 with the tree hidden and at 1440 with the tree. R3-S1, S2 and S27 are true as written.
29. Two clauses of R17 were corrected to what is built, before the code review: in S18 a gone course or lesson comes only from the confirm step (the first step sends only inside the current lesson); in S4 a choice removes the alert only where a select is enabled.
30. `main` was merged into the branch in the code phase, because #987 (select mode and the homework dialog) landed and conflicted in `LessonPage.tsx`. Both sides' behaviour is kept; #987 did not change R3, `web-content-structure` R21 or `web-client` R50.
31. **Decisions to check.** After the code review (visual F1): a status that lies outside the window after a move is scrolled into it, link included, and focus stays on the neighbour row. With a very long outline that row can then be off screen until the next key press; the status and link are the only sign of where the item went, so they win.
32. After the code review (code F3, F4): R17-S11 and S9 name two more runs in which focus must not end on `<body>`: the page's lessons list failed to load, and the browser's Back on a phone under an open dialog. The same gaps of the older item delete are not changed here and are filed as an issue.
33. **Decisions to check.** The code re-review found two low leftovers in classes an earlier round had closed: a course list read that fails after a new choice blocks the dialog until "Try again" (F7), and one race guard has no test (F8). By the workflow's rule on a returning class they are not fixed here but filed with their root cause as #1037. Also filed: #1035 (focus around the older item delete) and #1036 (the left edge of the wrapped head buttons).
34. **Decisions to check.** The full e2e found one case this change exposes (`web-item-word-box` R2-S18, desktop at 1280): the four buttons wrap under the title, the head grows by 39 px, and the browser's scroll put a focused long field 1.3 px under the editor's footer. The pane's `scroll-padding-block-end` in `ui/EditorPane.module.css` gets `--space-adjacent` more. The test and its limit are unchanged.

## Research

Two angles, both `frontend-researcher`:

- The move flow: the backend is complete and needs no change; the dialog reuses the course picker of #484 and the count of the item delete; the target is chosen with three selects.
- A check against the current main: R14, R1, R21 and structure R9, R20 stay true with "Move" last; R3 changes more than first thought (S2, S27); the confirm step must be a freshly opened `Dialog` to satisfy R50; `ConfirmCloseDialog` breaks the four rules of R50; R17 and R26 are free.

## What Changes

- The editor head gets a "Move" button, after "Delete".
- A dialog moves the item to another part, lesson or course with the same language pair, asking to confirm when the lesson changes.
- The page follows a move inside the lesson into loaded items; it reports a move to another lesson with a link, and a move into a part that is not loaded without one. The target lesson's row counts one item more.
- The language mismatch gets its own error text, also in the lesson copy dialog.
- The "Close all" and "Close for all" confirmations follow `web-client` R50 (description, text colour, anchored top, error below the buttons). R50's scenario lists name them and the move's confirm step.

## Out of scope

- Choosing a position in the target part (the item goes to the end).
- Moving several items at once, or a part or lesson.
- Drag and drop, and a move from the outline rows.
- Copying an item.
- Keeping unsaved changes through a move.
- Refactoring the lesson copy dialog.
- Any backend change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-structure`: ADDED R17 (move an item) and R26 (Russian, phones, keyboard); MODIFIED R21 (the target lesson's count after a move).
- `web-content-items`: MODIFIED R3 (the head holds "Move").
- `web-client`: MODIFIED R50 (the dialog lists of S1 and S4).

## Impact

`frontend/src`: a new move dialog and hook under `pages/`, `pages/LessonPage.tsx`, `ui/EditorPane.tsx`, `ui/TextLink.tsx` (optional `onClick`, a shared component), `pages/CloseAllLessonsDialog.tsx`, `api/items.ts`, `i18n/en.json`, `i18n/ru.json`, and Vitest and Playwright tests. No backend, API, migration, dependency or token change.
