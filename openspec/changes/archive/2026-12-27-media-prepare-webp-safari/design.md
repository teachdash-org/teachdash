# Design

## Context

`prepareImageWith` (`frontend/src/media/prepareImage.ts`) sniffs the type, decodes, encodes once on a canvas, refuses a `null` or unaccepted type, and removes a JPEG's Exif (`withoutExif`). Safari cannot encode WebP, so `toBlob` returns a PNG there. Motivation: proposal.md, "Why".

## Goals / Non-Goals

**Goals:** a WebP whose PNG fallback is over the image limit is uploaded as a JPEG; no upload that works today changes.

**Non-Goals:** proposal.md, "Out of scope".

## Decisions

- **The rule.** In `prepareImageWith`, after the first encode: if the input type is `image/webp`, the blob's type is `image/png` and `blob.size` is over the constant, encode again from the same bitmap, at the same target size, as `image/jpeg` at `JPEG_QUALITY`. The second blob replaces the first before the type check, so it passes the same check and `withoutExif` (WebKit's JPEG has an Exif segment). The bitmap is closed once, after the second encode. A failed second encode is the existing `UnsupportedImageError`.
- **White background.** `browserImageEngine.encode` paints white under the drawing only when the requested type is `image/jpeg`; a transparent canvas pixel otherwise comes out black. The fill lies under the drawing, so opaque pixels are kept. A JPEG source is opaque and covers the whole canvas, so no pixel of it changes, on the upload path and on the import path (`api/imports.ts`). PNG and WebP requests are not filled. `#fff` is picture data, not a UI token.
- **The constant.** 10485760 in `prepareImage.ts`, strictly "over". It mirrors the server's image limits, `teachdash.media.image-max-bytes` and `teachdash.media.answer-max-bytes` in `backend/src/main/resources/application.properties`; a change of either limit has to look at this constant. The caller's limit is not passed in: students have none and the teacher's may not be loaded yet.
- **Alternatives.** A, always JPEG when WebP cannot be encoded: smaller code, but every Safari WebP loses its transparency, also files that upload today. C, PNG if the picture has transparent pixels, else JPEG: needs the size fallback on top plus a pixel scan, and turns opaque graphics into JPEG. Sending the original bytes is out (Clarification 1).

## Risks / Trade-offs

- A deployment lowers a limit: a Safari PNG between it and 10 MiB is still refused, as today. If it is raised, some files become JPEG that would have fitted.
- A large transparent WebP turns white in Safari with no notice, while Chrome keeps the transparency: the same file differs by browser.
- An unconditional white fill would turn every transparent PNG white: the Vitest test "fills only for JPEG" guards it.
- Returning the second blob past the type check or `withoutExif` would upload an Exif segment: the Vitest Exif case guards it.
- The two web-import canvas stubs (`api/imports.test.ts`, `pages/ImportsPage.test.tsx`) know only `drawImage`: with the fill, `fillRect` would throw and become `UnsupportedImageError`. Both stubs get the method, assertions unchanged; the production call is not guarded to suit them (Clarification A9).
- A large image is encoded twice in Safari; "Preparing..." lasts longer, and iOS memory is not measured.
- CI's Linux WebKit can encode WebP, so CI never takes the fallback by itself: the e2e test forces it, and a green run says nothing about real Safari.
- Measured (Playwright WebKit 27.2 on macOS, generated pictures): the PNG fallback, PNG sizes up to 16.8 MB, JPEG 0.85 up to 5.8 MB. Inferred: that a JPEG of at most 2048 px never passes 10 MiB. Not checked: real Safari and iOS Safari, a real photographic WebP.

## UI design

UI design: none, only the image preparation changes which bytes are uploaded (no markup, style, copy, state or focus change). No screenshots: no pixel changes.

`no shot: no pixel of the UI changes; covered by web-media/R4-S11 and the live check`

## Live-check items

Real Safari only (macOS, and iPhone or iPad). Not done by agents.

- LC1: `/teacher/courses/:courseId/lessons/:lessonId`, teacher, en, Image item: upload a photographic lossless or high-quality WebP of 2048 px or more whose PNG is over 10 MB. It uploads; the stored file is `image/jpeg`; the picture looks right.
- LC2: same route: the same with transparency. The transparent area is white, not black.
- LC3: same route: a small transparent WebP keeps its transparency (stored `image/png`).
- LC4: `/student/homework/:homeworkId`, student, en, Photo answer on an iPhone: LC1's file from "Choose from device". It uploads, and the tab does not reload for lack of memory.

## Migrations and dependencies

No Flyway migration. No new dependency, token, radius or shadow.
