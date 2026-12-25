# Design

## Context

See proposal.md "Why". The dialog's lists and its reading after a move answered 404 are in `pages/useMoveTarget.ts`; the course list is read by `pages/useMatchingCourses.ts`, which the lesson copy dialog shares.

- `goneCourse` in `useMoveTarget.ts` treats every lessons 404 as a gone target course, the current course included (first load, a new choice, the retry, and `classify`). `goneLesson` already checks for the current lesson.
- `classify` drops a late answer itself, but `courses.reload()` has set the courses phase to `error` before `classify` can check. A courses error blocks all three selects.
- `choosePart` already drops the move (`drop()`), and a move that answers after the not-found state already changes nothing. Both lack tests only.

## Goals / Non-Goals

**Goals:** one 404 rule; a dropped move's course read changes nothing; tests for the four uncovered cases; the flaky tests explained.

**Non-Goals:** cancelling requests (`AbortController`), a refactor of `classify`, a change to the copy dialog.

## Decisions

1. **One 404 rule.** It replaces design D7 of the archived change `ui-item-move` (not edited) where D7 lists the 404 cases one by one: an answer the dialog still waits for that shows the current course or lesson gone closes the dialog and shows the lesson not-found state (R9-S6); any other 404 it waits for is a gone target or a gone item. D7's reading order after a move 404 (courses, then the chosen course's lessons, then the chosen lesson's parts, else the item), its load state with "Try again" and its direct gone state for a count 404 stay. In code: `goneCourse` begins with `courseId === source.courseId` → `onPageGone()` and return, as `goneLesson` does for the lesson. That one check covers every caller; R17-S19 proves it on opening (run 9), after "Try again" (run 10), after a new choice (run 7) and after a move (run 8). Alternative: a check at each caller; rejected, a list of cases is the cause of #1024.
2. **A dropped course read (option A).** `reload(dropped?: () => boolean)` in `useMatchingCourses`; `classify` passes its `stale`. Order after the answer:
   1. unmounted or superseded by a newer read: return (as today);
   2. failed: if `dropped`, return without setting `error` (phase and list stay); else `error`;
   3. the list lacks the current course: `onCurrentGone()`, dropped or not, because the page itself is gone;
   4. if `dropped`: return, the list is not applied;
   5. else apply the list.

   The current-course check comes before the `dropped` check, or a dropped read would hide a gone course. Not applying a dropped successful list also keeps a list without the chosen course from taking that choice away. The copy dialog is unaffected: it calls `reload()` with no argument, so steps 2 and 4 behave as today, and `retry` and the first load pass none either. Its reload after a 404 runs inside the submit with the select disabled, so no new choice can be made during it. Alternatives: a `cancel()` on the hook (must spare the first load and would skip the current-course check); leave the error and focus "Try again" (the new choice stays blocked, which is the reported bug).
3. **No new dependency. No Flyway migration.**
4. **Flaky tests (#969).** R17-S11, S13 and S23 of `MoveItem.test.tsx` fail in CI and locally with `expected '?item=i1' to be ''`. The cause is not known: comments on #969 report failures under load and also when the file runs alone, on macOS. The implementer finds it: a test that does not wait, or a real late navigation. Three outcomes:
   - a test cause: fixed here, without losing an assertion, and proven by a forced ordering that reproduces the failure before the fix and not after, or by repeated runs under load before and after it (idle runs of the one file can pass with the cause still there);
   - a small product bug inside the move dialog: back to the main agent as a question with the options;
   - any other product bug: an issue, or a comment on an existing one.
   Result: a test cause, see proposal Clarification 9.

## Risks / Trade-offs

- [A dropped read is skipped as a whole and a gone current course goes unnoticed] → the current-course check runs first; a run in R17-S20.
- ["Any answer" read too widely acts on superseded answers and breaks R17-S2] → the rule says "an answer the dialog still waits for"; the sequence checks stay.
- [jsdom does not show focus falling to `<body>` when a select is disabled] → the tests assert the selects are enabled and focus the select before its `change`.

## UI design

### Screens touched

The "Move" dialog on the teacher's lesson page. No visible change to any screen; only which existing state appears.

### Layout (desktop and 360 px)

Unchanged.

### States per screen

- Current course gone on its lessons read: the dialog closes and the lesson page not-found state (R9-S6) shows. Today: an alert "“<course>” no longer exists" inside the dialog.
- New choice during a held retry, the course read then failing: the first step as for any choice (three selects, "Cancel", the primary), no alert. Today: all selects disabled with the courses alert.
- Empty, loading, disabled and success states: unchanged.

### Copy (i18n keys and text)

None new or changed.

### A11y

The not-found state focuses its `h1`, never `<body>`. After a new choice focus stays on the select just used; nothing moves it. No new keyboard behaviour or `aria-*`.

### Components and tokens

Reused unchanged; no new token.

### Visual plan

Hierarchy, layout, density, tokens, components and i18n keys are unchanged, desktop and 360 px alike.

### Live-check items

- `/teacher/courses/:courseId/lessons/:lessonId?item=:itemId`, teacher, `en`, desktop: open "Move", choose another course, delete the current course in a second tab, choose the current course again; expect the not-found state with the `h1` focused. Not a shot: an existing state reached by a two-tab race.
- Same route, `ru`, 360 px: the same sequence; the not-found state reads in Russian with no horizontal scroll. Not a shot: phone and locale.
- The late-read and late-move races cannot be produced by hand reliably (two held requests); Vitest covers them.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element; then the delete rule applies." `design-code.md#Accessibility`
- "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target" `design-code.md#Accessibility`
- "nothing is restored when the person moved focus to another control during the request." `design-code.md#Accessibility`
- "A pending request keeps the dialog open." `design-code.md#Accessibility`
- "First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields." `design-code.md#Components/Dialog`
- "Error banners are `role="alert"`; success and neutral banners are `role="status"`." `design-code.md#Components/Banner`
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute (the focus-keeping pending retry in States is the one exception)." `design-code.md#Space and shape`
- "the focus-keeping pending retry ("Try again" while its retry runs): `aria-disabled="true"` and no native `disabled`, so focus stays on it" `design-code.md#States`
- "Errors recover, or leave the UI broken? [...] Does anything look like it worked but didn't?" (persona "Riley", test questions) `critique-rubric.md#Persona walk-throughs`
- "work kept when something fails (no wiped form)." `critique-rubric.md#Nielsen's 10 heuristics`
- "All copy goes through i18n"; a message "says what happened and how to fix it" `checklist.md#Rules`, `project-rules.md#Resolved conflicts` (C10)

### Shot list

No screenshots: no visible change. The only state reached differently is the existing not-found state, and the removed blocked dialog is a race that the Vitest runs check.
