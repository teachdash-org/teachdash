package com.teachdash.answers.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerCommentRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.RequestBodyText;
import com.teachdash.items.domain.CommentText;
import com.teachdash.notifications.domain.NotificationPair;
import com.teachdash.notifications.domain.NotificationType;
import com.teachdash.notifications.domain.Notifications;

import tools.jackson.databind.JsonNode;

@Service
public class AnswerCommentService {

	private final AnswerLookup lookup;

	private final AnswerCommentRepository comments;

	private final AnswerService answerService;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	private final Notifications notifications;

	AnswerCommentService(
			AnswerLookup lookup,
			AnswerCommentRepository comments,
			AnswerService answerService,
			Clock clock,
			ApplicationEventPublisher events,
			Notifications notifications) {
		this.lookup = lookup;
		this.comments = comments;
		this.answerService = answerService;
		this.clock = clock;
		this.events = events;
		this.notifications = notifications;
	}

	@Transactional
	public void set(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId, UUID itemId, RequestBodyText body) {
		AnswerLookup.Found found = lookup.lockAndFind(teacherId, courseId, studentId, lessonId, itemId);
		Input input = parseInput(body.text());
		Instant now = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		if (!comments.setComment(studentId, itemId, input.text(), now, input.submittedAt())) {
			throw new ApiException(HttpStatus.CONFLICT, "ANSWER_CHANGED");
		}
		if (!input.text().equals(found.answer().commentText())) {
			notifications.add(studentId, NotificationType.ANSWER_COMMENTED,
					Map.of("courseId", courseId, "lessonId", lessonId, "itemId", itemId,
							"teacherName", found.teacherName()),
					new NotificationPair(teacherId, studentId));
		}
		events.publishEvent(new AnswerUpdated(studentId, lessonId, itemId));
	}

	@Transactional
	public void clear(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId, UUID itemId) {
		lookup.lockAndFind(teacherId, courseId, studentId, lessonId, itemId);
		comments.clearComment(studentId, itemId);
		events.publishEvent(new AnswerUpdated(studentId, lessonId, itemId));
	}

	private record Input(
			String text,
			Instant submittedAt) {
	}

	private Input parseInput(String body) {
		JsonNode node = answerService.parse(body);
		List<FieldErrorDetail> errors = new ArrayList<>();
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
		String text = null;
		JsonNode textNode = AnswerLookup.property(node, "text");
		if (textNode == null) {
			errors.add(new FieldErrorDetail("text", FieldErrorCodes.REQUIRED));
		}
		else if (!textNode.isString()) {
			errors.add(new FieldErrorDetail("text", FieldErrorCodes.INVALID_TYPE));
		}
		else {
			text = textNode.asString();
			String code = CommentText.errorCode(text);
			if (code != null) {
				errors.add(new FieldErrorDetail("text", code));
			}
		}
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		return new Input(text, submittedAt);
	}
}
