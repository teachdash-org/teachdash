# Proposal: ci-safari-shards-flaky-tests (Refs #1119, closes #1120)

First of the three PRs of #1119.

## Clarifications

Unattended run. The engineer answered the first two questions; D1-D9 were decided by the main agent on the engineer's delegation.

- Asked: what "do it yourself" covers, and what to do while a finished PR is not merged. Answer: all gates are delegated, the final review and the merge stay with the engineer; the next PR is stacked on the finished one.
- Asked (2026-12-25, after the code review): may this tooling change edit test files under `frontend/src`, although `openspec/workflow.md` says a tooling change touches nothing there? Answer of the engineer: "Yes, and fix the rule". Allowed for this PR; the third PR of #1119 changes the rule and the reviewer snippet, so that a tooling change may edit test files under `frontend/src` but no product code.
- D1. `skip_specs: true` (answers Q1 of the critic). Under `frontend/src` only Vitest files change, no product code: the rule for tooling changes is about product behaviour, #1119 asks for these fixes in a PR of their own, and 2026-12-24-flaky-unit-tests is the precedent. No requirement or scenario text changes.
- D2. `phone-safari` gets 4 shards, the other projects keep 2. Its test step sums to 28-31 minutes on `main`, so 3 shards would leave about 10 minutes each with an uneven split, and the suite grows. The second PR splits all projects by measured time.
- D3. A test is fixed only if its race is shown: it fails under a forced order (design.md) with the recorded kind of error and passes after the fix. Exceptions, each named as such in the PR: three address reads that #969 names from reading, which get the wait of the proven one, `studentResults.spec.ts` R6-S7, whose race is shown by the request that closes early and not by the recorded error, and `itemAudio.spec.ts` `openDraft`, the only draft helper without the wait that #884 proved for the others.
- D4. No assertion is removed or weakened, no timeout is raised, no retry is added.
- D5. `Upload.test.tsx` R3-S10 (7 of 18 runs fail here with six runs in parallel) is a race in the test. Its `flush` waits inside `act`, which holds the renders until it ends, so the clear of the live region and the next text come in one render and the log misses the clear. `flush` now waits outside `act`; the assertions stay. The product queue also does not wait for a render between two steps. With a slowed React clock it then drops texts; no failure in a browser is shown. That goes into an issue together with `useRecorder.ts`, which has the same pattern.
- D6. `itemTest.spec.ts` R2-S9 needs no change: #884 fixed its cause and it has not come back since.
- D7. `itemImage.spec.ts` R2-S3 is a race in the test: the focus moves to "Replace image" a task after the button is visible, and WebKit loses a `fill` that straddles it. It is not #1117, which needs a first Save and stays open. The two tests that type after an upload into a new draft wait for that focus. An audio draft has its focus on Title, so an upload there moves none; only its `openDraft` changes.
- D8. Tests of #969 that only time out under load, or fail under a forced order because it is slower than the wait, are not changed. They are listed in the comment on #969.
- D9. No full local e2e run. No product code changes, and one dispatched CI run of the branch proves both the new shards and the edited specs on Linux.

## Why

`main` turns red with no broken code: the second `phone-safari` shard comes close to its 20 minute step limit, and known flaky tests fail now and then. Once e2e runs only on `main` (second PR), each of them would file a false issue.

## What Changes

- `.github/workflows/ci.yml`: 4 shards for `phone-safari`.
- Vitest: waits for the error banner, the address, the selected row and the heading before they are read; `flush` of the photo upload tests waits outside `act`.
- Playwright: waits in `homeworkSelect`, `itemImage`, `itemAudio` and `studentResults`.

## Out of scope

- The rest of #1119, #1117, and the flaky tests of #817 and #969 that #1119 does not name.
- Product code, and any visible change to a screen.

## Research

One angle, `frontend-researcher`: the causes of the four e2e flakes on `phone-safari` (D6, D7, and `studentResults.spec.ts` R6-S7 of #808: `asTeacher` returns while the course list is loading, and the next `page.goto` cancels that request, which WebKit reports as an error). The Vitest races come from the forced orders of design.md, run by the main agent.
