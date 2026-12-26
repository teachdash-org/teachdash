## Context

See proposal.md. Paths are relative to `frontend/src/`.

- Endpoints on `main` (`live-lesson` spec): every event is `event:` plus JSON `data:`, no `id:`, no `retry:`, no replay; `state` is first on each connection; after `ended` the server closes. The heartbeat is a comment, invisible to JavaScript.
- A clean 200 end (session over 12 h, slow client, logout, shutdown) and a network drop both leave `EventSource` CONNECTING. Any non-200 (401, 403, 404, 429, 500, 502) leaves it CLOSED. A stream does not extend the 30 min idle timeout; `GET me` does.
- Teacher session read: 200 with `id` and `endedAt|null`, 404, 401, 403. Student read: 200 `{id, ...}` without `endedAt`, else 204; it may be a different session than before.
- `api/client.ts` `apiRequest` calls the global unauthorized handler on 401 and has no timeout. jsdom has no `EventSource`. `StrictMode` is on.

## Goals / Non-Goals

**Goals:** one hook per page that later issues extend by adding handlers, not hook code.

**Non-Goals:** see proposal "Out of scope". No Flyway migration, no new dependency (`EventSource` is native), same origin only (constitution §10). The hook logs nothing; access is checked by the backend.

## Types (`api/useLiveStream.ts`)

```ts
export type LiveStreamStatus = 'connecting' | 'connected' | 'lost' | 'ended'

export type LiveEvents = {
  state: { sessionId: string; lessonId: string; endedAt: string | null
    partId: string | null; itemId: string | null
    presence: { teacherConnected: boolean
      participants?: { studentId: string; connected: boolean }[] } } // teacher only
  'state-changed': { partId: string | null; itemId: string | null }
  'presence-changed': { studentId: string; connected: boolean } | { teacherConnected: boolean }
  'answer-saved': { studentId: string; itemId: string }      // teacher
  'answer-updated': { itemId: string }                       // student
  'draft-changed': { studentId: string; itemId: string }     // teacher
  ended: { sessionId: string; endedAt: string }
}
export type LiveEventHandlers = { [K in keyof LiveEvents]?: (data: LiveEvents[K]) => void }

export function useLiveStream(
  url: string | null,            // null: nothing opens, no timers, status 'connecting'
  handlers: LiveEventHandlers,   // read through a latest ref; may be an inline object
  options: { sessionUrl: string; onLost?: () => void; onRestored?: () => void },
): { status: LiveStreamStatus; announcement: string }
```

## Decisions

1. **One layout effect per `url` and `sessionUrl`** (its cleanup closes the old stream before the new handlers are stored), all mutable state in its closure with a `stopped` flag (unmount, url change, end; as `api/useReachability.ts`), so StrictMode and a url change need nothing extra. Every callback first checks `stopped` and that its source is the current one. Listeners for all seven names are attached to each new source and dispatch through the latest ref (as `ui/useDebouncedCallback.ts`). A handler that throws is not caught by the hook.
2. **State machine** (the source is at `/api/<url>`):

| State | Event | Next |
|---|---|---|
| open (no `state` yet, or live) | `state`, same or first session | live: status `connected`, open wait position reset (the read one already is) |
| open | `error`, CONNECTING | the same source, the browser retries |
| open | `error`, CLOSED | close; reading |
| reading | 204, 404, `endedAt` set, 401, 403, another `id` | ended |
| reading | 200 active | read position reset; waiting to open |
| reading | other failure, abort at 10 s | waiting to read |
| waiting | timer, or return / `online` | open or reading |
| open | return after 60 s hidden / `online`, unless opened under 5 s ago with no `state` yet | closed and opened anew |
| any | `ended` event, another session's `state`, keep-alive 401 | ended (final for this url) |

   The waits are `[2, 5, 10, 30]` s, the last repeated, with two positions: one for waits to read after a failed read (reset by a successful read, which always comes before a new stream, so a `state` finds it reset), one for waits to open (reset only by `state`). A position moves each time its wait is scheduled. So a backend restart of 10 s costs about 19 s, and a refused stream (429) still backs off.
