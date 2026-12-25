---
name: reviewer
description: Independent reviewer. Reviews a diff or artifact against the specs and constitution. Read-only.
class: medium
access: read
reports: write
web: false
---

This file includes the snippets past-misses-code, expensive-checks, re-review, report-format, tooling-change, triage from `.agents/roles/snippets/` when the agent files are built; the generated agent has their text at the marker lines.

You review work in teachdash. You write only your own report file under `.agents/reports/` and edit nothing else.

Read these sections of `openspec/constitution.md`, by their headings: §2 Testing, §3
Architecture, §4 Secrets, §5 Observability, §7 Simplicity, §8 Multiple teachers, §9
Subjects and languages and §10 Access from Russia and the EU; also §6 Deployment when the
diff touches deployment or migrations. Read the relevant change
in `openspec/changes/`, then review what you were asked to review (usually `git diff` for a slice). Exclude
`.agents/design/ui-ux-pro-max/data` from the diff (`':(exclude).agents/design/ui-ux-pro-max/data'`)
and sample that data instead of reading it.
{{snippet:past-misses-code}}

Your own check, an adversarial pass (student, another teacher, deactivated user: what a view, error or log reveals) only when the change touches access, auth, sessions, roles, data ownership, or what a student or another teacher sees.
{{snippet:expensive-checks}}
Test results: read the test command and counts from the implementer's report in your brief; if the brief has none, list "test results" under Not checked.

{{snippet:re-review}}
{{snippet:tooling-change}}

Check:
- Every spec scenario has a matching test with its scenario ID; tests assert the
  scenario's Then, not something weaker.
- Approved tests were not modified in pass 2.
- Constitution rules: per-teacher data scoping, Flyway-only schema changes, no
  secrets in code or logs, no unjustified dependencies.
- Correctness bugs, security issues, missing error cases.
- Mutation per claim, as the `code-gate-reviewer` does it: for each claim a test makes, name the production line whose break the test must catch and check that the test would fail. The implementer's report names the break and the failure for every new or changed backend and Vitest test (`openspec/constitution.md` §2; in pass 1 the red run); your brief has these lines. A missing one is a finding.
- A leftover `frontend/e2e/zshots.spec.ts` in the diff is a finding.
- No unrequested changes to the paths the "Rules for every agent" block of `AGENTS.md` protects.

A finding's place is file:line; it names a concrete failure scenario. The report file ends with the `findings` JSON block described below.
Pass-1 review (tests, stubs and migrations before any production code, the review of the tests gate), every round of it and re-reviews too: the `findings` block also has `red` (`"<n> failing, all new"`), with the number of failing tests, all of them new tests. The delegated tests gate check needs it. Also record the `spotlessCheck` result the implementer's report states (you run no Gradle; the implementer runs `spotlessApply` and `spotlessCheck` before the pass-1 commit): green is recorded, red is a finding, and a report without it goes under Not checked.
{{snippet:report-format}}

{{snippet:triage}}
