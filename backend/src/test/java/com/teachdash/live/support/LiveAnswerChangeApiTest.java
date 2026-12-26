package com.teachdash.live.support;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import com.teachdash.live.support.SseStream.Comment;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;

import tools.jackson.databind.JsonNode;

/** Base of the tests of the events a deleted or changed answer sends (live-lesson R11 and R12). */
public abstract class LiveAnswerChangeApiTest extends LiveEventApiTest {

	private static final Set<String> SAVED_KEYS = Set.of("studentId", "itemId");

	private static final Set<String> UPDATED_KEYS = Set.of("itemId");

	protected static String studentItemPath(UUID course, UUID lesson, UUID item) {
		return "/api/student/courses/" + course + "/lessons/" + lesson + "/items/" + item + "/answer";
	}

	protected static String studentLessonPath(UUID course, UUID lesson) {
		return "/api/student/courses/" + course + "/lessons/" + lesson + "/answers";
	}

	protected static String teacherItemPath(UUID course, UUID student, UUID lesson, UUID item) {
		return "/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson + "/items/" + item
				+ "/answer";
	}

	protected static String teacherLessonPath(UUID course, UUID student, UUID lesson) {
		return "/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson + "/answers";
	}

	protected static String verdictPath(UUID course, UUID student, UUID lesson, UUID item) {
		return teacherItemPath(course, student, lesson, item) + "/verdict";
	}

	protected static String commentPath(UUID course, UUID student, UUID lesson, UUID item) {
		return teacherItemPath(course, student, lesson, item) + "/comment";
	}

	protected static String verdictBody(String result, Instant submittedAt) {
		return "{\"result\": \"" + result + "\", \"submittedAt\": \"" + submittedAt + "\"}";
	}

	protected static String commentBody(String text, Instant submittedAt) {
		return "{\"text\": \"" + text + "\", \"submittedAt\": \"" + submittedAt + "\"}";
	}

