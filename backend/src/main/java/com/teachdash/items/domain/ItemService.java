package com.teachdash.items.domain;

import java.math.BigInteger;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.LessonContentChanged;
import com.teachdash.common.LessonContentDeleted;
import com.teachdash.courses.persistence.CourseRepository;
import com.teachdash.items.persistence.ItemRepository;
import com.teachdash.lessons.persistence.LessonRepository;
import com.teachdash.media.domain.MediaLookup;
import com.teachdash.parts.persistence.PartRepository;

import tools.jackson.databind.ObjectMapper;

@Service
public class ItemService {

	private static final Logger log = LoggerFactory.getLogger(ItemService.class);

	private static final int DEFAULT_MAX_ATTEMPTS = 3;

	private final UserRepository users;

	private final PartRepository parts;

	private final CourseRepository courses;

	private final LessonRepository lessons;

	private final ItemAnswerCleanup answerCleanup;

	private final ItemLiveFocus liveFocus;

	private final ItemHomeworkUse homeworkUse;

	private final ItemRepository items;

	private final ItemTypeRegistry registry;

	private final ItemPayloadValidator validator;

	private final MediaLookup media;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	private final ObjectMapper mapper;

	private final int maxPerPart;

	ItemService(
			UserRepository users,
			PartRepository parts,
			CourseRepository courses,
			LessonRepository lessons,
			ItemAnswerCleanup answerCleanup,
			ItemLiveFocus liveFocus,
			ItemHomeworkUse homeworkUse,
			ItemRepository items,
			ItemTypeRegistry registry,
			ItemPayloadValidator validator,
			MediaLookup media,
			Clock clock,
			ApplicationEventPublisher events,
			ObjectMapper mapper,
			@Value("${teachdash.items.max-per-part}") int maxPerPart) {
		this.users = users;
		this.parts = parts;
		this.courses = courses;
		this.lessons = lessons;
		this.answerCleanup = answerCleanup;
		this.liveFocus = liveFocus;
		this.homeworkUse = homeworkUse;
		this.items = items;
		this.registry = registry;
		this.validator = validator;
		this.media = media;
		this.clock = clock;
		this.events = events;
		this.mapper = mapper;
		this.maxPerPart = maxPerPart;
	}

	@Transactional
	public Item create(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			ItemType<?> type,
			String title,
			String payloadJson,
			List<MediaRef> mediaRefs) {
		return add(teacherId, courseId, lessonId, partId, type, title, payloadJson, mediaRefs, false);
	}

	/** An item of a page draft, which nobody has read yet: it says whether the model proposed its answers. */
	@Transactional
	public Item createDrafted(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			ItemType<?> type,
			String title,
			String payloadJson,
			List<MediaRef> mediaRefs,
			boolean answersSuggested) {
		return add(teacherId, courseId, lessonId, partId, type, title, payloadJson, mediaRefs, answersSuggested);
	}

	/**
	 * Which item rules hold in the course. An unknown course and one of another teacher count as one with a target
	 * language, so the answer tells nothing about them. The languages of a course never change, so no lock is needed.
	 */
	public boolean hasTargetLanguage(UUID teacherId, UUID courseId) {
		return courses.findByIdAndTeacher(courseId, teacherId)
				.map(course -> course.targetLanguage() != null)
				.orElse(true);
	}

	private Item add(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			ItemType<?> type,
			String title,
			String payloadJson,
			List<MediaRef> mediaRefs,
			boolean answersSuggested) {
		lockForWrite(teacherId, courseId, lessonId, partId);
		if (items.countInPart(partId, teacherId) >= maxPerPart) {
			throw new ApiException(HttpStatus.CONFLICT, "ITEM_LIMIT_REACHED");
		}
		requireOwnMedia(teacherId, type.mediaKind(), mediaRefs);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		UUID id = UUID.randomUUID();
		Integer maxAttempts = autoChecked(type, id, payloadJson) ? DEFAULT_MAX_ATTEMPTS : null;
		ItemRepository.Stored stored = items.insertAtEnd(id, teacherId, partId, type.code(), title, payloadJson,
				maxAttempts, answersSuggested, now);
		items.replaceMedia(id, mediaIds(mediaRefs));
		events.publishEvent(new LessonContentChanged(lessonId));
		return new Item(id, type.code(), stored.title(), stored.payload(), false, null, maxAttempts, answersSuggested,
				stored.position(), 1, now, now);
	}

