package com.teachdash.media.domain;

import java.nio.charset.StandardCharsets;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Decides the type of an answer upload from its first bytes: a WebM or an MP4 recording, or a JPEG, PNG or WebP
 * photo. This set is separate from the library set of {@link MediaSniffer}. A photo is sniffed by it, so both paths
 * share the header check of {@link ImageHeaderParser}.
 */
@Component
public class AnswerFileSniffer {

	private static final byte[] EBML_MAGIC = { 0x1A, 0x45, (byte) 0xDF, (byte) 0xA3 };
	private static final long DOC_TYPE_ID = 0x4282;
	/** Brands of video and image files; other major brands are taken as a recording. */
	private static final Set<String> DENIED_BRANDS = Set.of("qt  ", "heic", "heix", "avif", "mif1", "msf1");

	/** The three photo formats, by the library rules; GIF is not accepted on the student path. */
	private static final Set<String> IMAGE_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

	private final MediaSniffer mediaSniffer;

	AnswerFileSniffer(MediaSniffer mediaSniffer) {
		this.mediaSniffer = mediaSniffer;
	}

	private record Vint(
			long value,
			int length) {
	}

	/** The head is at most the first 64 bytes of the file; an image header is read from the whole file. */
	public Optional<MediaSniffer.Match> sniff(byte[] head, MultipartFile file) {
		long fileSize = file.getSize();
		if (isWebm(head, fileSize)) {
			return Optional.of(new MediaSniffer.Match("audio/webm", MediaSniffer.AUDIO));
		}
		if (isMp4(head, fileSize)) {
			return Optional.of(new MediaSniffer.Match("audio/mp4", MediaSniffer.AUDIO));
		}
		return mediaSniffer.sniff(head, file).filter(match -> IMAGE_TYPES.contains(match.contentType()));
	}

	private static boolean isMp4(byte[] head, long fileSize) {
		if (head.length < 12 || !hasText(head, 4, "ftyp")) {
			return false;
		}
		long boxSize = ((head[0] & 0xFFL) << 24) | ((head[1] & 0xFF) << 16) | ((head[2] & 0xFF) << 8)
				| (head[3] & 0xFF);
		if (boxSize < 12 || boxSize > fileSize) {
			return false;
		}
		String brand = new String(head, 8, 4, StandardCharsets.ISO_8859_1);
		return !DENIED_BRANDS.contains(brand);
	}

	/** Parses the EBML header element by element, with no fixed offset, inside the head. */
	private static boolean isWebm(byte[] head, long fileSize) {
		for (int i = 0; i < EBML_MAGIC.length; i++) {
			if (head.length <= i || head[i] != EBML_MAGIC[i]) {
				return false;
			}
		}
		Vint size = readSize(head, EBML_MAGIC.length);
		if (size == null) {
			return false;
		}
		long headerEnd = EBML_MAGIC.length + size.length() + size.value();
		if (headerEnd > fileSize) {
			return false;
		}
		int position = (int) (EBML_MAGIC.length + size.length());
		while (position < headerEnd && position < head.length) {
			Vint id = readId(head, position);
			if (id == null) {
				return false;
			}
			position += id.length();
			Vint length = readSize(head, position);
			if (length == null) {
				return false;
			}
			position += length.length();
			long end = position + length.value();
			if (end > head.length || end > headerEnd) {
				return false;
			}
			if (id.value() == DOC_TYPE_ID) {
				return length.value() == 4 && hasText(head, position, "webm");
			}
			position = (int) end;
		}
		return false;
	}

	/** The element id with its length marker kept, and its length in bytes. */
	private static Vint readId(byte[] head, int position) {
		if (position >= head.length) {
			return null;
		}
		int first = head[position] & 0xFF;
		int length = Integer.numberOfLeadingZeros(first) - 24 + 1;
		if (first == 0 || length > 4 || position + length > head.length) {
			return null;
		}
		long value = 0;
		for (int i = 0; i < length; i++) {
			value = (value << 8) | (head[position + i] & 0xFF);
		}
		return new Vint(value, length);
	}

	/** The value of a data size, and its length in bytes. */
	private static Vint readSize(byte[] head, int position) {
		if (position >= head.length) {
			return null;
		}
		int first = head[position] & 0xFF;
		int length = Integer.numberOfLeadingZeros(first) - 24 + 1;
		if (first == 0 || length > 8 || position + length > head.length) {
			return null;
		}
		long value = first & (0xFF >> length);
		for (int i = 1; i < length; i++) {
			value = (value << 8) | (head[position + i] & 0xFF);
		}
		return new Vint(value, length);
	}

	private static boolean hasText(byte[] head, int offset, String expected) {
		byte[] bytes = expected.getBytes(StandardCharsets.US_ASCII);
		if (head.length < offset + bytes.length) {
			return false;
		}
		for (int i = 0; i < bytes.length; i++) {
			if (head[offset + i] != bytes[i]) {
				return false;
			}
		}
		return true;
	}
}
