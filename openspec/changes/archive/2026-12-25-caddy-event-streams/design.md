# Design

## Context

- Streams (`LiveEventController`): `GET /api/teacher/live-sessions/{id}/events` and `GET /api/student/live-session/events`, both `text/event-stream` with `Cache-Control: no-store`.
- `:keepalive` every 20 s (`teachdash.live.heartbeat`). A stream ends after at most 12 h 20 s: `teachdash.live.max-duration` (12h) plus one heartbeat (`InProcessLiveEventHub.open`).
- Each user may hold 5 streams (`teachdash.live.max-streams-per-user`).

Measured with a stub stream behind `caddy:2.11.7-alpine` (one event, then a comment every 3 s; the client sends a browser's `Accept-Encoding`):

| Route | Content-Encoding | Delivery | Backend connection after the client leaves |
| --- | --- | --- | --- |
| `encode zstd gzip` + `reverse_proxy` (`main`) | `zstd` | each piece within 5 ms | closed within 1 ms |
| `reverse_proxy`, `flush_interval -1`, no `encode` (the issue) | none | each piece within 5 ms | closed within 2 ms |
| `reverse_proxy` alone, no `encode` | none | each piece within 5 ms | closed within 1 ms |
| `flush_interval -1` + `response_buffers 4KiB` | - | nothing in 8 s | not measured |

So a timing check alone passes on `main`; the proof must also read `Content-Encoding`, and `response_buffers 4KiB` is a working counter-proof for buffering.

## Goals / Non-Goals

**Goals:** the streams pass Caddy uncompressed and unbuffered; the rule for production and other proxies is written down.

**Non-Goals:** as in the proposal, "Out of scope".

## Decisions

### The route

Placed before `handle /api/*`:

```caddyfile
	# Live event streams (server-sent events): no encode and no buffering, so each event
	# leaves at once. No timeout: a stream stays open for hours.
	# A new event stream path must be added to this matcher.
	@events path /api/teacher/live-sessions/*/events /api/student/live-session/events
	handle @events {
		request_body {
			max_size 1MB
		}
		reverse_proxy {$BACKEND_UPSTREAM:backend:8080} {
			flush_interval -1
		}
	}
```

- `caddy adapt` on `caddy:2.11.7-alpine` with this block in place keeps it before `/api/*` in the `handle` group (checked at drafting time).
- `flush_interval -1` is not needed for `text/event-stream` today (third row of the table); it states the intent and is what the issue asks for.
- The body limit is O2. `handle_errors` is unchanged: it already leaves `/api/*` errors alone.

### The docs note

In "Server and pipeline": production Caddy uses this same route (#9 applies it). A proxy in front of it must not buffer or compress `text/event-stream`, must allow idle connections of at least 60 s (`:keepalive` every 20 s, `teachdash.live.heartbeat`) and streams of up to 12 h 20 s (`teachdash.live.max-duration` plus one heartbeat).

## Migration

No Flyway migration. The route takes effect when the web image is rebuilt. Rollback: revert the PR.

## Risks / Trade-offs

- A new event stream path must be added to the matcher, or it is compressed like the rest of `/api/*`. The comment in the Caddyfile says so, but nothing enforces it. No delay was seen in that case.
- No automated check keeps the route (O6); #504-#507 exercise it in e2e, which would not notice compression.
