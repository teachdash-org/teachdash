# Design: ci-safari-shards-flaky-tests

UI design: none, no product code changes.

## Shards

The `e2e` matrix gets `shard: [1, 2, 3, 4]`, a `shards` value per project (4 for `phone-safari`, else 2) and `exclude` lines for shards 3 and 4 of the other projects. The run uses `--shard="$SHARD/$SHARDS"`. A run of `main` then has 14 jobs plus `ci-ok`.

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
| `items/photo-answer/Upload` R3-S10 | none needed: "1 photo added." for "" in parallel runs | `flush` waits outside `act` (D5) |

Upload R3-S10 still fails under the forced clock after the fix, because the product queue does not wait for a render (D5); its proof is the repeated normal runs. The other address reads of `LessonPage` and `LessonPageActions` did not fail in any of the runs and stay.

Playwright, `phone-safari`:

- `itemImage` R2-S3: React's scheduler messages are held once "Replace image" exists, until a text area has the focus. The old test loses the caption; the new one waits for the focus on the button.
- `studentResults` R6-S7: a proxy answers the course list 3 s late. With the old `asTeacher` the next `page.goto` closes that request before its answer; the new one waits for the course link, and the request ends first. macOS WebKit does not report the closed request as an error, so the error text itself is not reproduced.
- `homeworkSelect` R3-S11: a page script delays the scroll that follows the focus by 300 ms. The old test fails with the CI numbers. The new one first waits until the next checkbox has the focus, then reads its position until it holds. It must still fail with the scroll reserve removed.

## Risks

- A forced order shows that a race exists and that the fix holds, not that the CI failure had no other cause. A later failure is recorded on #817 or #969.
- `asTeacher` waits for the course by its title, so it fails if a caller mocks the list. All callers are run.
