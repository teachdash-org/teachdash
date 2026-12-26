package com.teachdash.media.domain;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.NoSuchFileException;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.InputStreamSource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.UploadLimit;
import com.teachdash.media.persistence.MediaFileRepository;
import com.teachdash.plans.domain.PlanService;

@Service
public class MediaService implements UploadLimit {

	private static final Logger log = LoggerFactory.getLogger(MediaService.class);

	/** Enough for every signature, and for the EBML header elements of a WebM up to its DocType. */
	private static final int HEAD_BYTES = 64;

	private static final String STUDENT_UPLOAD_PATH = "/api/student/media";
	private static final String IMPORT_UPLOAD_PATH = "/api/teacher/imports";

	private final MediaFileRepository files;
	private final UserRepository users;
	private final MediaSniffer sniffer;
	private final AnswerFileSniffer answerSniffer;
	private final AnswerMediaService answerMedia;
	private final PlanService plans;
	private final FileStorage storage;
	private final Clock clock;
	private final TransactionTemplate transaction;
	private final long imageMaxBytes;
	private final long audioMaxBytes;
	private final long answerMaxBytes;
	private final long studentQuotaBytes;
	private final long teacherAnswerQuotaBytes;
	private final long answerUploadAllowanceBytes;
	private final long importImageMaxBytes;
	private final long importPdfMaxBytes;

	MediaService(
			MediaFileRepository files,
			UserRepository users,
			MediaSniffer sniffer,
			AnswerFileSniffer answerSniffer,
			AnswerMediaService answerMedia,
			PlanService plans,
			FileStorage storage,
			Clock clock,
			PlatformTransactionManager transactionManager,
			@Value("${teachdash.media.image-max-bytes}") long imageMaxBytes,
			@Value("${teachdash.media.audio-max-bytes}") long audioMaxBytes,
			@Value("${teachdash.media.answer-max-bytes}") long answerMaxBytes,
			@Value("${teachdash.media.student-quota-bytes}") long studentQuotaBytes,
			@Value("${teachdash.media.teacher-answer-quota-bytes}") long teacherAnswerQuotaBytes,
			@Value("${teachdash.media.answer-upload-allowance-bytes}") long answerUploadAllowanceBytes,
			@Value("${teachdash.import.image-max-bytes:10485760}") long importImageMaxBytes,
			@Value("${teachdash.import.pdf-max-bytes:31457280}") long importPdfMaxBytes) {
		this.files = files;
		this.users = users;
		this.sniffer = sniffer;
		this.answerSniffer = answerSniffer;
		this.answerMedia = answerMedia;
		this.plans = plans;
		this.storage = storage;
		this.clock = clock;
		this.transaction = new TransactionTemplate(transactionManager);
		this.imageMaxBytes = imageMaxBytes;
		this.audioMaxBytes = audioMaxBytes;
		this.answerMaxBytes = answerMaxBytes;
		this.studentQuotaBytes = studentQuotaBytes;
		this.teacherAnswerQuotaBytes = teacherAnswerQuotaBytes;
		this.answerUploadAllowanceBytes = answerUploadAllowanceBytes;
		this.importImageMaxBytes = importImageMaxBytes;
		this.importPdfMaxBytes = importPdfMaxBytes;
	}

	/** The limit reported when a request exceeds the multipart limit: the answer limit on the student path, on the import path the larger import one, else the largest library one. */
	@Override
	public long limitFor(String path) {
		if (STUDENT_UPLOAD_PATH.equals(path)) {
			return answerMaxBytes;
		}
		if (IMPORT_UPLOAD_PATH.equals(path)) {
			return Math.max(importImageMaxBytes, importPdfMaxBytes);
		}
		return Math.max(imageMaxBytes, audioMaxBytes);
	}

	/** A student with no teacher gets the 404 of the upload also when the request is over the multipart limit. */
	@Override
	public ApiException rejectionBeforeLimit(String path, String userName) {
		if (path == null || userName == null || !STUDENT_UPLOAD_PATH.equals(path)) {
			return null;
		}
		try {
			return files.teacherOfStudent(UUID.fromString(userName)).isPresent() ? null : ApiException.notFound();
		}
		catch (IllegalArgumentException e) {
			return null;
		}
	}

