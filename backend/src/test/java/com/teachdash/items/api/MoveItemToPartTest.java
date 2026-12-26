package com.teachdash.items.api;

import static org.hamcrest.Matchers.nullValue;
import static com.teachdash.items.support.MoveRequests.targetBody;
import static com.teachdash.items.support.MoveRequests.path;
import static com.teachdash.items.support.MoveRequests.rawTargetBody;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigInteger;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.stream.IntStream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

/** items R10. */
class MoveItemToPartTest extends ItemApiTest {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private record Place(
			UUID course,
			UUID lesson,
			UUID part) {
	}

	private record StoredItem(
			UUID id,
			String text,
			int position,
			long version,
			Instant updatedAt) {
	}

	private Place place(UUID teacher, String courseTitle, String instruction, String target) {
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID lesson = createLesson(teacher, course, "Lesson", 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		return new Place(course, lesson, part);
	}

	private Place partIn(UUID teacher, Place place, String title, int position) {
		return new Place(place.course(), place.lesson(), createPart(teacher, place.lesson(), title, position));
	}

	private List<StoredItem> storedItems(UUID partId) {
		return jdbc.sql("""
				select id, payload->>'text' as text, position, version, updated_at
				from items
				where part_id = :part
				order by position
				""")
				.param("part", partId)
				.query((rs, i) -> new StoredItem(
						rs.getObject("id", UUID.class),
						rs.getString("text"),
						rs.getInt("position"),
						rs.getLong("version"),
						rs.getTimestamp("updated_at").toInstant()))
				.list();
	}

	private List<String> texts(UUID partId) {
		return storedItems(partId).stream().map(StoredItem::text).toList();
	}

	private List<UUID> createNotes(UUID teacherId, UUID partId, String... texts) {
		List<UUID> ids = new ArrayList<>();
		for (int i = 0; i < texts.length; i++) {
			ids.add(createItem(teacherId, partId, "test-note", "{\"text\": \"" + texts[i] + "\"}", i + 1));
		}
		return ids;
	}

	private void fill(UUID teacherId, UUID partId, int count) {
		for (int i = 1; i <= count; i++) {
			createItem(teacherId, partId, "test-note", "{\"text\": \"Filler " + i + "\"}", i);
		}
	}

	private UUID media(UUID teacherId) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into media_files (id, teacher_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, 'image', 'image/png', 10, :sha, :key, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("sha", id.toString().replace("-", "").repeat(2))
				.param("key", "move-test/" + id)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		return id;
	}

	private UUID linkedMedia(UUID teacherId, UUID itemId) {
		UUID media = media(teacherId);
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", itemId)
				.param("media", media)
				.update();
		return media;
	}

	private List<UUID> mediaOf(UUID itemId) {
		return jdbc.sql("select media_id from item_media where item_id = :item order by media_id")
				.param("item", itemId)
				.query(UUID.class)
				.list();
	}

	private Response move(TestClient client, Place source, UUID item, Place target, Object position) {
		return client.post(path(source.course(), source.lesson(), source.part(), item),
				targetBody(target.course(), target.lesson(), target.part(), position));
	}

	private Response move(TestClient client, Place source, UUID item, Place target) {
		return client.post(path(source.course(), source.lesson(), source.part(), item),
				targetBody(target.course(), target.lesson(), target.part()));
	}

	private static void assertSameBodies(List<Response> responses) {
		String first = withoutInstance(responses.get(0));
		for (Response response : responses) {
			assertEquals(first, withoutInstance(response));
		}
	}

	private static String withoutInstance(Response response) {
		ObjectNode node = (ObjectNode) JSON.readTree(response.asString());
		node.remove("instance");
		return node.toString();
	}

	private static void assertValidation(Response response, String field, String code) {
		expectValidation(response, error(field, code));
	}

	@Test
	@DisplayName("[items/R10-S1] Move an item to another part of the same lesson, an English and a Russian item")
	void moveAnItemToAnotherPartOfTheSameLesson() {
		// given a logged-in teacher A with the course "English B1" with the lesson "Present Simple" that has the parts "Warm-up" (items "One", "Two", "Three", "Two" with the title "Second" and a media link) and "Reading" (items "Four" and "Five"), and the course "Литература 9 класс" with the lesson "Падежи" that has the parts "Разминка" (items "Один" and "Два") and "Итоги" (the item "Три"), all items created at a time T with version 1, a teacher B with a part with two items created at T, and the clock advanced by one hour
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		Instant created = Instant.now(clock);
		UUID english = createCourse(teacherA, "English B1", "en", "en");
		UUID presentSimple = createLesson(teacherA, english, "Present Simple", 1);
		UUID warmUp = createPart(teacherA, presentSimple, "Warm-up", 1);
		UUID reading = createPart(teacherA, presentSimple, "Reading", 2);
		UUID one = createItem(teacherA, warmUp, "test-note", "{\"text\": \"One\"}", 1);
		UUID two = createItem(teacherA, warmUp, "test-note", "{\"text\": \"Two\"}", 2, "Second");
		UUID three = createItem(teacherA, warmUp, "test-note", "{\"text\": \"Three\"}", 3);
		createNotes(teacherA, reading, "Four", "Five");
		UUID twoMedia = linkedMedia(teacherA, two);
		UUID russian = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID cases = createLesson(teacherA, russian, "Падежи", 1);
		UUID razminka = createPart(teacherA, cases, "Разминка", 1);
		UUID itogi = createPart(teacherA, cases, "Итоги", 2);
		UUID odin = createNotes(teacherA, razminka, "Один", "Два").get(0);
		createNotes(teacherA, itogi, "Три");
		UUID foreignCourse = createCourse(teacherB, "Grammar", "en", "en");
		UUID foreignLesson = createLesson(teacherB, foreignCourse, "Tenses", 1);
		UUID foreignPart = createPart(teacherB, foreignLesson, "Part", 1);
		createNotes(teacherB, foreignPart, "W", "X");
		TestClient teacher = loggedInAs("a@example.com");
		var foreignBefore = storedItems(foreignPart);
		testClock().advance(Duration.ofHours(1));

		// when teacher A moves "Two" to the part "Reading" at position 2, and moves "Один" to the part "Итоги" with no position
		var first = move(teacher, new Place(english, presentSimple, warmUp), two,
				new Place(english, presentSimple, reading), 2);
		var second = move(teacher, new Place(russian, cases, razminka), odin, new Place(russian, cases, itogi));

		// then the first response is 200 with the text "Two", the title "Second", position 2, version 1, createdAt T and updatedAt T plus one hour
		first.then().statusCode(200)
				.body("payload.text", equalTo("Two"))
				.body("title", equalTo("Second"))
				.body("teacherOnly", equalTo(false))
				.body("hint", nullValue()).body("maxAttempts", nullValue())
				.body("answersSuggested", equalTo(false))
				.body("position", equalTo(2))
				.body("version", equalTo(1));
		assertEquals(created, Instant.parse(first.path("createdAt")));
		assertEquals(created.plus(Duration.ofHours(1)), Instant.parse(first.path("updatedAt")));
		// and exactly the properties id, type, title, payload, teacherOnly, hint, position, version, createdAt and updatedAt, with the same id as before and the same media link
		assertEquals(
				Set.of("id", "type", "title", "payload", "teacherOnly", "hint", "maxAttempts", "answersSuggested",
						"position", "version",
						"createdAt",
						"updatedAt"),
				first.<Map<String, Object>>path("$").keySet());
		assertEquals(two.toString(), first.path("id"));
		assertEquals(List.of(twoMedia), mediaOf(two));
		// and the second is 200 with "Один" at position 2
		second.then().statusCode(200)
				.body("payload.text", equalTo("Один"))
				.body("teacherOnly", equalTo(false))
				.body("$", hasKey("hint"))
				.body("hint", nullValue()).body("maxAttempts", nullValue())
				.body("answersSuggested", equalTo(false))
				.body("position", equalTo(2));
		// and "Warm-up" holds "One" and "Three" at the positions 1 and 2, "Reading" holds "Four", "Two", "Five" at the positions 1 to 3
		assertEquals(List.of("One", "Three"), texts(warmUp));
		assertEquals(List.of(1, 2), itemPositions(warmUp));
		assertEquals(List.of("Four", "Two", "Five"), texts(reading));
		assertEquals(List.of(1, 2, 3), itemPositions(reading));
		// and "Разминка" holds "Два" at position 1 and "Итоги" holds "Три", "Один"
		assertEquals(List.of("Два"), texts(razminka));
		assertEquals(List.of(1), itemPositions(razminka));
		assertEquals(List.of("Три", "Один"), texts(itogi));
		assertEquals(List.of(1, 2), itemPositions(itogi));
		// and the shifted and closed-over items have updatedAt T and version 1
		for (StoredItem item : List.of(storedItems(warmUp).get(0), storedItems(warmUp).get(1),
				storedItems(reading).get(0), storedItems(reading).get(2), storedItems(razminka).get(0),
				storedItems(itogi).get(0))) {
			assertEquals(created, item.updatedAt());
			assertEquals(1, item.version());
		}
		assertEquals(List.of(one, three), storedItems(warmUp).stream().map(StoredItem::id).toList());
		// and the updatedAt of the parts, the lessons and the courses and the items of teacher B are unchanged
		for (UUID part : List.of(warmUp, reading, razminka, itogi)) {
			assertEquals(created, readPartUpdatedAt(part));
		}
		assertEquals(created, readLessonUpdatedAt(presentSimple));
		assertEquals(created, readLessonUpdatedAt(cases));
		assertEquals(created, readCourse(english).updatedAt());
		assertEquals(created, readCourse(russian).updatedAt());
		assertEquals(foreignBefore, storedItems(foreignPart));
	}

	@Test
	@DisplayName("[items/R10-S2] Move an item to a lesson of another course, the row is updated and not copied")
	void moveAnItemToALessonOfAnotherCourse() {
		// given a logged-in teacher A with the courses "Грамматика" and "Лексика" (both instruction "ru"), the lesson "Падежи" in "Грамматика" with the part "Разминка" holding the items "Один", "Два", "Три" each with a media link, and the lesson "Слова" in "Лексика" with the part "Новые" holding the items "Ещё" and "Конец", all created at a time T, and the clock advanced by one hour
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		Instant created = Instant.now(clock);
		Place source = place(teacherA, "Грамматика", "ru", null);
		Place target = place(teacherA, "Лексика", "ru", null);
		List<UUID> sourceItems = createNotes(teacherA, source.part(), "Один", "Два", "Три");
		sourceItems.forEach(item -> linkedMedia(teacherA, item));
		List<UUID> targetItems = createNotes(teacherA, target.part(), "Ещё", "Конец");
		UUID two = sourceItems.get(1);
		List<UUID> mediaBefore = mediaOf(two);
		long itemRows = countRows("items");
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A moves "Два" to "Лексика", "Слова", "Новые" at position 1
		var response = move(teacher, source, two, target, 1);

		// then the response is 200 with the text "Два", position 1, the same id, version 1, createdAt T and updatedAt T plus one hour
		response.then().statusCode(200)
				.body("payload.text", equalTo("Два"))
				.body("position", equalTo(1))
				.body("id", equalTo(two.toString()))
				.body("version", equalTo(1));
		assertEquals(created, Instant.parse(response.path("createdAt")));
		assertEquals(created.plus(Duration.ofHours(1)), Instant.parse(response.path("updatedAt")));
		// and "Разминка" holds "Один" and "Три" at the positions 1 and 2, "Новые" holds "Два", "Ещё", "Конец" at the positions 1 to 3
		assertEquals(List.of("Один", "Три"), texts(source.part()));
		assertEquals(List.of(1, 2), itemPositions(source.part()));
		assertEquals(List.of("Два", "Ещё", "Конец"), texts(target.part()));
		assertEquals(List.of(1, 2, 3), itemPositions(target.part()));
		// and the items table holds the same number of rows as before, the media links of "Два" are the same rows
		assertEquals(itemRows, countRows("items"));
		assertEquals(mediaBefore, mediaOf(two));
		// and "Один", "Три", "Ещё" and "Конец" have updatedAt T and version 1
		List<StoredItem> others = new ArrayList<>(storedItems(source.part()));
		others.addAll(storedItems(target.part()).subList(1, 3));
		for (StoredItem item : others) {
			assertEquals(created, item.updatedAt());
			assertEquals(1, item.version());
		}
		assertEquals(Set.of(sourceItems.get(0), sourceItems.get(2), targetItems.get(0), targetItems.get(1)),
				Set.copyOf(others.stream().map(StoredItem::id).toList()));
	}

	@Test
	@DisplayName("[items/R10-S3] The position is clamped to the target part, an absent or null position means the end")
	void thePositionIsClampedToTheTargetPart() {
		// given a logged-in teacher A with a part "Source" holding the items "A" to "F", a part "Target" holding "X", "Y", "Z", a part "Empty" with no items, and a teacher B with a part with three items, all created at a time T
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		Place source = place(teacherA, "English B1", "en", "en");
		Place target = partIn(teacherA, source, "Target", 2);
		Place empty = partIn(teacherA, source, "Empty", 3);
		List<UUID> sourceItems = createNotes(teacherA, source.part(), "A", "B", "C", "D", "E", "F");
		createNotes(teacherA, target.part(), "X", "Y", "Z");
		Place foreign = place(teacherB, "Grammar", "en", "en");
		createNotes(teacherB, foreign.part(), "P", "Q", "R");
		TestClient teacher = loggedInAs("a@example.com");
		var foreignBefore = storedItems(foreign.part());

		// when teacher A moves "A" to "Target" at position 99999999999999999999, then "B" at position -5, then "C" at position 0, then "D" with no position, then "E" with a null position, and then moves "F" to "Empty" at position 7
		var huge = move(teacher, source, sourceItems.get(0), target, new BigInteger("99999999999999999999"));
		var negative = move(teacher, source, sourceItems.get(1), target, -5);
		var zero = move(teacher, source, sourceItems.get(2), target, 0);
		var absent = move(teacher, source, sourceItems.get(3), target);
		var nulled = move(teacher, source, sourceItems.get(4), target, null);
		var emptied = move(teacher, source, sourceItems.get(5), empty, 7);

		// then the responses are 200 with the positions 4, 1, 1, 7, 8 and 1
		huge.then().statusCode(200).body("position", equalTo(4));
		negative.then().statusCode(200).body("position", equalTo(1));
		zero.then().statusCode(200).body("position", equalTo(1));
		absent.then().statusCode(200).body("position", equalTo(7));
		nulled.then().statusCode(200).body("position", equalTo(8));
		emptied.then().statusCode(200).body("position", equalTo(1));
		// and "Target" holds "C", "B", "X", "Y", "Z", "A", "D", "E" at the positions 1 to 8 without gaps
		assertEquals(List.of("C", "B", "X", "Y", "Z", "A", "D", "E"), texts(target.part()));
		assertEquals(IntStream.rangeClosed(1, 8).boxed().toList(), itemPositions(target.part()));
		// and "Source" is empty, "Empty" holds "F" at position 1
		assertEquals(0, countItems(source.part()));
		assertEquals(List.of("F"), texts(empty.part()));
		assertEquals(List.of(1), itemPositions(empty.part()));
		// and the order and updatedAt of teacher B's items are unchanged
		assertEquals(foreignBefore, storedItems(foreign.part()));
	}

	@Test
	@DisplayName("[items/R10-S4] The position must be an integer")
	void thePositionMustBeAnInteger() {
		// given a logged-in teacher A with a part "Source" holding the item "A" and a part "Target" holding the item "B"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		Place source = place(teacherA, "English B1", "en", "en");
		Place target = partIn(teacherA, source, "Target", 2);
		UUID a = createNotes(teacherA, source.part(), "A").get(0);
		createNotes(teacherA, target.part(), "B");
		TestClient teacher = loggedInAs("a@example.com");
		var sourceBefore = storedItems(source.part());
		var targetBefore = storedItems(target.part());
		String path = path(source.course(), source.lesson(), source.part(), a);

		// when teacher A moves "A" with the position "2", with "", with {"n": 2}, with 1.5, 2.0 and 1e2, with true, and with the bodies {"targetCourseId": and no body
		List<Response> wrongTypes = new ArrayList<>();
		for (String position : List.of("\"2\"", "\"\"", "{\"n\": 2}", "1.5", "2.0", "1e2", "true")) {
			wrongTypes.add(teacher.post(path,
					rawTargetBody(target.course(), target.lesson(), target.part(), position)));
		}
		var truncated = teacher.post(path, "{\"targetCourseId\":");
		var noBody = teacher.post(path);

		// then the first seven responses are 400 with code VALIDATION_FAILED and errors exactly position INVALID_TYPE
		for (Response response : wrongTypes) {
			assertValidation(response, "position", "INVALID_TYPE");
		}
		// and the last two are 400 with code MALFORMED_REQUEST and no errors property
		for (Response response : List.of(truncated, noBody)) {
			response.then().statusCode(400)
					.body("code", equalTo("MALFORMED_REQUEST"))
					.body("$", not(hasKey("errors")));
		}
		// and "A" is still in "Source" with updatedAt and version unchanged
		assertEquals(sourceBefore, storedItems(source.part()));
		assertEquals(targetBefore, storedItems(target.part()));
	}

	@Test
	@DisplayName("[items/R10-S5] The three target ids are required, canonical and strings")
	void theThreeTargetIdsAreRequiredCanonicalAndStrings() {
		// given a logged-in teacher A with a part "Source" holding the item "A" and a part "Target"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		Place source = place(teacherA, "English B1", "en", "en");
		Place target = partIn(teacherA, source, "Target", 2);
		UUID a = createNotes(teacherA, source.part(), "A").get(0);
		TestClient teacher = loggedInAs("a@example.com");
		var before = storedItems(source.part());
		String path = path(source.course(), source.lesson(), source.part(), a);

		// when teacher A moves "A" with the body {}, with the three ids null, with the three ids "" and "   ", with the three ids "not-a-uuid", with the three ids in upper case, with a valid targetLessonId and targetPartId and the targetCourseId 5, with a valid targetCourseId and targetPartId and the targetLessonId true, with a valid targetCourseId and targetLessonId and the targetPartId {}, and with a valid targetCourseId and targetLessonId and the targetPartId []
		var empty = teacher.post(path, Map.of());
		var nulls = teacher.post(path, targetBody(null, null, null));
		var blanks = teacher.post(path, targetBody("", "", ""));
		var spaces = teacher.post(path, targetBody("   ", "   ", "   "));
		var notUuid = teacher.post(path, targetBody("not-a-uuid", "not-a-uuid", "not-a-uuid"));
		var upper = teacher.post(path, targetBody(target.course().toString().toUpperCase(),
				target.lesson().toString().toUpperCase(), target.part().toString().toUpperCase()));
		String course = "\"" + target.course() + "\"";
		String lesson = "\"" + target.lesson() + "\"";
		String part = "\"" + target.part() + "\"";
		var courseType = teacher.post(path,
				"{\"targetCourseId\":5,\"targetLessonId\":" + lesson + ",\"targetPartId\":" + part + "}");
		var lessonType = teacher.post(path,
				"{\"targetCourseId\":" + course + ",\"targetLessonId\":true,\"targetPartId\":" + part + "}");
		var partType = teacher.post(path,
				"{\"targetCourseId\":" + course + ",\"targetLessonId\":" + lesson + ",\"targetPartId\":{}}");
		var array = teacher.post(path, "{\"targetCourseId\":\"" + target.course() + "\",\"targetLessonId\":\""
				+ target.lesson() + "\",\"targetPartId\":[]}");

		// then the responses are 400 with code VALIDATION_FAILED and errors exactly the three fields (sorted by field) with the code REQUIRED for the first four bodies
		for (Response response : List.of(empty, nulls, blanks, spaces)) {
			expectValidation(response, error("targetCourseId", "REQUIRED"), error("targetLessonId", "REQUIRED"),
					error("targetPartId", "REQUIRED"));
		}
		// and INVALID_FORMAT for the next two
		for (Response response : List.of(notUuid, upper)) {
			expectValidation(response, error("targetCourseId", "INVALID_FORMAT"),
					error("targetLessonId", "INVALID_FORMAT"), error("targetPartId", "INVALID_FORMAT"));
		}
		// and exactly one INVALID_TYPE at the wrong field for the next three
		expectValidation(courseType, error("targetCourseId", "INVALID_TYPE"));
		expectValidation(lessonType, error("targetLessonId", "INVALID_TYPE"));
		expectValidation(partType, error("targetPartId", "INVALID_TYPE"));
		// and targetPartId INVALID_TYPE for the last
		assertValidation(array, "targetPartId", "INVALID_TYPE");
		// and "A" is still in "Source" unchanged
		assertEquals(before, storedItems(source.part()));
	}

	@Test
	@DisplayName("[items/R10-S6] Another teacher's, unknown, malformed and misplaced ids are not found at every level")
	void anotherTeachersUnknownMalformedAndMisplacedIdsAreNotFoundAtEveryLevel() {
		// given teacher A logged in with the courses "English B1" and "Maths", "Maths" with the lessons "Fractions" and "Decimals", "Fractions" with the parts "Halves" and "Quarters", "Decimals" with the part "Tenths", the item "Half" in "Halves", "English B1" with the lesson "Verbs" and its part "Forms", and a course "Грамматика" of teacher B with the lesson "Падежи", the part "Разминка" and its item "Вопрос"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "en", "en");
		UUID verbs = createLesson(teacherA, english, "Verbs", 1);
		UUID forms = createPart(teacherA, verbs, "Forms", 1);
		UUID maths = createCourse(teacherA, "Maths", "en", "en");
		UUID fractions = createLesson(teacherA, maths, "Fractions", 1);
		UUID decimals = createLesson(teacherA, maths, "Decimals", 2);
		UUID halves = createPart(teacherA, fractions, "Halves", 1);
		UUID quarters = createPart(teacherA, fractions, "Quarters", 2);
		UUID tenths = createPart(teacherA, decimals, "Tenths", 1);
		UUID half = createNotes(teacherA, halves, "Half").get(0);
		UUID foreignCourse = createCourse(teacherB, "Грамматика", "en", "en");
		UUID foreignLesson = createLesson(teacherB, foreignCourse, "Падежи", 1);
		UUID foreignPart = createPart(teacherB, foreignLesson, "Разминка", 1);
		UUID question = createNotes(teacherB, foreignPart, "Вопрос").get(0);
		TestClient teacher = loggedInAs("a@example.com");
		var halvesBefore = storedItems(halves);
		var foreignBefore = storedItems(foreignPart);
		var targetBefore = storedItems(tenths);

		// when teacher A moves "Half" under "Maths", "Fractions" and "Halves" to the own target "Maths", "Decimals", "Tenths" with the source or the target changed as listed in the scenario, and moves teacher B's item "Вопрос" under teacher B's ids to the own target
		Map<String, Object> own = targetBody(maths, decimals, tenths);
		List<Response> responses = new ArrayList<>();
		responses.add(teacher.post(path(foreignCourse, fractions, halves, half), own));
		responses.add(teacher.post(path(maths, foreignLesson, halves, half), own));
		responses.add(teacher.post(path(maths, fractions, foreignPart, half), own));
		responses.add(teacher.post(path(maths, fractions, quarters, half), own));
		responses.add(teacher.post(path(english, fractions, halves, half), own));
		UUID unknown = UUID.randomUUID();
		responses.add(teacher.post(path(unknown, fractions, halves, half), own));
		responses.add(teacher.post(path(maths, unknown, halves, half), own));
		responses.add(teacher.post(path(maths, fractions, unknown, half), own));
		responses.add(teacher.post(path(maths, fractions, halves, unknown), own));
		responses.add(teacher.post(path("not-a-uuid", fractions, halves, half), own));
		responses.add(teacher.post(path(maths, "not-a-uuid", halves, half), own));
		responses.add(teacher.post(path(maths, fractions, "not-a-uuid", half), own));
		responses.add(teacher.post(path(maths, fractions, halves, "not-a-uuid"), own));
		String source = path(maths, fractions, halves, half);
		responses.add(teacher.post(source, targetBody(foreignCourse, foreignLesson, foreignPart)));
		responses.add(teacher.post(source, targetBody(maths, decimals, foreignPart)));
		responses.add(teacher.post(source, targetBody(maths, foreignLesson, tenths)));
		responses.add(teacher.post(source, targetBody(unknown, decimals, tenths)));
		responses.add(teacher.post(source, targetBody(maths, unknown, tenths)));
		responses.add(teacher.post(source, targetBody(maths, decimals, unknown)));
		responses.add(teacher.post(source, targetBody(maths, verbs, tenths)));
		responses.add(teacher.post(source, targetBody(maths, decimals, forms)));
		responses.add(teacher.post(path(foreignCourse, foreignLesson, foreignPart, question), own));

		// then all responses are 404 with code NOT_FOUND, no errors property and one identical body, none contains "Грамматика", "Падежи", "Разминка" or "Вопрос"
		for (Response response : responses) {
			expectNotFound(response);
			response.then().body(not(containsString("Вопрос")));
		}
		assertSameBodies(responses);
		// and all items are still in their parts with updatedAt and version unchanged
		assertEquals(halvesBefore, storedItems(halves));
		assertEquals(foreignBefore, storedItems(foreignPart));
		assertEquals(targetBefore, storedItems(tenths));
	}

	@Test
	@DisplayName("[items/R10-S7] Only active teachers move items")
	void onlyActiveTeachersMoveItems() {
		// given a part of teacher A with the items "One" and "Two", a part "Target", a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
		Setup setup = teacherWithPart();
		Place source = new Place(setup.course(), setup.lesson(), setup.part());
		Place target = partIn(setup.teacher(), source, "Target", 2);
		UUID two = createNotes(setup.teacher(), setup.part(), "One", "Two").get(1);
		TestClient admin = loggedInAdmin();
		createStudent("student@example.com", "student-pass-1");
		TestClient student = loggedInAs("student@example.com");
		TestClient deactivated = loggedInAs("a@example.com");
		jdbc.sql("update users set active = false where email = 'a@example.com'").update();
		TestClient anonymous = newClient();
		anonymous.get("/api/teacher/courses");
		createTeacher("b@example.com", "teacher-pass-1");
		TestClient withoutCsrf = loggedInAs("b@example.com").withoutCsrfHeader();

		// when the admin, the student, teacher A and the client each move "Two" to "Target", and teacher B does so without a CSRF token
		var adminResponse = move(admin, source, two, target);
		var studentResponse = move(student, source, two, target);
		var deactivatedResponse = move(deactivated, source, two, target);
		var anonymousResponse = move(anonymous, source, two, target);
		var csrfResponse = move(withoutCsrf, source, two, target);

		// then the admin's and the student's responses are 403 FORBIDDEN
		for (Response response : List.of(adminResponse, studentResponse)) {
			response.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		}
		// and the deactivated teacher's and the client's are 401 UNAUTHENTICATED
		for (Response response : List.of(deactivatedResponse, anonymousResponse)) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		// and teacher B's is 403 CSRF_INVALID
		csrfResponse.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
		// and "Two" is still in its part
		assertEquals(List.of("One", "Two"), texts(setup.part()));
		assertEquals(0, countItems(target.part()));
	}

	@Test
	@DisplayName("[items/R10-S8] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given teacher A logged in with a course C with a lesson L that has the parts P (holding the item I) and Q, a course D with a part F holding 50 items, a course E (instruction "ru", no target) with a part G holding 50 items, a logged-in teacher B with a course "Грамматика" with the lesson "Падежи", the part "Разминка" and its item "Вопрос", a logged-in admin, and a logged-in teacher A2 who is then deactivated
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		Place courseC = place(teacherA, "English B1", "en", "en");
		Place partQ = partIn(teacherA, courseC, "Q", 2);
		UUID itemI = createNotes(teacherA, courseC.part(), "Item").get(0);
		Place full = place(teacherA, "English B2", "en", "en");
		fill(teacherA, full.part(), 50);
		Place russianFull = place(teacherA, "Литература 8 класс", "ru", null);
		fill(teacherA, russianFull.part(), 50);
		UUID foreignCourse = createCourse(teacherB, "Грамматика", "ru", null);
		UUID foreignLesson = createLesson(teacherB, foreignCourse, "Падежи", 1);
		UUID foreignPart = createPart(teacherB, foreignLesson, "Разминка", 1);
		UUID question = createNotes(teacherB, foreignPart, "Вопрос").get(0);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		createTeacher("a2@example.com", "teacher-pass-1");
		TestClient deactivated = loggedInAs("a2@example.com");
		jdbc.sql("update users set active = false where email = 'a2@example.com'").update();
		var itemBefore = storedItems(courseC.part());
		String source = path(courseC.course(), courseC.lesson(), courseC.part(), itemI);
		UUID unknown = UUID.randomUUID();

		// when teacher A sends the eleven requests of the scenario and the admin and the deactivated teacher A2 each send the body {} for the item "not-a-uuid" under the part, lesson and course "not-a-uuid"
		var malformed = teacher.post(path(courseC.course(), courseC.lesson(), courseC.part(), "not-a-uuid"), Map.of());
		var malformedTruncated = teacher.post(
				path(courseC.course(), courseC.lesson(), courseC.part(), "not-a-uuid"), "{\"position\":");
		var foreignItem = teacher.post(path(foreignCourse, foreignLesson, foreignPart, question), Map.of());
		var unknownItem = teacher.post(path(courseC.course(), courseC.lesson(), courseC.part(), unknown), Map.of());
		var badPositionOk = teacher.post(source,
				rawTargetBody(partQ.course(), partQ.lesson(), partQ.part(), "\"x\""));
		var badPositionUnknownPart = teacher.post(source,
				rawTargetBody(courseC.course(), courseC.lesson(), unknown, "\"x\""));
		var unknownPart = teacher.post(source, targetBody(courseC.course(), courseC.lesson(), unknown));
		var samePart = teacher.post(source, targetBody(courseC.course(), courseC.lesson(), courseC.part(), 1));
		var languageMismatch = teacher.post(source,
				targetBody(russianFull.course(), russianFull.lesson(), russianFull.part()));
		var limit = teacher.post(source, targetBody(full.course(), full.lesson(), full.part()));
		var typeBeforeFormat = teacher.post(source, "{\"targetCourseId\":\"not-a-uuid\",\"targetLessonId\":\""
				+ partQ.lesson() + "\",\"targetPartId\":\"" + partQ.part() + "\",\"position\":\"x\"}");
		String garbled = path("not-a-uuid", "not-a-uuid", "not-a-uuid", "not-a-uuid");
		var adminResponse = admin.post(garbled, Map.of());
		var deactivatedResponse = deactivated.post(garbled, Map.of());

		// then the first two are 404 NOT_FOUND with no errors property
		for (Response response : List.of(malformed, malformedTruncated)) {
			response.then().statusCode(404)
					.body("code", equalTo("NOT_FOUND"))
					.body("$", not(hasKey("errors")));
		}
		// and the next two are 400 VALIDATION_FAILED with errors exactly the three REQUIRED errors and do not contain "Падежи", "Разминка" or "Вопрос"
		for (Response response : List.of(foreignItem, unknownItem)) {
			expectValidation(response, error("targetCourseId", "REQUIRED"), error("targetLessonId", "REQUIRED"),
					error("targetPartId", "REQUIRED"));
			response.then()
					.body(not(containsString("Падежи")))
					.body(not(containsString("Разминка")))
					.body(not(containsString("Вопрос")));
		}
		// and the position "x" with a known or unknown target part is 400 with errors exactly position INVALID_TYPE
		assertValidation(badPositionOk, "position", "INVALID_TYPE");
		assertValidation(badPositionUnknownPart, "position", "INVALID_TYPE");
		// and an unknown target part is 404 NOT_FOUND
		unknownPart.then().statusCode(404).body("code", equalTo("NOT_FOUND"));
		// and the target P is 400 with errors exactly targetPartId INVALID_FORMAT
		assertValidation(samePart, "targetPartId", "INVALID_FORMAT");
		// and the language pair mismatch is 409 LANGUAGE_PAIR_MISMATCH before the limit, though G is full
		languageMismatch.then().statusCode(409).body("code", equalTo("LANGUAGE_PAIR_MISMATCH"));
		// and the full part is 409 ITEM_LIMIT_REACHED
		limit.then().statusCode(409).body("code", equalTo("ITEM_LIMIT_REACHED"));
		// and a wrong type stops reading the body, so the position INVALID_TYPE is the only error
		assertValidation(typeBeforeFormat, "position", "INVALID_TYPE");
		// and the admin's response is 403 FORBIDDEN and the deactivated teacher's is 401 UNAUTHENTICATED
		adminResponse.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		deactivatedResponse.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		// and I is still in P
		assertEquals(itemBefore, storedItems(courseC.part()));
	}

	@Test
	@DisplayName("[items/R10-S9] The target part is the source part")
	void theTargetPartIsTheSourcePart() {
		// given a logged-in teacher A with a part "Main" holding the items "A", "B", "C" at the positions 1 to 3 created at a time T, and the clock advanced by one hour
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		Place main = place(teacherA, "English B1", "en", "en");
		List<UUID> ids = createNotes(teacherA, main.part(), "A", "B", "C");
		TestClient teacher = loggedInAs("a@example.com");
		var before = storedItems(main.part());
		testClock().advance(Duration.ofHours(1));

		// when teacher A moves "A" to the part "Main" at position 3, and moves "B" to "Main" with no position
		var withPosition = move(teacher, main, ids.get(0), main, 3);
		var withoutPosition = move(teacher, main, ids.get(1), main);

		// then both responses are 400 with code VALIDATION_FAILED and errors exactly targetPartId INVALID_FORMAT
		assertValidation(withPosition, "targetPartId", "INVALID_FORMAT");
		assertValidation(withoutPosition, "targetPartId", "INVALID_FORMAT");
		// and the order is "A", "B", "C" with updatedAt T and version 1
		assertEquals(before, storedItems(main.part()));
		assertEquals(List.of("A", "B", "C"), texts(main.part()));
	}

	@Test
	@DisplayName("[items/R10-S10] Courses with different language pairs are refused")
	void coursesWithDifferentLanguagePairsAreRefused() {
		// given a logged-in teacher A with the courses "English B1" (en, en), "Russian for English speakers" (en, ru), "Литература 9 класс" (ru, no target) and "English B2" (en, en), each with a lesson and a part, the part of "English B1" holding the item "One"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		Place english = place(teacherA, "English B1", "en", "en");
		Place russianForEnglish = place(teacherA, "Russian for English speakers", "en", "ru");
		Place literature = place(teacherA, "Литература 9 класс", "ru", null);
		Place englishB2 = place(teacherA, "English B2", "en", "en");
		UUID one = createNotes(teacherA, english.part(), "One").get(0);
		TestClient teacher = loggedInAs("a@example.com");
		var before = storedItems(english.part());

		// when teacher A moves "One" to the part of "Russian for English speakers", then to the part of "Литература 9 класс", and then to the part of "English B2"
		var toRussian = move(teacher, english, one, russianForEnglish);
		var toLiterature = move(teacher, english, one, literature);
		// then the first two responses are 409 with code LANGUAGE_PAIR_MISMATCH and no errors property
		for (Response response : List.of(toRussian, toLiterature)) {
			response.then().statusCode(409)
					.body("code", equalTo("LANGUAGE_PAIR_MISMATCH"))
					.body("$", not(hasKey("errors")));
		}
		// and "One" is still in "English B1" with updatedAt and version unchanged and the target parts have no item
		assertEquals(before, storedItems(english.part()));
		assertEquals(0, countItems(russianForEnglish.part()));
		assertEquals(0, countItems(literature.part()));
		var toEnglishB2 = move(teacher, english, one, englishB2);
		// and the third is 200
		toEnglishB2.then().statusCode(200);
		assertEquals(List.of("One"), texts(englishB2.part()));
	}

	@Test
	@DisplayName("[items/R10-S11] A target part with 50 items is full, with 49 the move is accepted")
	void aTargetPartWith50ItemsIsFull() {
		// given a logged-in teacher A with a part "Source" holding the items "A" and "B", a part "Full" holding 50 items and a part "Almost" holding 49 items
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		Place source = place(teacherA, "English B1", "en", "en");
		Place full = partIn(teacherA, source, "Full", 2);
		Place almost = partIn(teacherA, source, "Almost", 3);
		List<UUID> ids = createNotes(teacherA, source.part(), "A", "B");
		fill(teacherA, full.part(), 50);
		fill(teacherA, almost.part(), 49);
		TestClient teacher = loggedInAs("a@example.com");
		var sourceBefore = storedItems(source.part());

		// when teacher A moves "A" to "Full" at position 1, and then moves "B" to "Almost" at position 1
		var toFull = move(teacher, source, ids.get(0), full, 1);
		var fullCount = countItems(full.part());
		var sourceAfterRefusal = storedItems(source.part());
		var toAlmost = move(teacher, source, ids.get(1), almost, 1);

		// then the first response is 409 with code ITEM_LIMIT_REACHED and no errors property, "A" is still in "Source" and "Full" still has 50 items
		toFull.then().statusCode(409)
				.body("code", equalTo("ITEM_LIMIT_REACHED"))
				.body("$", not(hasKey("errors")));
		assertEquals(sourceBefore, sourceAfterRefusal);
		assertEquals(50, fullCount);
		// and the second is 200, "Almost" has 50 items with "B" first
		toAlmost.then().statusCode(200);
		assertEquals(50, countItems(almost.part()));
		assertEquals("B", texts(almost.part()).get(0));
		// and moving "A" to "Almost" afterwards is 409 ITEM_LIMIT_REACHED
		move(teacher, source, ids.get(0), almost, 1).then().statusCode(409)
				.body("code", equalTo("ITEM_LIMIT_REACHED"));
	}

	@Test
	@DisplayName("[items/R10-S12] Parallel moves in opposite directions end with dense positions and no error")
	void parallelMovesInOppositeDirectionsEndWithDensePositionsAndNoError() throws Exception {
		// given a logged-in teacher A with the parts "P1" and "P2" in two lessons of two courses of the same language pair, each holding 5 items at the positions 1 to 5, whose ids are read in GIVEN
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		Place p1 = place(teacherA, "English B1", "en", "en");
		Place p2 = place(teacherA, "English B2", "en", "en");
		List<UUID> first = new ArrayList<>();
		List<UUID> second = new ArrayList<>();
		for (int i = 1; i <= 5; i++) {
			first.add(createItem(teacherA, p1.part(), "test-note", "{\"text\": \"P1 item " + i + "\"}", i));
			second.add(createItem(teacherA, p2.part(), "test-note", "{\"text\": \"P2 item " + i + "\"}", i));
		}
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A sends 10 move requests at the same time, each moving a different item to the other part at position 1
		List<Callable<Response>> calls = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			TestClient forward = teacher.snapshot();
			TestClient backward = teacher.snapshot();
			UUID fromFirst = first.get(i);
			UUID fromSecond = second.get(i);
			calls.add(() -> move(forward, p1, fromFirst, p2, 1));
			calls.add(() -> move(backward, p2, fromSecond, p1, 1));
		}
		List<Response> responses = Parallel.run(calls);

		// then every response is 200
		for (Response response : responses) {
			response.then().statusCode(200);
		}
		// and the two parts together hold the 10 items
		assertEquals(10, countItems(p1.part()) + countItems(p2.part()));
		// and each part holds the positions 1..count without gaps and without duplicates
		assertEquals(IntStream.rangeClosed(1, (int) countItems(p1.part())).boxed().toList(), itemPositions(p1.part()));
		assertEquals(IntStream.rangeClosed(1, (int) countItems(p2.part())).boxed().toList(), itemPositions(p2.part()));
		// and "P1" holds exactly the five former "P2" items and "P2" the five former "P1" items
		assertEquals(Set.copyOf(second), Set.copyOf(storedItems(p1.part()).stream().map(StoredItem::id).toList()));
		assertEquals(Set.copyOf(first), Set.copyOf(storedItems(p2.part()).stream().map(StoredItem::id).toList()));
	}
}
