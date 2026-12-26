**Hard limits (B3), every group:** nothing under `backend/src/main`; under `frontend/src` only
`*.test.ts` / `*.test.tsx`. A file that needs more: stop and report.

One group after the other on one tree, at least one commit each. Group 7 is for the
`frontend-implementer`, the others for the `implementer`. Flow tests land with their group, under
the case prefixes named here (`design.md`, "Proof per bullet"). Every changed or deleted existing
case is noted with its reason for "Proofs" (B4). Decision ids are in `design.md`.

## 1. Flow scripts (section 4 of the issue)

- [x] 1.1 C1 in `ci_read` and `ci-watch`. Proof: `ci reader tie:` (tie skipped; later cancelled run
      not green; the same through `ci-watch`).
- [x] 1.2 C8. Proof: `GITHUB_RUN_ATTEMPT=2 scripts/flow/test` passes.
- [x] 1.3 C3 in `gate-check tests`, and the two sentences in `workflow.md` "Gates". Proof:
      `tests link:` (skipped: stub, migration, change's own design, report; refused without a
      review: production code, a filled file that keeps a `STUB` line, build file, properties;
      hand-edited merge; no test link at all; re-approval); grep `Each link needs|reviewed the head`: both name the exception.
- [x] 1.4 C4. Proof: `ci notice:` (line before the first sleep; seen through `gate-approve`).
- [x] 1.5 C5 in `pr-draft` and `pr-ready`. Proof: `conflict warning:`.
- [x] 1.6 C2: `pr_issue`, `pr-draft --part`, the four readers, earlier `approved` entries ignored;
      say in `workflow.md` when to use it. Proof: `part of:` (a `Closes #` below the first `## ` not
      read; body without a heading; a second PR passes `gate-check tests` with part 1's entry).
- [x] 1.7 C6: `scripts/flow/spec-dropped`; `spec-writer` and both spec critic roles. No
      permission file is edited (C9); the role says what to report when the call is refused.
      Proof: `spec-dropped:`; `scripts/setup-agents --check`.
- [x] 1.8 C7 in `ci.yml`. Proof: `openspec pin:`; the `coverage` job is green on the PR.
      (Local: the test passes and the same `validate --specs` command gives 84 passed; the CI job
      is green on 029a99f9d.)

## 2. The whitespace-only path goes (section 8)

- [x] 2.1 K2 in `gate-check`, `gate-approve`, `workflow.md` "Gates" and `scripts/flow/test`.
      Proof: `tests formatting:` (without a report refused, with a `reapproval` report passes);
      the kept F4, FR10 and H11 cases pass with a report; G-ws
      `'whitespace.only|whitespace_only|only in whitespace|changes (only )?white ?space|ws_norm|ws_only|ws_start_ok'` finds
      nothing in `gate-check`, `gate-approve` and `workflow.md`.

## 3. Nobody looks at `main` (section 1)

- [x] 3.1 D1 in `lib.sh`, `main-red`, `main-flaky`. Proof: `main-red milestone:`,
      `main-flaky milestone:` (present, missing, unreadable).
- [x] 3.2 D2, all five edits. Proof: `main-red e2e-mail:`, `main-flaky e2e-mail:`, `ci.yml names:`;
      `CI=1` with `--list` on the smoke config and no `--reporter` writes
      `frontend/test-results/test-report.json`, with `rootDir` ending in `e2e-smoke`. If that needs
      the stack, say so in "Proofs".
- [x] 3.3 D3 texts: `workflow.md` "Red `main`" with the engineer's paragraph,
      `delegated-mode.md`, `orchestrator.md`, `AGENTS.md` and roles where they speak of it,
      `CONTRIBUTING.md`, script headers. Proof: G-main.
- [x] 3.4 No e2e on pull requests: nothing to edit. Proof: the `if` of `e2e` and `e2e-mail` is
      unchanged.

## 4. Far fewer follow-up issues (section 7)

- [x] 4.1 I7 (and I1): `flake`. Proof: `flake:` (never `issue create`; comment on an open issue;
      second run of the head refused; no issue still reruns; the comment body is a code block with no
      live `@name` or `#n` and an excerpt from the failing line).
- [x] 4.2 I2-I6 in `workflow.md` "Follow-up issues", and pointers to it from each place listed under
      I8 in `design.md`; the rule names `gh issue view <n> --json milestone` and
      `gh issue create --milestone`. Proof: G-follow; grep `json milestone` in `workflow.md`;
      `scripts/setup-agents --check`.
- [x] 4.3 The "Not filed" heading in the rule and in the decisions comment of
      `.github/pull_request_template.md` (this run's own block: written by the orchestrator). Proof: grep `Not filed` in both
      files. I9 needs no edit; I10 is 4.1 and G-follow.

## 5. The main agent runs what is waited for (section 3)

- [x] 5.1 E1, E2: `delegated-mode.md`, `orchestrator.md`, `change-orchestrator.md`; the report file
      under `RUN` in the `implementer`, `frontend-implementer` and `spec-writer` roles. Proof: G-run;
      in each of the three roles the report-file sentence names `RUN`; grep
      `'On a change touching .frontend/., write your detailed report'` over `.agents/roles` finds
      nothing.
- [x] 5.2 E3 everywhere it is said (`workflow.md` step 10 and "Test runs", `orchestrator.md`,
      `config.yaml`, `change-orchestrator.md`, `delegated-mode.md`). Proof: G-build.
- [x] 5.3 E4 in `workflow.md`; `scripts/full-build` needs no edit. Proof: its output names `bridge`.
- [x] 5.4 E5 in `researcher.md`. Proof: `scripts/setup-agents`, then the generated role can write.
- [x] 5.5 E7 task rule in `config.yaml`. Proof: `openspec instructions tasks` prints it.
- [x] 5.6 Layout measure line, size guideline (E6), re-read rule (E7). Proof: G-rules.

## 6. Rules for screenshots (section 9)

- [x] 6.1 K4 in `.agents/zshots.md` (item 4 and a "before each shot" item); the crop wording of
      `frontend-implementer.md` points to it and names no other method. The item includes the second
      crop for an element taller than the viewport. Proof: G-shots.
- [x] 6.2 K5 in `frontend-researcher.md`, `spec-writer.md`, `frontend-spec-critic.md`,
      `visual-reviewer.md` and the shot-list words of `config.yaml`; check `code-gate-reviewer.md`
      against `visual-reviewer.md`. `frontend-spec-critic.md` also judges the reason of a changed
      state's `no shot:` line. Proof: G-shots; read that rule; `scripts/setup-agents --check`.

## 7. Flaky unit tests (section 5, `frontend-implementer`)

- [x] 7.1 G2. Proof: a throwaway test measures one 50 ms delay in the second and third file of one
      worker; a racy test fails late and passes normally. Neither is committed.
- [x] 7.2 G3, G4: `late` in `scripts/frontend-files` (test files only; header and usage) and the role
      line. Proof: one run through it; a non-test file is refused.
- [x] 7.3 G5: `testTimeout`; `issue-comment` on #1144. Proof: diff and the comment link; no test
      gets a higher limit.
- [x] 7.4 G1: no edit expected. Proof: late run of `items/voice-recording/Review.test.tsx`, R3-S1
      and R3-S2 green; else fix in that file.
- [x] 7.5 The other tests of #1144 are out: nothing to do (#1144 is in `15 Red main`).

## 8. A check with a real model (section 6)

- [x] 8.1 H2: tag, `test` exclusion, `llmCheck` task. Proof: a normal test run does not run the
      class; `llmCheck` does.
- [x] 8.2 H3, H4: translation cases and factories. Proof: the table of 9.5.
- [x] 8.3 H5: three drawn pages and import cases, with the real `ImportCropService`.
      Proof: the images in `backend/build/llm-check/` are looked at; the table of 9.5.
- [x] 8.4 H1, H6: bridge start, stop and shutdown hook, table with errors apart, exit rule. Proof:
      after a finished run and after one stopped in the middle no bridge process and no temp file is
      left; a wrong answer does not fail the task; an unreachable server does.
- [x] 8.5 H9 rule in "Test runs" and `implementer.md`. Proof: G-rules.

## 9. Proof

- [x] 9.1 `scripts/flow/test` passes. B5: the old test and fixtures of `origin/main` against the
      new scripts fail only in cases of the B4 list, each explained.
- [x] 9.2 Mutation proof: remove each new refusal once; its case fails.
      (Code gate F1: a failing `git diff` did not fail closed in `own_names`/`step_names`; fixed,
      with cases and breaks. Not needed: a case where a `jq` or `rev-parse` call itself fails;
      named in "Proofs".)
- [x] 9.3 Greps over `openspec/workflow.md openspec/config.yaml .agents/*.md .agents/roles
      .agents/skills AGENTS.md CLAUDE.md CONTRIBUTING.md`, with the hits in "Proofs":
      - G-main `'main red|main-red|[Rr]ed .main|on .main.'`: allowed are "scripts file, agents
        ignore", "no queue takes `15 Red main`" and plain facts that e2e runs on `main`.
      - G-follow `'gh issue create|[Ff]ollow-up issue|14 Teaching|files? (one|an) issue|01 Run a
        lesson|files (one|those|the)|into issues|for an issue'` (one line when run): the rule only in
        "Follow-up issues"; elsewhere pointers or unrelated hits.
      - G-run `'RUN|in the background|does not return|exactly once|-<n>\.md'`: `RUN` defined, none of the
        replaced sentences left; the main agent's background commands may stay.
      - G-shots `'locator\.screenshot|6 px|getAnimations|no shot:|mouse\.move|Enter|second crop'` (also over `openspec/config.yaml`):
        `locator.screenshot` only as "never"; `6 px`, `getAnimations`, `mouse.move`, `Enter` and `second crop` in `zshots.md`; `no shot:`
        in the files of 6.2.
      - G-ws: as in 2.1.
      - G-build `'full.build|[Ff]ull build'`: none asks for a second local build after a fix round.
      - G-rules `'800 lines|re-reads|real browser|frontend-files late|llmCheck'`: each found.
- [x] 9.4 `scripts/full-build` green; `scripts/setup-agents --check` clean.
- [x] 9.5 One `llmCheck` run through the bridge; table in "Proofs". Set the H7 marks from it, only
      on cases with a wrong answer.
- [x] 9.6 Code gate with both `gate-check` versions (B2), both outputs in "Proofs".

## Workflow follow-up

- [x] Code review gate (`code-gate-reviewer`, brief with the commit range of each section).
- [x] Archive in the same PR (nothing to sync).
- [ ] `gate-check archived` with both versions (B2), both outputs in the morning report. (run by the main agent after the archive; result in the final report)
- [ ] Mark the PR ready for the final code owner review. (`pr-ready`, run right after the archive commit is pushed)
