package com.teachdash.groups.api;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

import io.restassured.response.Response;

import com.teachdash.groups.support.GroupResultsApiTest;
import com.teachdash.support.TestClient;

/** groups R7: the results of a lesson per item. */
class GroupLessonResultsTest extends GroupResultsApiTest {

	@Test
	@DisplayName("[groups/R7-S1] An English lesson over two parts gives all four counts with the exact properties")
	void anEnglishLessonOverTwoPartsGivesAllFourCounts() {
		// given teacher A's lesson "Greetings" over two parts and a group of four members with stored results
		Greetings g = greetings();

		// when teacher A reads the results of "Greetings" for the group
		Response response = g.teacher().get(resultsPath(g.group(), g.lesson()));

		// then the response is 200, no-store, with exactly these members and items in order
		assertBody(results(4, 4,
				item(g.cats(), g.warmUp(), "gap-fill", "Cats", 2, 1, 0, 1),
				item(g.freeText(), g.warmUp(), "free-text", null, 1, 1, 1, 1),
				item(g.room(), g.practice(), "photo-answer", "Room", 0, 0, 1, 3)), response);
	}

	@Test
	@DisplayName("[groups/R7-S2] A Russian lesson counts a Cyrillic gap-fill answered correctly and wrongly")
	void aRussianLessonCountsACyrillicGapFill() {
		// given teacher A with a Russian course, the gap-fill item "Лес" and "Анна" correct, "Борис" wrong
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Природа", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID item = createGapFillItem(teacher, part, "Лес", 1, 1, gap("ёлка"));
		UUID group = insertGroup(teacher, "Утро");
		UUID anna = openMember(teacher, group, course, lesson, "Анна", "anna@example.com");
		UUID boris = openMember(teacher, group, course, lesson, "Борис", "boris@example.com");
		createAnswer(anna, item, CORRECT, "[\"ёлка\"]");
		createAnswer(boris, item, WRONG, "[\"ель\"]");
		addNoise(teacher, course, lesson, item, anna, boris);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads the results of the lesson for the group
		Response response = client.get(resultsPath(group, lesson));

		// then the response is 200 with these counts and no name or answer text
		assertBody(results(2, 2, item(item, part, "gap-fill", "Лес", 1, 1, 0, 0)), response);
		String body = response.asString();
		for (String secret : List.of("Анна", "Борис", "ёлка", "ель")) {
			assertFalse(body.contains(secret), body);
		}
	}

	@Test
	@DisplayName("[groups/R7-S3] A verdict moves an answer and an item edit does not re-check one")
	void aVerdictMovesAnAnswerAndAnEditDoesNotRecheck() {
		// given teacher A with "Anna", a waiting free-text "Essay" and a correct gap-fill "Cats"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID essay = createFreeText(teacher, part, "Essay", 1);
		UUID cats = createCats(teacher, part, "Cats", 2);
		UUID group = insertGroup(teacher, "Morning");
		UUID anna = openMember(teacher, group, course, lesson, "Anna", "anna@example.com");
		createAnswer(anna, essay, UNCHECKED, "[\"My day\"]");
		createAnswer(anna, cats, CORRECT, "[\"cat\"]");
		addNoise(teacher, course, lesson, cats, anna);
		TestClient client = loggedInAs("a@example.com");
		String submittedAt = readAnswer(anna, essay).submittedAt().toString();

		// when teacher A reads, sets the verdict wrong on "Essay", edits "Cats" and reads again
		Response first = client.get(resultsPath(group, lesson));
		Response verdict = client.put(
				"/api/teacher/courses/" + course + "/students/" + anna + "/lessons/" + lesson + "/items/" + essay
						+ "/answer/verdict",
				"{\"result\": \"wrong\", \"submittedAt\": \"" + submittedAt + "\"}");
		Response edit = client.patch(itemUrl(course, lesson, part, cats),
				Map.of("version", 1, "title", "Lions", "payload", gapFillPayload(gap("lion"))));
		Response second = client.get(resultsPath(group, lesson));

		// then the first counts are waiting and correct, the edit is 200 and the second keeps the stored result
		assertBody(results(1, 1,
				item(essay, part, "free-text", "Essay", 0, 0, 1, 0),
				item(cats, part, "gap-fill", "Cats", 1, 0, 0, 0)), first);
		assertEquals(204, verdict.statusCode(), verdict.asString());
		assertEquals(200, edit.statusCode(), edit.asString());
		assertBody(results(1, 1,
				item(essay, part, "free-text", "Essay", 0, 1, 0, 0),
				item(cats, part, "gap-fill", "Lions", 1, 0, 0, 0)), second);
	}

