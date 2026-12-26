package com.teachdash.media.domain;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;

import com.teachdash.support.ImageFixtures;

/** The parser checks the signature of a PNG, WebP and GIF itself, without relying on its caller. */
class ImageHeaderParserTest {

	private final ImageHeaderParser parser = new ImageHeaderParser();

	private boolean readable(String contentType, byte[] file) {
		return parser.hasReadableHeader(contentType, new ByteArrayResource(file));
	}

	private static byte[] withByte(byte[] file, int offset, char value) {
		byte[] changed = file.clone();
		changed[offset] = (byte) value;
		return changed;
	}

	@Test
	void aHeaderUnderAWrongSignatureIsNotReadable() {
		// given a PNG, a WebP and a GIF header that parse, each under a wrong signature
		byte[] png = ImageFixtures.png(4, 4);
		byte[] webp = ImageFixtures.webpVp8(16, 16);
		byte[] gif = ImageFixtures.gif(4, 4);
		byte[] pngFirst = withByte(png, 0, 'x');
		byte[] pngLast = withByte(png, 7, 'x');
		byte[] webpRiff = withByte(webp, 0, 'X');
		byte[] webpForm = withByte(webp, 8, 'X');
		byte[] gifName = withByte(gif, 0, 'X');
		byte[] gif88a = withByte(gif, 4, '8');

		// when the parser reads each of them, then none has a readable header
		assertAll(
				() -> assertFalse(readable("image/png", pngFirst), "PNG with a wrong first signature byte"),
				() -> assertFalse(readable("image/png", pngLast), "PNG with a wrong last signature byte"),
				() -> assertFalse(readable("image/webp", webpRiff), "WebP with a wrong RIFF"),
				() -> assertFalse(readable("image/webp", webpForm), "WebP with a wrong WEBP"),
				() -> assertFalse(readable("image/gif", gifName), "GIF with a wrong GIF"),
				() -> assertFalse(readable("image/gif", gif88a), "GIF88a"));
	}

	@Test
	void aHeaderUnderItsOwnSignatureIsReadable() {
		// given a PNG, a WebP, a GIF89a and a GIF87a header that parse
		byte[] png = ImageFixtures.png(4, 4);
		byte[] webp = ImageFixtures.webpVp8(16, 16);
		byte[] gif89a = ImageFixtures.gif(4, 4);
		byte[] gif87a = withByte(gif89a, 4, '7');

		// when the parser reads each of them, then each has a readable header
		assertAll(
				() -> assertTrue(readable("image/png", png), "PNG"),
				() -> assertTrue(readable("image/webp", webp), "WebP"),
				() -> assertTrue(readable("image/gif", gif89a), "GIF89a"),
				() -> assertTrue(readable("image/gif", gif87a), "GIF87a"));
	}
}
