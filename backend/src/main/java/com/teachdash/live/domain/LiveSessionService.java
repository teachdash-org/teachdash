package com.teachdash.live.domain;

import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.live.persistence.LiveSessionRepository.ItemPart;
import com.teachdash.live.persistence.LiveSessionRepository.SessionRow;
import com.teachdash.live.persistence.LiveSessionRepository.StateRow;

import tools.jackson.databind.JsonNode;

@Service
public class LiveSessionService {

	private static final Logger log = LoggerFactory.getLogger(LiveSessionService.class);

	private final UserRepository users;

	private final LiveSessionRepository sessions;

	private final LiveSessionProperties properties;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	LiveSessionService(
			UserRepository users,
			LiveSessionRepository sessions,
			LiveSessionProperties properties,
			Clock clock,
			ApplicationEventPublisher events) {
		this.users = users;
		this.sessions = sessions;
		this.properties = properties;
		this.clock = clock;
		this.events = events;
	}

	@Transactional
	public LiveSessionResponse start(UUID teacherId, StartLiveSessionRequest request) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		validate(request);
		UUID courseId = parse(request.courseId());
		UUID lessonId = parse(request.lessonId());
		List<UUID> studentIds = parseAll(request.studentIds());
		if (!sessions.ownsCourseLessonAndStudents(teacherId, courseId, lessonId, studentIds)) {
			throw ApiException.notFound();
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		sessions.endExpired(teacherId, now, properties.maxDuration());
		if (sessions.hasActive(teacherId)) {
			throw ApiException.conflict("LIVE_SESSION_ACTIVE");
		}
		if (sessions.lockOpenAccess(courseId, lessonId, studentIds) != studentIds.size()) {
			throw ApiException.conflict("LESSON_NOT_OPEN");
		}
		UUID sessionId = UUID.randomUUID();
		try {
			sessions.insertSession(sessionId, teacherId, courseId, lessonId, now);
		}
		catch (DuplicateKeyException e) {
			throw ApiException.conflict("LIVE_SESSION_ACTIVE");
		}
		sessions.insertParticipants(sessionId, courseId, lessonId, studentIds);
		log.info("Live session {} started with {} participants", sessionId, studentIds.size());
		return sessions.findByIdAndTeacher(sessionId, teacherId)
				.map(row -> toResponse(row, now))
				.orElseThrow();
	}

