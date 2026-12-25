# Tasks

One pass: tests and code together (`openspec/config.yaml`); no test review gate. Every test carries "[<scenario ID>]" at the start of its title. A slice runs only its own Vitest tests and `scripts/frontend-files <check|format|test> <file>...`. Every new or changed test is proven able to fail. Agents never run e2e, they only write the specs. `scripts/full-build` runs once before the code gate.

## 1. API and re-encoding (frontend/)

- [x] 1.1 Add `web-import` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`; verified by reading the line
- [x] 1.2 `media/prepareImage.ts`: the `{maxSide, quality}` options and the exported browser engine; `api/imports.ts`: `prepareImportImage` with the sniffed type and the plain `Blob`. Vitest (`api/imports.test.ts`): [web-import/R1-S6]; the `prepareImage` tests pass unchanged
- [x] 1.3 `api/imports.ts`: limits, list, detail, delete, upload and image address, with the parsers of `design.md` (#548's fields optional, unknown status malformed); proven by Vitest unit tests of the parsers

## 2. The list page and delete (frontend/)

- [x] 2.1 Route `/teacher/imports`, `ImportsPage` with header, way back, the query helper and the strings of the list in one `imports` block of `en.json` and `ru.json`; the `useVocabularyList` option and focus target (also for a focused row that a read drops), `PageHeader` `titleRef`, top and bottom pager. Vitest (`pages/ImportsPage.test.tsx`): [web-import/R2-S1], [web-import/R2-S2], [web-import/R2-S3]; the vocabulary tests pass unchanged
- [x] 2.2 Delete with `DeleteDialog`, the focus after it and the gone banner; add `imports.delete.confirming` to `i18n/busyLabels.test.ts`. Vitest: [web-import/R2-S4], [web-import/R2-S5], [web-import/R2-S6], [web-import/R2-S7]
- [x] 2.3 The polling hook, `reload` returning its promise, and the followed processing rows. Vitest: [web-import/R2-S8], [web-import/R2-S9]

## 3. Upload (frontend/)

- [ ] 3.1 The shared paste and drop helpers out of `MediaUpload.tsx` (its tests pass unchanged); `ui/ImportUpload` with the limits states, accept list, preparing, progress, cancel and success. Vitest: [web-import/R1-S3], [web-import/R1-S4], [web-import/R1-S5], [web-import/R1-S7], [web-import/R1-S8], [web-import/R1-S9]
- [ ] 3.2 Paste, drop and one file at a time. Vitest: [web-import/R1-S10], [web-import/R1-S11], [web-import/R1-S12]
- [ ] 3.3 The refusals and failures of the table in `design.md`, and the Russian copy. Vitest: [web-import/R1-S13], [web-import/R1-S14], [web-import/R1-S15], [web-import/R1-S16], [web-import/R1-S17], [web-import/R1-S18]

## 4. The viewer (frontend/)

- [ ] 4.1 Route `/teacher/imports/:importId`, `ImportPage`, `ui/PageImage`, `ui/PageThumbnails`, `ui/PageViewer` with the sticky column and the current thumbnail kept visible, the pager and its focus hand-off, `n` and the arrow keys, keeping the rules of `design.md` "What later changes may rely on". Vitest (`pages/ImportPage.test.tsx`): [web-import/R3-S1], [web-import/R3-S2], [web-import/R3-S3], [web-import/R3-S4], [web-import/R3-S5], [web-import/R3-S13]
- [ ] 4.2 Loading, error, not available (with another teacher's id and the other roles), processing, failed and image and thumbnail failure, with polling. Vitest: [web-import/R3-S7], [web-import/R3-S8], [web-import/R3-S9], [web-import/R3-S10], [web-import/R3-S11], [web-import/R3-S12]
- [ ] 4.3 The query parameters across both pages and the privacy of files. Vitest: [web-import/R3-S6], [web-import/R1-S19]

## 5. The lesson link and the e2e specs (frontend/)

- [ ] 5.1 The "Import from a file" link and its unseen placeholder in `LessonPage.tsx`. Vitest (`pages/LessonPageImport.test.tsx`): [web-import/R1-S1], [web-import/R1-S2]
- [ ] 5.2 Change the existing tests of `design.md` "Changed existing tests", dropping no assertion, and grep for other tab orders of the head; the changed Vitest files pass, the changed e2e files pass `scripts/frontend-files check`
- [ ] 5.3 Write `e2e/imports.spec.ts` with drawn pages only: [web-import/R1-S20], [web-import/R2-S10], [web-import/R3-S14]; verified by `scripts/frontend-files check` and by reading that the three titles start with these IDs

## 6. Checks of the whole change

- [ ] 6.1 `scripts/full-build` is green, with the scenario coverage check
- [ ] 6.2 Final shots and crops of the shot list in `design.md`, the "before" lesson head from `main`, with drawn pages only
- [ ] 6.3 PR blocks: "Live check" with the live-check items of `design.md`; "Decisions to check" with the exact `design-code.md` text of `design.md` (the file is not edited), the departures from the issue under "Engineer must look" (the separate viewer route, no used amount in the 409 itself, fit to width with no toggle, the stale CSP reason, the failure reason only in the viewer) and the changed existing tests

## Workflow follow-up

- Code review gate.
- Archive in the same PR. Before it, if `main` changed one of the MODIFIED requirements, copy it again and redo the one-line edit. Check that the new `openspec/specs/web-import/spec.md` has the Purpose of the delta, not a placeholder.
- Mark the PR ready for the final code owner review.
