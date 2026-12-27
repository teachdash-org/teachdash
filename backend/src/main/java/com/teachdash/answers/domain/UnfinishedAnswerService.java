package com.teachdash.answers.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
import com.teachdash.answers.persistence.AnswerRepository.StoredRow;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.RequestBodyText;
import com.teachdash.homework.domain.HomeworkLockReader;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.media.domain.AnswerMediaService;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** What a student has typed and not submitted: stored as sent, never checked and never an answer. */
@Service
public class UnfinishedAnswerService {

	private record Lookup(
			AnswerableItem item,
			ItemType<?> type) {
	}

	private final UnfinishedAnswerRepository unfinished;

	private final AnswerRepository answers;

	private final AnswerService answerService;

	private final ItemTypeRegistry registry;

	private final ObjectMapper mapper;

	private final Clock clock;

	private final AnswerMediaService answerMedia;

	private final HomeworkLockReader locks;

	UnfinishedAnswerService(
			UnfinishedAnswerRepository unfinished,
			AnswerRepository answers,
			AnswerService answerService,
			ItemTypeRegistry registry,
			ObjectMapper mapper,
			Clock clock,
			AnswerMediaService answerMedia,
			HomeworkLockReader locks) {
		this.unfinished = unfinished;
		this.answers = answers;
		this.answerService = answerService;
		this.registry = registry;
		this.mapper = mapper;
		this.clock = clock;
		this.answerMedia = answerMedia;
		this.locks = locks;
	}

	/** True when a row was stored or removed. */
	@Transactional
	public boolean save(UUID studentId, UUID courseId, UUID lessonId, UUID itemId, RequestBodyText body) {
		Lookup found = lookUp(studentId, courseId, lessonId, itemId);
		JsonNode value = value(body);
		requireUnlocked(studentId, itemId);
		return store(studentId, courseId, found.item(), found.type(), value);
	}

	/** True when a row was removed. */
	@Transactional
	public boolean delete(UUID studentId, UUID courseId, UUID lessonId, UUID itemId) {
		lookUp(studentId, courseId, lessonId, itemId);
		requireUnlocked(studentId, itemId);
		return unfinished.delete(studentId, itemId);
	}

	/** The locks and the lookup of a submit; a type whose answer links files has no unfinished answer. */
	private Lookup lookUp(UUID studentId, UUID courseId, UUID lessonId, UUID itemId) {
		answerMedia.lockTeacherAndStudent(studentId);
		if (!answers.lockAssignment(studentId, courseId) || !answers.lockOpenLesson(studentId, courseId, lessonId)) {
			throw ApiException.notFound();
		}
		AnswerableItem item = answers.findVisibleItemInLesson(lessonId, itemId).orElseThrow(ApiException::notFound);
		ItemType<?> type = registry.find(item.type())
				.filter(found -> found.answerable() && !found.linksFiles())
				.orElseThrow(ApiException::notFound);
		return new Lookup(item, type);
	}

	private JsonNode value(RequestBodyText body) {
		JsonNode value = AnswerLookup.property(parsed(body.text()), "answer");
		if (value == null) {
			throw ApiException.required("answer");
		}
		if (!UnfinishedValue.storable(value)) {
			throw unstorable();
		}
		return value;
	}

	private JsonNode parsed(String body) {
		try {
			return answerService.parse(body);
		}
		// An exponent that no decimal holds. The message has the number in it, so it goes no further.
		catch (NumberFormatException e) {
			throw unstorable();
		}
	}

	private static ApiException unstorable() {
		return ApiException.fields(List.of(new FieldErrorDetail("answer", FieldErrorCodes.INVALID_FORMAT)));
	}

	private void requireUnlocked(UUID studentId, UUID itemId) {
		if (locks.isLocked(studentId, itemId)) {
			throw ApiException.homeworkLocked();
		}
	}

	private <P> boolean store(UUID studentId, UUID courseId, AnswerableItem item, ItemType<P> type, JsonNode value) {
		JsonNode storedPayload = mapper.readTree(item.payload());
		P payload = mapper.convertValue(storedPayload, type.payloadClass());
		boolean autoChecked = type.autoChecked(payload);
		StoredRow answer = answers.lockRow(studentId, item.id()).orElse(null);
		// The units and counts of the stored answer belong to this payload only while the content is the same.
		boolean sameContent = answer != null
				&& AnswerContent.same(storedPayload, mapper.readTree(answer.snapshot()).path("payload"));
		if (nothingToKeep(item.type(), value, autoChecked, answer, sameContent)) {
			return unfinished.delete(studentId, item.id());
		}
		if (autoChecked && sameContent) {
			AnswerContext context = answerService.context(studentId, courseId, item.id(), type);
			StoredUnits stored = StoredUnits.of(mapper, type, payload, context, answer);
			boolean finished = AnswerUnit.of(stored.units(), stored.state(),
					AnswerResult.CORRECT.code().equals(answer.result()), item.maxAttempts(),
					locks.isRedo(studentId, item.id()), false)
					.stream()
					.allMatch(AnswerUnit::finished);
			if (finished) {
				throw ApiException.conflict("NO_ATTEMPTS_LEFT");
			}
		}
		Instant savedAt = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		unfinished.upsert(studentId, courseId, item, value.toString(), savedAt);
		return true;
	}

	/** Nothing is filled, or the value says nothing that the stored answer does not. */
	private boolean nothingToKeep(String type, JsonNode value, boolean autoChecked, StoredRow answer,
			boolean sameContent) {
		if (UnfinishedValue.nothingFilled(type, value)) {
			return true;
		}
		// A value retyped after the answer key was corrected is not checked against it yet.
		if (answer == null || autoChecked && !sameContent) {
			return false;
		}
		JsonNode stored = mapper.readTree(answer.answer());
		if (value.equals(stored)) {
			return true;
		}
		return autoChecked && UnfinishedValue.hasShape(type, value, stored.size())
				&& UnfinishedValue.parts(type, value, stored).stream()
						.allMatch(part -> part.empty() || part.equalsStored());
	}
}
