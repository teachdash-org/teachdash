package com.teachdash.answers.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerVerdictRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.RequestBodyText;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.notifications.domain.NotificationPair;
import com.teachdash.notifications.domain.NotificationType;
import com.teachdash.notifications.domain.Notifications;

import tools.jackson.databind.JsonNode;

@Service
public class AnswerVerdictService {

	private static final Set<String> RESULTS = Set.of("correct", "wrong");

	private final AnswerLookup lookup;

	private final AnswerVerdictRepository verdicts;

	private final ItemTypeRegistry registry;

	private final AnswerService answerService;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	private final Notifications notifications;

	AnswerVerdictService(
			AnswerLookup lookup,
			AnswerVerdictRepository verdicts,
			ItemTypeRegistry registry,
			AnswerService answerService,
			Clock clock,
			ApplicationEventPublisher events,
			Notifications notifications) {
		this.lookup = lookup;
		this.verdicts = verdicts;
		this.registry = registry;
		this.answerService = answerService;
		this.clock = clock;
		this.events = events;
		this.notifications = notifications;
	}

	@Transactional
	public void set(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId, UUID itemId, RequestBodyText body) {
		AnswerLookup.Found found = lookup.lockAndFind(teacherId, courseId, studentId, lessonId, itemId);
		Input input = parseInput(body.text());
		refuseAutoChecked(found.answer().itemType());
		Instant now = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		if (!verdicts.setVerdict(studentId, itemId, input.result(), now, input.submittedAt())) {
			throw new ApiException(HttpStatus.CONFLICT, "ANSWER_CHANGED");
		}
		if (!input.result().equals(found.answer().result())) {
			notifications.add(studentId, NotificationType.ANSWER_CHECKED,
					Map.of("courseId", courseId, "lessonId", lessonId, "itemId", itemId,
							"teacherName", found.teacherName()),
					new NotificationPair(teacherId, studentId));
		}
		events.publishEvent(new AnswerUpdated(studentId, lessonId, itemId));
	}

	@Transactional
	public void clear(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId, UUID itemId) {
		AnswerLookup.Found found = lookup.lockAndFind(teacherId, courseId, studentId, lessonId, itemId);
		refuseAutoChecked(found.answer().itemType());
		verdicts.clearVerdict(studentId, itemId);
		events.publishEvent(new AnswerUpdated(studentId, lessonId, itemId));
	}

	private void refuseAutoChecked(String itemType) {
		ItemType<?> type = registry.find(itemType)
				.orElseThrow(() -> new IllegalStateException("Unknown item type in a stored answer"));
		if (type.autoChecked()) {
			throw new ApiException(HttpStatus.CONFLICT, "ANSWER_AUTO_CHECKED");
		}
	}

	private record Input(
			String result,
			Instant submittedAt) {
	}

	private Input parseInput(String body) {
		JsonNode node = answerService.parse(body);
		List<FieldErrorDetail> errors = new ArrayList<>();
		String result = null;
		JsonNode resultNode = AnswerLookup.property(node, "result");
		if (resultNode == null) {
			errors.add(new FieldErrorDetail("result", FieldErrorCodes.REQUIRED));
		}
		else if (resultNode.isString() && RESULTS.contains(resultNode.asString())) {
			result = resultNode.asString();
		}
		else {
			errors.add(new FieldErrorDetail("result", FieldErrorCodes.INVALID_FORMAT));
		}
		Instant submittedAt = null;
		JsonNode submittedAtNode = AnswerLookup.property(node, "submittedAt");
		if (submittedAtNode == null) {
			errors.add(new FieldErrorDetail("submittedAt", FieldErrorCodes.REQUIRED));
		}
		else {
			submittedAt = AnswerLookup.parseInstant(submittedAtNode);
			if (submittedAt == null) {
				errors.add(new FieldErrorDetail("submittedAt", FieldErrorCodes.INVALID_FORMAT));
			}
		}
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		return new Input(result, submittedAt);
	}
}
