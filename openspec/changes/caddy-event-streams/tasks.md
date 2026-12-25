# Tasks

Tooling change (`skip_specs: true`): no failing tests section and no test review stop. Each task says how its part is proven; the results go to the PR block "Proofs". No cookie, password or address goes into the PR.

## 1. Route and note

- [ ] 1.1 Add the `@events` block of design "The route" to `infra/Caddyfile`, before `handle /api/*`. Proven by: 2.1-2.4.
- [ ] 1.2 Add the note of design "The docs note" to `docs/deployment.md`, "Server and pipeline". Proven by: its numbers compared with `teachdash.live.heartbeat` and `teachdash.live.max-duration` in `application.properties`.

## 2. Proofs

Use only test accounts of the local stack, created through the app's own flow. The web port is `TEACHDASH_WEB_PORT` (18081 in this clone), the backend port `TEACHDASH_BACKEND_PORT` (18080).

- [ ] 2.1 `docker compose up --build --wait`. For the teacher stream and for the student stream: `curl -N` with a session cookie and `Accept-Encoding: gzip, deflate, br, zstd`, through :18081 and at the same time directly at :18080. Proven by: each event and each `:keepalive` arrives through Caddy within 1 s of its arrival on the direct stream, with at least one real event after the first `state` and at least two keepalives; the response through Caddy has no `Content-Encoding`.
- [ ] 2.2 The same once through `vite dev`, whose proxy points to :18080. Proven by: events and keepalives arrive through the dev server within 1 s of the direct stream.
- [ ] 2.3 Counter-proofs in a throwaway Caddy container on the stack's network (O5), removed afterwards. Proven by: with `main`'s Caddyfile the response has `Content-Encoding`; with the new one without the `response_buffers` line, events arrive within 1 s and the response has no `Content-Encoding`; then, in the same container with `response_buffers 4KiB` added to the `@events` proxy and nothing else changed, events do not arrive within 1 s.
- [ ] 2.4 A neighbouring path, for example `/api/teacher/live-sessions/current`, still goes through the `/api/*` route, and the new route is as designed. Proven by: the `caddy adapt` output of the new Caddyfile shows `@events` matching only the two stream paths, placed before `/api/*`, with the 1 MB body limit, no `encode` and no timeout; a neighbouring `/api/*` GET whose response is over 512 bytes, sent through :18081 with a browser's `Accept-Encoding`, has a `Content-Encoding`.
- [ ] 2.5 Run `scripts/full-build` once before the code gate. Proven by: it passes.
- [ ] 2.6 Write the PR block "Proofs" (`scripts/flow/pr-block proofs <file>`) with 1.2-2.5. Proven by: the block in the PR.

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- [ ] Mark the PR ready for the final code owner review
