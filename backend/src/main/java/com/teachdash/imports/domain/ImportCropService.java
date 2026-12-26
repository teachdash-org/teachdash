package com.teachdash.imports.domain;

import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.teachdash.common.ApiException;
import com.teachdash.media.domain.MediaFile;
import com.teachdash.media.domain.MediaService;

/**
 * Saves a rectangle of an imported page as a library image of the teacher, and cuts the image of a block out of a page
 * without storing it. Not transactional: no database connection is held while the image is read, decoded and encoded.
 */
@Service
public class ImportCropService {

	private static final Logger log = LoggerFactory.getLogger(ImportCropService.class);

	private static final int PER_TEACHER = 2;

	/** No exact time is knowable. */
	private static final long RETRY_AFTER_SECONDS = 30;

	private final TeacherPlaces teachers = new TeacherPlaces(PER_TEACHER, RETRY_AFTER_SECONDS);

	private final ImportService imports;
	private final PageCropper cropper;
	private final MediaService media;

	ImportCropService(ImportService imports, PageCropper cropper, MediaService media) {
		this.imports = imports;
		this.cropper = cropper;
		this.media = media;
	}

	public MediaFile crop(UUID teacherId, UUID importId, int n, CropRect rect) {
		// Before the limit, so a missing or foreign import is never a 429.
		imports.requirePage(teacherId, importId, n);
		try (TeacherPlaces.Place place = teachers.acquire(teacherId)) {
			MediaFile saved = media.storeBytes(teacherId, cut(teacherId, importId, n, rect));
			log.info("Stored a crop of page {} of import {} as media {}, {} bytes",
					n, importId, saved.id(), saved.sizeBytes());
			return saved;
		}
	}

	/**
	 * The rectangle of the page as JPEG bytes; nothing is stored. The page is scoped by the teacher, and its stream is
	 * closed before the result is given.
	 */
	public byte[] cut(UUID teacherId, UUID importId, int n, CropRect rect) {
		ImportService.PageImage page = imports.openPage(teacherId, importId, n);
		try (InputStream content = sanitisedOnClose(page.content())) {
			return cropper.crop(() -> content, rect);
		}
		catch (ApiException e) {
			logUnreadable(importId, n, e);
			throw e;
		}
		catch (IOException e) {
			throw new UncheckedIOException("import storage failed", e);
		}
	}

	/**
	 * As {@link #cut(UUID, UUID, int, CropRect)}, both rectangles stacked, {@code first} on top. The page is opened once
	 * for each of them, and the cropper closes each stream.
	 */
	public byte[] cut(UUID teacherId, UUID importId, int n, CropRect first, CropRect second) {
		try {
			return cropper.crop(
					() -> sanitisedOnClose(imports.openPage(teacherId, importId, n).content()), first, second);
		}
		catch (ApiException e) {
			logUnreadable(importId, n, e);
			throw e;
		}
	}

	private static void logUnreadable(UUID importId, int n, ApiException e) {
		if (ApiException.PAGE_UNREADABLE.equals(e.code())) {
			log.info("Crop of page {} of import {} refused: {}", n, importId, e.code());
		}
	}

	/**
	 * The message of a failed close can hold the storage path. It is replaced by the class name in the stream itself,
	 * because the cropper closes the stream too, and a second failure is logged as a suppressed exception.
	 */
	private static InputStream sanitisedOnClose(InputStream page) {
		return new FilterInputStream(page) {
			@Override
			public void close() throws IOException {
				try {
					super.close();
				}
				catch (IOException e) {
					throw new IOException("import storage close failed: " + e.getClass().getSimpleName());
				}
			}
		};
	}
}
