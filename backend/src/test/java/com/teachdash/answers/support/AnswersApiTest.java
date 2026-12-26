package com.teachdash.answers.support;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.HashSet;
import java.util.stream.IntStream;
import java.util.stream.Collectors;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.studentcontent.support.StudentContentApiTest;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

/**
 * Base of the answers tests. Courses, lessons, items, assignments, access rows and answers are created
 * directly, so setup never depends on the endpoint under test.
 */
public abstract class AnswersApiTest extends StudentContentApiTest {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	/** An answer row as stored, read by direct SQL; answer, snapshot are the jsonb text. */
	public record AnswerRow(
			UUID studentId,
			UUID itemId,
			UUID courseId,
			String itemType,
			String result,
			String answer,
			long itemVersion,
			String snapshot,
			Instant submittedAt) {
	}

	/** The columns of per-unit checking; unitAttempts is null on a row without unit state. */
	public record UnitState(
			JsonNode unitAttempts,
			boolean complete) {
	}

	/** Teacher A with a course, a lesson, a part, a gap-fill item and a student with the lesson open. */
	public record Open(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part,
			UUID item,
			UUID student) {
	}

	protected static String answerPath(Object courseId, Object lessonId, Object itemId) {
		return "/api/student/courses/" + courseId + "/lessons/" + lessonId + "/items/" + itemId + "/answer";
	}

	/** The answers of the gap in order, as the answers builder takes them. */
	protected static String[] gap(String... accepted) {
		return accepted;
	}

	/** The JSON body {"answer": [...]} with the given strings. */
	protected static String answerBody(String... answers) {
		return MAPPER.writeValueAsString(Map.of("answer", List.of(answers)));
	}

	/** Submits the strings as the answer. */
	protected static Response submit(TestClient client, Object courseId, Object lessonId, Object itemId,
			String... answers) {
		return submitRaw(client, courseId, lessonId, itemId, answerBody(answers));
	}

	/** Submits the body text as is, with the content type application/json. */
	protected static Response submitRaw(TestClient client, Object courseId, Object lessonId, Object itemId,
			String body) {
		return client.put(answerPath(courseId, lessonId, itemId), body);
	}

	protected static Response submitRaw(
			TestClient client,
			Object courseId,
			Object lessonId,
			Object itemId,
			String contentType,
			String body) {
		return client.put(answerPath(courseId, lessonId, itemId), contentType, body);
	}

	/** Submits the strings as a first answer: the stored answer of the fixture's student is removed before. */
	protected Response submitFirstAnswer(TestClient student, Open open, String... answers) {
		removeAnswer(open.student(), open.item());
		return submit(student, open.course(), open.lesson(), open.item(), answers);
	}

	/** A 200 for a submit that had nothing to store and no stored answer to show (answers R32). */
	public static void assertNothingStored(Response response) {
		response.then().statusCode(200)
				.body("$", hasKey("result"))
				.body("result", nullValue())
				.body("$", hasKey("submittedAt"))
				.body("submittedAt", nullValue())
				.body("$", hasKey("units"))
				.body("units", nullValue())
				.body("complete", equalTo(false));
	}

	protected static Instant timeOf(Response response) {
		return OffsetDateTime.parse(response.jsonPath().getString("submittedAt")).toInstant();
	}

	/** The exact properties of a submit response. */
	protected static final Set<String> SUBMIT_PROPERTIES = Set.of("itemId", "result", "submittedAt", "complete",
			"units");

	private static final Set<String> UNIT_PROPERTIES = Set.of("key", "mark", "attempts", "attemptsMax", "finished",
			"acceptedAnswers");

	/** What a submit response or an answer entry says of its units; null keys: not checked automatically. */
	protected record Completion(
			boolean complete,
			List<String> unitKeys) {
	}

	protected static final Completion NOT_CHECKED = new Completion(true, null);

	/** Complete, with the units "0" to count - 1. */
	protected static Completion completeUnits(int count) {
		return new Completion(true, indexKeys(count));
	}

	/** Not complete, with the units "0" to count - 1. */
	protected static Completion partialUnits(int count) {
		return new Completion(false, indexKeys(count));
	}

	protected static Completion completeUnits(List<String> keys) {
		return new Completion(true, keys);
	}

	protected static Completion partialUnits(List<String> keys) {
		return new Completion(false, keys);
	}

	private static List<String> indexKeys(int count) {
		return IntStream.range(0, count).mapToObj(Integer::toString).toList();
	}

