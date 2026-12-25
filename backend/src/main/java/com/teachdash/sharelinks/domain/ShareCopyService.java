package com.teachdash.sharelinks.domain;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.courses.domain.Course;
import com.teachdash.courses.domain.CourseService;
import com.teachdash.items.domain.Item;
import com.teachdash.items.domain.ItemMediaRewriter;
import com.teachdash.items.persistence.ItemRepository;
import com.teachdash.lessons.domain.Lesson;
import com.teachdash.lessons.domain.LessonCopier;
import com.teachdash.lessons.persistence.LessonRepository;
import com.teachdash.media.domain.MediaCopier;
import com.teachdash.media.domain.MediaCopier.PreCopied;
import com.teachdash.media.domain.MediaFile;
import com.teachdash.media.persistence.MediaFileRepository;
import com.teachdash.plans.domain.PlanService;
import com.teachdash.sharelinks.persistence.ShareLinkRepository;

/** Copies a lesson or a whole course shared by link: files and rows in one transaction, all or nothing. */
@Service
public class ShareCopyService {

	private static final Logger log = LoggerFactory.getLogger(ShareCopyService.class);

	private final UserRepository users;
	private final ShareLinkService links;
	private final ShareLinkRepository shareLinks;
	private final LessonRepository lessons;
	private final ItemRepository items;
	private final ItemMediaRewriter rewriter;
	private final MediaFileRepository files;
	private final MediaCopier mediaCopier;
	private final LessonCopier lessonCopier;
	private final CourseService courseService;
	private final PlanService plans;
	private final int maxPerCourse;

	ShareCopyService(
			UserRepository users,
			ShareLinkService links,
			ShareLinkRepository shareLinks,
			LessonRepository lessons,
			ItemRepository items,
			ItemMediaRewriter rewriter,
			MediaFileRepository files,
			MediaCopier mediaCopier,
			LessonCopier lessonCopier,
			CourseService courseService,
			PlanService plans,
			@Value("${teachdash.lessons.max-per-course}") int maxPerCourse) {
		this.users = users;
		this.links = links;
		this.shareLinks = shareLinks;
		this.lessons = lessons;
		this.items = items;
		this.rewriter = rewriter;
		this.files = files;
		this.mediaCopier = mediaCopier;
		this.lessonCopier = lessonCopier;
		this.courseService = courseService;
		this.plans = plans;
		this.maxPerCourse = maxPerCourse;
	}

	@Transactional
	public Lesson copy(UUID teacherId, String token, UUID lessonId, UUID targetCourseId) {
		PreCopied preCopied = preCopyLesson(teacherId, token, lessonId, targetCourseId);
		// Same lock order as copyOwn and the uploads: the copier's user row first, so parallel copies serialise.
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		ShareTarget target = links.findByToken(token).orElseThrow(ApiException::notFound);
		if (target.kind() == ShareTarget.Kind.LESSON && !lessonId.equals(target.lessonId())) {
			throw ApiException.notFound();
		}
		UUID ownerId = target.teacherId();
		UUID sourceCourseId = target.courseId();
		if (!lessons.courseExists(targetCourseId, teacherId)) {
			throw ApiException.notFound();
		}
		lockCourses(ownerId, sourceCourseId, teacherId, targetCourseId);
		requireSameTarget(token, target);
		// The lesson may have been deleted, moved or its owner deactivated since the link was read.
		if (!lessons.lockLesson(lessonId, ownerId)
				|| !shareLinks.lessonExists(sourceCourseId, lessonId, ownerId)
				|| !shareLinks.ownerActive(ownerId)) {
			throw ApiException.notFound();
		}
		lessonTargetRefusal(teacherId, targetCourseId, ownerId, sourceCourseId).ifPresent(refusal -> {
			throw refusal;
		});
		Set<UUID> payloadMediaIds = payloadMediaIds(lessonId, ownerId, true).orElseThrow(ApiException::notFound);
		List<MediaFile> sources = mediaCopier.sourceFiles(lessonId, ownerId, payloadMediaIds);
		requireFitsQuota(teacherId, sources);
		mediaCopier.requireBytes(sources);
		Map<UUID, UUID> mediaIds = mediaCopier.copy(sources, teacherId, preCopied);
		Lesson copy = lessonCopier.copy(lessonId, ownerId, targetCourseId, teacherId, mediaIds);
		log.info("Lesson copied: copier={} source={} target={} new={} files={} bytes={}", teacherId, lessonId,
				targetCourseId, copy.id(), sources.size(), MediaCopier.totalBytes(sources));
		return copy;
	}

