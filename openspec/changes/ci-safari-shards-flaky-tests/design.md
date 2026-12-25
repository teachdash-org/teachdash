# Design: ci-safari-shards-flaky-tests

UI design: none, no rendered change (the text and order of the announcements stay as specified).

## Shards

The `e2e` matrix gets `shard: [1, 2, 3, 4]`, a `shards` value per project (4 for `phone-safari`, else 2) and `exclude` lines for shards 3 and 4 of the other projects. The run uses `--shard="$SHARD/$SHARDS"`. A run of `main` then has 14 jobs plus `ci-ok`.

## The announcement queue (`usePhotoList.ts`)

Today: `setAnnouncement('')`, then a timer writes the text, then a timer starts the next one, which clears again. Nothing waits for a render, so under load "text" and "" or "" and the next text land in one render.

New: an effect on the announcement plans the next step, so a step starts only after the last one is in the DOM. The state is an object, so every step renders, also a clear of an empty region. The texts, their order and the clear before each of them stay.

## Forced orders (temporary, never committed)

Vitest: a setup file loaded before `test-setup.ts` moves `performance.now` on by a step at each read, so React yields after each unit of a transition, and optionally slows `setImmediate`. Runs: step 3 on the whole suite; step 10, and step 3 with 8 ms, on the lesson pages and the editors. A failure inside a `waitFor` that ran out is caused by the slowness and is not a race.

| Test | Error under the forced order | Fix |
|---|---|---|
| `items/photo-answer/Editor` R1-S6, R7-S20 | banner is null | wait for the banner |
| `items/voice-recording/Editor` R1-S6, R7-S19 | banner is null | same |
| `items/numeric/Editor` R2-S12 | banner is null | same |
| `pages/ItemEditor` R1-S44 | the new row is not selected yet | wait for `aria-current` |
| `pages/LessonPage` web-content-structure/R9-S42 (3), web-client/R49-S4 | no heading yet | wait for the heading |
| `pages/LessonPageActions` R20-S31 | no heading yet | same |
| `pages/ItemEditor` `closeAndExpectFocus` and R8-S38, `pages/LessonPageHidden` R23-S18 | none seen; found by reading (#969) | wait for the address |
| `items/photo-answer/Upload` R3-S10 | clear or text missing in the log; fails without a forced order too | product fix |

The other address reads of `LessonPage` and `LessonPageActions` did not fail in any of the runs and stay.

Playwright, `phone-safari`:

- `itemImage` R2-S3: React's scheduler messages are held once "Replace image" exists, until a text area has the focus. The old test loses the caption; the new one waits for the focus on the button.
- `studentResults` R6-S7: the course list is answered 3 s late. The old test gets the unexpected error; the new `asTeacher` waits for the course link.
- `homeworkSelect` R3-S11: the position after each Tab press is read until it holds, not once. Forced by a page script that delays the scroll that follows the focus. If the exact error cannot be forced, the PR says so.

## Risks

- A forced order shows that a race exists and that the fix holds, not that the CI failure had no other cause. A later failure is recorded on #817 or #969.
- `asTeacher` waits for the course by its title, so it fails if a caller mocks the list. All callers are run.
