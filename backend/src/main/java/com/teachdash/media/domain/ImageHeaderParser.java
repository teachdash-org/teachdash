package com.teachdash.media.domain;

import java.io.BufferedInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Arrays;

import org.springframework.core.io.InputStreamSource;
import org.springframework.stereotype.Component;

/** Reads the header of a JPEG, PNG, WebP or GIF and accepts it only when it holds a width and a height above zero. */
@Component
public class ImageHeaderParser {

	private static final int MARKER_PREFIX = 0xFF;
	private static final int SOI = 0xD8;
	private static final int EOI = 0xD9;
	private static final int SOS = 0xDA;
	private static final int TEM = 0x01;
	private static final int DHT = 0xC4;
	private static final int JPG = 0xC8;
	private static final int DAC = 0xCC;
	private static final int PNG_HEADER_BYTES = 33;
	private static final long PNG_MAX_SIDE = 0x7FFFFFFFL;
	private static final byte[] PNG_SIGNATURE = { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n' };

	public boolean hasReadableHeader(String contentType, InputStreamSource file) {
		try (InputStream in = new BufferedInputStream(file.getInputStream())) {
			return switch (contentType) {
				case "image/jpeg" -> jpeg(in);
				case "image/png" -> png(in);
				case "image/webp" -> webp(in);
				case "image/gif" -> gif(in);
				default -> false;
			};
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** Walks the segments by their length fields up to the first SOFn, so it never loads the file in memory. */
	private static boolean jpeg(InputStream in) throws IOException {
		if (in.read() != MARKER_PREFIX || in.read() != SOI) {
			return false;
		}
		while (true) {
			int marker = nextMarker(in);
			if (marker < 0 || marker == SOI || marker == SOS || marker == EOI) {
				return false;
			}
			if (marker == TEM || isRestart(marker)) {
				continue;
			}
			byte[] length = in.readNBytes(2);
			if (length.length < 2) {
				return false;
			}
			int segmentLength = ((length[0] & 0xFF) << 8) | (length[1] & 0xFF);
			if (segmentLength < 2) {
				return false;
			}
			if (isStartOfFrame(marker)) {
				return segmentLength >= 8 && frameHasSize(in, segmentLength);
			}
			if (!skip(in, segmentLength - 2)) {
				return false;
			}
		}
	}

	/**
	 * The next marker, or -1 when the file ends. Like libjpeg next_marker, it skips any bytes before the FF prefix, the
	 * fill FF bytes and the pair FF 00, which is not a marker.
	 */
	private static int nextMarker(InputStream in) throws IOException {
		int marker;
		do {
			do {
				marker = in.read();
			}
			while (marker >= 0 && marker != MARKER_PREFIX);
			while (marker == MARKER_PREFIX) {
				marker = in.read();
			}
		}
		while (marker == 0);
		return marker;
	}

	private static boolean isRestart(int marker) {
		return marker >= 0xD0 && marker <= 0xD7;
	}

	private static boolean isStartOfFrame(int marker) {
		return marker >= 0xC0 && marker <= 0xCF && marker != DHT && marker != JPG && marker != DAC;
	}

	/** The 5 size bytes, then the rest of the declared segment, which must lie inside the file. */
	private static boolean frameHasSize(InputStream in, int segmentLength) throws IOException {
		byte[] frame = in.readNBytes(5);
		return frame.length == 5 && unsignedBigEndian(frame, 1, 2) > 0 && unsignedBigEndian(frame, 3, 2) > 0
				&& skip(in, segmentLength - 7);
	}

	private static boolean skip(InputStream in, long count) throws IOException {
		try {
			in.skipNBytes(count);
			return true;
		}
		catch (EOFException e) {
			return false;
		}
	}

	/** The signature, then a complete IHDR chunk with its CRC bytes; the CRC is not checked. */
	private static boolean png(InputStream in) throws IOException {
		byte[] header = in.readNBytes(PNG_HEADER_BYTES);
		if (header.length < PNG_HEADER_BYTES
				|| !Arrays.equals(header, 0, PNG_SIGNATURE.length, PNG_SIGNATURE, 0, PNG_SIGNATURE.length)
				|| unsignedBigEndian(header, 8, 4) != 13 || !hasText(header, 12, "IHDR")) {
			return false;
		}
		long width = unsignedBigEndian(header, 16, 4);
		long height = unsignedBigEndian(header, 20, 4);
		return width >= 1 && width <= PNG_MAX_SIDE && height >= 1 && height <= PNG_MAX_SIDE;
	}

	/** RIFF, a size, WEBP and a complete VP8, VP8L or VP8X header; the RIFF size is not compared with the file. */
	private static boolean webp(InputStream in) throws IOException {
		byte[] riff = in.readNBytes(20);
		if (riff.length < 20 || !hasText(riff, 0, "RIFF") || !hasText(riff, 8, "WEBP")) {
			return false;
		}
		if (hasText(riff, 12, "VP8 ")) {
			byte[] data = in.readNBytes(10);
			return data.length == 10 && hasVp8StartCode(data) && (littleEndian(data, 6, 2) & 0x3FFF) > 0
					&& (littleEndian(data, 8, 2) & 0x3FFF) > 0;
		}
		if (hasText(riff, 12, "VP8L")) {
			byte[] data = in.readNBytes(5);
			return data.length == 5 && data[0] == 0x2F;
		}
		if (hasText(riff, 12, "VP8X")) {
			return in.readNBytes(10).length == 10;
		}
		return false;
	}

	private static boolean hasVp8StartCode(byte[] data) {
		return (data[3] & 0xFF) == 0x9D && data[4] == 0x01 && data[5] == 0x2A;
	}

	private static boolean gif(InputStream in) throws IOException {
		byte[] header = in.readNBytes(10);
		return header.length == 10 && (hasText(header, 0, "GIF87a") || hasText(header, 0, "GIF89a"))
				&& littleEndian(header, 6, 2) > 0 && littleEndian(header, 8, 2) > 0;
	}

	private static long unsignedBigEndian(byte[] bytes, int offset, int length) {
		long value = 0;
		for (int i = 0; i < length; i++) {
			value = (value << 8) | (bytes[offset + i] & 0xFF);
		}
		return value;
	}

	private static long littleEndian(byte[] bytes, int offset, int length) {
		long value = 0;
		for (int i = length - 1; i >= 0; i--) {
			value = (value << 8) | (bytes[offset + i] & 0xFF);
		}
		return value;
	}

	private static boolean hasText(byte[] bytes, int offset, String expected) {
		for (int i = 0; i < expected.length(); i++) {
			if (bytes[offset + i] != expected.charAt(i)) {
				return false;
			}
		}
		return true;
	}
}