	/** Copies the whole shared course into a new course of the copier; the language pair is taken as stored. */
	@Transactional
	public Course copyCourse(UUID teacherId, String token, String title) {
		PreCopied preCopied = preCopyCourse(teacherId, token, title);
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		ShareTarget target = links.findByToken(token).orElseThrow(ApiException::notFound);
		if (target.kind() != ShareTarget.Kind.COURSE) {
			throw ApiException.notFound();
		}
		UUID ownerId = target.teacherId();
		UUID sourceCourseId = target.courseId();
		if (!lessons.lockCourse(sourceCourseId, ownerId) || !shareLinks.ownerActive(ownerId)) {
			throw ApiException.notFound();
		}
		requireSameTarget(token, target);
		ShareLinkRepository.SharedCourseRow source = shareLinks.findCourse(sourceCourseId, ownerId)
				.orElseThrow(ApiException::notFound);
		Course course = courseService.createLocked(
				teacherId, title, source.instructionLanguage(), source.targetLanguage());
		Set<UUID> payloadMediaIds = payloadMediaIdsOfCourse(sourceCourseId, ownerId, true)
				.orElseThrow(ApiException::notFound);
		List<MediaFile> sources = mediaCopier.sourceFilesOfCourse(sourceCourseId, ownerId, payloadMediaIds);
		requireFitsQuota(teacherId, sources);
		mediaCopier.requireBytes(sources);
		Map<UUID, UUID> mediaIds = mediaCopier.copy(sources, teacherId, preCopied);
		int lessonCount = lessonCopier.copyCourse(sourceCourseId, ownerId, course.id(), teacherId, mediaIds);
		log.info("Course copied: copier={} source={} new={} lessons={} files={} bytes={}", teacherId,
				sourceCourseId, course.id(), lessonCount, sources.size(), MediaCopier.totalBytes(sources));
		return course;
	}

	/** The link may have been regenerated or disabled while this copy waited for the course lock. */
	private void requireSameTarget(String token, ShareTarget target) {
		if (!links.findByToken(token).filter(target::equals).isPresent()) {
			throw ApiException.notFound();
		}
	}

	/** The check under the locks: it reads the copier's tier itself, never a value of the pre-check. */
	private void requireFitsQuota(UUID teacherId, List<MediaFile> sources) {
		if (sources.isEmpty()) {
			return;
		}
		long quotaBytes = plans.limitsOf(teacherId).mediaQuotaBytes();
		if (!fitsQuota(teacherId, sources, quotaBytes)) {
			throw ApiException.mediaQuotaExceeded(quotaBytes);
		}
	}

	private boolean fitsQuota(UUID teacherId, List<MediaFile> sources, long quotaBytes) {
		return files.usedBytes(teacherId) + MediaCopier.totalBytes(sources) <= quotaBytes;
	}

	/** The language pair and the lesson limit of the target course, in the order of the checks under the locks. */
	private Optional<ApiException> lessonTargetRefusal(
			UUID teacherId, UUID targetCourseId, UUID ownerId, UUID sourceCourseId) {
		Optional<Boolean> samePair = lessons.sameLanguagePair(targetCourseId, teacherId, sourceCourseId, ownerId);
		if (samePair.isEmpty()) {
			return Optional.of(ApiException.notFound());
		}
		if (!samePair.get()) {
			return Optional.of(new ApiException(HttpStatus.CONFLICT, "LANGUAGE_PAIR_MISMATCH"));
		}
		if (lessons.countInCourse(targetCourseId) >= maxPerCourse) {
			return Optional.of(new ApiException(HttpStatus.CONFLICT, "LESSON_LIMIT_REACHED"));
		}
		return Optional.empty();
	}

	/**
	 * Copies the bytes of the lesson's files before any row lock is taken, only if every check that needs no lock
	 * passes. It never throws to decide anything and uses no transactional call that can throw: a failed check or an
	 * unreadable source means no pre-copy, and the checks under the locks give the response.
	 */
	private PreCopied preCopyLesson(UUID teacherId, String token, UUID lessonId, UUID targetCourseId) {
		if (!shareLinks.ownerActive(teacherId)) {
			return PreCopied.none();
		}
		Optional<ShareTarget> found = links.findByToken(token);
		if (found.isEmpty()) {
			return PreCopied.none();
		}
		ShareTarget target = found.get();
		if (target.kind() == ShareTarget.Kind.LESSON && !lessonId.equals(target.lessonId())) {
			return PreCopied.none();
		}
		UUID ownerId = target.teacherId();
		if (!lessons.courseExists(targetCourseId, teacherId)
				|| !shareLinks.lessonExists(target.courseId(), lessonId, ownerId)
				|| !shareLinks.ownerActive(ownerId)
				|| lessonTargetRefusal(teacherId, targetCourseId, ownerId, target.courseId()).isPresent()) {
			return PreCopied.none();
		}
		return payloadMediaIds(lessonId, ownerId, false)
				.flatMap(ids -> mediaCopier.findSourceFiles(lessonId, ownerId, ids))
				.map(sources -> preCopy(teacherId, sources))
				.orElseGet(PreCopied::none);
	}

