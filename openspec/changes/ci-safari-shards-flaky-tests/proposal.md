# Proposal: ci-safari-shards-flaky-tests (Refs #1119, closes #1120)

First of the three PRs of #1119.

## Clarifications

Unattended run. The engineer answered the first question; D1-D9 were decided by the main agent on the engineer's delegation.

- Asked: what "do it yourself" covers, and what to do while a finished PR is not merged. Answer: all gates are delegated, the final review and the merge stay with the engineer; the next PR is stacked on the finished one.
- D1. `skip_specs: true`. The change is CI, tests and one product fix (D5) that makes the code do what `web-item-photo-answer/R3-S10` already says. No requirement or scenario text changes. A tooling change may not touch `frontend/src`, but #1119 asks for these fixes in a PR of their own.
- D2. `phone-safari` gets 4 shards, the other projects keep 2. Its test step sums to 28-31 minutes on `main`, so 3 shards would leave about 10 minutes each with an uneven split, and the suite grows. The second PR splits all projects by measured time.
- D3. A test is fixed only if its race is shown: it fails under a forced order (design.md) with the recorded kind of error and passes after the fix. The exception: three address reads that #969 names from reading, which get the same wait as the proven one.
- D4. No assertion is removed or weakened, no timeout is raised, no retry is added.
- D5. `Upload.test.tsx` R3-S10 (7 of 18 runs fail here with six runs in parallel) is a product defect, not a test race: the announcement queue clears the region and writes the next text from two timers, and React can render both at once. The clear is then lost, which R3-S10 forbids ("each in its own task, so the observer sees the clear"). It is fixed in the product.
- D6. `itemTest.spec.ts` R2-S9 needs no change: #884 fixed its cause and it has not come back since.
- D7. `itemImage.spec.ts` R2-S3 is a race in the test: the focus moves to "Replace image" a task after the button is visible, and WebKit loses a `fill` that straddles it. It is not #1117, which needs a first Save and stays open. The same wait goes into the two places of `itemAudio.spec.ts` with the same editor code, and its `openDraft` gets the wait #884 gave the image one.
- D8. Tests of #969 that only time out under load, or fail under a forced order because it is slower than the wait, are not changed. They are listed in the comment on #969.
- D9. No full local e2e run. The code under e2e changes in one hook, and one dispatched CI run of the branch proves both the new shards and the edited specs on Linux.

## Why

`main` turns red with no broken code: the second `phone-safari` shard comes close to its 20 minute step limit, and known flaky tests fail now and then. Once e2e runs only on `main` (second PR), each of them would file a false issue.

## What Changes

- `.github/workflows/ci.yml`: 4 shards for `phone-safari`.
- `frontend/src/items/photo-answer/usePhotoList.ts`: each step of an announcement waits for the render of the one before.
- Vitest: waits for the error banner, the address, the selected row and the heading before they are read.
- Playwright: waits in `homeworkSelect`, `itemImage`, `itemAudio` and `studentResults`.

## Out of scope

- The rest of #1119, #1117, and the flaky tests of #817 and #969 that #1119 does not name.
- Any visible change to a screen.

## Research

One angle, `frontend-researcher`: the causes of the four e2e flakes on `phone-safari` (D6, D7, and `studentResults.spec.ts` R6-S7 of #808: `asTeacher` returns while the course list is loading, and the next `page.goto` cancels that request, which WebKit reports as an error). The Vitest races come from the forced orders of design.md, run by the main agent.