3. **`lost` is a separate grace timer**, not a state of the machine. It starts at the first connection, at an `error` or at a replacement, if it is not running and `lost` is not yet reported; a `state` cancels it. So the 8 s run from the first moment without a live stream, and a replacement or a further error during them does not restart them. On expiry: status `lost`, lost text, `onLost`.
4. **Order of callbacks.** On `state`: status and announcement, the `state` handler, then `onRestored` when an `error` or a replacement happened or `lost` was reported since the last `state` (or since the start of this url) (O7). On `ended`: close the source, clear timers, abort the read, set status `ended` and an empty announcement, then the `ended` handler (O14), so a handler that navigates or re-reads sees a finished hook. An end found by a read, a keep-alive or another session has no payload and calls no handler; the page reads `status`. A malformed event is ignored whole (O13): a `state` whose `sessionId` is not a string is malformed too; a broken `ended` leads to the server's close, then 404 and the read.
5. **Returned state** is stored with the url and `sessionUrl` it belongs to and reset during render when they differ: react-hooks v7 rejects a synchronous `setState` in the effect, and no stale `connected` shows after a url change. For the announcement it stores only the kind (none, lost, restored); the text is translated during render and `t` is never used in the effect, so a language switch changes the text and never reopens the stream.
6. **Requests** use `apiRequest` with the default session check, so a 401 also shows the login page; `endSession` runs once, so two 401s are harmless. Success bodies not read are dropped with `discardBody`. One `AbortController` per session read (no `AbortSignal.any`, iOS 16.4); the keep-alive has none, a late answer is ignored; any rejection that is not an ending status is a failed read.
7. **Keep-alive** `apiRequest('me')` on a 10 min timer; the time of the last one is kept by `Date.now()`, so that on return or `online` an overdue one runs at once and the interval restarts.
8. **Why these values** (judgements, not from a source). 8 s: covers the browser's own retry of a few seconds and stays below the backend's 10 s presence grace; the cost is that a real outage is told 8 s late. 60 s hidden: a glance at another tab costs no new stream and re-read, sleep and a long app switch do. 10 s for the read: `apiRequest` never times out, so a hanging read would stop the schedule. 5 s: the two events of one wake come together, and the server frees a closed stream's slot only at its next write (about 40 s), so a second replacement could bring 2 tabs over the limit of 5. An effect that starts while the tab is hidden takes its start as the start of the hidden time.

## Rules for the pages (#504-#507, #590)

- One hook call per page: a second call is a second stream and a second announcement.
- One live region per text (O4). Render `LiveStatus` always. With a visible banner: `<StatusMessage tone="neutral">{status === 'lost' ? announcement : null}</StatusMessage>` and `<LiveStatus message={status === 'lost' ? '' : announcement} />`; neutral, not `alert`; no focus move.
- In the `state` handler compare `sessionId` with the session the page read before; a different one means the page reads again. The student url has no id, so the session can change before the first `state`, which the hook adopts.
- `onRestored` re-reads what the page shows. Events between the page's first read and the first `state` are lost too, so re-read on the first `state` in its handler if that matters.
- `answer-updated` may be the tab's own change and comes in bursts (O16): treat it as idempotent, debounce, never overwrite a focused or dirty input (#505). The hook's doc comment says this.
- Two tabs are two streams. A sixth stream of a user gets 429: the read says active, retries go on every 30 s and the status stays `lost` until a tab closes.
- #590: a student sends no draft while `status === 'lost'`; in the first 8 s a few drafts may still fail quietly.

## Known limit

A dead connection (NAT or proxy drop) raises no `error`, so a visible tab can show `connected` with old data; a return to the tab or `online` replaces the stream (O12), nothing else does. A follow-up on #1056 is to propose a named server heartbeat event that the page can watch.

## UI design

No screen, layout, state or token changes: the hook renders nothing and no page uses it. Its only user-facing output is two strings for a live region.

### Screens touched

None.

### Layout (desktop and 360 px)

None.

### States per screen

No screen. The announcement is empty, the lost text or the restored text (O4).

