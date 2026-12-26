# Design: media-image-header-followups

## Context

`ImageHeaderParser` is called only through `MediaSniffer.sniff`: by `MediaService` (library uploads and the crops of an import), `AnswerFileSniffer` (student answers) and `ImportService.uploadImage`. Its JPEG walk calls `nextMarker` after the SOI and after each segment; today `nextMarker` returns -1 on any byte that is not `FF`, and on `FF 00`. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:** the JPEG marker search behaves like libjpeg `next_marker`; the parser does not rely on its caller for the file signature.

**Non-Goals:** no change to `MediaSniffer`, to the answer sniff set, to the upload limits or to the order of checks.

## Decisions

- **Marker search.** `nextMarker` reads up to the next `FF`, then over the fill `FF` bytes; a following `00` is not a marker and the search starts again. A read of -1 ends both loops and returns -1. Its comment is updated. No cap on the skipped bytes (E1): the walk reads the buffered stream once, so its cost is linear in the file size, which the multipart limit bounds. Alternative: a cap on the run, rejected by E1.
- **`FF 00` right after the SOI.** The same method runs there, so `FF D8 FF 00 ...`, which passes `MediaSniffer`, is now searched further too (D2); R1-S17 has such a file. Any other stray byte at that place still fails `MediaSniffer` (D6).
- **Signatures in the parser.** `png` compares the 8 signature bytes, `webp` compares `RIFF` at 0 and `WEBP` at 8, `gif` compares `GIF87a` or `GIF89a` at 0 (E4, D4). The PNG signature starts with `0x89`, so it is compared as bytes, not as characters (`hasText` compares a signed byte with a char). The check is repeated in `MediaSniffer` and the parser on purpose; a shared constant is not needed for it. `ImageHeaderParserTest` also asserts that the PNG, WebP, `GIF89a` and `GIF87a` headers return true. These pass today: they are proven by a temporary break that drops `GIF87a` (`gif` accepts only `GIF89a`), because no upload test holds a `GIF87a`.
- **Proof of the two WebP cases (D5, D7).** They pass today. They are proven by a temporary break that makes a length check answer true: `riff.length < 20` returning true for the 16-byte file, and the VP8X read accepting fewer than 10 bytes. Deleting the `riff.length < 20` check alone does not fail the test, because the chunk read after it also refuses the file.

## Database

No Flyway migration.

## Risks / Trade-offs

- [A damaged JPEG with garbage before its SOFn is now accepted] -> libjpeg and browsers show it too; a SOFn with a non-zero size is still required.