	/** complete and units of a submit response or an answer entry: the keys in order, six properties a unit. */
	protected static void assertCompleteAndUnits(JsonNode responseOrEntry, Completion expected) {
		JsonNode units = responseOrEntry.get("units");
		assertEquals(json(Boolean.toString(expected.complete())), responseOrEntry.get("complete"),
				"complete of " + responseOrEntry);
		if (expected.unitKeys() == null) {
			assertEquals(json("null"), units, "units of " + responseOrEntry);
			return;
		}
		assertTrue(units != null && units.isArray(), "units of " + responseOrEntry);
		List<String> keys = new ArrayList<>();
		for (JsonNode unit : units) {
			assertEquals(UNIT_PROPERTIES, new HashSet<>(unit.propertyNames()), "unit of " + responseOrEntry);
			keys.add(unit.path("key").asString(null));
		}
		assertEquals(expected.unitKeys(), keys, "unit keys of " + responseOrEntry);
	}

	/** The body text without the named properties of the units, the only place that may hold an accepted text. */
	protected static String bodyOutsideUnits(Response response, String... unitProperties) {
		JsonNode body = tree(response);
		JsonNode units = body.get("units");
		if (units != null) {
			units.forEach(unit -> {
				for (String property : unitProperties) {
					((ObjectNode) unit).remove(property);
				}
			});
		}
		return body.toString();
	}

	/** A 404 NOT_FOUND with no errors property. */
	protected static void assertNotFoundResponse(Response response) {
		response.then().statusCode(404)
				.body("code", equalTo("NOT_FOUND"))
				.body("$", not(hasKey("errors")));
	}

	/** A 400 VALIDATION_FAILED with exactly the given errors, in order, and no echo of the given values. */
	protected static void assertErrors(Response response, List<Map<String, String>> expected, String... absent) {
		response.then().statusCode(400)
				.body("code", equalTo("VALIDATION_FAILED"))
				.body("errors", equalTo(expected));
		EchoCheck.assertNoEcho(response, absent);
	}

	protected static Map<String, String> error(String field, String code) {
		return Map.of("field", field, "code", code);
	}

	/** The body without the instance property, which is the request path. */
	protected static JsonNode bodyOf(Response response) {
		ObjectNode node = (ObjectNode) tree(response);
		node.remove("instance");
		return node;
	}

	protected static JsonNode json(String text) {
		return MAPPER.readTree(text);
	}

	/** The payload of a gap-fill item: one text, then each gap followed by a text. */
	protected static Map<String, Object> gapFillPayload(String[]... gaps) {
		List<Object> segments = new ArrayList<>();
		segments.add(GapFillPayloads.text("Fill: "));
		for (int i = 0; i < gaps.length; i++) {
			segments.add(GapFillPayloads.gap(gaps[i]));
			segments.add(GapFillPayloads.text(" /" + (i + 1) + "/ "));
		}
		return GapFillPayloads.payload(segments);
	}

	/** Inserts a gap-fill item with the given title and version directly. */
	protected UUID createGapFillItem(UUID teacher, UUID part, String title, int position, long version,
			String[]... gaps) {
		return createItem(teacher, part, "gap-fill", title, GapFillPayloads.json(gapFillPayload(gaps)), position,
				version);
	}

	/** Teacher A (a@example.com), the course "English B1" (en, en), the lesson "Greetings" with the item "Cats". */
	protected Open openGapFill(String studentName, String studentEmail, String[]... gaps) {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		return openGapFillFor(teacher, "English B1", "en", "en", studentName, studentEmail, "Cats", gaps);
	}

	/** A course of the teacher with a lesson open for a new student of the teacher, holding one gap-fill item. */
	protected Open openGapFillFor(
			UUID teacher,
			String courseTitle,
			String instruction,
			String target,
			String studentName,
			String studentEmail,
			String itemTitle,
			String[]... gaps) {
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createGapFillItem(teacher, part, itemTitle, 1, 1, gaps);
		UUID student = assignedStudent(teacher, course, studentName, studentEmail);
		createAccess(course, student, lesson);
		return new Open(teacher, course, lesson, part, item, student);
	}

	/** A second student of the teacher with the lesson of the fixture open. */
	protected UUID anotherOpenStudent(Open open, String name, String email) {
		UUID student = assignedStudent(open.teacher(), open.course(), name, email);
		createAccess(open.course(), student, open.lesson());
		return student;
	}

	/** The teacher's edit endpoint: replaces the payload of the item, which has the given version. */
	protected static Response editGapFill(
			TestClient teacher,
			Open open,
			long version,
			String[]... gaps) {
		return teacher.patch(
				"/api/teacher/courses/" + open.course() + "/lessons/" + open.lesson() + "/parts/" + open.part()
						+ "/items/" + open.item(),
				Map.of("version", version, "payload", gapFillPayload(gaps)));
	}