	public MediaFile upload(UUID teacherId, MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw ApiException.required("file");
		}
		MediaSniffer.Match match = sniffer.sniff(readHead(file), file)
				.orElseThrow(ApiException::unsupportedFileType);
		return storeInLibrary(file, file.getSize(), teacherId, match);
	}

	/** Stores image bytes made by the server as a library file of the teacher, with the checks of an upload. */
	public MediaFile storeBytes(UUID teacherId, byte[] bytes) {
		InputStreamSource source = new ByteArrayResource(bytes);
		MediaSniffer.Match match = sniffer.sniff(readHead(source), source)
				.filter(found -> MediaSniffer.IMAGE.equals(found.kind()))
				.orElseThrow(ApiException::unsupportedFileType);
		return storeInLibrary(source, bytes.length, teacherId, match);
	}

	private MediaFile storeInLibrary(InputStreamSource source, long size, UUID teacherId, MediaSniffer.Match match) {
		long maxBytes = MediaSniffer.IMAGE.equals(match.kind()) ? imageMaxBytes : audioMaxBytes;
		if (size > maxBytes) {
			throw ApiException.fileTooLarge(maxBytes);
		}
		// Not locked: only rejects early, with no write; the locked check below is the authority.
		long quotaBytes = plans.limitsOf(teacherId).mediaQuotaBytes();
		if (files.usedBytes(teacherId) + size > quotaBytes) {
			throw ApiException.mediaQuotaExceeded(quotaBytes);
		}

		return store(source, teacherId, null, match, this::insertWithinQuota);
	}

	private MediaFile store(
			InputStreamSource source,
			UUID teacherId,
			UUID studentId,
			MediaSniffer.Match match,
			Consumer<MediaFile> insert) {
		String key = newStorageKey();
		MediaFile media = write(source, teacherId, studentId, match, key);
		AtomicBoolean callbackDone = new AtomicBoolean();
		try {
			transaction.executeWithoutResult(status -> {
				insert.accept(media);
				callbackDone.set(true);
			});
		}
		catch (RuntimeException e) {
			if (callbackDone.get()) {
				// The commit itself failed: it may have gone through, so the bytes stay.
				log.warn("The commit of the upload failed, keeping the bytes of media file {}", media.id());
			}
			else {
				deleteQuietly(media);
			}
			throw e;
		}
		return media;
	}

	/** Refuses a request announced as too large by its Content-Length, once the student's teacher is known. */
	public void rejectOversizedAnswerUpload(UUID studentId, long contentLength) {
		if (contentLength <= answerMaxBytes + answerUploadAllowanceBytes) {
			return;
		}
		files.teacherOfStudent(studentId).orElseThrow(ApiException::notFound);
		throw ApiException.fileTooLarge(answerMaxBytes);
	}

	/** Stores a student's recording as an answer file of the student's teacher; the quotas are checked before the write, under the locks. */
	public MediaFile uploadAnswerFile(UUID studentId, MultipartFile file) {
		UUID teacherId = files.teacherOfStudent(studentId).orElseThrow(ApiException::notFound);
		if (file == null || file.isEmpty()) {
			throw ApiException.required("file");
		}
		long size = file.getSize();
		MediaSniffer.Match match = answerSniffer.sniff(readHead(file), file)
				.orElseThrow(ApiException::unsupportedFileType);
		if (size > answerMaxBytes) {
			throw ApiException.fileTooLarge(answerMaxBytes);
		}
		AtomicReference<UUID> insertedId = new AtomicReference<>();
		try {
			return transaction.execute(status -> {
				// The teacher's row first, then the student's, as the teacher paths and the cleanup do.
				if (!teacherId.equals(answerMedia.lockTeacherAndStudent(studentId))) {
					throw ApiException.notFound();
				}
				users.findActiveByIdForUpdate(studentId)
						.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
				if (files.usedBytesOfStudent(studentId) + size > studentQuotaBytes) {
					throw ApiException.mediaQuotaExceeded(studentQuotaBytes);
				}
				if (files.usedBytesOfTeacherAnswers(teacherId) + size > teacherAnswerQuotaBytes) {
					throw ApiException.mediaQuotaExceededWithoutLimit();
				}
				String key = newStorageKey();
				MediaFile media = write(file, teacherId, studentId, match, key);
				try {
					files.insert(media);
					insertedId.set(media.id());
				}
				catch (RuntimeException e) {
					deleteQuietly(media);
					throw e;
				}
				return media;
			});
		}
		catch (RuntimeException e) {
			if (insertedId.get() != null) {
				// The commit itself failed: it may have gone through, so the bytes stay.
				log.warn("The commit of the upload failed, keeping the bytes of media file {}", insertedId.get());
			}
			throw e;
		}
	}

	private static String newStorageKey() {
		// The key is unrelated to the row id, so it does not reveal it.
		return storageKey(UUID.randomUUID());
	}

	private MediaFile write(InputStreamSource source, UUID teacherId, UUID studentId, MediaSniffer.Match match,
			String key) {
		FileStorage.Stored stored;
		try (InputStream in = source.getInputStream()) {
			stored = storage.put(key, in);
		}
		catch (IOException e) {
			throw storageFailure(e);
		}
		return new MediaFile(
				UUID.randomUUID(),
				teacherId,
				studentId,
				match.kind(),
				match.contentType(),
				stored.sizeBytes(),
				stored.sha256(),
				key,
				clock.instant().truncatedTo(ChronoUnit.MILLIS));
	}

	public record KindLimit(
			long maxBytes,
			List<String> types) {
	}

	public record Limits(
			KindLimit image,
			KindLimit audio,
			long usedBytes,
			long quotaBytes) {
	}

	/** The sum of the sizes of the teacher's library files. */
	public long usedBytes(UUID teacherId) {
		return files.usedBytes(teacherId);
	}

	public Limits limits(UUID teacherId) {
		return new Limits(
				new KindLimit(imageMaxBytes, List.of("image/jpeg", "image/png", "image/webp", "image/gif")),
				new KindLimit(audioMaxBytes, List.of("audio/mpeg", "audio/mp4")),
				files.usedBytes(teacherId),
				plans.limitsOf(teacherId).mediaQuotaBytes());
	}

	/** The file for its owner teacher, an entitled student or a teacher holding a live share link grant that covers it, or an admin for a library file that an item of its own teacher's lesson uses; any other user gets the same 404 as for an unknown id. */
	public MediaFile findReadable(UUID userId, UUID id, List<String> shareGrants, boolean admin) {
		if (admin) {
			return files.findForAdmin(id).orElseThrow(ApiException::notFound);
		}
		Optional<MediaFile> own = files.findReadable(id, userId);
		if (own.isEmpty() && !shareGrants.isEmpty()) {
			own = files.findShared(id, shareGrants);
		}
		return own.orElseThrow(ApiException::notFound);
	}

	/** A row without bytes (for example after a restore without the media volume) looks like an unknown id. */
	public void requireBytes(MediaFile file) {
		if (!hasBytes(file)) {
			throw ApiException.notFound();
		}
	}

	/** Whether the bytes are in the storage; logs when they are not. */
	boolean hasBytes(MediaFile file) {
		if (storage.exists(file.storageKey())) {
			return true;
		}
		logMissingBytes(file);
		return false;
	}

	public InputStream open(MediaFile file, long offset, long length) throws IOException {
		try {
			return storage.open(file.storageKey(), offset, length);
		}
		catch (NoSuchFileException e) {
			throw missingBytes(file);
		}
	}

	private static ApiException missingBytes(MediaFile file) {
		logMissingBytes(file);
		return ApiException.notFound();
	}

	private static void logMissingBytes(MediaFile file) {
		log.warn("The bytes of media file {} are missing from the storage", file.id());
	}

	private void insertWithinQuota(MediaFile media) {
		// The row lock serialises the quota check and the insert of one teacher's parallel uploads.
		users.findActiveByIdForUpdate(media.teacherId())
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		// Read after the lock: a tier changed while this waited for it, or since the pre-check, counts.
		long quotaBytes = plans.limitsOf(media.teacherId()).mediaQuotaBytes();
		if (files.usedBytes(media.teacherId()) + media.sizeBytes() > quotaBytes) {
			throw ApiException.mediaQuotaExceeded(quotaBytes);
		}
		files.insert(media);
	}

	private void deleteQuietly(MediaFile media) {
		try {
			storage.delete(media.storageKey());
		}
		catch (IOException e) {
			log.warn("Could not delete the bytes of media file {} after a failed upload: {}", media.id(),
					e.getClass().getSimpleName());
		}
	}

	/** The IOException message can hold the storage path and key, so only its class name reaches the 500 log. */
	private static UncheckedIOException storageFailure(IOException e) {
		return new UncheckedIOException("media storage failed", new IOException(e.getClass().getSimpleName()));
	}

	private static byte[] readHead(InputStreamSource source) {
		try (InputStream in = source.getInputStream()) {
			return in.readNBytes(HEAD_BYTES);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	static String storageKey(UUID id) {
		String text = id.toString();
		return text.substring(0, 2) + "/" + text.substring(2, 4) + "/" + text;
	}
}
