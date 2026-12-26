package com.teachdash.vocabulary.support;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;

/** Base of the trainer tests: requests of the two practice endpoints and direct access to the learning states. */
public abstract class PracticeApiTest extends TeacherVocabularyApiTest {

	protected static final String BATCH_PATH = PATH + "/practice";

	protected static String practicePath(Object id) {
		return entryPath(id) + "/practice";
	}

	protected static Response answer(TestClient client, Object id, String mode, String answer) {
		return client.post(practicePath(id), fields("mode", mode, "answer", answer));
	}

	/** An answer with a {@code requestId} of any JSON type; a null one is sent as JSON null. */
	protected static Response answerKeyed(TestClient client, Object id, String mode, String answer, Object requestId) {
		return client.post(practicePath(id), fields("mode", mode, "answer", answer, "requestId", requestId));
	}

	/** Posts the text as it is; a null body sends none. */
	protected static Response answerRaw(TestClient client, Object id, String json) {
		return json == null
				? client.post(practicePath(id))
				: client.post(practicePath(id), json);
	}

	protected static Response batch(TestClient client, String... namesAndValues) {
		return client.getWithQuery(BATCH_PATH, namesAndValues);
	}

	/** 200 with no-store and exactly the properties of a result, with these values. */
	protected static void assertResult(
			Response response,
			boolean correct,
			String expected,
			int streak,
			boolean learned) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals(Set.of("correct", "expected", "streak", "learned"), response.jsonPath().getMap("$").keySet());
		assertEquals(Map.of("correct", correct, "expected", expected, "streak", streak, "learned", learned),
				response.jsonPath().getMap("$"));
	}

	/** An entry of the pair with no source, created at the given time. */
	protected UUID entry(
			UUID studentId,
			UUID teacherId,
			String text,
			String translation,
			String sourceLanguage,
			String translationLanguage,
			Instant createdAt) {
		return insertEntry(studentId, teacherId, null, null, null, text, translation, null, sourceLanguage,
				translationLanguage, createdAt);
	}

	protected UUID enRu(UUID studentId, UUID teacherId, String text, String translation) {
		return insertEntry(studentId, teacherId, text, translation, "en", "ru");
	}

	protected UUID ruEn(UUID studentId, UUID teacherId, String text, String translation) {
		return insertEntry(studentId, teacherId, text, translation, "ru", "en");
	}

	/** Gives a stored entry without a state the wanted id. */
	protected UUID withId(UUID entryId, String id) {
		UUID wanted = UUID.fromString(id.toLowerCase(Locale.ROOT));
		jdbc.sql("update vocabulary_entries set id = :wanted where id = :id")
				.param("wanted", wanted)
				.param("id", entryId)
				.update();
		return wanted;
	}

	protected void insertState(
			UUID entryId,
			int streak,
			boolean learned,
			boolean lastCorrect,
			Instant practisedAt) {
		jdbc.sql("""
				insert into vocabulary_practice (entry_id, streak, learned, last_answer_correct, last_practised_at)
				values (:id, :streak, :learned, :correct, :at)
				""")
				.param("id", entryId)
				.param("streak", streak)
				.param("learned", learned)
				.param("correct", lastCorrect)
				.param("at", Timestamp.from(practisedAt))
				.update();
	}

	/** A learned state: streak 3, last answer right, practised now. */
	protected void learned(UUID entryId) {
		insertState(entryId, 3, true, true, Instant.now(clock));
	}

	public record State(
			int streak,
			boolean learned,
			boolean lastAnswerCorrect,
			Instant lastPractisedAt) {
	}

	/** The request ids of the kept results of the entry. */
	protected Set<UUID> keptKeys(UUID entryId) {
		return jdbc.sql("select request_id from vocabulary_practice_results where entry_id = :id")
				.param("id", entryId)
				.query(UUID.class)
				.set();
	}

	/** The stored state of the entry as a list of none or one. */
	protected List<State> states(UUID entryId) {
		return jdbc.sql("""
				select streak, learned, last_answer_correct, last_practised_at
				from vocabulary_practice where entry_id = :id
				""")
				.param("id", entryId)
				.query((rs, i) -> new State(
						rs.getInt("streak"),
						rs.getBoolean("learned"),
						rs.getBoolean("last_answer_correct"),
						rs.getTimestamp("last_practised_at").toInstant()))
				.list();
	}
}
