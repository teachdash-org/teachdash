package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.slf4j.LoggerFactory;

import com.teachdash.answers.support.AnswerCheckApiTest;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.OverLimitBodies;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R30: what a check refuses, in which order, and that no answer text reaches the log. */
class AnswerCheckRefusalTest extends AnswerCheckApiTest {

	private static final String TEACHER = "a@example.com";

	private static final String BROKEN = "{\"answer\":";

	private static final String VALID = "{\"answer\": [\"cat\"]}";

	private static final String NOT_CHECKABLE = "409 ITEM_NOT_CHECKABLE";

	private static final String MALFORMED = "400 MALFORMED_REQUEST";

	/** Every response is the given outcome. */
	private static List<Executable> outcomes(String expected, List<Response> responses) {
		List<Executable> checks = new ArrayList<>();
		for (Response response : responses) {
			checks.add(() -> assertOutcome(expected, response));
		}
		return checks;
	}

	/** Every response is one 404 NOT_FOUND with no errors property, the bodies equal but for the path. */
	private static List<Executable> oneNotFound(List<Response> responses) {
		List<Executable> checks = outcomes(OverLimitBodies.NOT_FOUND, responses);
		checks.add(() -> {
			Set<JsonNode> bodies = new LinkedHashSet<>();
			for (Response response : responses) {
				assertEquals(404, response.statusCode(), response.asString());
				bodies.add(bodyOf(response));
			}
			assertEquals(1, bodies.size(), bodies.toString());
		});
		return checks;
	}

