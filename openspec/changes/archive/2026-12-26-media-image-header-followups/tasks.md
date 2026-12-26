# Tasks: media-image-header-followups

## 1. Failing tests

- [x] 1.1 `MediaImageHeaderTest`: add the test of `media-files/R1-S17`; update the class comment to `R1-S14 to R1-S17`. It fails at its THEN step (the four accepted files are 415 today).
- [x] 1.2 `MediaImageHeaderTest`, existing test of `media-files/R1-S14`: add the two cut WebP files (16 bytes; VP8X cut after 5 of its 10 chunk data bytes) to the refused map. Both pass today: prove each by the temporary break named in design.md, record break and failure, restore the code.
- [x] 1.3 `AnswerPhotoHeaderTest`: add the test of `media-files/R4-S22`; update the class comment. It fails at its THEN step (415 today).
- [x] 1.4 New `ImageHeaderParserTest` in `media/domain` (no scenario, E4 and D4): a PNG, a WebP and a GIF header that parse, each under a wrong signature, make `hasReadableHeader` return false (for WebP, a wrong `RIFF` and a wrong `WEBP`). Red today (it returns true). Also assert that the unchanged PNG, WebP and `GIF89a` headers and a `GIF87a` header return true. These are green today: prove them by the temporary break that drops `GIF87a` (design.md), record break and failure, restore the code.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [x] 3.1 `ImageHeaderParser.nextMarker`: skip non-`FF` bytes and `FF 00` up to the next marker, ending at the end of the file; update its comment (R1-S17, R4-S22).
- [x] 3.2 `ImageHeaderParser`: check the PNG, WebP and GIF signature in `png`, `webp` and `gif` (`ImageHeaderParserTest`).
- [x] 3.3 `AnswerFileSniffer`: correct the class comment (the answer sniff set is separate from the library set, and both share the header check of `ImageHeaderParser`). Proven by reading it in the diff (E5).
- [x] 3.4 Run `scripts/full-build` until green. Closed by a run decision, not by a green local build: the one full run at 53649c262 was red in two tests outside this change, the second run was stopped for lack of memory before it started, and `ci-ok` is green on the same head (PR block "Decisions to check").

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
