# Tasks: ci-safari-shards-flaky-tests

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the numbers go into the PR block "Proofs".

## 1. Shards (closes #1120)

- [ ] 1.1 4 shards for `phone-safari` in `.github/workflows/ci.yml`. Proof: a dispatched run of the branch has 2 + 2 + 4 e2e jobs, the shard test counts of each project add up to one full project, and every `phone-safari` step stays well under 20 minutes.

## 2. Vitest

- [ ] 2.1 The announcement queue waits for each render. Proof: `Upload.test.tsx` fails in repeated parallel runs before and in none of the same number after; it passes under the forced orders.
- [ ] 2.2 The waits of the design table. Proof: each test fails under the forced order before and passes after; the three address reads found by reading are named as such.
- [ ] 2.3 The whole suite, lint, format and the type check. Proof: results.

## 3. Playwright

- [ ] 3.1 `itemImage`, `itemAudio`: wait for the focus after an upload and after a new draft. Proof: the forced order on R2-S3, before and after.
- [ ] 3.2 `studentResults`: `asTeacher` waits for the course list. Proof: the forced order on R6-S7, before and after; the whole file passes.
- [ ] 3.3 `homeworkSelect` R3-S11: the position is read until it holds. Proof: the forced order, before and after.
- [ ] 3.4 The four files on `phone-safari`, and the dispatched run on all projects. Proof: results.

## 4. Issues

- [ ] 4.1 Comments on #817, #808 and #969: what is fixed, what was tried, what stays open. Proof: links.

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- Mark the PR ready for the final code owner review
