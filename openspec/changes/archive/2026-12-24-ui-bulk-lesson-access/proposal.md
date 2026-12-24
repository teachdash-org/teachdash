# Proposal

## Why

A teacher opens or closes lessons one row at a time, although the backend already has calls for all lessons of one student and for one lesson for all students. Teachers open a whole course at once, so this is needed before the first release (issue #365).

## Clarifications

Decisions 1-7 were decided by the main agent on the engineer's delegation.

1. The design decisions D1-D9 (written out below) are accepted as recommended (D5: focus on the `h1` after "Close all", "Open for all" and "Close for all"; it stays on the button after "Open all"), adjusted only where the later research shows they no longer fit. On a conflict: the option easiest to undo, logged.
2. No mention of a live lesson anywhere.
3. ADDED `web-course-students` R12 and R13. MODIFIED R4 (S2, S3) and R5 (S1, S13, S14), plus what the merged progress change (#973) makes necessary; an R11 scenario only if it really changes.
4. D4 (the retry is the same button in the locked dialog) and D5 (focus on the `h1`) read the issue more narrowly than its wording. **The engineer must look.**
5. `design.md` trap: the dialog's cleanup returns focus to the opener in a `useEffect`, so the `h1` is focused only after the re-read.
6. Strings in `en` and `ru`, next to their own section. No new dependency, token, radius or shadow. Needed `design-code.md` wording goes to "Decisions to check", never into the file.
7. Open PRs checked 2026-12-24: #984, #985, #987, #982, #997 and #998 do not touch `web-course-students`. #984 edits `en.json`, `ru.json` and Rail/ShortLinkList: keep edits minimal.

Decisions 8-15 were decided by the orchestrator in the unattended run, on the engineer's delegation.

8. D1-D9 hold. Refinements: the header's height is reserved only while the list loads; D5 is done by a page `useEffect` with `focusUnmoved(opener)`, after the dialog closed.
9. The re-read after a bulk call reads the lessons list only: no progress request, no loading state; rows, counts and total stay until the answer. R11 is not modified.
10. A dialog stays open and locked until the re-read answers. If the call succeeded and the re-read failed: the dialog closes, the page shows "saved but not reloaded" with "Try again", and focus goes to it (precedent R1-S10).
11. The progress error and the bulk error can both show "Try again": both keep the name, progress first.
12. While "saved but not reloaded" shows, the header, row and "All students" buttons stay `aria-disabled` until a re-read succeeds; the "Results" links stay live.
13. After a successful retry on the page the "Try again" button is gone, so focus goes to the `h1` when it was on that button.
14. MODIFIED: R3 (S1), R4 (S2, S3), R5 (S1, S13, S14). Existing tests that need edits are named in `design.md` and `tasks.md`.
15. The dialog is checked at two sizes. At 360x640 the title, the list's own scroll and all three actions are in view, with focus on "Cancel". At 640x400 (1280x800 at 200% zoom) the dialog may scroll as a whole: title, list and actions are all reachable by scroll and keyboard, with no horizontal scroll.

The design decisions of decisions 1 and 8:

- **D1 Header buttons.** Two secondary word buttons "Open all" and "Close all" in a `ButtonRow`, with the space reserved while loading; absent while loading, on a load error, on an empty course and when not assigned. This departs from "the action is the accent primary" of the page header rule: neither is the page's main action, and a quiet page action needs an icon.
- **D2 Confirmation.** "Open all" and "Open for all" act at once; "Close all" and "Close for all" confirm, with "Keep open" first and the danger button second.
- **D3 Confirmation inside "All students".** A second dialog replaces the list dialog; dialogs are never stacked.
- **D4 Busy and failure.** A dialog stays open and locked while its request runs; a failure is a banner in it and the same action button is the retry. "Try again" is used for "Open all" and for a failed re-read on the page. **Narrower than the issue's "Try again"; the engineer must look.**
- **D5 Focus.** After "Close all", "Open for all" and "Close for all" succeed, the dialog closes and focus goes to the `h1`. "Open all" has no confirmation, so focus stays on its button. **Narrower than the issue's "after a confirmed bulk action" read as every bulk action, and a departure from the design rule that a dialog returns focus to its opener; the engineer must look.**
- **D6 Dialog list.** Every student with the visible word "Open" or the badge "Closed". Foot: "Cancel" (first focus), "Close for all" (secondary), "Open for all" (primary). The dismiss button is not "Close" because «Закрыть» already means closing a lesson. Both actions stay enabled when all students already match.
- **D7 Long list.** The list has its own bounded scroll area in the dialog.
- **D8 Row control.** A muted "All students", third and last (Results, Open or Close, All students); it may wrap to a second line at 360 px in Russian.
- **D9 Messages.** Success messages use the page's existing status line; the strings are in `design.md`.

## Research

The run is unattended; two research angles were run on the engineer's delegation.

1. Backend contract, screens and design questions. Conclusion: all calls exist (four bulk calls answering 204 and one list `GET`, each atomic and idempotent); the change is one page, one dialog flow and about 30 strings.
2. Recheck against the current `main`. Conclusion: D1-D9 still fit; R3-S1 also becomes false; the re-read must not ask for progress; four existing test files need edits.

## What Changes

- The student's lessons page gets "Open all" and "Close all" in its header; "Close all" asks for confirmation.
- Each row gets "All students", a dialog that lists the course's students with the lesson's state and offers "Open for all" and "Close for all" (confirmed).
- After a bulk call the page reads its lessons again; failures keep the old rows.
- New strings in `en` and `ru`.

## Out of scope

- Any backend change, including a count of affected students or lessons in the answers.
- Refreshing the progress counts after opening or closing (R11 stays).
- Mentioning or handling a running live lesson in the confirmations.
- Telling apart two students with the same name in the dialog (the list has no email).
- Bulk actions on other pages (course page, group page), and a choice of several students or lessons.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-course-students`: ADDED R12 and R13; MODIFIED R3, R4 and R5 (the new controls on the student's lessons page).

## Impact

- `frontend/src/pages/StudentLessonsPage.tsx`, two new dialog modules in `pages/`, one new list component in `src/ui`, `frontend/src/api/lessonAccess.ts`, `en.json`, `ru.json`, tests.
- No backend, migration, dependency or token change.
