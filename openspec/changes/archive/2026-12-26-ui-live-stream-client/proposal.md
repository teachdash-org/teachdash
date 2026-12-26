# Shared event-stream client for the live lesson pages (issue #587)

## Clarifications

Unattended run: no question was asked of the engineer. All points below were decided by the main agent on the engineer's delegation (M = the main agent's brief, O = chosen by its orchestrator, unattended, the option easiest to undo).

- M1. Frontend only, no tests gate. Two requirements, `web-live-lesson` R13-R14; R1-R12 stay reserved for #504-#507. `web-live-lesson` is added to `FRONTEND_CAPABILITIES`.
- M2. No UI and no page uses the hook yet: no screenshots, the visual review is skipped with a "no screenshots: <reason>" line, no live-check items. The design says why.
- M3. Vitest only, with a stubbed `EventSource` and fake timers; no e2e spec.
- M5. Keep-alive `GET /api/me` every 10 minutes while mounted and not ended (the owner's decision in the issue).
- M7. No new dependency, no backend change.
- O1. `useLiveStream(url, handlers, { sessionUrl, onLost, onRestored })` returns `{ status, announcement }`. `url` and `sessionUrl` are api paths without `/api/`, as `apiRequest` takes them. One event-to-payload type map, no generics. The latest handlers and callbacks are kept in a ref: a re-render never reopens the stream. Left out: `retry()`, `enabled`, a subscribe API, `onEnded`.
- O2. `url === null`: no stream, no keep-alive, status `connecting`.
- O3. `connected` and the reset of both wait positions only on a `state` event, not on `open` (the server may close a 200 stream with no event); the read waits are also reset by a successful read (O9).
- O4. The hook returns the localized `announcement` and renders nothing; the page puts it in its one live region (`LiveStatus`), so no page announces twice. **Deviation** from the issue's "the hook announces both through `LiveStatus`". Empty at first, the lost text on `lost`, the restored text on the `state` after an announced loss (stays until the next loss), empty on `ended`. The hook stores which text applies and translates it during render, so a language switch changes the text and never reopens the stream.
- O5. `liveStream.lost` "Connection lost. Reconnecting…" / «Соединение потеряно. Переподключение…»; `liveStream.restored` "Connection restored." / «Соединение восстановлено.»
- O6. `lost` starts after 8 s without a `state` (from the drop, or from the first connection attempt), not at the first error: a short drop flashes no notice. `onLost` once, at that moment. During the 8 s the status stays what it was. The 8 s run from the first moment without a live stream (first attempt, drop, or replacement of a healthy stream); a replacement or a further error during them does not restart them.
- O7. `onRestored` fires on the first `state` of every connection but the first one of this url (native reconnect, new `EventSource`, replacement), also when the drop was too short for `lost`: the server replays nothing, the page must re-read. It is called after the `state` handler. Never on the first connection's `state` unless `lost` was reported before it.
- O8. `error` with `readyState` CONNECTING: the browser retries, the hook opens and reads nothing. CLOSED: give-up read.
- O9. Give-up read: 204, 404, `endedAt` set, 401 or 403 means `ended`; 200 active means a new `EventSource` after the next wait (2, 5, 10, then every 30 s); any other failure, or no answer in 10 s, means the read again after the next wait. Two positions in these waits: one for failed reads, reset by a successful read and by `state`; one for new streams, reset only by `state`. Each CLOSED reads again. 401 and 403 go through the usual handlers of `apiRequest` (login redirect, role check).
- O10. A `state` whose `sessionId`, or a read whose `id`, differs from the first `sessionId` seen means `ended` (the student url has no id, and a new lesson must not be mixed into the old page). That `state` goes to no handler. A page (#504-#507) compares the `sessionId` of `state` with the session it read before and reads again on a difference (the student url has no id).
- O11. Keep-alive: only a 401 sets `ended`; every other failure is ignored, next try 10 minutes later. It continues while `lost`, stops on `ended`, unmount and a null url.
- O12. Return to a visible tab or `online`: a waiting retry runs at once, an overdue keep-alive runs at once (timers sleep with the laptop). `online`, and a return after 60 s or more hidden, also replace an open or connecting stream with a new one, because a dead connection raises no error. A running give-up read is left alone, and so is a stream opened less than 5 s ago that has sent no `state` yet, so the two events of one wake open one stream only. A hook that starts while the tab is hidden counts as hidden from its start. A replacement is not `lost` unless 8 s pass.
- O13. Malformed JSON in one event: that event is ignored, the stream goes on. A malformed `state` does not count as `state`.
- O14. `ended`: the hook closes the stream first, sets the status, then calls the `ended` handler. After `ended`, unmount or a url change nothing of the old connection has an effect: no handler, no callback, no timer, no request.
- O15. A changed url (or `sessionUrl`): the old stream, timers and requests stop, everything starts from `connecting`, the first seen session id is forgotten. StrictMode's double mount leaves exactly one open stream.
- O16. `answer-updated` may come for the tab's own change and in bursts: the hook passes every event on; its doc comment and the design say that the page treats it as idempotent, debounces and never overwrites a focused or dirty input (#505). Two tabs are two streams; a sixth stream of a user gets 429 and the schedule handles it.

## Research angles

1. Backend contract of the stream and the session reads (code and `live-lesson` spec read, nothing run). Conclusion: `state` comes first on every connection, nothing is replayed, the heartbeat is a comment the page cannot see, a 200 stream may close with no event, the student's read has no `endedAt` and may return a new session.
2. `frontend-researcher`: the hook, its fit with #504-#507 and #590, texts and tests. Conclusion: one hook with one event map that returns status and announcement text; `onRestored` after every drop; no visible UI, token or dependency in this change.

## Why

The teacher's live page (#504) and the student's (#505) need the same connection to the event stream: reconnect after the browser gives up, telling a lost connection from an ended session, and keeping the login session alive while only a stream is open. Built once, it is written and tested before the first page.

## What Changes

- A hook `frontend/src/api/useLiveStream.ts` over `EventSource`: named events with parsed data, a status, reconnect with waits of 2, 5, 10 and 30 s, restore and loss callbacks, a keep-alive request every 10 minutes.
- Two UI strings in `en` and `ru` for the page's live region.
- `web-live-lesson` joins `FRONTEND_CAPABILITIES`.
- No page uses the hook yet, so nothing a user sees changes.

## Capabilities

### New Capabilities

- `web-live-lesson`: the live lesson pages' connection to the server. This change adds R13 and R14; R1-R12 are reserved for #504-#507.

### Modified Capabilities

None.

## Out of scope

- The live pages, their notices and re-reads (#504-#507) and live drafts (#590).
- Any backend change, including a named heartbeat event; a dead connection on a visible tab is not detected (design "Known limit").
- `retry()`, `enabled`, a subscribe API, `onEnded`, `Last-Event-ID`, buffering, sharing a stream between tabs.

## Impact

`frontend/src/api/useLiveStream.ts`, a test fake and tests, `frontend/src/i18n/en.json` and `ru.json` (a new section at the end), `scripts/check-scenario-coverage.sh`. No new dependency, no migration.
