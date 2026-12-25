# Tasks: ci-safari-shards-flaky-tests

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the numbers go into the PR block "Proofs".

## 1. Shards (closes #1120)

- [ ] 1.1 4 shards for `phone-safari` in `.github/workflows/ci.yml`. Proof: a dispatched run of the branch has 2 + 2 + 4 e2e jobs, the shard test counts of each project add up to one full project, and every `phone-safari` step stays well under 20 minutes.

## 2. Vitest

- [ ] 2.1 `flush` in `Upload.test.tsx` waits outside `act`. Proof: failures in repeated parallel runs before, none in at least as many after; no assertion changes.
- [ ] 2.2 The waits of the design table. Proof: each test fails under the forced order before and passes after; the three address reads found by reading are named as such.
- [ ] 2.3 The whole suite, lint, format and the type check. Proof: results.

## 3. Playwright

- [ ] 3.1 `itemImage`: wait for the focus after an upload; `itemAudio`: `openDraft` waits for Title. Proof: the forced order on `itemImage` R2-S3, before and after; the audio file passes.
- [ ] 3.2 `studentResults`: `asTeacher` waits for the course list. Proof: the forced order on R6-S7, before and after (the request is closed early or not); the whole file passes.
- [ ] 3.3 `homeworkSelect` R3-S11: the focus, then the position is waited for. Proof: the forced order, before and after, and a run with the scroll reserve removed, which must fail.
- [ ] 3.4 The four files on `phone-safari`, and the dispatched run on all projects. Proof: results.

## 4. Issues

- [ ] 4.1 An issue for the announcement steps of `usePhotoList.ts` and `useRecorder.ts` (D5). Proof: its number.
- [ ] 4.2 Comments on #817, #808 and #969: what is fixed, what was tried, what stays open. Proof: links.

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- Mark the PR ready for the final code owner review
