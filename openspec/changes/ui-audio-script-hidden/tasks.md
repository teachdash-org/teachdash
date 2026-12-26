# Tasks

## 1. The Editor default (frontend)

Every Vitest run is started only through the shared machine lock, from the `frontend` folder (waiting many minutes is not a hang). Never start Vitest directly.

```
python3 -c 'import fcntl,subprocess,sys; f=open("/tmp/teachdash-vitest.lock","a"); fcntl.flock(f,fcntl.LOCK_EX); sys.exit(subprocess.call(sys.argv[1:]))' npx --no-install vitest run <arguments>
```

- [ ] 1.1 Update the component tests in `frontend/src/items/audio/Editor.test.tsx`: R1-S2 expects the ticked box; R1-S6 expects no flag with a blank script, the flag with the U+00A0 and the spaced script, and the flag only with a non-blank script; add R1-S15, R1-S16 and R1-S17 (the 64rem crossing may stand in the file whose helpers already cross the width), titles starting with `[web-item-audio/R1-S<n>]`. Proven by the run of the files through the lock command (`<arguments>`: `src/items/audio/Editor.test.tsx` and any other file touched), red against the old Editor at the new expectations.
- [ ] 1.2 Change the two expressions in `frontend/src/items/audio/Editor.tsx` (design.md "Decisions") and its header comments. Proven by the run of task 1.1 green, and by breaking each expression once and seeing the tests fail; then `scripts/frontend-files check` on the changed files.
- [ ] 1.3 Search `frontend/e2e` and `frontend/src` for older tests and texts of the old default and update them: in `frontend/e2e/itemAudio.spec.ts` the R1-S5 test unticks the box in the first run only (written and never run by an agent). Proven by `scripts/frontend-files check frontend/e2e/itemAudio.spec.ts`.

## 2. Final checks

- [ ] 2.1 Take the shots of design.md "Shot list". Proven by the shot files.
- [ ] 2.2 Run `scripts/full-build` once, green, before the code gate request. Proven by its output.

## Workflow follow-up

- Code review gate (the live-check items of design.md are part of it).
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