	@Test
	@DisplayName("[answers/R30-S7] A photo or voice item cannot be checked")
	void aPhotoOrVoiceItemCannotBeChecked() {
		// given teacher A with a photo-answer item and a voice-recording item of an own course
		Open open = openItem("photo-answer", "Photo", PHOTO_PAYLOAD);
		UUID voice = untitledVoiceItem(open.teacher(), open.part(), 2);
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A sends to each the four bodies, the broken JSON and 65537 bytes
		List<Response> refused = new ArrayList<>();
		List<Response> broken = new ArrayList<>();
		List<Response> over = new ArrayList<>();
		for (UUID item : List.of(open.item(), voice)) {
			for (String body : List.of("{\"answer\": {\"mediaId\": \"x\"}}", "{}", "{\"answer\": null}",
					"{\"answer\": \"x\"}")) {
				refused.add(checkRaw(teacher, open.course(), open.lesson(), item, body));
			}
			broken.add(checkRaw(teacher, open.course(), open.lesson(), item, BROKEN));
			over.add(checkRaw(teacher, open.course(), open.lesson(), item, OverLimitBodies.over(VALID)));
		}

		// then the four are 409 with no errors, the broken JSON 400 and the large body 413
		List<Executable> checks = outcomes(NOT_CHECKABLE, refused);
		checks.addAll(outcomes(MALFORMED, broken));
		checks.addAll(outcomes(OverLimitBodies.TOO_LARGE, over));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R30-S8] An item that takes no answer is not found")
	void anItemThatTakesNoAnswerIsNotFound() {
		// given teacher A with a lesson holding a theory, an embed, a link and a gap-fill item
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"));
		List<UUID> others = new ArrayList<>();
		int position = 2;
		for (String type : List.of("theory", "embed", "link")) {
			others.add(createItem(open.teacher(), open.part(), type, allTypePayloads().get(type), position++, type));
		}
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A checks the three bodies on each of the first three and a valid one on the gap-fill
		List<Response> refused = new ArrayList<>();
		for (UUID item : others) {
			for (String body : List.of(VALID, BROKEN, OverLimitBodies.over(VALID))) {
				refused.add(checkRaw(teacher, open.course(), open.lesson(), item, body));
			}
		}
		Response allowed = checkRaw(teacher, open.course(), open.lesson(), open.item(), VALID);

		// then the nine are one 404 and the last is 200
		List<Executable> checks = oneNotFound(refused);
		checks.add(() -> assertEquals(9, refused.size()));
		checks.add(() -> assertOutcome("200", allowed));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R30-S9] Another teacher's item and wrong or malformed ids are one 404")
	void anotherTeachersItemAndWrongOrMalformedIdsAreOne404() {
		// given teacher A with two courses and three lessons with an item each, and teacher B with their own
		UUID a = createTeacher(TEACHER, TEACHER_PASSWORD);
		UUID b1 = createCourse(a, "English B1", "en", "en");
		UUID greetings = createLesson(a, b1, "Greetings", 1);
		UUID food = createLesson(a, b1, "Food", 2);
		UUID b2 = createCourse(a, "English B2", "en", "en");
		UUID travel = createLesson(a, b2, "Travel", 1);
		UUID own = createGapFillItem(a, createPart(a, greetings, "Hello", 1), "Cats", 1, 1, gap("apple"));
		UUID foodItem = createGapFillItem(a, createPart(a, food, "Fruit", 1), "Apples", 1, 1, gap("bread"));
		UUID travelItem = createGapFillItem(a, createPart(a, travel, "Road", 1), "Trains", 1, 1, gap("train"));
		UUID b = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID grammar = createCourse(b, "Грамматика", "ru", null);
		UUID verb = createLesson(b, grammar, "Глагол", 1);
		UUID verbItem = createGapFillItem(b, createPart(b, verb, "Часть", 1), "Прошедшее", 1, 1, gap("сказал"));
		TestClient teacher = loggedInAs(TEACHER);
		TestClient other = loggedInAs("b@example.com");

		// when teacher A checks through every wrong combination of ids, teacher B checks A's item, and A their own
		List<Response> refused = new ArrayList<>();
		refused.add(checkRaw(teacher, grammar, verb, verbItem, VALID));
		refused.add(checkRaw(teacher, b1, verb, verbItem, VALID));
		refused.add(checkRaw(teacher, b1, greetings, verbItem, VALID));
		refused.add(checkRaw(teacher, grammar, greetings, own, VALID));
		refused.add(checkRaw(teacher, b1, travel, travelItem, VALID));
		refused.add(checkRaw(teacher, b1, greetings, foodItem, VALID));
		for (Object wrong : List.of(UUID.randomUUID(), "abc", "123")) {
			refused.add(checkRaw(teacher, wrong, greetings, own, VALID));
			refused.add(checkRaw(teacher, b1, wrong, own, VALID));
			refused.add(checkRaw(teacher, b1, greetings, wrong, VALID));
		}
		refused.add(checkRaw(other, b1, greetings, own, VALID));
		refused.add(checkRaw(teacher, grammar, verb, verbItem, BROKEN));
		refused.add(checkRaw(teacher, grammar, verb, verbItem, OverLimitBodies.over(VALID)));
		Response allowed = checkRaw(teacher, b1, greetings, own, VALID);

		// then the own item is 200, every other is one 404 and no body holds a title or an accepted answer
		List<Executable> checks = oneNotFound(refused);
		for (Response response : refused) {
			checks.add(() -> {
				for (String stored : List.of("English B1", "English B2", "Greetings", "Food", "Travel", "Cats",
						"Apples", "Trains", "Грамматика", "Глагол", "Прошедшее", "apple", "bread", "train",
						"сказал", "Hello", "Fruit", "Road", "Часть")) {
					assertFalse(response.asString().contains(stored), stored + " in " + response.asString());
				}
			});
		}
		checks.add(() -> assertOutcome("200", allowed));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R30-S12] Only a teacher's own session with a CSRF token is served")
	void onlyATeachersOwnSessionWithACsrfTokenIsServed() {
		// given teacher A with an item and a student, an admin, no session, and teacher B deactivated by the admin
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"));
		UUID b = createTeacher("b@example.com", TEACHER_PASSWORD);
		Open bOpen = openGapFillFor(b, "Грамматика", "ru", null, "Борис", "boris@example.com", "Глагол",
				gap("сказал"));
		createAdmin("admin@example.com", "admin-password-1");
		TestClient teacher = loggedInAs(TEACHER);
		TestClient student = loggedInAs("anna@example.com");
		TestClient admin = loggedInAs("admin@example.com");
		TestClient teacherB = loggedInAs("b@example.com");
		teacherB.get("/api/me").then().statusCode(200);
		admin.post("/api/admin/teachers/" + b + "/deactivate").then().statusCode(204);

		// when each of them checks, and then teacher A checks the item
		Response byStudent = checkRaw(student, open.course(), open.lesson(), open.item(), VALID);
		Response byAdmin = checkRaw(admin, open.course(), open.lesson(), open.item(), VALID);
		Response noCsrf = checkRaw(loggedInAs(TEACHER).withoutCsrfHeader(), open.course(), open.lesson(),
				open.item(), VALID);
		Response noSession = checkRaw(newClient(), open.course(), open.lesson(), open.item(), VALID);
		Response deactivated = checkRaw(teacherB, bOpen.course(), bOpen.lesson(), bOpen.item(), VALID);
		Response allowed = checkRaw(teacher, open.course(), open.lesson(), open.item(), VALID);

		// then the refusals are 403 and 401 and the last check is 200
		assertAll(
				() -> assertOutcome("403 FORBIDDEN", byStudent),
				() -> assertOutcome("403 FORBIDDEN", byAdmin),
				() -> assertOutcome("403 CSRF_INVALID", noCsrf),
				() -> assertOutcome("401 UNAUTHENTICATED", noSession),
				() -> assertOutcome("401 UNAUTHENTICATED", deactivated),
				() -> assertOutcome("200", allowed));
	}

