# Proposal

## Clarifications

Issue #551. Each decision below was decided by the main agent's orchestrator on the engineer's delegation (2026-12-25, unattended run).

- O1. Build the route as the issue says (`@events`, `flush_interval -1`, no `encode`), before `handle /api/*`. Reason: no compression state per open stream, no dependence on the encoder's flush behaviour, an explicit route that production copies. It does not fix a delay seen today. Undo: delete the block.
- O2. The block keeps `request_body { max_size 1MB }` like every other `/api` block; the issue does not mention it. Reason: without it these paths would be the only ones with no body limit. Undo: delete three lines.
- O3. **Deviation from the issue.** The docs note says streams last up to 12 h 20 s, not "at least 3 h", because the backend changed; it names the properties so it can be checked. Reason: a proxy must allow that. Undo: edit the note.
- O4. The proof sends `Accept-Encoding: gzip, deflate, br, zstd` and checks that `Content-Encoding` is absent, besides the 1 s timing. Reason: the timing check alone passes on `main` too. Undo: nothing to undo.
- O5. Two counter-proofs in a throwaway Caddy container on the stack's network, never in the committed Caddyfile: `main`'s Caddyfile (shows `Content-Encoding`) and the new one, first as it is (events arrive in time, no `Content-Encoding`) and then with `response_buffers 4KiB` (events are late). Reason: they show that the check notices a wrong route and buffering. Undo: remove the container.
- O6. No automated test is added. Reason: CI has no Caddy test harness, and the frontend live issues (#504-#507) exercise the route in e2e. Undo: add a script later.
- O7. No research angle. Reason: the task is small, and the code and a measurement with a stub stream answered the questions (design, "Context").

## Why

The live lesson streams server-sent events, and `main` sends them through the general `/api/*` route, which compresses them with `zstd`/`gzip`. In a measurement with a stub stream this did **not** delay them. The change is still worth it: no compression state per open stream, no dependence on the encoder's flush behaviour, and an explicit route that the production Caddy can copy.

## What Changes

- `infra/Caddyfile` gets a route for the two event stream paths, before `handle /api/*`: no `encode`, `flush_interval -1`, no response timeout, the same 1 MB body limit.
- `docs/deployment.md`, "Server and pipeline", says what the production Caddy and any proxy in front of it must allow for these streams.

## Capabilities

### New Capabilities

None. This is a tooling change with `skip_specs: true`.

### Modified Capabilities

None.

## Impact

- `infra/Caddyfile` (copied into the web image by `frontend/Dockerfile`, so the stack is rebuilt) and `docs/deployment.md`.
- No product code, API, migration or new dependency.

## Out of scope

- The production Caddy (#9 applies the route).
- Frontend code (#504-#507), including `vite.config.ts`.
- Backend code and the `teachdash.live.*` values.
