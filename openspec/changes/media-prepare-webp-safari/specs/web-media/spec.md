# Spec Delta

## MODIFIED Requirements

### Requirement: R4 Image preparation

`prepareImage(file): Promise<Blob>` SHALL return a Blob made from the file's bytes (not its declared type): a JPEG, PNG or WebP of at most 2048 px on its longest side, never enlarged, re-encoded in the browser with no EXIF, or a GIF unchanged. Where the browser cannot encode WebP, a WebP SHALL come out as PNG, or as JPEG when that PNG is over 10485760 bytes. It SHALL refuse any other file and any file it cannot decode, and never use a `blob:` URL.

#### Scenario: web-media/R4-S1 A large JPEG is resized and loses its EXIF
- **GIVEN** a JPEG of 3000 by 1500 px with an EXIF block with a GPS entry, on the fixture page in `desktop-chromium`, `phone-chrome` and `phone-safari`
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob is `image/jpeg`, decodes to 2048 by 1024 px (the same ratio), and its bytes hold no `Exif` marker

#### Scenario: web-media/R4-S2 A small image is re-encoded and not enlarged
- **GIVEN** a JPEG of 800 by 600 px with an EXIF block, on the fixture page in the three projects
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob decodes to 800 by 600 px and its bytes hold no `Exif` marker

#### Scenario: web-media/R4-S3 PNG and WebP keep their format
- **GIVEN** a PNG and a WebP of 3000 by 1000 px on the fixture page in the three projects
- **WHEN** `prepareImage` is called with each
- **THEN** the PNG comes out as `image/png` of 2048 by 683 px
- **AND** the WebP comes out as `image/webp` of 2048 by 683 px where the browser can encode WebP, and otherwise with the type the browser actually produced (as `image/png` in Safari when that PNG is at most 10485760 bytes, and as the JPEG of web-media/R4-S11 when it is over), which is one of the types the server accepts, and the Blob's own type is the one used afterwards

#### Scenario: web-media/R4-S4 A GIF is returned unchanged
- **GIVEN** an animated GIF of 3000 by 1000 px on the fixture page in the three projects
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob has the same bytes and type `image/gif` as the file, with no resize, so the animation stays

#### Scenario: web-media/R4-S5 A phone photo's orientation is applied
- **GIVEN** a JPEG whose EXIF orientation is 6 (rotated 90 degrees), 2000 by 1000 px stored, on the fixture page in `desktop-chromium` and `phone-chrome`
- **WHEN** `prepareImage` is called with it
- **THEN** the Blob decodes to 1000 by 2000 px, upright, with no `Exif` marker
- **AND** the same check in Safari is a live-check item, not a proof

#### Scenario: web-media/R4-S6 The type comes from the bytes
- **GIVEN** the pure logic with stubbed decoding (a Vitest test)
- **WHEN** it gets a PNG named `a.jpg` with an empty `type`, a JPEG typed `image/png`, a HEIC file, a text file named `a.png`, and an empty file
- **THEN** the first two are treated as PNG and JPEG by their first bytes
- **AND** the last three are refused before any decoding with the error the control maps to the unsupported-type message

#### Scenario: web-media/R4-S7 A file that cannot be decoded is refused
- **GIVEN** a JPEG cut off after its header, and a stub whose canvas encoding returns `null` (a browser test and a Vitest test)
- **WHEN** `prepareImage` is called
- **THEN** it rejects with the same unsupported-type error, and the control shows "Use JPEG, PNG, WebP or GIF" with `role="alert"` and sends no request

#### Scenario: web-media/R4-S8 No blob URL is used
- **GIVEN** the fixture page with `URL.createObjectURL` and `HTMLImageElement` creation spied (a browser test)
- **WHEN** `prepareImage` is called with a JPEG and a PNG
- **THEN** `URL.createObjectURL` is never called and no `<img>` element is created, so the teacher path works under the page's content security policy

#### Scenario: web-media/R4-S9 The size maths and the type choice
- **GIVEN** the pure logic (a Vitest test)
- **WHEN** it computes the target size for 3000 by 1500, 1500 by 3000, 2048 by 2048, 2049 by 100, 800 by 600 and 1 by 5000, and the output type for each input type with an encoder that can and cannot produce WebP
- **THEN** the longest side is at most 2048 and the ratio is kept, with rounded whole pixels of at least 1; a smaller image keeps its size; JPEG is encoded at quality 0.85; the output type is the Blob's actual type when the encoder fell back, except that a WebP whose PNG is over 10485760 bytes comes out as the JPEG of web-media/R4-S11

#### Scenario: web-media/R4-S10 The control shows and checks the resized file
- **GIVEN** the teacher image control with a picked JPEG of 15 MB that is 1.2 MB after resizing (a browser test)
- **WHEN** the file is prepared and sent
- **THEN** the control shows "1.2 MB after resizing", sends the prepared Blob (never the picked file), and the size check of web-media/R3-S2 is made on it

#### Scenario: web-media/R4-S11 A WebP whose PNG is too large comes out as JPEG
- **GIVEN** a browser that cannot encode WebP (asked for WebP, it produces PNG)
- **WHEN** `prepareImage` is called with a WebP whose PNG is over 10485760 bytes
- **THEN** the Blob is `image/jpeg` encoded at quality 0.85, of the same pixel size as that PNG, with no `Exif` marker, white where the picture was transparent, and the rest of the picture kept
- **AND** a PNG of exactly 10485760 bytes is kept, with its transparency, and a PNG input whose result is over that size stays PNG
- **AND** the bytes of the WebP file are never returned
- **AND** a Vitest test with stubbed encoding and canvas proves the threshold, the quality, the same size, the removed `Exif`, the PNG input, that the file is not returned, and that white is painted only for JPEG; a browser test that forces the PNG fallback proves a real JPEG with no `Exif`, of the same pixel size, with a white transparent corner and an opaque non-white area kept
