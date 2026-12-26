package com.teachdash.answers.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
import com.teachdash.answers.persistence.AnswerRepository.CourseLanguages;
import com.teachdash.common.ApiException;
import com.teachdash.common.RequestBodyText;
import com.teachdash.homework.domain.HomeworkLockReader;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.items.domain.normalise.AnswerNormaliser;
import com.teachdash.items.domain.normalise.CourseNormalisation;
import com.teachdash.media.domain.AnswerMediaService;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Service
public class AnswerService {

	public record Submitted(
			UUID itemId,
			String result,
			Instant submittedAt) {
	}

	private final AnswerRepository answers;

	private final ItemTypeRegistry registry;

	private final ObjectMapper mapper;

	private final Clock clock;

	private final AnswerMediaService answerMedia;

	private final AnswerNormaliser normaliser;

	private final HomeworkLockReader locks;

	private final ApplicationEventPublisher events;

	AnswerService(
			AnswerRepository answers,
			ItemTypeRegistry registry,
			ObjectMapper mapper,
			Clock clock,
			AnswerMediaService answerMedia,
			AnswerNormaliser normaliser,
			HomeworkLockReader locks,
			ApplicationEventPublisher events) {
		this.answers = answers;
		this.registry = registry;
		this.mapper = mapper;
		this.clock = clock;
		this.answerMedia = answerMedia;
		this.normaliser = normaliser;
		this.locks = locks;
		this.events = events;
	}

	@Transactional
	public Submitted submit(UUID studentId, UUID courseId, UUID lessonId, UUID itemId, RequestBodyText body) {
		boolean linksFiles = answers.findItemTypeUnlocked(lessonId, itemId)
				.flatMap(registry::find)
				.filter(ItemType::linksFiles)
				.isPresent();
		// Before the assignment, for every type: a hide of the item's part waits, or is seen by the select below.
		if (linksFiles) {
			// In the order of the teacher paths and the cleanup: the teacher's row, then the student's.
			answerMedia.lockTeacherAndStudent(studentId);
		}
		else {
			answerMedia.lockTeacher(studentId);
		}
		// The endings delete the assignment first, then the access by cascade; take the rows in that order.
		if (!answers.lockAssignment(studentId, courseId)) {
			throw ApiException.notFound();
		}
		if (!answers.lockOpenLesson(studentId, courseId, lessonId)) {
			throw ApiException.notFound();
		}
		AnswerableItem item = answers.findVisibleItemInLesson(lessonId, itemId).orElseThrow(ApiException::notFound);
		ItemType<?> type = registry.find(item.type()).filter(ItemType::answerable).orElseThrow(ApiException::notFound);
		CourseNormalisation normalisation = null;
		if (type.comparesText()) {
			CourseLanguages languages = answers.findCourseLanguages(courseId);
			normalisation = normaliser.forLanguages(languages.instructionLanguage(), languages.targetLanguage());
		}
		return submit(studentId, courseId, lessonId, item, type, parse(body.text()), normalisation);
	}

	private <P> Submitted submit(UUID studentId, UUID courseId, UUID lessonId, AnswerableItem item, ItemType<P> type,
			JsonNode body, CourseNormalisation normalisation) {
		JsonNode storedPayload = mapper.readTree(item.payload());
		P payload = mapper.convertValue(storedPayload, type.payloadClass());
		AnswerContext context = new AnswerContext(studentId, courseId, item.id(), answerMedia, normalisation);
		AnswerValidation validation = type.validateAnswer(payload, body, context);
		if (!validation.errors().isEmpty()) {
			throw ApiException.fields(validation.errors());
		}
		if (locks.isLocked(studentId, item.id())) {
			throw ApiException.homeworkLocked();
		}
		AnswerResult result = type.check(payload, validation.value(), context);
		ObjectNode snapshot = mapper.createObjectNode();
		snapshot.put("type", item.type());
		snapshot.put("title", item.title());
		snapshot.set("payload", storedPayload);
		Instant submittedAt = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		boolean autoChecked = type.autoChecked(payload);
		boolean redo = autoChecked && locks.isRedo(studentId, item.id());
		String answer = validation.value().toString();
		int stored = answers.upsert(studentId, courseId, item, result.code(), answer, snapshot.toString(), submittedAt,
				autoChecked, redo);
		if (stored == 0) {
			// A repeat changes nothing, so it links no files and is not announced.
			return answers.findRepeated(studentId, item, result.code(), answer, autoChecked, redo)
					.map(repeated -> new Submitted(item.id(), repeated.result(), repeated.submittedAt()))
					.orElseThrow(() -> ApiException.conflict("NO_ATTEMPTS_LEFT"));
		}
		List<UUID> linked = type.answerMediaIds(validation.value());
		if (!linked.isEmpty()) {
			answerMedia.replaceLinks(studentId, item.id(), linked);
		}
		events.publishEvent(new AnswerSaved(studentId, lessonId, item.id()));
		return new Submitted(item.id(), result.code(), submittedAt);
	}

	JsonNode parse(String body) {
		if (body.isBlank()) {
			return mapper.nullNode();
		}
		try {
			return mapper.readerFor(JsonNode.class)
					.with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
					.readTree(body);
		}
		catch (JacksonException e) {
			throw ApiException.malformed();
		}
	}
}
