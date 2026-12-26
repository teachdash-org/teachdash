package com.teachdash.items.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.json.JsonMapper;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.support.TestClient;

/** items R12: the attempt limit of an item. A limit that is a precondition is set directly in the database. */
class ItemAttemptsTest extends AnswersApiTest {

	private static final Set<String> ITEM_PROPERTIES = Set.of("id", "type", "title", "payload", "teacherOnly",
			"hint", "maxAttempts", "answersSuggested", "position", "version", "createdAt", "updatedAt");

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static final Duration HOUR = Duration.ofHours(1);

	private static String items(Object course, Object lesson, Object part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
	}

	private static String attempts(Object course, Object lesson, Object part, Object item) {
		return items(course, lesson, part) + "/" + item + "/attempts";
	}

	private static String limit(int value) {
		return "{\"maxAttempts\": " + value + "}";
	}

	/** A teacher's course with a lesson and a part. */
	private record Tree(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part) {

		String items() {
			return ItemAttemptsTest.items(course, lesson, part);
		}

		String attempts(Object item) {
			return ItemAttemptsTest.attempts(course, lesson, part, item);
		}
	}

	private Tree tree(UUID teacher, String courseTitle, String instruction, String target) {
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID lesson = createLesson(teacher, course, "Present Simple", 1);
		return new Tree(teacher, course, lesson, createPart(teacher, lesson, "Warm-up", 1));
	}

	private UUID gapItem(Tree tree, String title, int position) {
		return createGapFillItem(tree.teacher(), tree.part(), title, position, 1, gap("cat"));
	}

	/** Every item row with its limit, for comparing before and after. */
	private List<String> itemRows() {
		return jdbc.sql("""
				select concat_ws('|', id, part_id, coalesce(max_attempts::text, '<null>'), teacher_only, version,
				                 position, title, payload::text, updated_at)
				from items order by id
				""")
				.query(String.class)
				.list();
	}

	private String itemRow(UUID item) {
		return itemRows().stream().filter(row -> row.startsWith(item.toString())).findFirst().orElseThrow();
	}

	private static void expectError(Response response, int status, String code) {
		response.then().statusCode(status).body("code", equalTo(code));
	}

	private static void expectPlainError(Response response, int status, String code) {
		expectError(response, status, code);
		response.then().body("$", not(hasKey("errors")));
	}

	private static void expectFieldError(Response response, String code) {
		response.then().statusCode(400)
				.body("code", equalTo("VALIDATION_FAILED"))
				.body("errors", equalTo(List.of(Map.of("field", "maxAttempts", "code", code))));
	}

	/** 200 with the item, exactly its properties and the given limit. */
	private static void expectItem(Response response, UUID item, Integer maxAttempts) {
		response.then().statusCode(200).body("id", equalTo(item.toString())).body("$", hasKey("maxAttempts"));
		assertEquals(ITEM_PROPERTIES, response.<Map<String, Object>>path("$").keySet());
		assertEquals(maxAttempts, response.<Integer>path("maxAttempts"), response.asString());
	}

	private static Instant instant(Response response, String path) {
		return Instant.parse(response.path(path));
	}