	/** Stores an answer of the student directly, with its course, type and snapshot taken from the item. */
	protected void storeAnswer(UUID student, UUID item, String result, String answerJson) {
		jdbc.sql("""
				insert into answers (student_id, item_id, course_id, item_type, result, answer, item_version,
				                     item_snapshot, submitted_at)
				select :student, i.id, l.course_id, i.type, :result, cast(:answer as jsonb), i.version,
				       jsonb_build_object('type', i.type, 'title', i.title, 'payload', i.payload), :now
				from items i
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where i.id = :item
				""")
				.param("student", student)
				.param("item", item)
				.param("result", result)
				.param("answer", answerJson)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	/** A free-text answer, which the system does not check. */
	protected void storeTextAnswer(UUID student, UUID item, String text) {
		storeAnswer(student, item, "unchecked", "\"" + text + "\"");
	}

	/** A gap-fill answer, which the system checks. */
	protected void storeGapAnswer(UUID student, UUID item) {
		storeAnswer(student, item, "correct", "[\"went\"]");
	}

	/** A homework on review that holds the item, whose answer of the student must exist, so the item is locked. */
	protected void lockByHomework(UUID teacher, UUID course, UUID student, UUID item) {
		UUID homework = UUID.randomUUID();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, 'on review', :now, :now)
				""")
				.param("id", homework)
				.param("teacher", teacher)
				.param("course", course)
				.param("student", student)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:h, :item, 1, 'todo')")
				.param("h", homework)
				.param("item", item)
				.update();
	}

	protected void storeVerdict(UUID student, UUID item, String result) {
		jdbc.sql(
				"update answers set result = :result, checked_at = :now where student_id = :student and item_id = :item")
				.param("result", result)
				.param("now", Timestamp.from(Instant.now(clock)))
				.param("student", student)
				.param("item", item)
				.update();
	}

	protected void storeComment(UUID student, UUID item, String text) {
		jdbc.sql("""
				update answers set comment_text = :text, commented_at = :now
				where student_id = :student and item_id = :item
				""")
				.param("text", text)
				.param("now", Timestamp.from(Instant.now(clock)))
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** The submittedAt of the stored answer, the value a teacher reads and sends back. */
	protected Instant submittedAtOf(UUID student, UUID item) {
		return jdbc.sql("select submitted_at from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(Timestamp.class)
				.single()
				.toInstant()
				.truncatedTo(ChronoUnit.MILLIS);
	}

	protected long countAnswers(UUID student, UUID item) {
		return jdbc.sql("select count(*) from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(Long.class)
				.single();
	}

	protected String commentOf(UUID student, UUID item) {
		return jdbc.sql("select comment_text from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(String.class)
				.optional()
				.orElse(null);
	}

	/** Every answer row as the database gives it, all columns. */
	protected List<String> wholeAnswerRows() {
		return jdbc.sql("select row_to_json(a)::text from answers a order by student_id, item_id")
				.query(String.class)
				.list();
	}

	protected static List<Event> eventsOf(List<Item> items) {
		return items.stream().filter(Event.class::isInstance).map(Event.class::cast).toList();
	}

	/** The answer-saved and answer-updated events among the items; the ended event of a session is not one of them. */
	protected static List<Event> answerEventsOf(List<Item> items) {
		return eventsOf(items).stream().filter(event -> event.name().startsWith("answer-")).toList();
	}

	/** The next events of the stream, as many as asked. */
	protected static List<Event> awaitEvents(SseStream stream, int count) {
		List<Event> events = new ArrayList<>();
		for (int i = 0; i < count; i++) {
			events.add(stream.awaitEvent());
		}
		return events;
	}

	protected static void assertSaved(Event event, UUID student, UUID item) {
		assertEquals("answer-saved", event.name());
		JsonNode data = event.json();
		assertEquals(SAVED_KEYS, keys(data));
		assertEquals(student.toString(), data.get("studentId").asString());
		assertEquals(item.toString(), data.get("itemId").asString());
	}

	protected static void assertUpdated(Event event, UUID item) {
		assertEquals("answer-updated", event.name());
		JsonNode data = event.json();
		assertEquals(UPDATED_KEYS, keys(data));
		assertEquals(item.toString(), data.get("itemId").asString());
	}

	/** The events are answer-saved for the student, one for each of the items and no more, in any order. */
	protected static void assertSavedSet(List<Event> events, UUID student, UUID... items) {
		Set<UUID> seen = new HashSet<>();
		for (Event event : events) {
			assertEquals("answer-saved", event.name());
			assertEquals(student.toString(), event.json().get("studentId").asString());
			seen.add(UUID.fromString(event.json().get("itemId").asString()));
		}
		assertEquals(items.length, events.size(), events.toString());
		assertEquals(Set.of(items), seen);
	}

	/** The events are answer-updated, one for each of the items and no more, in any order. */
	protected static void assertUpdatedSet(List<Event> events, UUID... items) {
		Set<UUID> seen = new HashSet<>();
		for (Event event : events) {
			UUID item = UUID.fromString(event.json().get("itemId").asString());
			assertUpdated(event, item);
			seen.add(item);
		}
		assertEquals(items.length, events.size(), events.toString());
		assertEquals(Set.of(items), seen);
	}

	/** No event follows for a few heartbeats. */
	protected void assertNoMoreEvents(SseStream stream) {
		List<Item> after = readQuiet(stream);
		assertTrue(eventsOf(after).isEmpty(), after.toString());
	}

	/** Nothing but keepalive comments arrive for a few heartbeats. */
	protected void assertOnlyKeepalives(SseStream stream) {
		List<Item> items = readQuiet(stream);
		assertTrue(eventsOf(items).isEmpty(), items.toString());
		assertTrue(items.stream().allMatch(Comment.class::isInstance), items.toString());
		assertFalse(items.isEmpty(), "keepalive comments came");
	}

	protected static String textOf(SseStream... streams) {
		StringBuilder text = new StringBuilder();
		for (SseStream stream : streams) {
			text.append(String.join("\n", stream.rawLines())).append('\n');
		}
		return text.toString();
	}
}
