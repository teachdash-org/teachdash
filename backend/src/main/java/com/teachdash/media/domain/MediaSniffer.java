package com.teachdash.media.domain;

import java.nio.charset.StandardCharsets;
import java.util.Optional;
import java.util.Set;

import org.springframework.core.io.InputStreamSource;
import org.springframework.stereotype.Component;

/** Decides the real type of an upload from its first bytes; the client's name and content type are never trusted. */
@Component
public class MediaSniffer {

	public static final String IMAGE = "image";
	public static final String AUDIO = "audio";

	private static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n' };
	/** Only the major brand at offset 8 counts; compatible brands are ignored. */
	private static final Set<String> M4A_BRANDS = Set.of("M4A ", "M4B ");

	private final ImageHeaderParser imageHeaders;

	MediaSniffer(ImageHeaderParser imageHeaders) {
		this.imageHeaders = imageHeaders;
	}

	public record Match(
			String contentType,
			String kind) {
	}

	/** The head is the first bytes of the file; an image also needs a readable header in the whole file. */
	public Optional<Match> sniff(byte[] head, InputStreamSource file) {
		return sniffType(head).filter(match -> !IMAGE.equals(match.kind())
				|| imageHeaders.hasReadableHeader(match.contentType(), file));
	}

	/** The type the first bytes name, whether or not the rest of the file can be read. */
	public Optional<String> signatureType(byte[] head) {
		return sniffType(head).map(Match::contentType);
	}

	private Optional<Match> sniffType(byte[] head) {
		if (startsWith(head, 0, (byte) 0xFF, (byte) 0xD8, (byte) 0xFF)) {
			return image("image/jpeg");
		}
		if (startsWith(head, 0, PNG)) {
			return image("image/png");
		}
		if (hasText(head, 0, "GIF87a") || hasText(head, 0, "GIF89a")) {
			return image("image/gif");
		}
		if (hasText(head, 0, "RIFF") && hasText(head, 8, "WEBP")) {
			return image("image/webp");
		}
		if (hasText(head, 4, "ftyp") && head.length >= 12 && M4A_BRANDS.contains(text(head, 8, 4))) {
			return audio("audio/mp4");
		}
		if (hasText(head, 0, "ID3") || isMpegLayer3Frame(head)) {
			return audio("audio/mpeg");
		}
		return Optional.empty();
	}

	private static boolean isMpegLayer3Frame(byte[] head) {
		if (head.length < 3) {
			return false;
		}
		int second = head[1] & 0xFF;
		int third = head[2] & 0xFF;
		boolean sync = (head[0] & 0xFF) == 0xFF && (second & 0xE0) == 0xE0;
		boolean validVersion = ((second >> 3) & 0b11) != 0b01;
		boolean layer3 = ((second >> 1) & 0b11) == 0b01;
		boolean validBitrate = ((third >> 4) & 0b1111) != 0b1111;
		boolean validSampleRate = ((third >> 2) & 0b11) != 0b11;
		return sync && validVersion && layer3 && validBitrate && validSampleRate;
	}

	private static Optional<Match> image(String contentType) {
		return Optional.of(new Match(contentType, IMAGE));
	}

	private static Optional<Match> audio(String contentType) {
		return Optional.of(new Match(contentType, AUDIO));
	}

	private static boolean hasText(byte[] head, int offset, String expected) {
		return startsWith(head, offset, expected.getBytes(StandardCharsets.US_ASCII));
	}

	private static String text(byte[] head, int offset, int length) {
		return new String(head, offset, length, StandardCharsets.ISO_8859_1);
	}

	private static boolean startsWith(byte[] head, int offset, byte... expected) {
		if (head.length < offset + expected.length) {
			return false;
		}
		for (int i = 0; i < expected.length; i++) {
			if (head[offset + i] != expected[i]) {
				return false;
			}
		}
		return true;
	}
}