	@Test
	@DisplayName("[groups/R7-S4] A teacher-only item is left out until shown, and a deleted item is gone")
	void aTeacherOnlyItemIsLeftOutAndADeletedItemIsGone() {
		// given a group of one member with the answered items "Cats", "Dogs" and "Age"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID cats = createCats(teacher, part, "Cats", 1);
		UUID dogs = createCats(teacher, part, "Dogs", 2);
		UUID age = createCats(teacher, part, "Age", 3);
		UUID group = insertGroup(teacher, "Morning");
		UUID anna = openMember(teacher, group, course, lesson, "Anna", "anna@example.com");
		createAnswer(anna, cats, CORRECT, "[\"cat\"]");
		createAnswer(anna, dogs, WRONG, "[\"dog\"]");
		createAnswer(anna, age, CORRECT, "[\"cat\"]");
		addNoise(teacher, course, lesson, age, anna);
		TestClient client = loggedInAs("a@example.com");

		// when "Cats" is hidden and the results read, then "Cats" is shown, "Dogs" deleted and the results read
		Response hide = client.put(itemUrl(course, lesson, part, cats) + "/teacher-only");
		Response first = client.get(resultsPath(group, lesson));
		Response show = client.delete(itemUrl(course, lesson, part, cats) + "/teacher-only");
		Response delete = client.delete(itemUrl(course, lesson, part, dogs));
		Response second = client.get(resultsPath(group, lesson));

		// then the first has exactly "Dogs" and "Age" and the second exactly "Cats" and "Age"
		assertBody(results(1, 1,
				item(dogs, part, "gap-fill", "Dogs", 0, 1, 0, 0),
				item(age, part, "gap-fill", "Age", 1, 0, 0, 0)), first);
		assertEquals(200, hide.statusCode(), hide.asString());
		assertEquals(200, show.statusCode(), show.asString());
		assertEquals(204, delete.statusCode(), delete.asString());
		assertBody(results(1, 1,
				item(cats, part, "gap-fill", "Cats", 1, 0, 0, 0),
				item(age, part, "gap-fill", "Age", 1, 0, 0, 0)), second);
	}

	@Test
	@DisplayName("[groups/R7-S5] Only current members with the lesson open are counted, and reopening brings them back")
	void onlyCurrentMembersWithTheLessonOpenAreCounted() {
		// given a group with the lesson recorded as open, five members of different kinds and two non-members
		Roster r = roster();

		// when teacher A reads the results, opens the lesson for "Closed" and reads again
		Response first = r.teacher().get(resultsPath(r.group(), r.lesson()));
		Response opened = open(r.teacher(), r.course(), r.closed(), r.lesson());
		Response second = r.teacher().get(resultsPath(r.group(), r.lesson()));

		// then "Closed" is counted only in the second response
		assertBody(results(5, 2, item(r.item(), r.part(), "gap-fill", "Cats", 1, 1, 0, 0)), first);
		assertEquals(204, opened.statusCode(), opened.asString());
		assertBody(results(5, 3, item(r.item(), r.part(), "gap-fill", "Cats", 2, 1, 0, 0)), second);
	}

	@Test
	@DisplayName("[groups/R7-S6] An empty group, a lesson nobody has open and a lesson without counted items")
	void anEmptyGroupALessonNobodyHasOpenAndALessonWithoutCountedItems() {
		// given "Quiz" and "Theory", the empty group and "Morning" with "Theory" open for "Anna" only
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID quiz = createLesson(teacher, course, "Quiz", 1);
		UUID theory = createLesson(teacher, course, "Theory", 2);
		UUID quizPart = createPart(teacher, quiz, "Quiz part", 1);
		UUID quizItem = createCats(teacher, quizPart, "Cats", 1);
		createItem(teacher, createPart(teacher, theory, "Theory part", 1), "theory", "Rule", THEORY, 1, 1);
		UUID empty = insertGroup(teacher, "Empty");
		UUID morning = insertGroup(teacher, "Morning");
		UUID anna = openMember(teacher, morning, course, theory, "Anna", "anna@example.com");
		UUID boris = closedMember(teacher, morning, course, "Boris", "boris@example.com");
		// kept answers of closed members count nowhere
		createAnswer(anna, quizItem, CORRECT, "[\"cat\"]");
		createAnswer(boris, quizItem, WRONG, "[\"dog\"]");
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads "Quiz" for both groups and "Theory" for "Morning"
		Response ofEmpty = client.get(resultsPath(empty, quiz));
		Response ofMorning = client.get(resultsPath(morning, quiz));
		Response ofTheory = client.get(resultsPath(morning, theory));

		// then all three are 200 with zeros, and "Theory" has no items
		assertBody(results(0, 0, item(quizItem, quizPart, "gap-fill", "Cats", 0, 0, 0, 0)), ofEmpty);
		assertBody(results(2, 0, item(quizItem, quizPart, "gap-fill", "Cats", 0, 0, 0, 0)), ofMorning);
		assertBody(results(2, 1), ofTheory);
	}

