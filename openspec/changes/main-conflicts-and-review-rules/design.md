# Design: main-conflicts-and-review-rules

## What a merge of `main` adds to a change

Today `only_bookkeeping <from> <to>` compares two commits, so everything that a merge of `main` brought in looks like an unreviewed edit. The new function `own_steps <from> <to>` in `lib.sh` cuts the way from `from` to `to` into steps that hold only the change's own edits. It walks back from `to` along the first parents:

- Commits between two merges of `main` are one step: the diff from the older end to the newer end, as today.
- A merge of `main` is a commit with two parents whose second parent is an ancestor of `origin/main`. It is one of three kinds:

| Kind | Test | Result |
|---|---|---|
| clean | `git merge-tree --write-tree <parent 1> <parent 2>` succeeds and gives exactly the tree of the merge | no step |
| own lines unchanged | the change's diff before (merge base to parent 1) and after (parent 2 to the merge) has the same added and removed lines, in the same order, per file | no step |
| resolved by hand | anything else | a step: from the tree that git produced, with its conflict markers, to the merge |

- Any other merge is part of the ordinary step around it, as today.
- If `from` is not on the first-parent line of `to`, there is one step from `from` to `to`, as today.

The own diff is taken with `git diff -U0 --no-renames --binary --no-ext-diff --no-textconv`, without the `@@` and `index` lines: these change when `main` edits another place of the same file. File names, modes and binary content stay in the comparison. A resolution that drops or changes a line of `main` shows up as an added or removed line, so it is not "unchanged".

What the comparison does not see: the same own lines put at another place of the file. CI runs on the merged code; this is accepted.

A step of the third kind also lists the files that git reported as conflicting. A conflict where one side deleted the file can be resolved to exactly what git left in the tree; without the list it would look empty.

Users of the steps:

- `only_bookkeeping`: true when every file of every step is a bookkeeping file. So `gate-check`, the archived gate and the carried approvals in `gate-status` need no change of their own.
- The changed-line counts against the limit of 150 in `gate-check` and `gate-approve`: the sum over the steps.
- The file lists of the tests gate (a changed earlier test, a file outside the tests): the files of the steps.

A resolution that is not bookkeeping never passes as `CHECK diff`: `gate-check` fails, names the merge and prints `git show --remerge-diff <merge>`, which shows the resolution only. A fresh reviewer gets that command, not the PR. If fix commits were made too, it gets both diffs.

`gate-status` counts commits after the code approval by their date. When these are only bookkeeping and merges of `main` that need no review, the line says so.

`git merge-tree --write-tree` needs git 2.38. Without it, or without `origin/main`, a merge is read as today: the gate then asks for a review and never skips one.

## The conflict check

`base_conflict <base>` in `lib.sh` fetches `origin/<base>` and runs `git merge-tree` on it and `HEAD`. It changes nothing in the working tree. It has three results: no conflict, a conflict with the file names, not readable.

- `gate-request` runs it first, before it edits the PR or posts anything. On a conflict it refuses and prints the files and the two commands. When the fetch or the PR's base cannot be read, it exits 3 with `RETRY`, as the other scripts do.
- `gate-check` runs it for every gate: a conflict is a `FAIL`, so it does not wait for CI.

## The rule for agents

- Before every gate request the agent that runs the flow runs `gate-request`; if it refuses with a conflict, the agent merges `origin/main` once, resolves, runs the tests of the files with a conflict, commits, pushes and requests again. Without a conflict nothing is merged.
- The proof after the merge is CI on the new head. The full build is not repeated after it.
- Own lines unchanged: no review. Otherwise a fresh reviewer of the gate's role reads the resolution only.
- When `main` changed behaviour that the change relies on, so that the resolution is a decision, the agent stops and asks. An unattended run takes it to the stop list or decides and logs it, as for other questions.
- A conflict after the last gate is resolved once more, right before the merge, by the same rules. The engineer or `gate-check` finds it. After a resolution that needs a review, the code gate is requested and approved again, then `archived`.

## Flaky e2e tests

`retries: process.env.CI ? 1 : 0`. Playwright reports a test that failed and then passed as `flaky`, and the job is green. `main-red` reads only `unexpected`, so it does not change.

A new job `e2e-flaky` runs after `e2e` on a push to `main`, whether e2e passed or not. `ci-ok` does not need it. It runs `scripts/flow/main-flaky`:

1. It downloads the e2e reports of the run and lists the flaky tests with their projects and the first error.
2. It looks for the open issue of the test: first the exact title `Flaky test: <name>`; then an open issue with "flaky" in its title whose title or body has both the name of the spec file and the ID of the scenario. The names have the same form as in `main-red`; the shared code moves to `lib.sh`.
3. It comments with the run, the projects and the error, or creates the issue. More than one match: it takes the oldest.
4. At most 10 tests per run are recorded; the others are only printed.

The text of a report is untrusted, as in `main-red`: names are reduced, errors are printed as an indented block, and nothing is evaluated.

## Rules of Part 3

| Rule | Where |
|---|---|
| Break the code that a new or changed test covers, see the test fail for the right reason, restore the code, name the break and the failure in the report | constitution section 2, `implementer.md`, `frontend-implementer.md` |
| Check that the report names it for each such test; a missing proof is a finding | `reviewer.md`, `code-gate-reviewer.md` |
| The critic's second round only after a medium or high finding | `workflow.md`, `orchestrator.md` |
| No `sleep` or polling loop to wait for an agent or a run: start it in the background and end the turn. An orchestrator hands back once, after every role it started has ended | `orchestrator.md`, `delegated-mode.md`, `change-orchestrator.md` |
| A tooling change may edit test files (`*.test.ts`, `*.test.tsx`) under `frontend/src`, nothing else there | `workflow.md`, `snippets/tooling-change.md` |

The waits inside the flow scripts (at most 60 seconds) stay.

## Risks

- A review is skipped that was needed. Every doubtful case (old git, unknown parent, another diff) falls to "review", and the tests cover a hidden edit in a merge.
- The retry hides a real race in the product. Each one leaves a comment on an open issue.
