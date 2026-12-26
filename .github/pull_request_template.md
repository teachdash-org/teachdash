<!-- One OpenSpec change per PR. Open as draft; mark ready after the archive step.
     A gate is approved by a comment naming it ("spec approved", "tests approved",
     "code approved") plus the ticked box. GitHub "Approve" = final code owner review only. -->

**Change:** `openspec/changes/<name>/`
Closes #

## Pass 1 production code

<!-- The block holds stubs (temporary, marked STUB, rewritten in pass 2) and migrations
     (permanent, review as production code); edited only by `scripts/flow/pr-block stubs`. -->

<!-- block:stubs -->
<!-- /block -->

## Review ranges

<!-- Commit range per phase, e.g. Tests: abc123..def456 -->

<!-- Frontend PRs: whoever runs the flow (the orchestrator in orchestrator mode) fills the "Live check" block; see `.agents/orchestrator.md`.
     A tooling change records its proofs in the "Proofs" block.
     The blocks below are edited only by `scripts/flow/pr-block`; do not remove the markers. -->

## Live check

<!-- block:live-check -->
<!-- /block -->

## Proofs

<!-- block:proofs -->
<!-- /block -->

## Decisions to check

<!-- Two parts in the block body: "Engineer must look" (access, API behaviour, a deviation from the issue, a changed approved test), then "Routine". Points that are not filed as issues go under the heading "Not filed" (`openspec/workflow.md`, "Follow-up issues"). -->

<!-- block:decisions -->
<!-- /block -->

## Lessons proposed

<!-- block:lessons -->
<!-- /block -->

## Parked

<!-- block:parked -->
<!-- /block -->

## Gates

- [ ] Spec approved by @
- [ ] Tests approved by @ (backend changes only; they fail for the right reason)
- [ ] Code approved by @ (all tests green; for a tooling change, its proofs hold)
- [ ] Change archived (`openspec/specs/` updated; a tooling change has nothing to sync)
- [ ] Final review by a code owner (not the author)
- [ ] Merged