	protected static String itemUrl(UUID course, UUID lesson, UUID part, UUID item) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items/" + item;
	}

	/** Stores the five previous_* columns of an answer directly. */
	protected void storePrevious(
			UUID student,
			UUID item,
			String result,
			Instant checkedAt,
			String comment,
			Instant commentedAt,
			Instant submittedAt) {
		jdbc.sql("""
				update answers
				set previous_result = :result, previous_checked_at = :checkedAt, previous_comment = :comment,
				    previous_commented_at = :commentedAt, previous_submitted_at = :submittedAt
				where student_id = :student and item_id = :item
				""")
				.param("result", result)
				.param("checkedAt", checkedAt == null ? null : Timestamp.from(checkedAt))
				.param("comment", comment)
				.param("commentedAt", commentedAt == null ? null : Timestamp.from(commentedAt))
				.param("submittedAt", submittedAt == null ? null : Timestamp.from(submittedAt))
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** Stores an answer directly for an item, with its course, type, version, title and payload as now stored. */
	protected void createAnswer(UUID student, UUID item, String result, String answerJson) {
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

	protected List<AnswerRow> readAnswers() {
		return jdbc.sql("""
				select student_id, item_id, course_id, item_type, result, answer::text as answer, item_version,
				       item_snapshot::text as snapshot, submitted_at
				from answers order by submitted_at, student_id, item_id
				""")
				.query((rs, i) -> new AnswerRow(
						rs.getObject("student_id", UUID.class),
						rs.getObject("item_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getString("item_type"),
						rs.getString("result"),
						rs.getString("answer"),
						rs.getLong("item_version"),
						rs.getString("snapshot"),
						rs.getTimestamp("submitted_at").toInstant()))
				.list();
	}

	/** The answer of the student to the item, or null. */
	protected AnswerRow readAnswer(UUID student, UUID item) {
		return readAnswers().stream()
				.filter(row -> row.studentId().equals(student) && row.itemId().equals(item))
				.findFirst()
				.orElse(null);
	}

	/** The stored answers as "student|item" strings, for comparing sets. */
	protected Set<String> answerKeys() {
		return readAnswers().stream()
				.map(row -> row.studentId() + "|" + row.itemId())
				.collect(Collectors.toSet());
	}

	protected static String answerKey(UUID student, UUID item) {
		return student + "|" + item;
	}

	protected long countAnswers() {
		return countRows("answers");
	}

	/** The stored text of an answer as a JSON tree. */
	protected static JsonNode answerOf(AnswerRow row) {
		return json(row.answer());
	}

	/** The item as stored, as a JSON tree of the payload. */
	protected JsonNode storedPayload(UUID item) {
		return json(readItem(item).payload());
	}

	/** A homework with status new, no title, instruction or due date, created now, holding the items in order. */
	protected UUID createHomework(UUID teacher, UUID course, UUID student, UUID... items) {
		return createHomework(teacher, course, student, null, null, null, "new", Instant.now(clock), items);
	}

	/** A homework with the given status, created at the given time (updated_at equals it), holding the items in order. */
	protected UUID createHomework(
			UUID teacher,
			UUID course,
			UUID student,
			String title,
			String instruction,
			String dueDate,
			String status,
			Instant createdAt,
			UUID... items) {
		return createHomework(UUID.randomUUID(), teacher, course, student, title, instruction, dueDate, status,
				createdAt, items);
	}

	/** As above with the given id, for tests that order ties by id. */
	protected UUID createHomework(
			UUID id,
			UUID teacher,
			UUID course,
			UUID student,
			String title,
			String instruction,
			String dueDate,
			String status,
			Instant createdAt,
			UUID... items) {
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, title, instruction, due_date, status,
				                      created_at, updated_at)
				values (:id, :teacher, :course, :student, :title, :instruction, cast(:dueDate as date), :status,
				        :created, :created)
				""")
				.param("id", id)
				.param("teacher", teacher)
				.param("course", course)
				.param("student", student)
				.param("title", title)
				.param("instruction", instruction)
				.param("dueDate", dueDate)
				.param("status", status)
				.param("created", Timestamp.from(createdAt))
				.update();
		for (int i = 0; i < items.length; i++) {
			addHomeworkItem(id, items[i], i + 1, "todo");
		}
		return id;
	}

	/** Inserts an item row of a homework directly with the given position and state. */
	protected void addHomeworkItem(UUID homework, UUID item, int position, String state) {
		jdbc.sql("""
				insert into homework_items (homework_id, item_id, position, state)
				values (:homework, :item, :position, :state)
				""")
				.param("homework", homework)
				.param("item", item)
				.param("position", position)
				.param("state", state)
				.update();
	}

	/** A further gap-fill item in its own open lesson of the course of the fixture. */
	public record Placed(
			UUID lesson,
			UUID part,
			UUID item) {
	}

	protected Placed openLesson(Open open, String title, int position) {
		UUID lesson = createLesson(open.teacher(), open.course(), title, position);
		createAccess(open.course(), open.student(), lesson);
		UUID part = createPart(open.teacher(), lesson, title + " part", 1);
		return new Placed(lesson, part, createGapFillItem(open.teacher(), part, title, 1, 1, gap("cat")));
	}

	protected static String attemptsPath(Open open, UUID item) {
		return itemUrl(open.course(), open.lesson(), open.part(), item) + "/attempts";
	}

	protected static String resetItemPath(Open open, UUID lesson, UUID item) {
		return "/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/lessons/" + lesson
				+ "/items/" + item + "/answer";
	}

	protected static String resetLessonPath(Open open, UUID lesson) {
		return "/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/lessons/" + lesson
				+ "/answers";
	}

	/** Stores a wrong answer of the student with the given counter. */
	protected void used(UUID student, UUID item, int attempts) {
		createAnswer(student, item, "wrong", "[\"dog\"]");
		setAttempts(student, item, attempts);
	}

	/** As {@link #used}, with the count also on the one gap, as a submit stores it. */
	protected void usedUnit(UUID student, UUID item, int attempts) {
		createUnitAnswer(student, item, "wrong", "[\"dog\"]", "{\"0\": {\"n\": " + attempts + ", \"ok\": false}}", true,
				attempts);
	}

	/** Stores an answer with its unit state, as {"<key>": {"n": 1, "ok": false}}. */
	protected void createUnitAnswer(
			UUID student,
			UUID item,
			String result,
			String answerJson,
			String unitAttemptsJson,
			boolean complete,
			int attempts) {
		createAnswer(student, item, result, answerJson);
		jdbc.sql("""
				update answers set unit_attempts = cast(:units as jsonb), complete = :complete, attempts = :attempts
				where student_id = :student and item_id = :item
				""")
				.param("units", unitAttemptsJson)
				.param("complete", complete)
				.param("attempts", attempts)
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** Stores an answer as written before per-unit checking: no unit state, complete by the column default. */
	protected void createOldAnswer(UUID student, UUID item, String result, String answerJson, int attempts) {
		createAnswer(student, item, result, answerJson);
		setAttempts(student, item, attempts);
	}

	/** The unit columns of the answer, or null when there is no answer. */
	protected UnitState readUnitState(UUID student, UUID item) {
		return jdbc.sql("""
				select unit_attempts::text as units, complete
				from answers where student_id = :student and item_id = :item
				""")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> new UnitState(
						rs.getString("units") == null ? null : json(rs.getString("units")),
						rs.getBoolean("complete")))
				.optional()
				.orElse(null);
	}

	/** Removes the answer, so that the next submit of the item is a first answer. */
	protected void removeAnswer(UUID student, UUID item) {
		jdbc.sql("delete from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.update();
	}

	/**
	 * The unit with the key in the units of a submit response or an answer entry has exactly these six properties.
	 * A null mark, attemptsMax or acceptedAnswers is expected as JSON null.
	 */
	public static void assertUnit(
			JsonNode responseOrEntry,
			String key,
			String mark,
			int attempts,
			Integer attemptsMax,
			boolean finished,
			List<String> acceptedAnswers) {
		JsonNode units = responseOrEntry.get("units");
		assertTrue(units != null && units.isArray(), "units of " + responseOrEntry);
		Map<String, Object> expected = new LinkedHashMap<>();
		expected.put("key", key);
		expected.put("mark", mark);
		expected.put("attempts", attempts);
		expected.put("attemptsMax", attemptsMax);
		expected.put("finished", finished);
		expected.put("acceptedAnswers", acceptedAnswers);
		JsonNode unit = null;
		for (JsonNode candidate : units) {
			if (key.equals(candidate.path("key").asString(null))) {
				unit = candidate;
			}
		}
		assertEquals(json(MAPPER.writeValueAsString(expected)), unit, "unit " + key + " of " + units);
	}

	/** Every answer row as the database gives it, all columns. */
	protected List<String> wholeAnswerRows() {
		return jdbc.sql("select row_to_json(a)::text from answers a order by student_id, item_id")
				.query(String.class)
				.list();
	}

	protected static void assertLocked(Response response) {
		response.then().statusCode(409)
				.body("code", equalTo("HOMEWORK_LOCKED"))
				.body("$", not(hasKey("errors")));
	}

	protected void setItemState(UUID homework, UUID item, String state) {
		jdbc.sql("update homework_items set state = :state where homework_id = :homework and item_id = :item")
				.param("state", state)
				.param("homework", homework)
				.param("item", item)
				.update();
	}
}
