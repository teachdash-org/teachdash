package com.teachdash.live.domain;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.live.persistence.LiveSessionRepository.SessionRow;

import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.ObjectMapper;

@Service
public class LiveDraftService {

	private static final String ANSWER = "answer";

	private final LiveDraftStore store;

	private final LiveDraftRateLimiter limiter;

	private final LiveSessionService sessions;

	private final LiveSessionRepository sessionRows;

	private final LiveSessionProperties properties;

	private final AnswerRepository answers;

	private final ItemTypeRegistry registry;

	private final LiveEventHub hub;

	private final ObjectMapper mapper;

	private final Clock clock;

	LiveDraftService(
			LiveDraftStore store,
			LiveDraftRateLimiter limiter,
			LiveSessionService sessions,
			LiveSessionRepository sessionRows,
			LiveSessionProperties properties,
			AnswerRepository answers,
			ItemTypeRegistry registry,
			LiveEventHub hub,
			ObjectMapper mapper,
			Clock clock) {
		this.store = store;
		this.limiter = limiter;
		this.sessions = sessions;
		this.sessionRows = sessionRows;
		this.properties = properties;
		this.answers = answers;
		this.registry = registry;
		this.hub = hub;
		this.mapper = mapper;
		this.clock = clock;
	}

	/** Keeps the draft of the student for the item; the size was checked by the caller, before anything else. */
	public void send(UUID studentId, String itemId, String body) {
		StudentLiveSessionResponse session = sessions.studentSession(studentId).orElseThrow(ApiException::notFound);
		UUID item = parse(itemId);
		String type = answers.findVisibleItemTypeUnlocked(session.lessonId(), item)
				.orElseThrow(ApiException::notFound);
		registry.find(type).filter(ItemType::answerable).orElseThrow(ApiException::notFound);
		limiter.count(studentId);
		String answer = answerText(body);
		LiveDraftStore.Put put = store.put(session.id(), studentId, item, answer, clock.instant());
		put.replacedItemId().ifPresent(replaced -> hub.draftDropped(session.id(), studentId, replaced));
		boolean sessionValid = stillValid(studentId, session);
		if (!sessionValid || answers.findVisibleItemTypeUnlocked(session.lessonId(), item).isEmpty()) {
			// The teacher knows of a draft held before this put; the hub's own drop, if it ran first, has told them. A
			// session that still runs but is no longer the student's means a removal, which only this drop can announce;
			// after an end or expiry nothing is said.
			if (store.drop(session.id(), studentId, item) && put.replacedHeldDraft()
					&& (sessionValid || running(session.id()))) {
				hub.draftDropped(session.id(), studentId, item);
			}
			throw ApiException.notFound();
		}
		if (put.announce()) {
			hub.draftChanged(session.id(), studentId, item);
		}
	}

	/** Whether the session of the check before the put is still the student's; the put must not outlive it. */
	private boolean stillValid(UUID studentId, StudentLiveSessionResponse session) {
		return sessions.studentSession(studentId).filter(current -> current.id().equals(session.id())).isPresent();
	}

	/** Whether the session is still there, not ended and not past the maximum duration. */
	private boolean running(UUID sessionId) {
		return sessionRows.findById(sessionId)
				.filter(session -> session.endedAt() == null
						&& session.startedAt().plus(properties.maxDuration()).isAfter(clock.instant()))
				.isPresent();
	}

	/** The drafts of a participant of the teacher's active session. */
	public List<LiveDraftResponse> read(UUID teacherId, String sessionId, String studentId) {
		if (studentId == null || studentId.isBlank()) {
			throw ApiException.required("studentId");
		}
		UUID id = parse(sessionId);
		Instant now = clock.instant();
		SessionRow session = sessionRows.findByIdAndTeacher(id, teacherId).orElseThrow(ApiException::notFound);
		if (session.endedAt() != null || !session.startedAt().plus(properties.maxDuration()).isAfter(now)) {
			throw ApiException.notFound();
		}
		UUID student = parse(studentId);
		if (!sessionRows.isParticipant(id, student)) {
			throw ApiException.notFound();
		}
		return store.list(id, student);
	}

	/** The exact text of the {@code answer} value of a JSON object, {@code null} when it is missing. */
	private String answerText(String body) {
		try (JsonParser parser = mapper.createParser(body)) {
			if (parser.nextToken() != JsonToken.START_OBJECT) {
				throw invalid();
			}
			String answer = "null";
			while (parser.nextToken() == JsonToken.PROPERTY_NAME) {
				boolean isAnswer = ANSWER.equals(parser.currentName());
				parser.nextToken();
				int start = (int) parser.currentTokenLocation().getCharOffset();
				parser.skipChildren();
				// A string is read lazily; the end of it is known only after its text is read.
				if (parser.currentToken() == JsonToken.VALUE_STRING) {
					parser.getString();
				}
				if (isAnswer) {
					answer = body.substring(start, (int) parser.currentLocation().getCharOffset());
				}
			}
			if (parser.nextToken() != null) {
				throw invalid();
			}
			return answer;
		}
		catch (JacksonException e) {
			throw invalid();
		}
	}

	private static ApiException invalid() {
		return ApiException.fields(List.of(new FieldErrorDetail(ANSWER, FieldErrorCodes.INVALID_FORMAT)));
	}

	private static UUID parse(String id) {
		try {
			return UUID.fromString(id);
		}
		catch (IllegalArgumentException e) {
			throw ApiException.notFound();
		}
	}
}
