# Design

## Context

See proposal.md - Why. All five files are under `frontend/src/pages/`. In each gap a test acts or asserts after a request was sent, or after some other text appeared, but before the answer it depends on was read.

## Goals / Non-Goals

**Goals:** the four changed files pass when answers are late, and each check can fail.

**Non-Goals:** other test files, product code, a longer timeout.

## Decisions

### Edits in `translate.test.tsx`

- `choose`: inside `act`, after `fireEvent(document, new Event('selectionchange'))`, add `await new Promise((resolve) => setImmediate(resolve))` for jsdom's own `selectionchange`, so the test's timer starts after the hook's last one.
- `open`: after the `findByText`, when translation is offered (`world.target` not null, `world.native` not null and not `'en'`, neither `GET student/courses` nor `GET teacher/courses/c1` overridden), wait for `document.querySelector('[data-translate]')` not to be null. Import `waitFor`.
- `press`: find the button with `await screen.findByRole('button', { name })`, then click it in `act`.
- Sync queries after a press become `await ...findBy...`: `зелёные яблоки` in R1-S4 and R3-S1; the alert and `In your dictionary` in R2-S11; `In your dictionary` in R2-S12. Expected values do not change.
- `backend`: a module `let answered: string[] = []`; each call makes its own `const mine: string[] = []`, sets `answered = mine`, and wraps `json` and `text` of each response to push `path` after the body is read.
- The R1-S17 test: between `open` and `choose`, `await waitFor(() => expect(answered).toContain(page === 'preview' ? 'teacher/courses/c1' : 'student/courses'))`. The preview rows do not need it; it does no harm there.

### Edits in `StudentLivePage.test.tsx`

- `backend`: the same `answered` and per-call `mine`, pushing `String(url)`. Add the helper `answersReadTwice`, which waits until `answered` holds `/api/${ANSWERS}` twice. Both `json` and `text` are wrapped (errors are read with `text`); the wrapper must type-check.
- `settled` and R6-S17 "the connection, the end and the review in Russian": `await answersReadTwice()` in place of `await waitFor(() => expect(reads()).toBe(2))`. `reads()` counts requests sent, and once the timers are fake a late body never arrives.
- R5-S2 "loading, and before the first state": first await the level 1 heading `en.live.title`, then `screen.getByText(en.ui.loading)`. Today `findByText` can match the app's startup "Loading…". Both existing `expect`s stay (the research variant dropped `expect(h1().textContent).toBe(en.live.title)`; keep it, after the two lines, Clarifications 3).
- R5-S5 "a session read that %s, and its retry": after `await failedRetry.release()`, wait until `retry` has no `aria-disabled`, or the next click is ignored.

### Edits in the other two files

- `LiveTeacherPage.test.tsx`, R2-S12 "A pending and a failed session read, and a failed retry": after `await retry.release()`, wait until `button` has no `aria-disabled`.
- `CoursesPageLive.test.tsx`, R15-S12: the `MutationObserver` callback pushes its records into `const records: MutationRecord[] = []`, and the check becomes `expect([...records, ...changes.takeRecords()]).toEqual([])`, with a comment saying why.

### Rejected

- One global `answered` array: a late body of the test before counts in the next one, and R6-S19 "a waiting re-read is dropped at the end" then fails (reads 2, not 3).
- A longer `choose` timer or global timeout: it only makes the order less likely to go wrong.
- A wait for `[data-translate]` in R1-S17: it never appears when nothing is offered.
- Fake timers in these files: a rewrite, not a fix.

### Proof config

A Vitest config, a setup file and a plugin, all outside the repo and never committed.