### Copy (i18n keys and text)

New section `liveStream`, appended at the end of `en.json` and `ru.json`; no key is moved.

| Key | en | ru |
|---|---|---|
| `liveStream.lost` | Connection lost. Reconnecting… | Соединение потеряно. Переподключение… |
| `liveStream.restored` | Connection restored. | Соединение восстановлено. |

### A11y (focus order, keyboard, aria)

The page puts the text in one `role="status"` region that is always rendered; no focus move on loss or restore; nothing to reach by keyboard.

### Components and tokens

None new. Pages will use `ui/LiveStatus` and `ui/StatusMessage`. New tokens: none.

### Visual plan

No screen, state or token changes. Hierarchy, layout, density and new tokens: none. Visible notices belong to #504 and #505.

### Live-check items

None in this change: no route renders the hook. For #504 and #505 (teacher and student accounts, en and ru, when the pages exist): backend restart shows one notice and one restore; a short drop shows none; sleep and wake on a laptop and app switching on iOS Safari re-sync; a screen reader hears each text once.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `project-rules.md#Base rules`: "UI copy goes through i18n (`frontend/src/i18n/`): sentence case, neutral tone."
- `project-rules.md#Resolved conflicts` C10: "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it."
- `project-rules.md#Resolved conflicts` C11: "Quotes follow each language's typography in the i18n files (ru uses «»)."
- `design-code.md#Copy and languages`: "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)."; "«» quotes; `…` for the ellipsis"; "A busy label on a button is a noun too"; glossary "session = «сеанс»"; "Always write ё".
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`."
- `design-code.md#Accessibility`: "Error banners `role="alert"`, success and neutral `role="status"`".
- `accessibility.md#Live regions (4.1.3)`: "Use live regions to announce dynamic content changes without moving focus."
- `ui/StatusMessage.tsx` (code rule): "A success or neutral message is announced only if its status region was in the page before it: render the element always and pass no children for "no message"."
- `ui/LiveStatus.tsx` (code rule): "One always-rendered, visually hidden status region: it has to be in the page before its text changes".
- `checklist.md#Content & Copy`: "All copy goes through i18n"; `checklist.md#Typography`: "`…` not `...`".

### Shot list

no screenshots: the change adds one hook with no UI and no page uses it yet (#504 is next). For the same reason there is no visual review and no live check.

## Tests

- Vitest only (`api/useLiveStream.test.tsx`), with `renderHook`. A fake `test-eventsource.ts` beside `test-status.ts`: `CONNECTING`/`OPEN`/`CLOSED`, an instance list, `url`, `readyState`, `close`, listeners, and `emit(name, data)`, `drop()` (CONNECTING plus `error`), `fail()` (CLOSED plus `error`); stubbed with `vi.stubGlobal`, as `fetch`.
- `vi.useFakeTimers()` and `act(() => vi.advanceTimersByTimeAsync(ms))`; `vi.setSystemTime` moves the clock without running timers (R14-S12). Visibility by a spy on `document.visibilityState` and a `visibilitychange` event; `window.dispatchEvent(new Event('online'))`. 401 by a `setUnauthorizedHandler` spy.
- No e2e: no route renders the hook.

## Risks / Trade-offs

- [A loss is told 8 s late] -> accepted (O6).
- [A dead connection is not seen] -> "Known limit".
- [Each return to the tab after 60 s costs a stream and a page re-read] -> small at this size.
- [An unattended open live page keeps the login session alive until the lesson ends, 12 h at most] -> the owner's decision in the issue.
- [Hidden tabs run timers late, up to about a minute] -> harmless against 10 and 30 min.

## Alternatives rejected

- `lost` at the first error: a notice and screen-reader noise on every short drop.
- `onRestored` only after an announced loss: silently stale data, the server replays nothing.
- The page builds the texts from `status`: "restored" cannot be told from "connected", and two pages could drift. A component exported by the hook: two jobs in one file.
- Doing nothing about dead connections: stale data after sleep.
- Generics, a context or subscribe API, `enabled`, `retry()`, `onEnded`: no user.