	@Test
	@DisplayName("[answers/R30-S13] A body over 64 KiB is refused after the lookup")
	void aBodyOver64KiBIsRefusedAfterTheLookup() {
		// given teacher A with a gap-fill item
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"));
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A sends 65536 bytes, 65537 bytes and 65537 bytes to an unknown item
		Response atLimit = checkRaw(teacher, open.course(), open.lesson(), open.item(),
				OverLimitBodies.pad(VALID, OverLimitBodies.LIMIT));
		Response over = checkRaw(teacher, open.course(), open.lesson(), open.item(), OverLimitBodies.over(VALID));
		Response unknown = checkRaw(teacher, open.course(), open.lesson(), UUID.randomUUID(),
				OverLimitBodies.over(VALID));

		// then 200, 413 with limitBytes and no errors, and 404
		assertAll(
				() -> assertOutcome("200", atLimit),
				() -> assertOutcome(OverLimitBodies.TOO_LARGE, over),
				() -> assertOutcome(OverLimitBodies.NOT_FOUND, unknown));
	}

	@Test
	@DisplayName("[answers/R30-S14] A bad body is refused as the student's submit refuses it")
	void aBadBodyIsRefusedAsTheStudentsSubmitRefusesIt() {
		// given teacher A with a gap-fill item and a matching item
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"), gap("mat"));
		UUID matching = createItem(open.teacher(), open.part(), "matching", "Pairs", MatchingPayloads.json(
				MatchingPayloads.payload(MatchingPayloads.pair("Anna", "chess"),
						MatchingPayloads.pair("Ben", "swimming"))),
				2, 1);
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A sends each body to the gap-fill item and the repeated right to the matching item
		List<Response> malformed = new ArrayList<>();
		for (String body : List.of(BROKEN, "{\"answer\":[\"a\",\"b\"]} xyz")) {
			malformed.add(checkRaw(teacher, open.course(), open.lesson(), open.item(), body));
		}
		List<Response> required = new ArrayList<>();
		for (String body : List.of("", "null", "{}", "{\"answer\": null}")) {
			required.add(checkRaw(teacher, open.course(), open.lesson(), open.item(), body));
		}
		List<Response> invalid = new ArrayList<>();
		for (String answer : List.of("[\"a\"]", "[\"a\", \"b\", \"c\"]", "[\"a\", null]", "\"ab\"",
				"[\"a\\u0000\", \"b\"]")) {
			invalid.add(check(teacher, open, open.item(), answer));
		}
		Response extra = checkRaw(teacher, open.course(), open.lesson(), open.item(),
				"{\"answer\": [\"cat\", \"mat\"], \"extra\": 1}");
		Response plain = teacher.post(checkPath(open.course(), open.lesson(), open.item()), "text/plain",
				"{\"answer\": [\"cat\", \"mat\"]}");
		Response repeated = check(teacher, open, matching, "[\"chess\", \"chess\"]");

		// then each is refused as the submit refuses it and the two valid bodies are 200
		List<Executable> checks = outcomes(MALFORMED, malformed);
		for (Response response : required) {
			checks.add(() -> assertErrors(response, errors("answer", "REQUIRED")));
		}
		List<String[]> codes = List.of(
				new String[] { "answer", "TOO_SHORT" },
				new String[] { "answer", "TOO_LONG" },
				new String[] { "answer[1]", "REQUIRED" },
				new String[] { "answer", "INVALID_TYPE" },
				new String[] { "answer[0]", "INVALID_FORMAT" });
		for (int i = 0; i < codes.size(); i++) {
			Response response = invalid.get(i);
			String[] code = codes.get(i);
			checks.add(() -> assertErrors(response, errors(code)));
		}
		checks.add(() -> assertOutcome("200", extra));
		checks.add(() -> assertOutcome("200", plain));
		checks.add(() -> assertErrors(repeated, errors("answer[1]", "INVALID_FORMAT")));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R30-S16] No answer text reaches the log")
	void noAnswerTextReachesTheLog() {
		// given teacher A with a gap-fill item "секретныйключ", teacher B with an item, and the log captured
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("секретныйключ"));
		UUID b = createTeacher("b@example.com", TEACHER_PASSWORD);
		Open bOpen = openGapFillFor(b, "Грамматика", "ru", null, "Борис", "boris@example.com", "Глагол",
				gap("сказал"));
		TestClient teacher = loggedInAs(TEACHER);
		String marker = "answer-check-capture-" + UUID.randomUUID();

