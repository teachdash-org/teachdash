# Tasks

## 1. The expiry text (frontend)

- [x] 1.1 Add to "[web-import/R2-S1]" in `frontend/src/pages/ImportsPage.test.tsx`, in the `en` run only, an assertion that each row contains the literal "Will be deleted on " plus the long date; add to "[web-import/R3-S1]" in `frontend/src/pages/ImportPage.test.tsx` an assertion for the text "Will be deleted on " plus the date. Keep every existing assertion. Verify: run the two files with the old string; both tests fail at the added assertion. Record the failures in the report.
- [x] 1.2 First take the "before" crop (shot 3 of the shot list in `design.md`) on the old string. Then in `frontend/src/i18n/en.json` set `imports.list.expires` to "Will be deleted on {{date}}". Verify: the crop exists and the two files pass.
- [x] 1.3 Search `frontend/e2e` and `frontend/src` for other tests and texts that expect "Deleted on" for an import's expiry, and update them. Run `scripts/frontend-files` `check`, `format` and `test` on the changed files. Verify: all are green.

## 2. Checks before the code gate

- [x] 2.1 Take the remaining shots of the shot list in `design.md` "UI design". Verify: each line has its shot or its reason for none.
- [x] 2.2 (main agent) Run `scripts/full-build` once. Verify: exit code 0.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