	@Transactional
	public Item move(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			UUID itemId,
			BigInteger requested) {
		lockForWrite(teacherId, courseId, lessonId, partId);
		int old = items.findInPart(itemId, partId, teacherId)
				.orElseThrow(ApiException::notFound)
				.position();
		int count = items.countInPart(partId, teacherId);
		int target = requested.max(BigInteger.ONE).min(BigInteger.valueOf(count)).intValueExact();
		if (target > old) {
			items.shiftRange(partId, teacherId, old + 1, target, -1);
		}
		else if (target < old) {
			items.shiftRange(partId, teacherId, target, old - 1, 1);
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Item moved = items.setPosition(itemId, partId, teacherId, target, now);
		events.publishEvent(new LessonContentChanged(lessonId));
		return moved;
	}

	public record Place(
			UUID courseId,
			UUID lessonId,
			UUID partId) {
	}

	@Transactional
	public Item moveToPart(UUID teacherId, Place source, UUID itemId, Place target, BigInteger requested) {
		lockForMove(teacherId, source, target);
		int old = items.findInPart(itemId, source.partId(), teacherId)
				.orElseThrow(ApiException::notFound)
				.position();
		if (source.partId().equals(target.partId())) {
			throw ApiException.fields(List.of(new FieldErrorDetail("targetPartId", FieldErrorCodes.INVALID_FORMAT)));
		}
		boolean samePair = lessons.sameLanguagePair(target.courseId(), teacherId, source.courseId(), teacherId)
				.orElseThrow(ApiException::notFound);
		if (!samePair) {
			throw new ApiException(HttpStatus.CONFLICT, "LANGUAGE_PAIR_MISMATCH");
		}
		int targetCount = items.countInPart(target.partId(), teacherId);
		if (targetCount >= maxPerPart) {
			throw new ApiException(HttpStatus.CONFLICT, "ITEM_LIMIT_REACHED");
		}
		// before the cleanup, which deletes answers and homework rows
		boolean intoHidden = parts.findInLesson(target.partId(), target.lessonId(), teacherId)
				.orElseThrow(ApiException::notFound)
				.hidden();
		if (intoHidden && homeworkUse.isInOpenHomework(itemId)) {
			throw ApiException.conflict("ITEM_IN_HOMEWORK");
		}
		BigInteger end = BigInteger.valueOf(targetCount + 1L);
		int position = requested == null ? targetCount + 1 : requested.max(BigInteger.ONE).min(end).intValueExact();
		ItemAnswerCleanup.Removed removed = source.lessonId().equals(target.lessonId())
				? new ItemAnswerCleanup.Removed(0, 0)
				: answerCleanup.removeAllOfItem(source.courseId(), source.lessonId(), itemId);
		liveFocus.clear(itemId);
		items.closeGap(source.partId(), teacherId, old);
		items.shiftRange(target.partId(), teacherId, position, targetCount, 1);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Item moved = items.setPart(itemId, target.partId(), teacherId, position, now);
		events.publishEvent(new LessonContentDeleted(source.lessonId()));
		if (!source.lessonId().equals(target.lessonId())) {
			events.publishEvent(new LessonContentChanged(target.lessonId()));
		}
		log.info("Item moved: teacher={} item={} from part={} to part={} answers removed={} homework rows removed={}",
				teacherId, itemId, source.partId(), target.partId(), removed.answers(), removed.homeworkItems());
		return moved;
	}

	/** Courses, lessons and parts are locked each in id order, equal ids once, so opposite moves cannot deadlock. */
	private void lockForMove(UUID teacherId, Place source, Place target) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		Stream.of(source.courseId(), target.courseId()).distinct().sorted().forEach(courseId -> {
			if (!parts.lockCourse(courseId, teacherId)) {
				throw ApiException.notFound();
			}
		});
		Stream.of(source, target)
				.map(place -> new Place(place.courseId(), place.lessonId(), null))
				.distinct()
				.sorted(Comparator.comparing(Place::lessonId))
				.forEach(place -> {
					if (!parts.lockLesson(place.lessonId(), place.courseId(), teacherId)) {
						throw ApiException.notFound();
					}
				});
		Stream.of(source, target)
				.map(place -> new Place(null, place.lessonId(), place.partId()))
				.distinct()
				.sorted(Comparator.comparing(Place::partId))
				.forEach(place -> {
					if (!items.lockPart(place.partId(), place.lessonId(), teacherId)) {
						throw ApiException.notFound();
					}
				});
	}