		try (LogCapture capture = new LogCapture()) {
			LoggerFactory.getLogger(AnswerCheckRefusalTest.class).info(marker);

			// when teacher A checks a wrong answer, a long string, a broken JSON and an answer on B's item
			Response wrong = check(teacher, open, open.item(), "[\"секретныйответ\"]");
			Response tooLong = check(teacher, open, open.item(), "\"" + "badsecret".repeat(201) + "\"");
			Response broken = checkRaw(teacher, open.course(), open.lesson(), open.item(),
					"{\"answer\": [\"brokensecret\"");
			Response foreign = check(teacher, bOpen, bOpen.item(), "[\"secretanswer3\"]");

			// then 200, 400, 400 and 404, and the captured log holds no answer and no payload text
			String log = capture.text();
			assertAll(
					() -> assertEquals(200, wrong.statusCode(), wrong.asString()),
					() -> assertEquals(400, tooLong.statusCode(), tooLong.asString()),
					() -> assertEquals(400, broken.statusCode(), broken.asString()),
					() -> assertEquals(404, foreign.statusCode(), foreign.asString()),
					() -> assertTrue(log.contains(marker), "the capture is empty"),
					() -> {
						for (String text : List.of("секретныйответ", "badsecret", "brokensecret", "secretanswer3",
								"секретныйключ", "Fill: ", "сказал")) {
							assertFalse(log.contains(text), "The log holds " + text);
						}
					});
		}
	}
}
