## Context

See proposal.md - Why. The last part of the test reads the result block of the second item, `colours`: it asks for a list, then collects the `container-type` of the block and all its nodes.

## Goals / Non-Goals

**Goals:** the test matches the student page as specified.

**Non-Goals:** rows of another type on this page; any change to scenario texts or product code.

## Decisions

- Drop the list assertion, keep the block check (Clarifications 1 and 3). Rejected: a matching item instead of the gap fill (#944 part 2 removes its rows from the student page too); the list on the teacher's results page (not chosen by the engineer).
- Proof before the merge: ESLint, Prettier and the type check of the file (openspec/workflow.md, "Red `main`": only the e2e spec is broken). No new or changed Vitest test.

## Risks / Trade-offs

- [The e2e test no longer checks rows of another type] → the engineer's decision; the `ResultRows` unit test keeps "no containment for a row without media".
- [The changed test first runs on `main`] → the next `main` run is the final proof.