	private PreCopied preCopyCourse(UUID teacherId, String token, String title) {
		if (!shareLinks.ownerActive(teacherId)) {
			return PreCopied.none();
		}
		Optional<ShareTarget> found = links.findByToken(token);
		if (found.isEmpty() || found.get().kind() != ShareTarget.Kind.COURSE) {
			return PreCopied.none();
		}
		UUID ownerId = found.get().teacherId();
		UUID sourceCourseId = found.get().courseId();
		if (!shareLinks.ownerActive(ownerId)
				|| shareLinks.findCourse(sourceCourseId, ownerId).isEmpty()
				|| !courseService.canCreate(teacherId, title)) {
			return PreCopied.none();
		}
		return payloadMediaIdsOfCourse(sourceCourseId, ownerId, false)
				.flatMap(ids -> mediaCopier.findSourceFilesOfCourse(sourceCourseId, ownerId, ids))
				.map(sources -> preCopy(teacherId, sources))
				.orElseGet(PreCopied::none);
	}

	/** One pre-copy of a copier at a time: without the advisory lock the copy streams its files under the locks. */
	private PreCopied preCopy(UUID teacherId, List<MediaFile> sources) {
		if (sources.isEmpty()
				|| !fitsQuota(teacherId, sources, plans.limitsOf(teacherId).mediaQuotaBytes())
				|| !shareLinks.tryLockPreCopy(teacherId)) {
			return PreCopied.none();
		}
		try {
			if (!mediaCopier.allBytesExist(sources)) {
				return PreCopied.none();
			}
		}
		catch (RuntimeException e) {
			// A failing storage check never decides the response; the checks under the locks repeat it.
			return PreCopied.none();
		}
		return mediaCopier.preCopy(sources);
	}

	/** Courses are locked in id order; the source course is the owner's, the target the copier's, one lock if equal. */
	private void lockCourses(UUID ownerId, UUID sourceCourseId, UUID teacherId, UUID targetCourseId) {
		List<UUID[]> locks = new ArrayList<>();
		locks.add(new UUID[] { sourceCourseId, ownerId });
		if (!sourceCourseId.equals(targetCourseId)) {
			locks.add(new UUID[] { targetCourseId, teacherId });
		}
		locks.sort((a, b) -> a[0].compareTo(b[0]));
		for (UUID[] lock : locks) {
			if (!lessons.lockCourse(lock[0], lock[1])) {
				throw ApiException.notFound();
			}
		}
	}

	/** The media ids of the payloads of the lesson's items; empty if an item cannot be read (D16: fails closed). */
	private Optional<Set<UUID>> payloadMediaIds(UUID lessonId, UUID ownerId, boolean warn) {
		Set<UUID> ids = new HashSet<>();
		return addPayloadMediaIds(ids, lessonId, ownerId, warn) ? Optional.of(ids) : Optional.empty();
	}

	private Optional<Set<UUID>> payloadMediaIdsOfCourse(UUID courseId, UUID ownerId, boolean warn) {
		Set<UUID> ids = new HashSet<>();
		for (Lesson lesson : lessons.findByCourse(courseId, ownerId)) {
			if (!addPayloadMediaIds(ids, lesson.id(), ownerId, warn)) {
				return Optional.empty();
			}
		}
		return Optional.of(ids);
	}

	private boolean addPayloadMediaIds(Set<UUID> ids, UUID lessonId, UUID ownerId, boolean warn) {
		for (Item item : items.findByLesson(lessonId, ownerId)) {
			try {
				ids.addAll(rewriter.mediaIds(item.type(), item.payload()));
			}
			catch (IllegalStateException | IllegalArgumentException | tools.jackson.core.JacksonException e) {
				if (warn) {
					log.warn("Item {} of lesson {} cannot be read for a share copy: {}", item.id(), lessonId,
							e.getClass().getSimpleName());
				}
				return false;
			}
		}
		return true;
	}
}
