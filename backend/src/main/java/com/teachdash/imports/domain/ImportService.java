package com.teachdash.imports.domain;

import java.io.IOException;
import java.io.InputStream;
import java.io.FilterInputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.NoSuchFileException;
import java.time.Clock;
import java.time.Duration;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.search.PagedResponse;
import com.teachdash.imports.domain.render.ImportRenderHandler;
import com.teachdash.imports.domain.render.ImportRenderProperties;
import com.teachdash.imports.persistence.ImportFileRepository;
import com.teachdash.jobs.domain.JobQueue;
import com.teachdash.media.domain.FileStorage;
import com.teachdash.media.domain.MediaSniffer;

@Service
public class ImportService {

	private static final Logger log = LoggerFactory.getLogger(ImportService.class);

	/** A PDF may start with other bytes: its marker lies wholly within these. Also enough for every image signature. */
	private static final int HEAD_BYTES = 1024;

	private static final byte[] PDF_MARKER = "%PDF-".getBytes(StandardCharsets.US_ASCII);

	private static final String PDF = "application/pdf";

	/** The type of every rendered page of a PDF. */
	private static final String RENDERED_PAGE = "image/jpeg";

	private static final Set<String> IMAGE_TYPES = Set.of("image/jpeg", "image/png");

	static {
		// The reader gets a memory-backed stream, so no temp file is made for it.
		ImageIO.setUseCache(false);
	}

	/** An import with its pages. */
	public record Detail(
			ImportFile file,
			List<ImportPage> pages) {
	}

	/** The limits and the usage of one teacher. */
	public record Limits(
			Map<String, Long> maxBytesByType,
			long quotaBytes,
			long usedBytes,
			long maxImports,
			long usedImports,
			long retentionDays) {
	}

	/** The stored bytes of a page and their type. */
	public record PageImage(
			String contentType,
			long sizeBytes,
			InputStream content) {
	}

	private final ImportFileRepository imports;
	private final UserRepository users;
	private final MediaSniffer sniffer;
	private final ImportStorage storage;
	private final JobQueue jobs;
	private final Clock clock;
	private final TransactionTemplate transaction;
	private final long imageMaxBytes;
	private final long pdfMaxBytes;
	private final long quotaBytes;
	private final long maxImports;
	private final long maxPixels;
	private final Duration retention;

	ImportService(
			ImportFileRepository imports,
			UserRepository users,
			MediaSniffer sniffer,
			ImportStorage storage,
			JobQueue jobs,
			ImportRenderProperties renderProperties,
			Clock clock,
			PlatformTransactionManager transactionManager,
			@Value("${teachdash.import.image-max-bytes:10485760}") long imageMaxBytes,
			@Value("${teachdash.import.quota-bytes:209715200}") long quotaBytes,
			@Value("${teachdash.import.max-imports:100}") long maxImports,
			@Value("${teachdash.import.max-pixels:40000000}") long maxPixels,
			@Value("${teachdash.import.retention:14d}") Duration retention) {
		this.imports = imports;
		this.users = users;
		this.sniffer = sniffer;
		this.storage = storage;
		this.jobs = jobs;
		this.pdfMaxBytes = renderProperties.pdfMaxBytes();
		this.clock = clock;
		this.transaction = new TransactionTemplate(transactionManager);
		this.imageMaxBytes = imageMaxBytes;
		this.quotaBytes = quotaBytes;
		this.maxImports = maxImports;
		this.maxPixels = maxPixels;
		this.retention = retention;
	}

	public Duration retention() {
		return retention;
	}