- The config first runs `process.chdir('<clone>/frontend')`, because `StudentLivePage.test.tsx` reads `src/i18n/ru.json` relative to the current directory (otherwise ENOENT hides the real result). It then takes `<clone>/frontend/vite.config.ts` (called with `{ mode: 'test', command: 'serve' }` if it is a function), sets `root` to `<clone>/frontend` and `server.fs.strict: false`, appends the setup file to `test.setupFiles` and adds the plugin.
- Setup file: wraps `Response.prototype.json` and `text`. After the original call it may wait `MS` ms (default 50) with `setTimeout` before returning; never while `vi.isFakeTimers()`, and never for a `text` body that is not JSON. `SLOW=all` delays every body. `SLOW=first` delays the first body of each shape per test (shape: whether it is an array, plus the sorted keys of the object or first element; the set is cleared in `beforeEach`). `SLOW=courses` delays only a body whose object or first element has `instructionLanguage`.
- Plugin, `enforce: 'pre'`, a `transform` that replaces exact strings in memory and throws if one is missing:
  - `BLOCK=1`, the 40 ms hold in `choose`: in `translate.test.tsx`, after the line `fireEvent(document, new Event('selectionchange'))` add `setImmediate(() => {}); queueMicrotask(() => { const end = performance.now() + 40; while (performance.now() < end); })`.
  - `BREAK=courses`, for R15-S12: in `ui/LiveSessionBanner.tsx`, `{children}{' '}` becomes `<span key={Math.random()}>{children}</span>{' '}`, so the text is remounted on every read.
  - `BREAK=hidden`, for R1-S17: in `pages/translationFor.ts`, the two `return null` checks and the `return` of `translationFor` become
    ```ts
    if (courseLanguage === undefined) return null
    return { ...requests, courseLanguage: courseLanguage ?? 'en', nativeLanguage: nativeLanguage ?? 'ru' }
    ```
- Run, with `--fsModuleCache=false` because the cache reuses transformed modules and an in-memory edit could be skipped:

  ```
  npm --prefix <clone>/frontend exec -- vitest run --root <clone>/frontend -c <config> <files> --fsModuleCache=false
  ```

### Counts, passed of total

Measured on 2026-12-26 by the research, the "after" rows with the edits applied in memory. The implementation repeats them on the real files.

| files | mode | translate | StudentLivePage | LiveTeacherPage | StudentLiveBanner | CoursesPageLive |
|---|---|---|---|---|---|---|
| unchanged | no delay | 28/28 | 116/116 | 37/37 | 80/80 | 23/23 |
| unchanged | `SLOW=first` | 20/28 | 113/116 | 37/37 | 80/80 | 23/23 |
| unchanged | `SLOW=all` | 20/28 | 71/116 | 36/37 | 80/80 | 23/23 |
| unchanged | `BLOCK=1` | 13/28 | - | - | - | - |
| edited | no delay, `first`, `all` | 28/28 | 116/116 | 37/37 | 80/80 | 23/23 |
| edited | `BLOCK=1` | 28/28 | - | - | - | - |

- Edited `StudentLivePage.test.tsx` with `SLOW=all MS=200`: 116/116.
- `BREAK=courses`, `CoursesPageLive.test.tsx`: unchanged 23/23; edited, R15-S12 "The banner moves no focus and is announced once" fails.
- `BREAK=hidden`, the 12 R1-S17 rows: 9 fail with no delay (the 3 "course read fails" rows cannot, by design of the break). With `SLOW=courses MS=600` only the 3 preview rows fail without the R1-S17 wait, and all 9 with it.

## Risks / Trade-offs

- [The CI failure of #1213 is reproduced, not proven to be what happened in CI] → the next `main` runs show it; CI load itself was not reproduced, delays and the hold simulate it.
- [`StudentLiveBanner.test.tsx` passes 80 of 80 in all modes, but those runs prove little: it runs on fake timers, where the delay does nothing. An artificial probe (each body takes one more real event loop turn) fails 56 of 80 there and 7 of 23 in `CoursesPageLive.test.tsx`] → the research infers, without proof, that load cannot cause that order, because nothing in a mocked `Response` waits on time. No change.
- [Older files still fail under delay] → the comment on #1144 (proposal, Clarifications 4).