	@Test
	@Timeout(120)
	@DisplayName("[groups/R7-S7] The results show one state when access changes during the read")
	void theResultsShowOneStateWhenAccessChangesDuringTheRead() throws Exception {
		// given "Анна" correct and "Борис" wrong with the lesson open
		Pair p = annaAndBoris();

		// when teacher A reads while the answers table is locked, and the lesson closes for "Борис" meanwhile
		Response response = readWhileBorisIsClosed(p, resultsPath(p.group(), p.lesson()));

		// then the response shows the state after the close
		assertBody(results(2, 1, item(p.item(), p.part(), "gap-fill", "Кошки", 1, 0, 0, 0)), response);
	}

	@Test
	@DisplayName("[groups/R7-S8] Another teacher's, unknown and malformed ids are one 404")
	void foreignUnknownAndMalformedIdsAreOne404() {
		// given teacher A with "Morning" and "Greetings", and teacher B with "Секрет", "Грамматика" and "Глагол"
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID greetings = createLesson(teacherA, course, "Greetings", 1);
		UUID morning = insertGroup(teacherA, "Morning");
		openMember(teacherA, morning, course, greetings, "Anna", "anna@example.com");
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", null);
		UUID verb = createLesson(teacherB, grammar, "Глагол", 1);
		UUID verbItem = createCats(teacherB, createPart(teacherB, verb, "Часть", 1), "Глагол", 1);
		UUID secret = insertGroup(teacherB, "Секрет");
		UUID gleb = openMember(teacherB, secret, grammar, verb, "Глеб", "gleb@example.com");
		createAnswer(gleb, verbItem, CORRECT, "[\"cat\"]");
		TestClient client = loggedInAs("a@example.com");
		List<List<Object>> pairs = List.of(
				List.of(secret, verb),
				List.of(secret, greetings),
				List.of(morning, verb),
				List.of(UUID.randomUUID(), greetings),
				List.of(morning, UUID.randomUUID()),
				List.of("not-a-uuid", greetings),
				List.of("%20", greetings),
				List.of(morning, "not-a-uuid"),
				List.of(morning, "%20"));

		// when teacher A sends the results and the members request with each pair
		List<Response> responses = new ArrayList<>();
		for (List<Object> pair : pairs) {
			responses.add(client.getWithoutUrlEncoding(resultsPath(pair.get(0), pair.get(1))));
			responses.add(client.getWithoutUrlEncoding(membersPath(pair.get(0), pair.get(1))));
		}

		// then every response is the same 404 without errors, no-store, and names nothing of teacher B
		for (Response response : responses) {
			assertNotFoundResponse(response);
			response.then().header("Cache-Control", containsString("no-store"));
			assertEquals(bodyOf(responses.get(0)), bodyOf(response));
			for (String word : List.of("Секрет", "Глеб", "Грамматика", "Глагол")) {
				assertFalse(response.asString().contains(word), response.asString());
			}
		}
	}

	@Test
	@DisplayName("[groups/R7-S9] Only active teachers read the results and the member list")
	void onlyActiveTeachersReadTheResultsAndTheMemberList() {
		// given teacher A's group and lesson, an admin, a student, teacher A logged in and a client with no session
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID group = insertGroup(teacher, "Morning");
		openMember(teacher, group, course, lesson, "Anna", "anna@example.com");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient anonymous = newClient();

		// when teacher A sends both requests, is deactivated, and everyone sends both with both kinds of ids
		List<Response> active = bothRequests(teacherClient, group, lesson);
		setInactive(teacher);
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		for (List<Object> ids : List.of(List.<Object>of(group, lesson), List.<Object>of("not-a-uuid", "not-a-uuid"))) {
			forbidden.addAll(bothRequests(admin, ids.get(0), ids.get(1)));
			forbidden.addAll(bothRequests(student, ids.get(0), ids.get(1)));
			unauthenticated.addAll(bothRequests(teacherClient, ids.get(0), ids.get(1)));
			unauthenticated.addAll(bothRequests(anonymous, ids.get(0), ids.get(1)));
		}

		// then the active teacher got 200, admin and student 403, the others 401, all no-store
		assertAll(
				() -> active.forEach(response -> assertEquals(200, response.statusCode(), response.asString())),
				() -> forbidden.forEach(response -> assertForbidden(response)),
				() -> unauthenticated.forEach(response -> assertUnauthenticated(response)),
				() -> {
					for (List<Response> responses : List.of(active, forbidden, unauthenticated)) {
						responses.forEach(response -> response.then()
								.header("Cache-Control", containsString("no-store")));
					}
				});
	}

	private static List<Response> bothRequests(TestClient client, Object group, Object lesson) {
		return List.of(client.get(resultsPath(group, lesson)), client.get(membersPath(group, lesson)));
	}
}
