# Tasks

Spec text only (design.md, decision 5). No Red step, no Tests gate.

## 1. Tests: none (reason in design.md)

- [x] 1.1 No test is added or changed: no scenario is added or changed, and the behaviour the statements now describe already exists, so a Red run is impossible (constitution §2 Red needs missing behaviour). No pass 1, no stubs, no migrations, no Tests gate request.

## 2. Code: none, spec text only

- [x] 2.1 `openspec validate limiter-store-eviction --strict` passes.
- [x] 2.2 `scripts/check-scenario-coverage.sh` passes (every kept scenario ID still has its test).
- [x] 2.3 `git diff --stat origin/main...HEAD` shows nothing outside `openspec/`; a touch of `backend/` would make `gate-check archived` require a tests approval.
- [x] 2.4 `scripts/full-build` ran once, on 46efbb01b, before the first code gate request (`openspec/workflow.md` "Test runs"): all parts ok but Vitest (2 failed tests in untouched files); the green Vitest jobs of the PR CI on that head stand in for it by the main agent's decision (proposal.md, "Clarifications", 5).

## Workflow follow-up

- `code-gate-reviewer` reviews the PR.
- Code gate request.
- Archive in the same PR: sync the deltas into `openspec/specs/`.
- `pr-ready` (the PR template Tests box stays unticked).