	/** An image becomes a ready import with one page; a PDF a processing one, with the job that renders it. */
	public ImportFile upload(UUID teacherId, MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw ApiException.required("file");
		}
		byte[] head = readHead(file);
		String fileName = ImportFileName.clean(file.getOriginalFilename());
		// The image signatures come first: an image that holds the PDF marker stays an image.
		if (sniffer.signatureType(head).filter(IMAGE_TYPES::contains).isPresent()) {
			return uploadImage(teacherId, file, head, fileName);
		}
		if (hasPdfMarker(head)) {
			return uploadPdf(teacherId, file, fileName);
		}
		throw ApiException.unsupportedFileType();
	}

	private ImportFile uploadImage(UUID teacherId, MultipartFile file, byte[] head, String fileName) {
		String contentType = sniffer.sniff(head, file)
				.map(MediaSniffer.Match::contentType)
				.orElseThrow(ApiException::unsupportedFileType);
		int[] dimensions = readDimensions(file);
		requireAllowed(teacherId, file.getSize(), imageMaxBytes);
		String key = ImportStorage.newKey();
		ImportFile saved = newImport(teacherId, contentType, store(key, file), key, ImportFile.READY, fileName);
		ImportPage page = new ImportPage(saved.id(), 1, dimensions[0], dimensions[1], key, saved.sizeBytes());
		insert(saved, () -> imports.insert(saved, page));
		return saved;
	}

	/** The PDF is not parsed here: the render job reads it. */
	private ImportFile uploadPdf(UUID teacherId, MultipartFile file, String fileName) {
		requireAllowed(teacherId, file.getSize(), pdfMaxBytes);
		String key = ImportStorage.newKey();
		ImportFile saved = newImport(teacherId, PDF, store(key, file), key, ImportFile.PROCESSING, fileName);
		insert(saved, () -> {
			UUID jobId = jobs.enqueue(
					ImportRenderHandler.TYPE, Map.of("importId", saved.id().toString()), clock.instant());
			imports.insertProcessing(saved, jobId);
		});
		return saved;
	}

	/** The size first, then the quota. Not locked: only rejects early, with no write; the check of insert decides. */
	private void requireAllowed(UUID teacherId, long size, long maxBytes) {
		if (size > maxBytes) {
			throw ApiException.fileTooLarge(maxBytes);
		}
		requireRoom(teacherId, size);
	}

	private FileStorage.Stored store(String key, MultipartFile file) {
		try (InputStream in = file.getInputStream()) {
			return storage.put(key, in);
		}
		catch (IOException e) {
			throw storageFailure(e);
		}
	}

	private ImportFile newImport(
			UUID teacherId,
			String contentType,
			FileStorage.Stored stored,
			String key,
			String status,
			String fileName) {
		return new ImportFile(
				UUID.randomUUID(),
				teacherId,
				contentType,
				stored.sizeBytes(),
				stored.sha256(),
				key,
				status,
				null,
				clock.instant().truncatedTo(ChronoUnit.MILLIS),
				fileName);
	}

	/** Runs the inserts of a new import under the teacher's lock; a rolled back transaction also removes its bytes. */
	private void insert(ImportFile saved, Runnable inserts) {
		AtomicBoolean callbackDone = new AtomicBoolean();
		try {
			transaction.executeWithoutResult(status -> {
				// The row lock serialises the quota check and the insert of one teacher's parallel uploads.
				users.findActiveByIdForUpdate(saved.teacherId())
						.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
				requireRoom(saved.teacherId(), saved.sizeBytes());
				inserts.run();
				callbackDone.set(true);
			});
		}
		catch (RuntimeException e) {
			if (callbackDone.get()) {
				// The commit itself failed: it may have gone through, so the bytes stay for the sweep.
				log.warn("The commit of an import upload failed, keeping its bytes");
			}
			else {
				deleteQuietly(saved.storageKey());
			}
			throw e;
		}
	}

	public PagedResponse<ImportFileRepository.Listed> list(UUID teacherId, int page, int size) {
		return new PagedResponse<>(
				imports.list(teacherId, size, (long) page * size),
				imports.count(teacherId));
	}

	public Detail get(UUID teacherId, UUID id) {
		ImportFile file = imports.find(teacherId, id).orElseThrow(ApiException::notFound);
		return new Detail(file, imports.pages(id));
	}

	/** The bytes of a page; a page that does not exist, or whose bytes are missing, is a 404. The caller closes the stream. */
	public PageImage openPage(UUID teacherId, UUID id, int n) {
		Detail detail = get(teacherId, id);
		if (!detail.file().ready()) {
			throw ApiException.notFound();
		}
		ImportPage page = page(detail, n);
		try {
			if (!storage.exists(page.storageKey())) {
				throw missingBytes(id);
			}
			return new PageImage(
					PDF.equals(detail.file().contentType()) ? RENDERED_PAGE : detail.file().contentType(),
					page.sizeBytes(),
					storage.open(page.storageKey(), 0, page.sizeBytes()));
		}
		catch (NoSuchFileException e) {
			throw missingBytes(id);
		}
		catch (IOException e) {
			throw storageFailure(e);
		}
	}

	/**
	 * A 404 unless the teacher has this import, then a 409 unless it is ready, then a 404 unless it has this page; the
	 * bytes are not opened. Ownership comes first, so a foreign teacher learns nothing.
	 */
	public void requirePage(UUID teacherId, UUID id, int n) {
		Detail detail = get(teacherId, id);
		if (!detail.file().ready()) {
			throw ApiException.importNotReady();
		}
		page(detail, n);
	}

	private static ImportPage page(Detail detail, int n) {
		return detail.pages().stream()
				.filter(candidate -> candidate.n() == n)
				.findFirst()
				.orElseThrow(ApiException::notFound);
	}

	/** The IOException message can hold the storage path, so only its class name reaches the 500 log. */
	private static UncheckedIOException storageFailure(IOException e) {
		return new UncheckedIOException("import storage failed", new IOException(e.getClass().getSimpleName()));
	}

	public Limits limits(UUID teacherId) {
		ImportFileRepository.Usage usage = imports.usage(teacherId);
		return new Limits(
				Map.of("image/jpeg", imageMaxBytes, "image/png", imageMaxBytes, PDF, pdfMaxBytes),
				quotaBytes,
				usage.bytes(),
				maxImports,
				usage.count(),
				retention.toDays());
	}

	public void delete(UUID teacherId, UUID id) {
		List<String> keys = transaction.execute(status -> {
			// The lock comes before the keys are read: a page being saved is committed first and its key is seen.
			ImportFile file = imports.lock(teacherId, id).orElseThrow(ApiException::notFound);
			List<String> stored = Stream.concat(
					Stream.of(file.storageKey()),
					imports.pages(id).stream().map(ImportPage::storageKey))
					// The row has none once a PDF import has ended.
					.filter(Objects::nonNull)
					.distinct()
					.toList();
			imports.delete(teacherId, id);
			return stored;
		});
		// After the commit: a failed byte delete is left for the orphan sweep.
		for (String key : keys) {
			try {
				storage.delete(key);
			}
			catch (IOException | RuntimeException e) {
				log.warn("Could not delete the bytes of deleted import {}: {}", id, e.getClass().getSimpleName());
			}
		}
	}

	private void requireRoom(UUID teacherId, long size) {
		ImportFileRepository.Usage usage = imports.usage(teacherId);
		if (usage.bytes() + size > quotaBytes || usage.count() >= maxImports) {
			throw ApiException.importQuotaExceeded(quotaBytes, maxImports);
		}
	}

	/** Width and height from the header only (no decode); anything the reader cannot read, or over the pixel cap, is an unknown type. */
	private int[] readDimensions(MultipartFile file) {
		try (InputStream in = file.getInputStream();
				ImageInputStream stream = new MemoryCacheImageInputStream(new BoundedInputStream(in, imageMaxBytes))) {
			var readers = ImageIO.getImageReaders(stream);
			if (!readers.hasNext()) {
				throw ApiException.unsupportedFileType();
			}
			ImageReader reader = readers.next();
			try {
				reader.setInput(stream, true, true);
				int width = reader.getWidth(0);
				int height = reader.getHeight(0);
				if (width < 1 || height < 1 || (long) width * height > maxPixels) {
					throw ApiException.unsupportedFileType();
				}
				return new int[] { width, height };
			}
			finally {
				reader.dispose();
			}
		}
		catch (IOException | RuntimeException e) {
			if (e instanceof ApiException api) {
				throw api;
			}
			throw ApiException.unsupportedFileType();
		}
	}

	/** Ends the stream after {@code limit} bytes, so the header read never caches more than the size limit. */
	private static final class BoundedInputStream extends FilterInputStream {

		private long remaining;

		BoundedInputStream(InputStream in, long limit) {
			super(in);
			this.remaining = limit;
		}

		@Override
		public int read() throws IOException {
			if (remaining <= 0) {
				return -1;
			}
			int b = super.read();
			if (b >= 0) {
				remaining--;
			}
			return b;
		}

		@Override
		public int read(byte[] buf, int off, int len) throws IOException {
			if (remaining <= 0) {
				return -1;
			}
			int n = super.read(buf, off, (int) Math.min(len, remaining));
			if (n > 0) {
				remaining -= n;
			}
			return n;
		}

		@Override
		public long skip(long n) throws IOException {
			long skipped = super.skip(Math.min(n, remaining));
			remaining -= skipped;
			return skipped;
		}

		@Override
		public boolean markSupported() {
			return false;
		}
	}

	private void deleteQuietly(String key) {
		try {
			storage.delete(key);
		}
		catch (IOException e) {
			log.warn("Could not delete import bytes after a failed upload: {}", e.getClass().getSimpleName());
		}
	}

	private static ApiException missingBytes(UUID id) {
		log.warn("The bytes of import {} are missing from the storage", id);
		return ApiException.notFound();
	}

	private static boolean hasPdfMarker(byte[] head) {
		for (int at = 0; at + PDF_MARKER.length <= head.length; at++) {
			if (Arrays.equals(head, at, at + PDF_MARKER.length, PDF_MARKER, 0, PDF_MARKER.length)) {
				return true;
			}
		}
		return false;
	}

	/** The first bytes of the file; {@code readNBytes} goes on after a short read. */
	private static byte[] readHead(MultipartFile file) {
		try (InputStream in = file.getInputStream()) {
			return in.readNBytes(HEAD_BYTES);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}
}
