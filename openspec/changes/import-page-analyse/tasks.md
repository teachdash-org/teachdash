# Tasks

## 1. Failing tests

Pass 1 adds only tests, test support and stubs marked `STUB` (`PageAnalyser`, `PageAnalysis`,
the three properties, the `layoutHint` default). The service stub throws 501. Fixtures and
answers are invented, in English and Russian. The tests call the service through the application
context with the fake provider. Each test must fail at its THEN.

- [x] 1.1 Test support: a base on `ImportExtractApiTest` with layout answer builders, the
  callback recorder, pages of chosen sizes and a page with a colour per band
  (`CropFixtures.pngOf`); verify the existing extraction tests pass
- [x] 1.2 Layout: `content-import/R11-S1` to `S11`; verify each fails at its THEN
- [x] 1.3 Blocks and stops: `R12-S1` to `S6`; verify each fails at its THEN
- [x] 1.4 Access, limits, privacy, settings: `R13-S1` to `S8`; verify each fails at its THEN

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Refactoring (backend)

- [x] 3.1 Move `ask`, `requireValidItem` and the prompts to `RegionExtractor`, the JSON reading
  to `AnswerJson` and the pixel rounding to one function used by `PageCropper` (design D-1,
  D-4), with no behaviour change; verify the existing extraction, parser and crop tests pass
  with no edit

## 4. Page analysis (backend)

- [ ] 4.1 `layoutHint` on the extractors, `LayoutParser` and `PageAnalysis` (design D-3, D-6);
  no test of its own passes before 4.2
- [ ] 4.2 `PageAnalyser` with its prompt, block loop, mapping, callback and log line (design
  D-2, D-5, D-7); verify the R11, R12 and `R13-S1` to `S5`, `S7`, `S8` tests pass, and that each can
  fail by breaking the rule it covers (name the break in the report)
- [ ] 4.3 The three settings with their start checks; verify `R13-S6` passes and fails when a
  check is removed

## 5. Documents and verification

- [ ] 5.1 Add the three settings with their ranges to the comment in `application.properties`
  and to `docs/deployment.md`, with the cost of a page (up to 31 calls, 62 requests); verify the
  text against design D-7 and "Cost bound"
- [ ] 5.2 `scripts/check-scenario-coverage.sh` and `scripts/full-build` once, green, before the
  code gate. No e2e

## Workflow follow-up

- Code review gate.
- Note for #443 (main agent): it must check that the teacher is active before the analysis (R13).
- Archive the change in the same PR (PR description has `Closes #549`); in the archive also
  update the Purpose of `content-import`: the backend can find the exercises of a whole page and
  return a draft of each, storing nothing.
- Mark the PR ready for the final code owner review.
