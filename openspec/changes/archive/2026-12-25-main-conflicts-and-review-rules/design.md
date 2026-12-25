# Design: main-conflicts-and-review-rules

## What a merge of `main` adds to a change

Today `only_bookkeeping <from> <to>` compares two commits, so everything that a merge of `main` brought in looks like an unreviewed edit. The new function `own_steps <from> <to>` in `lib.sh` cuts the way from `from` to `to` into steps that hold only the change's own edits. It walks back from `to` along the first parents:

- Commits between two merges of `main` are one step: the diff from the older end to the newer end, as today.
- A merge of `main` is a commit with two parents whose second parent is an ancestor of `origin/main`. It is one of two kinds:

| Kind | Test | Result |
|---|---|---|
| clean | `git merge-tree --write-tree <parent 1> <parent 2>` succeeds and gives exactly the tree of the merge | no step |
| edited by hand | anything else: a resolved conflict, or an edit hidden in a merge without one | a step of its own: from the tree that git produced, with its conflict markers, to the merge |

- Any other merge is part of the ordinary step around it, as today.
- If `from` is not on the first-parent line of `to`, there is one step from `from` to `to`, as today.

A step of the second kind also lists the files that git reported as conflicting. A conflict where one side deleted the file can be resolved to exactly what git left in the tree; without the list it would look empty.

Users of the steps:

- `only_bookkeeping`: true when every file of every step is a bookkeeping file. For a merge edited by hand only the task ticks of the branch's own change and reports count as bookkeeping: a resolution in `openspec/specs/` or `openspec/changes/` can lose text of `main`. So `gate-check`, the archived gate and the carried approvals in `gate-status` need no change of their own.
- The changed-line counts against the limit of 150 in `gate-check` and `gate-approve`: the sum over the steps. When a merge lies in the range, `gate-check` prints under its `CHECK diff` line one `git diff <a> <b>` per step: these are what the main agent reads. The range that `--diff-checked` and the `approved` entry name stays `<reviewed>..<head>`.
- The tests gate: the file lists (a changed earlier test, a file outside the tests, a gap between two requests) are the files of the steps. A report whose range or head ends at `b` counts for a request that ends at a later commit when there is no step between them. After a merge the gate is requested again with the same start and the new head.

A merge that needs a review never passes as `CHECK diff`: `gate-check` fails, names the merge and prints `git show --remerge-diff <merge>`, which shows the resolution only. A fresh reviewer gets that command, not the PR. If fix commits were made too, it gets both diffs. This review is not one of the 2 re-review rounds, and its findings are to be fixed in the PR.

`gate-status` counts commits after the code approval by their date. When these are only bookkeeping and merges of `main` that need no review, the line says so.

`git merge-tree --write-tree` needs git 2.38. Without it, or without `origin/main`, a merge is read as today: the gate then asks for a review and never skips one.

## The conflict check

`base_conflict <base>` in `lib.sh` fetches `origin/<base>` and runs `git merge-tree` on it and `HEAD`. It changes nothing in the working tree. It has four results: no conflict, a conflict with the file names, not readable for now (a failed fetch), and not possible (the base branch is gone, or git is older than 2.38).

- `gate-request` runs it first, before it edits the PR or posts anything. On a conflict it refuses and prints the files and what to do: the two commands of the merge, or, for a PR whose base is not `main` or whose state block has another `base`, that nothing is merged, that `restack` is run once the parent has landed, and that the issue is parked when it has not landed or `restack` refuses. Not readable is exit 3 with `RETRY`, as in the other scripts; not possible is a refusal with the reason.
- `gate-check` runs it for every gate: a conflict or "not possible" is a `FAIL`, so it does not wait for CI, and not readable is `RETRY`.

## The rule for agents

- Before every gate request the agent that runs the flow runs `gate-request`; if it refuses with a conflict, the agent merges `origin/main` once, resolves, runs the tests of the files with a conflict, commits, pushes and requests again. Without a conflict nothing is merged.
- The proof after the merge is CI on the new head. The full build is not repeated after it.
- A fresh reviewer of each role that has a report for the gate reads the resolution only: for a code gate with screenshots the `visual-reviewer` too, because `gate-check` asks for its latest report on the reviewed code. A merge that git made without a hand edit is not reviewed.
- A stacked PR merges neither `main` nor its parent. A conflict that `restack` cannot solve (the parent has not landed, it moved, or `main` changed a file of the change) parks the issue; this goes into the stop list.
- When `main` changed behaviour that the change relies on, so that the resolution is a decision, the agent stops and asks. An unattended run takes it to the stop list or decides and logs it, as for other questions.
- A conflict after the last gate is resolved once more, right before the merge, by the same rules: the resolution is reviewed, the code gate is requested and approved again, then `archived`. The engineer or `gate-check` finds the conflict.

## Flaky e2e tests

`retries: process.env.CI ? 1 : 0`. Playwright reports a test that failed and then passed as `flaky`, and the job is green. `main-red` reads only `unexpected`, so it does not change.

A new job `e2e-flaky` runs after `e2e` on a push to `main`, whether e2e passed or not. `ci-ok` does not need it. It runs `scripts/flow/main-flaky`:

1. It downloads the e2e reports of the run and lists the flaky tests with their projects and the first error.
2. It looks for the open issue of the test: first the exact title `Flaky test: <name>`; then an open issue with "flaky" in its title that has the name of the spec file (without `.spec.ts`) and the whole scenario ID (`<capability>/R<n>-S<n>`, not a part of a longer one) on one line of its title, body or a comment. Both come from the raw title of the test. A test without an ID is matched by the exact title only. The titles have the same form as in `main-red`; the shared code moves to `lib.sh`.
3. It comments with the run, the projects and the error, or creates the issue. More than one match: it takes the oldest.
4. At most 10 tests per run are recorded; the others are only printed.

The text of a report is untrusted, as in `main-red`: names are reduced, errors are printed as an indented block, and nothing is evaluated.

## Rules of Part 3

| Rule | Where |
|---|---|
| For every new or changed backend and Vitest test: break the code it covers, see the test fail for the right reason, restore the code, name the break and the failure in the report. In pass 1 the red run is this proof | constitution section 2, `implementer.md`, `frontend-implementer.md` |
| Check that the report names it for each such test; a missing proof is a finding | `reviewer.md`, `code-gate-reviewer.md` |
| The critic's second round as D12 says | `workflow.md`, `orchestrator.md` |
| No `sleep` or polling loop to wait for an agent or a run: start it in the background and end the turn. An orchestrator hands back once, after every role it started has ended | `orchestrator.md`, `delegated-mode.md`, `change-orchestrator.md` |
| A tooling change may edit test files (`*.test.ts`, `*.test.tsx`) under `frontend/src`, nothing else there. Such an edit does not make it a change "touching `frontend/src`": no UI design section, frontend critic, screenshots or tests gate | `workflow.md`, `snippets/tooling-change.md`, `gate-check` (archived gate) |

The waits inside the flow scripts (at most 60 seconds) stay.

## Risks

- A review is skipped that was needed. Every doubtful case (old git, unknown parent, another tree) falls to "review", and the tests cover a hidden edit in a merge.
- The retry hides a real race in the product. Each one leaves a comment on an open issue.
