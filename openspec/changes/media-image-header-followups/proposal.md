# Proposal: media-image-header-followups

## Clarifications

Source: issue #284 and the engineer's queue (unattended run).

Decided by the engineer (issue #284 and the queue):

1. E1. Padding: `ImageHeaderParser.nextMarker` skips non-`FF` bytes up to the next `FF` (libjpeg `next_marker`), with no limit but the end of the file; the file still needs a SOFn with a non-zero width and height.
2. E2. `CgBI` PNGs stay refused; no document or code change for them.
3. E3. Scope of the deltas: `media-files` R1 MODIFIED (new R1-S17; R1-S14 gains a WebP cut short in its RIFF header and one cut short in its VP8X chunk, both 415) and R4 MODIFIED (new R4-S22, the same padded JPEG as a student photo answer: 201).
4. E4. The parser checks the PNG and WebP signature itself; unit test `ImageHeaderParserTest`: a PNG and a WebP header under a wrong signature return false. Code only, no scenario.
5. E5. The class comment of `AnswerFileSniffer` is corrected ("so the library rules do not change" is no longer true: both paths share `ImageHeaderParser`).
6. E6. No new dependency, no edit under `.agents/design/`. The `"aaaa"` checks of `ImagePayloadTest` and `AudioPayloadTest` are out of scope.

Decided by the main agent on the engineer's delegation (unattended run; taken by the orchestrator):

7. D1. No research angle: the issue holds the decisions, and the parser, its two callers and its tests were read at Clarify.
8. D2. `FF 00` where a marker is expected: skipped like other stray bytes and the search goes on, because libjpeg `next_marker` does so and E1 names it as the model. Today it is refused. Option not taken: keep refusing `FF 00`. Undo: one condition in `nextMarker`.
9. D3. R1-S17 also has a refused case: a JPEG with an APP0 segment and then only non-`FF` bytes up to the end of the file is 415, nothing stored. It proves that the search stops at the end of the file (E1 "no limit but the end of the file"). Undo: drop the case.
10. D4. The parser checks the GIF signature (`GIF87a` or `GIF89a`) too, and the unit test covers it: the issue names PNG and WebP, but the GIF branch relies on `MediaSniffer` in the same way and point 4 says "the parser should check the signature itself". JPEG already checks its SOI. Uploads do not change. Undo: one condition.
11. D5. The cut sizes in R1-S14: a WebP of 16 bytes (`RIFF`, size, `WEBP`, the chunk name, no chunk size: it passes `MediaSniffer` and is cut inside the 20 bytes the parser reads first) and a VP8X file cut after 5 of its 10 chunk data bytes. "The first ten responses" becomes "the first twelve".
12. D6. `MediaSniffer` does not change: it needs `FF D8 FF`, so a JPEG with a non-`FF` byte right after the SOI stays 415. Out of scope. `FF 00` right after the SOI passes it and is skipped as in D2.
13. D7. Test changes named here: the existing test of R1-S14 in `MediaImageHeaderTest` gets the two WebP cases (more cases, same THEN). These two are already refused today, so they are not red in pass 1: they are proven by a break of the length checks. Red in pass 1: R1-S17, R4-S22 and the wrong-signature checks of `ImageHeaderParserTest`. Its accepted-header checks (PNG, WebP, `GIF89a`, `GIF87a` return true) are green today and are proven by a temporary break that drops `GIF87a`.
14. D8. Critic round 1: F1, F2 fixed in the spec.

Research angles: none, see D1.

## Why

The image header check, shared by the teacher library upload and the student answer upload, refuses a JPEG with stray bytes between segments, which libjpeg and browsers show and some encoders write. The final review of PR #280 also left three small gaps in the parser and its tests (issue #284).

## What Changes

- A JPEG with non-`FF` bytes (or `FF 00`) between segments, or `FF 00` right after the SOI, is accepted on both upload paths; it still needs a SOFn with a non-zero width and height.
- `ImageHeaderParser` checks the PNG, WebP and GIF signature itself; uploads do not change.
- Tests are added for two cut-off WebP files (already refused today).
- The class comment of `AnswerFileSniffer` is corrected.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `media-files`: R1 (new scenario R1-S17, two more refused files in R1-S14) and R4 (new scenario R4-S22). The requirement texts do not change.

## Impact

- Code: `media/domain/ImageHeaderParser.java`, a comment in `media/domain/AnswerFileSniffer.java`; tests in `media`.
- `ImportService.uploadImage` uses the same sniffer, so a padded JPEG now passes the header check in an import too; it is then read by the image reader, and `content-import` R1-S10 (415 when that throws) does not change.
- No API shape change, no migration, no new dependency, no frontend change.

## Out of Scope

- Accepting `CgBI` PNGs (E2).
- A non-`FF` byte right after the SOI: the JPEG stays 415 (D6).
- The `"aaaa"` checks of `ImagePayloadTest` and `AudioPayloadTest` (E6).