	@Transactional
	public void delete(UUID teacherId, UUID courseId, UUID lessonId, UUID partId, UUID itemId) {
		lockForWrite(teacherId, courseId, lessonId, partId);
		int old = items.deleteReturningPosition(itemId, partId, teacherId).orElseThrow(ApiException::notFound);
		items.closeGap(partId, teacherId, old);
		events.publishEvent(new LessonContentDeleted(lessonId));
	}

	/**
	 * The item lock blocks the FOR KEY SHARE of submit, vocabulary add and follow until the commit, so none of them
	 * acts on a flag that is about to change; the teacher lock keeps a homework from taking the item meanwhile.
	 */
	@Transactional
	public Item setTeacherOnly(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			UUID itemId,
			boolean teacherOnly) {
		lockForWrite(teacherId, courseId, lessonId, partId);
		items.lockItem(itemId, partId, teacherId).orElseThrow(ApiException::notFound);
		if (teacherOnly && homeworkUse.isInOpenHomework(itemId)) {
			throw ApiException.conflict("ITEM_IN_HOMEWORK");
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Item updated = items.setTeacherOnly(itemId, partId, teacherId, teacherOnly, now);
		if (teacherOnly) {
			liveFocus.clear(itemId);
			events.publishEvent(new LessonContentDeleted(lessonId));
		}
		else {
			events.publishEvent(new LessonContentChanged(lessonId));
		}
		log.info("Item teacher-only set: teacher={} item={} value={}", teacherId, itemId, teacherOnly);
		return updated;
	}

	/** A null hint clears it. */
	@Transactional
	public Item setHint(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			UUID itemId,
			String hint) {
		lockForWrite(teacherId, courseId, lessonId, partId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Item updated = items.setHint(itemId, partId, teacherId, hint, now).orElseThrow(ApiException::notFound);
		events.publishEvent(new LessonContentChanged(lessonId));
		log.info("Item hint {}: teacher={} item={}", hint == null ? "cleared" : "set", teacherId, itemId);
		return updated;
	}

	/** The teacher confirms the proposed answers. Nothing a student sees changes, so no live event is sent. */
	@Transactional
	public Item clearAnswersSuggested(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			UUID itemId) {
		lockForWrite(teacherId, courseId, lessonId, partId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Item updated = items.clearAnswersSuggested(itemId, partId, teacherId, now)
				.orElseThrow(ApiException::notFound);
		log.info("Item suggested answers confirmed: teacher={} item={}", teacherId, itemId);
		return updated;
	}

	/** A null limit clears it. An item that is not checked automatically has no limit to set or to clear. */
	@Transactional
	public Item setMaxAttempts(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			UUID itemId,
			Integer maxAttempts) {
		lockForWrite(teacherId, courseId, lessonId, partId);
		ItemRepository.Locked locked = items.lockItem(itemId, partId, teacherId).orElseThrow(ApiException::notFound);
		if (!autoChecked(registry.find(locked.type()).orElseThrow(), itemId, locked.payload())) {
			if (maxAttempts != null) {
				throw ApiException.fields(
						List.of(new FieldErrorDetail("maxAttempts", FieldErrorCodes.INVALID_FORMAT)));
			}
			return items.findInPart(itemId, partId, teacherId).orElseThrow(ApiException::notFound);
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Item updated = items.setMaxAttempts(itemId, partId, teacherId, maxAttempts, now);
		events.publishEvent(new LessonContentChanged(lessonId));
		log.info("Item attempt limit {}: teacher={} item={}", maxAttempts == null ? "cleared" : "set", teacherId,
				itemId);
		return updated;
	}

	private <P> boolean autoChecked(ItemType<P> type, UUID itemId, String payload) {
		try {
			return type.autoChecked(mapper.readValue(payload, type.payloadClass()));
		}
		catch (RuntimeException e) {
			// No cause: a conversion message can quote the stored text.
			throw new IllegalStateException("Corrupt payload of item " + itemId);
		}
	}

	private void lockForWrite(UUID teacherId, UUID courseId, UUID lessonId, UUID partId) {
		// The user row is locked first, as in CourseService.rename, to avoid a deadlock.
		// Then course, lesson and part, the same order as PartService extended by the part.
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!parts.lockCourse(courseId, teacherId)) {
			throw ApiException.notFound();
		}
		if (!parts.lockLesson(lessonId, courseId, teacherId)) {
			throw ApiException.notFound();
		}
		if (!items.lockPart(partId, lessonId, teacherId)) {
			throw ApiException.notFound();
		}
	}

	@Transactional(readOnly = true)
	public List<Item> list(UUID teacherId, UUID courseId, UUID lessonId, UUID partId) {
		return items.findByPart(partId, lessonId, courseId, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public Item edit(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			UUID itemId,
			long version,
			String title,
			Map<String, Object> payload) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!parts.lockCourse(courseId, teacherId)) {
			throw ApiException.notFound();
		}
		if (!parts.lockLesson(lessonId, courseId, teacherId)) {
			throw ApiException.notFound();
		}
		if (!items.lockPart(partId, lessonId, teacherId)) {
			throw ApiException.notFound();
		}
		ItemRepository.Locked locked = items.lockItem(itemId, partId, teacherId)
				.orElseThrow(ApiException::notFound);
		ItemType<?> type = registry.find(locked.type())
				.orElseThrow(() -> new IllegalStateException("Unknown item type: " + locked.type()));
		ItemPayloadValidator.Validated validated = validator.validated(type, payload,
				hasTargetLanguage(teacherId, courseId));
		if (locked.version() != version) {
			throw new ApiException(HttpStatus.CONFLICT, "VERSION_CONFLICT");
		}
		requireOwnMedia(teacherId, type.mediaKind(), validated.mediaRefs());
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Item updated = items.updatePayload(itemId, partId, teacherId, title, validated.json(),
				!validated.autoChecked(), now);
		items.replaceMedia(itemId, mediaIds(validated.mediaRefs()));
		events.publishEvent(new LessonContentChanged(lessonId));
		return updated;
	}

	/** Unknown, foreign and files of another kind give one response, so nothing leaks about other teachers' files. */
	private void requireOwnMedia(UUID teacherId, String kind, List<MediaRef> refs) {
		if (kind == null && !refs.isEmpty()) {
			throw new IllegalStateException("Item type has media but no media kind");
		}
		if (refs.isEmpty()) {
			return;
		}
		Set<UUID> own = media.findOwn(teacherId, mediaIds(refs), kind);
		List<FieldErrorDetail> errors = refs.stream()
				.filter(ref -> !own.contains(ref.id()))
				.map(ref -> new FieldErrorDetail("payload." + ref.path(), FieldErrorCodes.INVALID_FORMAT))
				.toList();
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
	}

	private static List<UUID> mediaIds(List<MediaRef> refs) {
		return refs.stream().map(MediaRef::id).distinct().toList();
	}
}
