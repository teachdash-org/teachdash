# Design

## Context

See proposal.md, "Why". Today `say` in `usePhotoList.ts` queues its texts and chains two `setTimeout(0)` calls per text (refs `sayTimer`, `queue`, `speaking`, function `next`). `say` in `useRecorder.ts` holds one text: it clears the pending timer, empties the region and writes the text in a `setTimeout(0)`, so a new call cancels the pending one. Neither waits for a render. The app runs under StrictMode. No Flyway migration and no new dependency.

## Goals / Non-Goals

**Goals:** a step of an announcement starts only after the step before it is rendered (R3-S10, R2-S7); the proof does not depend on timing luck.

**Non-Goals:** other live regions; a shared hook; any change of texts, their order, markup or focus.

## Decisions

### Each step starts from an effect on a state object (D1, D8 to D10)

The pending text or texts live in the same state object as the shown text. Each `say` and each step makes a new object, so an effect on that object runs after the render of every step. The effect keeps the `setTimeout(0)`: React may run effects in the same task as the commit, and the write must be a later task (D9). The cleanup of the effect clears the timer, which covers unmount (no ref needed) and StrictMode (the re-run sets the timer again; the updaters are pure).

Voice (`useRecorder.ts`). It replaces `announcement`, `sayTimer` and its `clearTimeout` in the unmount effect; the hook returns `announcement: region.text`:

```ts
const [region, setRegion] = useState<{ text: string; next?: string }>({ text: '' })
const say = useCallback((next: string) => setRegion({ text: '', next }), [])
useEffect(() => {
  const { next } = region
  if (next === undefined) return
  const timer = setTimeout(() => setRegion((one) => (one === region ? { text: next } : one)), 0)
  return () => clearTimeout(timer)
}, [region])
```

A new `say` replaces the object. The cleanup drops the old timer only after that object is rendered; a timer that fires before that render changes nothing, because the updater writes only when the object is still its own: "the last text wins" as today. No scenario forbids it: each text that R2 and R3 require describes a state that holds.

Photo (`usePhotoList.ts`). It replaces `announcement`, `sayTimer`, `queue`, `speaking`, `next()` and their two unmount lines; the hook returns `announcement: region.text`:

```ts
const [region, setRegion] = useState<{ text: string; queue: string[] }>({ text: '', queue: [] })
function say(...texts: string[]) {
  setRegion((one) => ({ ...one, queue: [...one.queue, ...texts] }))
}
useEffect(() => {
  if (region.queue.length === 0) return
  const timer = setTimeout(() => {
    setRegion((one) =>
      one.text !== ''
        ? { ...one, text: '' }
        : { text: one.queue[0], queue: one.queue.slice(1) })
  }, 0)
  return () => clearTimeout(timer)
}, [region])
```

The queue stays a queue: a `say` while a step waits only appends and restarts that 0 ms timer. A text equal to the shown one goes through `''` first. Upload progress re-renders do not touch `region`.

Two local effects and no shared hook: the two callers have different rules (append against replace).

**Rejected:**

- B, keep the chains and wrap the writes in `flushSync` inside the timers: the voice clear would move into a timer, `Recorder.test.tsx` R2-S8 (`pass(1)`) would then fail, and held renders are harder to assert.
- C, a shared `ui/useSpokenStatus` with `append` and `replace`: one copy of the effect, but a new file and two verbs for two callers.

### Tests hold React's renders (D4, D7)

Recipe: `vi.useFakeTimers()`; do the action and `vi.advanceTimersByTime(100)` in one `act`, which holds the renders until it ends; then several `await act(async () => { vi.advanceTimersByTime(10) })`; assert the region log after these separate steps (a `MutationObserver` reads `textContent` once per synchronous run); restore real timers.

- Photo (R3-S10): `maxPhotos` 2, pick two files. Today the log is `['Photo limit reached.']`; expected `['2 photos added.', '', 'Photo limit reached.']`.
- Voice (R2-S7): a pending `getUserMedia`, Record, Cancel, then Record inside the held `act`. Today the log is `[asking]`; expected `[asking, '', asking]`.
- Voice (R2-S7), a newer text over a due write: a `getUserMedia` the test holds, Record (the write of the asking text is scheduled, not run), then in one `act` resolve it, let the microtasks run (the recorder's `start` says the start text) and advance the timers. With a write that does not check its object the log is `[asking]`; expected `['Recording started. You can record up to 1 minute.']`.

The Vitest tests of R2-S7 cover the clear-then-write order and the due write only; the Playwright test keeps the timer ticks of the scenario. A slowed `performance.now`, as in the issue, was not taken: a variant of it passed once on today's code.

`flush` in `Upload.test.tsx` does not change; only the stale reason in its comment does (D11).

## UI design

UI design: none, only the timing of the text in a visually hidden live region changes; no visible element, string, style or focus changes.

Shot list:

- Photo answer announcements: no shot: not visible; `Upload.test.tsx` R3-S10 covers it.
- Voice recording announcements: no shot: not visible; the R2-S7 component tests and `itemVoiceRecording.spec.ts` R2-S7 cover it.

Live-check items:

- Optional, not visual: a student's lesson with a Voice recording item (`/student/courses/:id/lessons/:lessonId`, student, en), VoiceOver on: "Record", "Cancel", "Record"; the waiting text is spoken both times. Reason: speech cannot be shot or asserted.

## Risks / Trade-offs

- [The e2e specs were read, not run, and they run only on `main`] → In `itemVoiceRecording.spec.ts` the paused-clock checks call `runFor(10)` after the step, Playwright yields a real task between timers, and the log that holds `[asking, '', asking]` stays. The `[asking, '', asking]` test installs no clock, nor do the reads with no `runFor`. The new risk: the voice timer is registered only after React renders, so one `runFor` that spans a `say` may end before the timer exists, and such a check would fail on `main`. Photo e2e reads no announcement log that a search found.
- [An effect on the announcement string alone would never show the first text, `''` to `''` does not re-render] → The effect depends on the state object.
- [Without the inner `setTimeout`, clear and write can fall in one task and a screen reader may miss the repeat] → The `setTimeout(0)` stays.
- [On a heavily loaded machine the 100 ms `flush` of the existing R3-S10 test might end before the last text] → Nothing is lost, the assertion would only run early; the exposure is the same today.
- [In the photo chain the first clear now happens one task later than today] → Accepted; nothing visible and no text changes.
- [Speech itself is not checked by any test] → The optional live-check item.
