# Proposal

## Why

The backend can move an item to another part, lesson or course (`items` R10, R11), but the web client can only move an item up and down inside its part (issue #595).

## Clarifications

No question was put to the engineer. Decisions 1-12 are **decided by the main agent on the engineer's delegation** (2026-12-24); decisions 13-16 are **decided by the orchestrator in the unattended run**.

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
3. **Engineer must look.** Spec deltas: ADDED `web-content-structure` R17 and R26 (the issue says R24, which is taken); MODIFIED `web-content-items` R3 only.
4. One dialog with native selects Course, Lesson, Part, reusing `useMatchingCourses` and `coursePicker.*` from #484. The current course and lesson are preselected; a part only if it is the single candidate; the item's own part is not offered.
5. A confirm step only when the lesson changes: "Back" focused, danger "Move item". The issue's warning sentence is kept word for word, with plural forms: "The lesson is open for N students. Their answers to this item will be deleted." Changing it is a stop-list item.
6. The existing "Discard changes?" runs before the dialog when there are unsaved changes.
7. After a move to another lesson: a banner with a link, focus as after a delete. After a move inside the lesson: the item stays selected, focus on "Move".
8. 404s are told apart by re-reading the lists, the target first. New `errors.LANGUAGE_PAIR_MISMATCH`; the copy dialog then shows it too (accepted).
9. **Decisions to check.** #1006 is on main: `web-client` R50 "Confirmation dialogs" and the `body`, `describeBody`, `error` props of `Dialog`. The confirm step follows R50 from the start. `ConfirmCloseDialog` (`pages/CloseAllLessonsDialog.tsx`, #999) is brought in line in this change, as decision 7 of `ui-dialog-and-row-hover-decisions` says: it passes `body` and `error` to `Dialog` and drops its own text and banner, for both confirmations. A small separate task with its own test. The `web-course-students` specs do not change unless a scenario contradicts R50 (none does).
10. Four head buttons may not fit on the title line at 1280 px with the tree; then R3-S27 changes. It is measured first in the code phase, and the scenario is written so that it is true for what is built.
11. Files shared with #987 (`LessonPage.tsx`, `LessonPage.test.tsx`, `items.spec.ts`, `Select.tsx`, `ItemRows`, `en.json`, `ru.json`): small, local edits; new code in new files where possible.
12. New follow-up issues go to the milestone `14 Teaching comfort`, unless they stop a user from doing what the change's milestone is for.
13. **Decisions to check.** Decision 10 also covers R3-S2 and both runs of R3-S27: "Move" is the rightmost button, so the right-edge clause at 1440 names "Move"; at 1280 with the tree the group is expected under the title; in `ru` the group wraps in the 40rem single column also with the tree hidden. All widths are estimates and are measured first in the code phase; a scenario that proves false is corrected before the code review.
14. **Decisions to check.** The two steps are two separate `Dialog` mounts (the selections live in the parent), so that R50's description is read and the first focus is set. The box moves from centred to anchored on "Continue"; accepted, R50 demands it. No new `Dialog` prop. The confirm step uses `body` (target line, fixed warning) and `error`; `DeleteImpactLine` in the normal colour is its child.
15. **Decisions to check.** Existing tests change because the head has a fourth button: `ui/EditorPane.test.tsx` (two exact name lists), `e2e/items.spec.ts` R3-S1, R3-S2, R3-S27, and the R8 tab-order step that starts from "Delete" now starts from "Move". No assertion is dropped.
16. The issue's #484 dependency is merged; nothing is stacked.

## Research

Two angles, both `frontend-researcher`:

- The move flow: the backend is complete and needs no change; the dialog reuses the course picker of #484 and the count of the item delete; the target is chosen with three selects.
- A check against the current main: R14, R1, R21 and structure R9, R20 stay true with "Move" last; R3 changes more than first thought (S2, S27); the confirm step must be a freshly opened `Dialog` to satisfy R50; `ConfirmCloseDialog` breaks the four rules of R50; R17 and R26 are free.

## What Changes

- The editor head gets a "Move" button, after "Delete".
- A dialog moves the item to another part, lesson or course with the same language pair, asking to confirm when the lesson changes.
- The page follows a move inside the lesson and reports a move to another lesson with a link.
- The language mismatch gets its own error text, also in the lesson copy dialog.
- The "Close all" and "Close for all" confirmations follow `web-client` R50 (description, text colour, anchored top, error below the buttons). No spec delta: R50 already requires it.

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

- `web-content-structure`: ADDED R17 (move an item) and R26 (Russian, phones, keyboard).
- `web-content-items`: MODIFIED R3 (the head holds "Move").

## Impact

`frontend/src`: a new move dialog and hook under `pages/`, `pages/LessonPage.tsx`, `ui/EditorPane.tsx`, `pages/CloseAllLessonsDialog.tsx`, `api/items.ts`, `i18n/en.json`, `i18n/ru.json`, and Vitest and Playwright tests. No backend, API, migration, dependency or token change.