	@Test
	@DisplayName("[items/R12-S1] Set, lower and clear the limit of an English and a Russian item")
	void setLowerAndClearTheLimitOfAnEnglishAndARussianItem() {
		// given teacher A with "Cats" and "Dogs" in an English part and a true-false item in a Russian part, created at T, and another teacher's limited item
		Instant created = Instant.now(clock);
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		Tree english = tree(teacherId, "English B1", "en", "en");
		Tree russian = tree(teacherId, "Русский язык", "ru", null);
		UUID cats = gapItem(english, "Cats", 1);
		UUID dogs = gapItem(english, "Dogs", 2);
		UUID russianItem = createItem(teacherId, russian.part(), "true-false", "Верно или нет",
				"{\"statements\": [{\"text\": \"Москва река.\", \"answer\": \"false\"}]}", 1, 1);
		Tree other = tree(createTeacher("b@example.com", TEACHER_PASSWORD), "English B2", "en", "en");
		UUID foreign = gapItem(other, "Cats", 1);
		setMaxAttempts(foreign, 7);
		String foreignRow = itemRow(foreign);
		TestClient teacher = loggedInAs("a@example.com");

		List<Executable> checks = new ArrayList<>();
		for (Map.Entry<UUID, Tree> target : List.of(Map.entry(cats, english), Map.entry(russianItem, russian))) {
			UUID item = target.getKey();
			Tree tree = target.getValue();
			String path = tree.attempts(item);
			Object payload = JSON.readValue(readItem(item).payload(), Object.class);
			String title = readItem(item).title();

			// when teacher A sends PUT 3, PUT 3, PUT 1, DELETE, DELETE, an hour apart, listing after the third and at the end
			List<Response> responses = new ArrayList<>();
			List<Instant> times = new ArrayList<>();
			Response listedInside = null;
			for (Integer value : Arrays.asList(3, 3, 1, null, null)) {
				testClock().advance(HOUR);
				times.add(Instant.now(clock));
				responses.add(value == null ? teacher.delete(path) : teacher.put(path, limit(value)));
				if (responses.size() == 3) {
					listedInside = teacher.get(tree.items());
				}
			}
			Response listedEnd = teacher.get(tree.items());
			Response third = listedInside;

			// then the five responses are 200 with the item, the limit 3, 3, 1, null, null and only updatedAt moving
			List<Integer> values = Arrays.asList(3, 3, 1, null, null);
			for (int i = 0; i < responses.size(); i++) {
				Response response = responses.get(i);
				int index = i;
				checks.add(() -> {
					expectItem(response, item, values.get(index));
					response.then().body("version", equalTo(1)).body("title", equalTo(title))
							.body("position", equalTo(1));
					assertEquals(payload, response.<Object>path("payload"));
					assertEquals(created, instant(response, "createdAt"));
					assertEquals(times.get(index), instant(response, "updatedAt"));
				});
			}
			// and each list shows the value of the last call before it
			checks.add(
					() -> assertEquals(Integer.valueOf(1), third.<Integer>path("[0].maxAttempts"), third.asString()));
			checks.add(() -> {
				listedEnd.then().statusCode(200).body("[0]", hasKey("maxAttempts"));
				assertNull(listedEnd.<Integer>path("[0].maxAttempts"));
			});
		}

		// and "Dogs" keeps no limit and T, as do the part, the lesson and the course, and the other teacher's item
		checks.add(() -> assertNull(storedMaxAttempts(dogs)));
		checks.add(() -> assertEquals(created, readItem(dogs).updatedAt()));
		for (Tree tree : List.of(english, russian)) {
			checks.add(() -> assertEquals(created, readPartUpdatedAt(tree.part())));
			checks.add(() -> assertEquals(created, readLessonUpdatedAt(tree.lesson())));
			checks.add(() -> assertEquals(created, readCourse(tree.course()).updatedAt()));
		}
		checks.add(() -> assertEquals(foreignRow, itemRow(foreign)));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R12-S2] Only a whole number from 1 to 10 is accepted")
	void onlyAWholeNumberFromOneToTenIsAccepted() {
		// given an item with the limit 4 at T, a second limited item in the part, and the clock advanced by one hour
		Tree tree = tree(createTeacher("a@example.com", TEACHER_PASSWORD), "English B1", "en", "en");
		UUID item = gapItem(tree, "Cats", 1);
		UUID bystander = gapItem(tree, "Dogs", 2);
		setMaxAttempts(item, 4);
		setMaxAttempts(bystander, 6);
		String bystanderRow = itemRow(bystander);
		TestClient teacher = loggedInAs("a@example.com");
		String path = tree.attempts(item);
		testClock().advance(HOUR);

		// when teacher A sends 1 and 10, then each refused body, then a last one with extra properties and a query
		Response one = teacher.put(path, limit(1));
		Integer storedOne = storedMaxAttempts(item);
		Response ten = teacher.put(path, limit(10));
		Integer storedTen = storedMaxAttempts(item);
		String afterTen = itemRow(item);
		testClock().advance(HOUR);

		List<String> rows = new ArrayList<>();
		Map<String, Response> refused = new LinkedHashMap<>();
		Map<String, String> codes = new LinkedHashMap<>();
		for (String body : List.of(limit(0), limit(11), limit(-1))) {
			codes.put(body, "INVALID_FORMAT");
		}
		for (String body : List.of("{}", "{\"maxAttempts\": null}")) {
			codes.put(body, "REQUIRED");
		}
		for (String value : List.of("3.0", "3.5", "\"3\"", "true", "[]", "{}", "99999999999999")) {
			codes.put("{\"maxAttempts\": " + value + "}", "INVALID_TYPE");
		}
		codes.keySet().forEach(body -> {
			refused.put(body, teacher.put(path, body));
			rows.add(itemRow(item));
		});
		List<Response> malformed = new ArrayList<>();
		malformed.add(teacher.put(path));
		rows.add(itemRow(item));
		for (String body : List.of("{", "[]", "null")) {
			malformed.add(teacher.put(path, body));
			rows.add(itemRow(item));
		}
		Response plain = teacher.put(path, "text/plain", limit(2));
		rows.add(itemRow(item));
		Response last = teacher.put(path + "?maxAttempts=9&maxAttempts=x",
				"{\"maxAttempts\": 5, \"version\": 9, \"extra\": true}");

		// then 1 and 10 are 200 and stored
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> expectItem(one, item, 1));
		checks.add(() -> assertEquals(1, storedOne));
		checks.add(() -> expectItem(ten, item, 10));
		checks.add(() -> assertEquals(10, storedTen));
		// and every refused body has its code
		refused.forEach((body, response) -> checks.add(() -> expectFieldError(response, codes.get(body))));
		malformed.forEach(response -> checks.add(() -> expectPlainError(response, 400, "MALFORMED_REQUEST")));
		checks.add(() -> expectError(plain, 415, "UNSUPPORTED_MEDIA_TYPE"));
		// and none of them changes the item
		checks.add(() -> rows.forEach(row -> assertEquals(afterTen, row)));
		// and the last is 200 with 5 and version 1
		checks.add(() -> {
			expectItem(last, item, 5);
			last.then().body("version", equalTo(1));
		});
		checks.add(() -> assertEquals(5, storedMaxAttempts(item)));
		checks.add(() -> assertEquals(1, readItem(item).version()));
		checks.add(() -> assertEquals(bystanderRow, itemRow(bystander)));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R12-S3] A type that is not checked automatically has no limit")
	void aTypeThatIsNotCheckedAutomaticallyHasNoLimit() {
		// given teacher A with one item of each such type, all at T, and the clock advanced by one hour
		Instant created = Instant.now(clock);
		Tree tree = tree(createTeacher("a@example.com", TEACHER_PASSWORD), "English B1", "en", "en");
		Map<String, UUID> byType = new LinkedHashMap<>();
		for (String type : List.of("theory", "link", "video", "image", "audio", "embed", "wordlist", "free-text",
				"voice-recording", "photo-answer")) {
			byType.put(type, createItem(tree.teacher(), tree.part(), type, "{\"text\": \"One\"}", byType.size() + 1));
		}
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(HOUR);

		// when teacher A sends the PUT and then the DELETE to each
		Map<String, Response> puts = new LinkedHashMap<>();
		Map<String, Response> deletes = new LinkedHashMap<>();
		byType.forEach((type, item) -> {
			puts.put(type, teacher.put(tree.attempts(item), limit(2)));
			deletes.put(type, teacher.delete(tree.attempts(item)));
		});

		// then every PUT is INVALID_FORMAT, every DELETE is 200 with no limit, and each item keeps T and no limit
		List<Executable> checks = new ArrayList<>();
		byType.forEach((type, item) -> {
			checks.add(() -> expectFieldError(puts.get(type), "INVALID_FORMAT"));
			checks.add(() -> {
				Response deleted = deletes.get(type);
				expectItem(deleted, item, null);
				deleted.then().body("type", equalTo(type));
				assertEquals(created, instant(deleted, "updatedAt"));
			});
			checks.add(() -> assertNull(storedMaxAttempts(item)));
			checks.add(() -> assertEquals(created, readItem(item).updatedAt()));
		});
		assertAll(checks);
	}

	/** Two courses of one teacher, each with a lesson, a part and a limited gap-fill item. */
	private record Owned(
			Tree first,
			UUID firstItem,
			Tree second,
			UUID secondItem) {
	}

	private Owned owned(UUID teacher) {
		Tree first = tree(teacher, "English B1", "en", "en");
		Tree second = tree(teacher, "English B2", "en", "en");
		UUID firstItem = gapItem(first, "Cats", 1);
		UUID secondItem = gapItem(second, "Dogs", 1);
		setMaxAttempts(firstItem, 2);
		setMaxAttempts(secondItem, 2);
		return new Owned(first, firstItem, second, secondItem);
	}

	@Test
	@DisplayName("[items/R12-S4] Only the owning teacher reaches the limit, and the checks keep their order")
	void onlyTheOwningTeacherReachesTheLimitAndTheChecksKeepTheirOrder() {
		// given teacher A and teacher B, each with two courses of limited items, B also with a theory item, a student, an admin and no session
		Owned a = owned(createTeacher("a@example.com", TEACHER_PASSWORD));
		Owned b = owned(createTeacher("b@example.com", TEACHER_PASSWORD));
		UUID bTheory = createItem(b.first().teacher(), b.first().part(), "theory", "{\"text\": \"Rule\"}", 2);
		assignedStudent(a.first().teacher(), a.first().course(), "Anna", "anna@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient admin = loggedInAdmin();
		TestClient anonymous = newClient();
		anonymous.get("/api/teacher/courses");
		TestClient teacherA = loggedInAs("a@example.com");
		TestClient teacherB = loggedInAs("b@example.com");
		Tree a1 = a.first();
		Tree b1 = b.first();
		UUID aItem = a.firstItem();
		String own = a1.attempts(aItem);
		List<String> before = itemRows();
		testClock().advance(HOUR);

		List<String> foreignForB = List.of(own,
				attempts(b1.course(), b1.lesson(), b1.part(), aItem),
				attempts(b1.course(), b1.lesson(), a1.part(), aItem),
				attempts(b1.course(), a1.lesson(), a1.part(), aItem));
		List<String> badForA = new ArrayList<>();
		List<String> malformed = new ArrayList<>();
		UUID unknown = UUID.randomUUID();
		badForA.add(attempts(unknown, a1.lesson(), a1.part(), aItem));
		badForA.add(attempts(a1.course(), unknown, a1.part(), aItem));
		badForA.add(attempts(a1.course(), a1.lesson(), unknown, aItem));
		badForA.add(attempts(a1.course(), a1.lesson(), a1.part(), unknown));
		// own ids that do not belong together, at each level
		Tree a2 = a.second();
		badForA.add(attempts(a2.course(), a1.lesson(), a1.part(), aItem));
		badForA.add(attempts(a1.course(), a2.lesson(), a2.part(), a.secondItem()));
		badForA.add(attempts(a1.course(), a1.lesson(), a2.part(), a.secondItem()));
		badForA.add(attempts(a1.course(), a1.lesson(), a1.part(), a.secondItem()));
		malformed.add(attempts("abc", a1.lesson(), a1.part(), aItem));
		malformed.add(attempts(a1.course(), "abc", a1.part(), aItem));
		malformed.add(attempts(a1.course(), a1.lesson(), "abc", aItem));
		malformed.add(a1.attempts("abc"));
		String body = limit(3);

		// when each sends the PUT and the DELETE, teacher A also an invalid body and B's theory item
		List<Response> forbidden = List.of(student.put(own, body), student.delete(own), admin.put(own, body),
				admin.delete(own));
		List<Response> unauthenticated = List.of(anonymous.put(own, body), anonymous.delete(own));
		List<Response> notFound = new ArrayList<>();
		for (String path : foreignForB) {
			notFound.add(teacherB.put(path, body));
			notFound.add(teacherB.delete(path));
		}
		List<String> all = new ArrayList<>(badForA);
		all.addAll(malformed);
		for (String path : all) {
			notFound.add(teacherA.put(path, body));
			notFound.add(teacherA.delete(path));
		}
		notFound.add(teacherA.put(a1.attempts("abc"), limit(0)));
		notFound.add(teacherA.put(b1.attempts(bTheory), limit(2)));
		Response invalidForeign = teacherA.put(b1.attempts(b.firstItem()), limit(0));

		// then 403, 401, 400 for the invalid body with B's ids, 404 without errors for the rest, and nothing changes
		List<Executable> checks = new ArrayList<>();
		forbidden.forEach(response -> checks.add(() -> expectPlainError(response, 403, "FORBIDDEN")));
		unauthenticated.forEach(response -> checks.add(() -> expectPlainError(response, 401, "UNAUTHENTICATED")));
		checks.add(() -> expectFieldError(invalidForeign, "INVALID_FORMAT"));
		notFound.forEach(response -> checks.add(() -> expectPlainError(response, 404, "NOT_FOUND")));
		checks.add(() -> assertEquals(before, itemRows()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R12-S6] Other writes keep the limit, and an add never sets one")
	void otherWritesKeepTheLimitAndAnAddNeverSetsOne() {
		// given an item with the limit 3 beside another one, and two own parts, lessons and courses of the same pair
		Tree tree = tree(createTeacher("a@example.com", TEACHER_PASSWORD), "English B1", "en", "en");
		UUID item = gapItem(tree, "Cats", 1);
		UUID neighbour = gapItem(tree, "Dogs", 2);
		setMaxAttempts(item, 3);
		UUID part2 = createPart(tree.teacher(), tree.lesson(), "Reading", 2);
		UUID lesson2 = createLesson(tree.teacher(), tree.course(), "Past Simple", 2);
		UUID lessonPart = createPart(tree.teacher(), lesson2, "Writing", 1);
		Tree course2 = tree(tree.teacher(), "English B2", "en", "en");
		TestClient teacher = loggedInAs("a@example.com");
		String path = tree.items() + "/" + item;

		// when teacher A edits, hints, hides, shows, moves it everywhere and adds an item that names a limit
		Map<String, Response> responses = new LinkedHashMap<>();
		responses.put("edit", teacher.patch(path, Map.of("version", 1, "title", "Kittens", "payload",
				gapFillPayload(gap("kitten")))));
		responses.put("hint", teacher.put(path + "/hint", Map.of("text", "Think.")));
		responses.put("hide", teacher.put(path + "/teacher-only"));
		responses.put("show", teacher.delete(path + "/teacher-only"));
		responses.put("position", teacher.patch(path + "/position", Map.of("position", 2)));
		responses.put("part", teacher.post(path + "/move", target(tree.course(), tree.lesson(), part2)));
		responses.put("lesson", teacher.post(items(tree.course(), tree.lesson(), part2) + "/" + item + "/move",
				target(tree.course(), lesson2, lessonPart)));
		responses.put("course", teacher.post(items(tree.course(), lesson2, lessonPart) + "/" + item + "/move",
				target(course2.course(), course2.lesson(), course2.part())));
		Response added = teacher.post(tree.items(),
				Map.of("type", "gap-fill", "payload", gapFillPayload(gap("cat")), "maxAttempts", 7));

		// then every response for the item shows 3, and the add is 201 with the default 3, not the 7 of the body
		List<Executable> checks = new ArrayList<>();
		responses.forEach((name, response) -> checks.add(() -> {
			assertEquals(200, response.statusCode(), name + " " + response.asString());
			assertEquals(Integer.valueOf(3), response.<Integer>path("maxAttempts"), name);
		}));
		checks.add(() -> assertEquals(3, storedMaxAttempts(item)));
		checks.add(() -> assertNull(storedMaxAttempts(neighbour)));
		checks.add(() -> {
			added.then().statusCode(201).body("$", hasKey("maxAttempts"));
			assertEquals(Integer.valueOf(3), added.<Integer>path("maxAttempts"), added.asString());
			assertEquals(3, storedMaxAttempts(UUID.fromString(added.path("id"))));
		});
		assertTrue(countItems(course2.part()) == 1, "the item reached the other course");
		assertAll(checks);
	}

	private static Map<String, String> target(UUID course, UUID lesson, UUID part) {
		return Map.of("targetCourseId", course.toString(), "targetLessonId", lesson.toString(), "targetPartId",
				part.toString());
	}
}
