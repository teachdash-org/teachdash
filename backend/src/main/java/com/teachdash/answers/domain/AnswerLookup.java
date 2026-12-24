package com.teachdash.answers.domain;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.format.ResolverStyle;
import java.time.temporal.ChronoField;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerVerdictRepository;
import com.teachdash.answers.persistence.AnswerVerdictRepository.LockedAnswer;
import com.teachdash.common.ApiException;
import com.teachdash.courses.persistence.CourseRepository;

import tools.jackson.databind.JsonNode;

/** The lookup and locks, and the body helpers, that the verdict and the comment of a teacher share. */
@Component
class AnswerLookup {

	// Seconds are required, the fraction has 0 to 9 digits, the offset is Z or +-HH:mm.
	private static final DateTimeFormatter SUBMITTED_AT_FORMAT = new DateTimeFormatterBuilder()
			.appendPattern("uuuu-MM-dd'T'HH:mm:ss")
			.optionalStart()
			.appendFraction(ChronoField.NANO_OF_SECOND, 1, 9, true)
			.optionalEnd()
			.appendOffset("+HH:MM", "Z")
			.toFormatter()
			.withResolverStyle(ResolverStyle.STRICT);

	/** The teacher's name and the answer as read under the locks. */
	record Found(
			String teacherName,
			LockedAnswer answer) {
	}

	private final UserRepository users;

	private final CourseRepository courses;

	private final AnswerRepository answers;

	private final AnswerVerdictRepository verdicts;

	AnswerLookup(
			UserRepository users,
			CourseRepository courses,
			AnswerRepository answers,
			AnswerVerdictRepository verdicts) {
		this.users = users;
		this.courses = courses;
		this.answers = answers;
		this.verdicts = verdicts;
	}

	/** Locks in the order of the submit and of the endings: teacher, course, assignment, then the answer row. */
	Found lockAndFind(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId, UUID itemId) {
		User teacher = users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!courses.lockCourse(courseId, teacherId) || !answers.lockAssignment(studentId, courseId)) {
			throw ApiException.notFound();
		}
		LockedAnswer answer = verdicts.lockAnswer(courseId, studentId, lessonId, itemId)
				.orElseThrow(ApiException::notFound);
		return new Found(teacher.getName(), answer);
	}

	/** Null when the body is not an object, or the property is missing or null. */
	static JsonNode property(JsonNode body, String name) {
		if (!body.isObject()) {
			return null;
		}
		JsonNode value = body.get(name);
		return value == null || value.isNull() ? null : value;
	}

	/** Null when the node is not a string in the strict form. */
	static Instant parseInstant(JsonNode node) {
		if (!node.isString()) {
			return null;
		}
		try {
			OffsetDateTime parsed = OffsetDateTime.parse(node.asString(), SUBMITTED_AT_FORMAT);
			if (parsed.getYear() < 1 || parsed.getYear() > 9999) {
				return null;
			}
			return parsed.toInstant().truncatedTo(ChronoUnit.MILLIS);
		}
		catch (DateTimeException e) {
			return null;
		}
	}
}