	/**
	 * Adds students to the running session; the checks run in the order of the spec. Lock order: the teacher row, then
	 * the session row, then the access rows FOR SHARE. Every removal of a participant takes the teacher row first.
	 * {@code convert} turns the body object into the request, at the point where the body is checked.
	 */
	@Transactional
	public LiveSessionResponse addParticipants(
			UUID teacherId,
			String id,
			JsonNode body,
			Function<JsonNode, AddParticipantsRequest> convert) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		UUID sessionId = parse(id);
		SessionRow session = sessions.lockByIdAndTeacher(sessionId, teacherId).orElseThrow(ApiException::notFound);
		Instant now = clock.instant();
		requireRunning(session, now);
		List<UUID> studentIds = parseAll(requestedIds(body, convert));
		if (!sessions.ownsCourseLessonAndStudents(teacherId, session.courseId(), session.lessonId(), studentIds)) {
			throw ApiException.notFound();
		}
		if (sessions.lockOpenAccess(session.courseId(), session.lessonId(), studentIds) != studentIds.size()) {
			throw ApiException.conflict("LESSON_NOT_OPEN");
		}
		Set<UUID> current = sessions.findParticipantIds(sessionId);
		List<UUID> added = studentIds.stream().filter(studentId -> !current.contains(studentId)).toList();
		if (current.size() + added.size() > properties.maxParticipants()) {
			throw ApiException.fields(List.of(new FieldErrorDetail("studentIds", FieldErrorCodes.TOO_LONG)));
		}
		sessions.insertParticipants(sessionId, session.courseId(), session.lessonId(), added);
		if (!added.isEmpty()) {
			log.info("Live session {} got {} more participants", sessionId, added.size());
			events.publishEvent(new LiveParticipantsAdded(sessionId, added));
		}
		return toResponse(session, now);
	}

	/** The checked {@code studentIds} of the add body; a missing body or {@code null} lacks them. */
	private List<String> requestedIds(JsonNode body, Function<JsonNode, AddParticipantsRequest> convert) {
		if (body == null || body.isNull()) {
			throw ApiException.required("studentIds");
		}
		if (!body.isObject()) {
			throw ApiException.malformed();
		}
		AddParticipantsRequest request = convert.apply(body);
		List<FieldErrorDetail> errors = new ArrayList<>();
		checkStudentIds(request.studentIds(), errors);
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		return request.studentIds();
	}

	public Optional<LiveSessionResponse> current(UUID teacherId) {
		Instant now = clock.instant();
		Instant cutoff = now.minus(properties.maxDuration());
		return sessions.findActiveByTeacher(teacherId, cutoff).map(row -> toResponse(row, now));
	}

	public LiveSessionResponse read(UUID teacherId, String id) {
		Instant now = clock.instant();
		return sessions.findByIdAndTeacher(parse(id), teacherId)
				.map(row -> toResponse(row, now))
				.orElseThrow(ApiException::notFound);
	}

	@Transactional
	public void end(UUID teacherId, String id) {
		UUID sessionId = parse(id);
		Optional<Instant> endedAt = sessions.endIfRunning(sessionId, teacherId,
				clock.instant().truncatedTo(ChronoUnit.MILLIS), properties.maxDuration());
		if (endedAt.isEmpty()) {
			sessions.findByIdAndTeacher(sessionId, teacherId).orElseThrow(ApiException::notFound);
			return;
		}
		log.info("Live session {} ended", sessionId);
		events.publishEvent(new LiveSessionEnded(sessionId, endedAt.get()));
	}

	/**
	 * Sets the shared follow state; the checks run in the order of the spec. Lock order (D24, D26): the lesson row
	 * FOR KEY SHARE, then the named part and item rows, then the session row. A part or item delete or a part hide locks the
	 * lesson FOR UPDATE first, so it runs before or after this call, never between its locks.
	 */
	@Transactional
	public void setState(UUID teacherId, String id, JsonNode body) {
		UUID sessionId = parse(id);
		SessionRow session = sessions.findByIdAndTeacher(sessionId, teacherId).orElseThrow(ApiException::notFound);
		requireRunning(session, clock.instant());
		List<FieldErrorDetail> errors = new ArrayList<>();
		checkKey(body, "partId", errors);
		checkKey(body, "itemId", errors);
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		String partText = body.get("partId").isNull() ? null : body.get("partId").asString();
		String itemText = body.get("itemId").isNull() ? null : body.get("itemId").asString();
		if (partText == null && itemText != null) {
			throw ApiException.fields(List.of(new FieldErrorDetail("itemId", FieldErrorCodes.INVALID_FORMAT)));
		}
		UUID partId = null;
		UUID itemId = null;
		if (partText != null) {
			if (!sessions.lockLesson(session.lessonId(), teacherId)) {
				throw ApiException.notFound();
			}
			partId = parse(partText);
			if (!sessions.lockPartInLesson(partId, session.lessonId(), teacherId)) {
				throw ApiException.notFound();
			}
		}
		if (itemText != null) {
			itemId = parse(itemText);
			ItemPart item = sessions.lockItemPartInLesson(itemId, session.lessonId(), teacherId)
					.orElseThrow(ApiException::notFound);
			if (!item.partId().equals(partId)) {
				throw ApiException.fields(List.of(new FieldErrorDetail("itemId", FieldErrorCodes.INVALID_FORMAT)));
			}
			if (item.teacherOnly()) {
				throw ApiException.conflict("ITEM_TEACHER_ONLY");
			}
		}
		else if (partId != null && sessions.isPartHidden(partId)) {
			throw ApiException.conflict("PART_HIDDEN");
		}
		Instant now = clock.instant();
		SessionRow locked = sessions.lockByIdAndTeacher(sessionId, teacherId).orElseThrow(ApiException::notFound);
		requireRunning(locked, now);
		StateRow stored = sessions.findState(sessionId).orElseThrow(ApiException::notFound);
		if (Objects.equals(stored.partId(), partId) && Objects.equals(stored.itemId(), itemId)) {
			return;
		}
		try {
			sessions.updateState(sessionId, partId, itemId, now.truncatedTo(ChronoUnit.MILLIS));
		}
		catch (DataIntegrityViolationException e) {
			if (!isForeignKeyViolation(e)) {
				throw e;
			}
			throw ApiException.notFound();
		}
		log.info("Live session {} state changed", sessionId);
		events.publishEvent(new LiveStateChanged(sessionId));
	}

	private void requireRunning(SessionRow session, Instant now) {
		if (session.endedAt() != null || !session.startedAt().plus(properties.maxDuration()).isAfter(now)) {
			throw ApiException.conflict("LIVE_SESSION_ENDED");
		}
	}

	private static boolean isForeignKeyViolation(Throwable error) {
		for (Throwable cause = error; cause != null; cause = cause.getCause()) {
			if (cause instanceof SQLException sql && "23503".equals(sql.getSQLState())) {
				return true;
			}
		}
		return false;
	}

	/** A key must be present and be a string or null. */
	private static void checkKey(JsonNode body, String key, List<FieldErrorDetail> errors) {
		JsonNode value = body == null || !body.isObject() ? null : body.get(key);
		if (value == null) {
			errors.add(new FieldErrorDetail(key, FieldErrorCodes.REQUIRED));
		}
		else if (!value.isNull() && !value.isString()) {
			errors.add(new FieldErrorDetail(key, FieldErrorCodes.INVALID_TYPE));
		}
	}

	/** The state of the teacher's own session that is neither ended nor expired. */
	public LiveStateResponse readState(UUID teacherId, String id) {
		UUID sessionId = parse(id);
		Instant now = clock.instant();
		SessionRow session = sessions.findByIdAndTeacher(sessionId, teacherId).orElseThrow(ApiException::notFound);
		if (session.endedAt() != null || !session.startedAt().plus(properties.maxDuration()).isAfter(now)) {
			throw ApiException.notFound();
		}
		return stateOf(sessionId);
	}

	/** The state of the active session the student takes part in. */
	public LiveStateResponse readStudentState(UUID studentId) {
		StudentLiveSessionResponse session = studentSession(studentId).orElseThrow(ApiException::notFound);
		return stateOf(session.id());
	}

	private LiveStateResponse stateOf(UUID sessionId) {
		StateRow row = sessions.findState(sessionId).orElseThrow(ApiException::notFound);
		return new LiveStateResponse(row.partId(), row.itemId(), row.updatedAt());
	}

	public Optional<StudentLiveSessionResponse> studentSession(UUID studentId) {
		Instant cutoff = clock.instant().minus(properties.maxDuration());
		return sessions.findActiveForStudent(studentId, cutoff);
	}

	private void validate(StartLiveSessionRequest request) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		if (request.courseId() == null) {
			errors.add(new FieldErrorDetail("courseId", FieldErrorCodes.REQUIRED));
		}
		if (request.lessonId() == null) {
			errors.add(new FieldErrorDetail("lessonId", FieldErrorCodes.REQUIRED));
		}
		checkStudentIds(request.studentIds(), errors);
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
	}

	private void checkStudentIds(List<String> ids, List<FieldErrorDetail> errors) {
		if (ids == null || ids.isEmpty()) {
			errors.add(new FieldErrorDetail("studentIds", FieldErrorCodes.REQUIRED));
		}
		else if (ids.contains(null) || hasDuplicates(ids)) {
			errors.add(new FieldErrorDetail("studentIds", FieldErrorCodes.INVALID_FORMAT));
		}
		else if (ids.size() > properties.maxParticipants()) {
			errors.add(new FieldErrorDetail("studentIds", FieldErrorCodes.TOO_LONG));
		}
	}

	/** Compares parsed ids, so one student in two spellings is a duplicate; a malformed id is left to the 404. */
	private static boolean hasDuplicates(List<String> ids) {
		Set<UUID> seen = new HashSet<>();
		for (String id : ids) {
			try {
				if (!seen.add(UUID.fromString(id))) {
					return true;
				}
			}
			catch (IllegalArgumentException e) {
				// reported as 404 when the ids are parsed
			}
		}
		return false;
	}

	private static List<UUID> parseAll(List<String> ids) {
		return ids.stream().map(LiveSessionService::parse).toList();
	}

	/** A malformed id names nothing the caller owns, so it is a 404 like an unknown one. */
	private static UUID parse(String id) {
		try {
			return UUID.fromString(id);
		}
		catch (IllegalArgumentException e) {
			throw ApiException.notFound();
		}
	}

	private LiveSessionResponse toResponse(SessionRow row, Instant now) {
		Instant endedAt = row.endedAt();
		Instant expiresAt = row.startedAt().plus(properties.maxDuration());
		if (endedAt == null && !expiresAt.isAfter(now)) {
			endedAt = expiresAt;
		}
		return new LiveSessionResponse(
				row.id(),
				row.courseId(),
				row.lessonId(),
				row.startedAt(),
				endedAt,
				sessions.findParticipants(row.id()));
	}
}
