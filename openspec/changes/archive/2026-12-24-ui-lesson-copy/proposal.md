# Proposal

## Why

The backend can copy an own lesson into an own course (`content-copy` R1, R2, #372), but the web client offers no way to do it (issue #484).

## Clarifications

All answers below are decided by the main agent on the engineer's delegation. No question was put to the engineer.

1. What goes into the specs? ADDED `web-content-structure` R16 (copy a lesson) and R18 (Russian, phones, keyboard for the copy dialog); MODIFIED R5 and R8 for the new row button. R17 and R26 are reserved for #595.
2. Where is the action and what does the dialog offer? A fifth muted row button "Copy" between "Rename" and "Up" on the course page. The dialog has a native `Select` of the teacher's courses with the same instruction and target language (a course without a target matches only courses without one); the current course is included, first and preselected.
3. What happens after success? The teacher stays on the page with a success banner that links to the other course; for a copy into the current course the new lesson appears at the end of the list. A line in the dialog says that students do not see the copy until it is opened.
4. What happens on a refusal? Source lesson gone: banner and only "Close", the list is reloaded. Target gone: banner, courses reloaded, the choice cleared, the dialog stays open. `LESSON_LIMIT_REACHED` and other failures show in the dialog; a double press sends one request.
5. What is shared with #595 (move an item)? The hook `useMatchingCourses` and the `coursePicker.*` strings are built so that #595 can reuse them; nothing of #595 is built.
6. `design-code.md` says "four muted word buttons". It is not edited here: the needed wording goes to "Decisions to check", part "Engineer must look" (the exact text is in `design.md`).
7. Strings are added in `en` and `ru` next to their own section, with no reordering. No new dependency, no token, radius or shadow change.
8. Open PRs were checked on 2026-12-24: #973, #959, #951, #936 and #935 (andreilebedevops) touch only `en.json` and `ru.json` of this change's files; none touches `web-content-structure`.
9. What if the course list cannot be read after a 404? The dialog shows its load error with "Try again" and decides what is gone after a successful read (R16-S14): it reuses an existing state.
10. What does the page say after "Close" on a gone lesson? The existing status "This lesson no longer exists. The list has been updated.", as after a rename answered 404 (R16-S8).
11. How are the two identical 404s told apart? By one read of the course list: the current course is checked first, then the chosen course; if both exist, the lesson is gone (R16-S8, S9, S10, S15). The lesson list is not read for this, which saves a request; if both are gone, the lesson is reported at the next attempt.
12. What if the success banner or the appended row is out of view on a long list? Accepted: no scroll and no focus change (decided in the unattended run; easiest to undo).
13. Which existing tests change? Only those `design.md` names (`CoursePage.test.tsx`, `lessons.spec.ts`, `courseStudentsFit.spec.ts`): "Copy" is added to the names, order and counts of the row buttons, and the Tab steps grow by two. No assertion is removed (decided in the unattended run; a fresh reviewer checks the test diff).
14. The guard `stale()` in `onCopied` has no test that fails without it alone: after the page is left or not found, nothing it would set is visible. It stays, like the same guard of the other row actions; R16-S18 is proven with both guards removed.
15. What does the banner of a gone target say? It names the chosen course, "“<course>” no longer exists. The list has been updated.", because "this course" means the open one in the same dialog (decided in the unattended run after the code review).
16. How does the Russian limit banner name the full course? It ends "удалите там урок", not "в этом", which reads as the open course; English is unchanged (decided in the unattended run after the code review).
17. Where does focus go if the row left the list while the dialog was open? Cancel or Escape puts it on "Add lesson", never on `<body>` (decided in the unattended run after the code review).

The design and open questions of the research report, accepted as recommended:

- D1 Where is "Copy"? A muted word button between "Rename" and "Up": "Up" and "Down" stay adjacent and "Delete" stays last; row actions are words only. It departs from the rule of up to 4 options; `design-code.md` ranks higher and needs the text change of point 6.
- D2 Which control and default? A native `Select` "Course" with the current course first and preselected, labelled "<title> (this course)", the others newest first: a native select is preferred for one value, and a sensible default spares a one-course teacher a choice. It departs from the placeholder of the assign dialog.
- D3 Feedback for another course? The dialog closes, the teacher stays on the page, and a success banner names the lesson and the course, with the link "Open “<course>”" under it: navigating away would be a view change the teacher did not ask for.
- D4 Is it said that the copy is closed? Yes, one muted line above the field, because the copy is closed for every student (`content-copy` R1-S6).
- D5 A vanished source or target? Source gone: banner, only "Close", the row is dropped and the list reloaded on close. Target gone: banner, list reloaded, the choice cleared to a placeholder (no silent fallback to another course), the dialog stays open. Current course gone: the dialog closes and the page shows not-found with the `h1` focused (as R5-S6).
- Q1 Are R5 and R8 MODIFIED for the fifth button? Yes. They are corrections, so the size stays two new requirements.
- Q2 `design-code.md` names four row buttons. The lane rules forbid editing it here, so the new wording goes to "Decisions to check".
- Q3 Is `errors.LANGUAGE_PAIR_MISMATCH` added now? No. The picker cannot produce a mismatch (a course's languages never change), and the generic banner covers a forged case; #595 takes it.
- Q4 What does #595 get? Its second requirement is R26 (R24 is taken; check again then). It adds lesson and part pickers on top of the hook.

## Research

One angle, `frontend-researcher` (the copy on the course page): the backend is ready and needs no change; the assign-student dialog is the model for the phases, focus and 404 recovery; `listCourses()` already reads every page; R5 and R8 list four row buttons and become false. The report predates the latest merges; `design.md` is written against the current code.

## What Changes

- The course page gets a "Copy" button on every lesson row and a dialog that copies the lesson into an own course with the same language pair.
- The dialog reports a full target course, a gone lesson, a gone course and other failures.
- R5 and R8 name five row buttons.

## Out of scope

- Moving an item (#595).
- Copying a part or a single item (not planned).
- Copy from the lesson page or from the courses list.
- Opening the copy for students.
- `errors.LANGUAGE_PAIR_MISMATCH` (Q3).
- Protection against a second copy when an answer is lost (the request is not idempotent).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-structure`: ADDED R16 and R18; MODIFIED R5 (scenarios S2 and S9) and R8 (scenarios S1, S2 and S3).

## Impact

`frontend/src`: `pages/CoursePage.tsx`, a new copy dialog and a new hook under `pages/`, `api/lessons.ts`, `i18n/en.json`, `i18n/ru.json`, and Vitest and Playwright tests. No backend, API, migration, dependency or token change.
