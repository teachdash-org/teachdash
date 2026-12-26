# Tasks

## 1. Failing tests

Pass 1 adds tests, test support, stubs marked `STUB` (endpoints answering 501, the page saver)
and `V52__import_drafts.sql` (design D-3). Each test has its scenario ID in the display name,
fails at its THEN, and sets up no data through the new endpoints (rows are written directly
where the WHEN is not the POST itself). Fixtures are invented, in English and Russian.

- [x] 1.1 Test support: a base on `ImportRenderTestBase` with the layout answer builders, draft
  rows and job states written directly, the failing enqueue and the analysis test double; check
  that V52 is the next free number; verify existing import and table-listing tests pass (the whole suite runs in
  6.3, not per slice)
- [x] 1.2 Saving (slice 3): `content-import/R15-S1` to `S15`, and saver-level tests against the
  `STUB` saver with a built analysis: order and titles, `en` and `ru` (R15-S1, S2), image items
  (R15-S3, S4), part limit (R15-S8), library full (R15-S10, S11), refused payload (R15-S13);
  verify each fails at its THEN
- [x] 1.3 Endpoints (slice 4): `content-import/R14-S1` to `S10`; verify each fails at its THEN
- [x] 1.4 Job (slice 5): `content-import/R16-S1` to `S16`; verify each fails at its THEN

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Saver service (backend)

- [x] 3.1 The page saver (design D-6 steps 4 to 7, D-7); verify the saver-level tests of 1.2 pass
  and prove each able to fail by breaking the rule it covers (name the break in the report)

## 4. Tables and endpoints (backend)

- [x] 4.1 Draft repository, POST, GET, list, DELETE, the settle step and the new codes (design
  D-3, D-5, D-10); verify `R14-S1` to `S10` (S1 up to its queued read) and `R16-S6` pass
- [x] 4.2 Prove the tests of 4.1 able to fail, one break each, named in the report

## 5. Job (backend)

- [x] 5.1 The `import.draft` handler with page start, callback, page fail and the next job, and
  the two job properties (design D-2, D-5, D-6); verify `R14-S1`, every `R15` and every `R16`
  test passes
- [x] 5.2 Prove the tests of 5.1 able to fail, one break each, named in the report

## 6. Documents and verification

- [x] 6.1 The two job settings in the comment of `application.properties` and in
  `docs/deployment.md`; verify against design D-2
- [ ] 6.2 Compare the migration number with `main` again and renumber if taken
- [ ] 6.3 `scripts/check-scenario-coverage.sh` and `scripts/full-build` once, green, before the
  code gate. No e2e

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR (PR description has `Closes #443`); in the archive also
  update the Purpose of `content-import`: a teacher can draft whole pages of an import into a
  lesson, saved page by page as parts and items by background jobs, with progress and cancel.
- Note for #503 (main agent): the codes of design D-10, and `courseId` in the list entries.
- Mark the PR ready for the final code owner review.
