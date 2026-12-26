# Proposal

## Clarifications

Issue #1173. No questions were put to the engineer (unattended run). D1-D4 are decided by the main agent on the engineer's delegation; D5 is decided by the orchestrator on the same delegation.

- D1. `backend/Dockerfile.ci` gets the same `mkdir -p` and `chown` as `backend/Dockerfile`, one line each; its header comment gets one short sentence that the runtime part must stay the same as in `Dockerfile`. Nothing else changes: no product code, no spec, no change to `e2e/imports.spec.ts`.
- D2. No script that compares the two files.
- D3. Proof before the merge, in the PR block "Proofs": an image from the new `Dockerfile.ci` can write to a fresh named volume on `/data/imports` as `teachdash`, and one from the old file cannot (design, "Proof").
- D4. The final proof is the next run of `main` after the merge, where `web-import/R1-S20` must pass in all three projects. The PR body has `Closes #1173`.
- D5. The change goes ahead beside the open PR #1167 (`import-pdf-pages`), which carries the same two-line edit and also changes the ENTRYPOINT of both files. Identical lines merge without a conflict, in either order. `main` is red now, so this change does not wait and does not touch the ENTRYPOINT.

Research angles: none needed, the cause is proven (unattended run).

## Why

`main` is red (issue #1173): `web-import/R1-S20` fails in all three projects because the upload answers 500 (`import storage failed`, run 51876375440, job `e2e (desktop-chromium, 1)`). `Dockerfile.ci` does not create `/data/imports`, so the fresh volume `imports` belongs to root. The local and production image is right.

## What Changes

- `backend/Dockerfile.ci` creates `/data/imports` and gives it to `teachdash`, as `backend/Dockerfile` does.

## Capabilities

### New Capabilities

None. This is a tooling change with `skip_specs: true`.

### Modified Capabilities

None.

## Impact

`backend/Dockerfile.ci` only, used by CI through `infra/docker-compose.ci.yml`.

## Out of scope

- Product code, specs, `e2e/imports.spec.ts`, the ENTRYPOINT (D1, D5).
- A check that the two Dockerfiles stay equal (D2).
