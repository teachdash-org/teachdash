package com.teachdash.groups.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.slf4j.LoggerFactory;

import io.restassured.response.Response;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;

import com.teachdash.groups.support.GroupResultsApiTest;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.support.TestClient;

/** groups R8: the summary of each member's work on a lesson. */
class GroupLessonMembersTest extends GroupResultsApiTest {

	@Test
	@DisplayName("[groups/R8-S1] Each member's counts have the exact properties and add up to the item results")
	void eachMembersCountsAddUpToTheItemResults() {
		// given the setup of groups/R7-S1
		Greetings g = greetings();

		// when teacher A reads the member list of "Greetings"
		Response response = g.teacher().get(membersPath(g.group(), g.lesson()));

		// then the response is 200, no-store, with exactly these four entries in order
		assertBody(memberList(
				member(g.anna(), "Anna", true, 3, 1, 0, 2),
				member(g.boris(), "Boris", true, 2, 2, 0, 0),
				member(g.clara(), "Clara", true, 2, 0, 2, 0),
				member(g.dina(), "Dina", true, 0, 0, 0, 0)), response);
	}

	@Test
	@DisplayName("[groups/R8-S2] A member without the lesson open has zeros, and a removed student disappears")
	void aMemberWithoutTheLessonOpenHasZerosAndARemovedStudentDisappears() {
		// given the setup of groups/R7-S5
		Roster r = roster();

		// when teacher A reads the member list, removes "Direct" from their students and reads again
		Response first = r.teacher().get(membersPath(r.group(), r.lesson()));
		Response removal = r.teacher().delete("/api/teacher/students/" + r.direct());
		Response second = r.teacher().get(membersPath(r.group(), r.lesson()));

		// then the first has the five members and the second the same without "Direct"
		var anna = member(r.anna(), "Anna", true, 1, 1, 0, 0);
		var closed = member(r.closed(), "Closed", false, 0, 0, 0, 0);
		var never = member(r.never(), "Never", false, 0, 0, 0, 0);
		var unassigned = member(r.unassigned(), "Unassigned", false, 0, 0, 0, 0);
		assertBody(memberList(anna, closed, member(r.direct(), "Direct", true, 1, 0, 1, 0), never, unassigned),
				first);
		assertEquals(204, removal.statusCode(), removal.asString());
		assertBody(memberList(anna, closed, never, unassigned), second);
	}

	@Test
	@DisplayName("[groups/R8-S3] Members are ordered by name, then id, and query parameters are ignored")
	void membersAreOrderedByNameThenIdAndQueryParametersAreIgnored() {
		// given teacher A with a lesson and a group whose members are added in this order
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID group = insertGroup(teacher, "Morning");
		UUID greaterZed = UUID.fromString("ffffffff-0000-4000-8000-000000000002");
		UUID lesserZed = UUID.fromString("00000000-0000-4000-8000-000000000001");
		UUID boris = addMember(teacher, group, UUID.randomUUID(), "Boris", "1@example.com");
		UUID anna = addMember(teacher, group, UUID.randomUUID(), "anna", "2@example.com");
		UUID yolka = addMember(teacher, group, UUID.randomUUID(), "Ёлка", "3@example.com");
		UUID annaRu = addMember(teacher, group, UUID.randomUUID(), "Анна", "4@example.com");
		UUID yana = addMember(teacher, group, UUID.randomUUID(), "яна", "5@example.com");
		addMember(teacher, group, greaterZed, "Zed", "6@example.com");
		addMember(teacher, group, lesserZed, "Zed", "7@example.com");
		// one member has the lesson open, so a filter taken from the query would show
		assignCourse(course, boris);
		createAccess(course, boris, lesson);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads the member list with a query
		Response response = client.get(membersPath(group, lesson) + "?open=true&open=x&sort=id");

		// then the response is 200 with seven entries in name, then id, order
		assertBody(memberList(
				member(anna, "anna", false, 0, 0, 0, 0),
				member(boris, "Boris", true, 0, 0, 0, 0),
				member(lesserZed, "Zed", false, 0, 0, 0, 0),
				member(greaterZed, "Zed", false, 0, 0, 0, 0),
				member(annaRu, "Анна", false, 0, 0, 0, 0),
				member(yolka, "Ёлка", false, 0, 0, 0, 0),
				member(yana, "яна", false, 0, 0, 0, 0)), response);
	}

	@Test
	@DisplayName("[groups/R8-S4] A teacher-only item is not counted and an edited item keeps its result")
	void aTeacherOnlyItemIsNotCountedAndAnEditedItemKeepsItsResult() {
		// given one member with "Cats" and "Dogs" correct, then "Dogs" teacher-only and the gap of "Cats" changed
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID cats = createCats(teacher, part, "Cats", 1);
		UUID dogs = createCats(teacher, part, "Dogs", 2);
		UUID group = insertGroup(teacher, "Morning");
		UUID anna = openMember(teacher, group, course, lesson, "Anna", "anna@example.com");
		createAnswer(anna, cats, CORRECT, "[\"cat\"]");
		createAnswer(anna, dogs, CORRECT, "[\"cat\"]");
		addNoise(teacher, course, lesson, cats, anna);
		hideItem(dogs);
		jdbc.sql("update items set payload = cast(:payload as jsonb), version = 2 where id = :id")
				.param("payload", GapFillPayloads.json(gapFillPayload(gap("lion"))))
				.param("id", cats)
				.update();
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads the member list
		Response response = client.get(membersPath(group, lesson));

		// then the response is 200 with one correct answer counted
		assertBody(memberList(member(anna, "Anna", true, 1, 1, 0, 0)), response);
	}

	@Test
	@DisplayName("[groups/R8-S5] An empty group and a lesson without counted items")
	void anEmptyGroupAndALessonWithoutCountedItems() {
		// given "Theory" and "Quiz", the empty group and "Morning", both members with a correct answer in "Quiz"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID theory = createLesson(teacher, course, "Theory", 1);
		UUID quiz = createLesson(teacher, course, "Quiz", 2);
		createItem(teacher, createPart(teacher, theory, "Theory part", 1), "theory", "Rule", THEORY, 1, 1);
		UUID quizItem = createCats(teacher, createPart(teacher, quiz, "Quiz part", 1), "Cats", 1);
		UUID empty = insertGroup(teacher, "Empty");
		UUID morning = insertGroup(teacher, "Morning");
		UUID anna = openMember(teacher, morning, course, theory, "Anna", "anna@example.com");
		UUID boris = closedMember(teacher, morning, course, "Boris", "boris@example.com");
		for (UUID student : List.of(anna, boris)) {
			createAccess(course, student, quiz);
			createAnswer(student, quizItem, CORRECT, "[\"cat\"]");
		}
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads the member list of "Theory" for both groups
		Response ofEmpty = client.get(membersPath(empty, theory));
		Response ofMorning = client.get(membersPath(morning, theory));

		// then both are 200, the first empty and the second with zeros
		assertBody(memberList(), ofEmpty);
		assertBody(memberList(
				member(anna, "Anna", true, 0, 0, 0, 0),
				member(boris, "Boris", false, 0, 0, 0, 0)), ofMorning);
	}

	@Test
	@Timeout(120)
	@DisplayName("[groups/R8-S6] The member list shows one state when access changes during the read")
	void theMemberListShowsOneStateWhenAccessChangesDuringTheRead() throws Exception {
		// given the setup of groups/R7-S7
		Pair p = annaAndBoris();

		// when teacher A reads while the answers table is locked, and the lesson closes for "Борис" meanwhile
		Response response = readWhileBorisIsClosed(p, membersPath(p.group(), p.lesson()));

		// then the response shows the state after the close
		assertBody(memberList(
				member(p.anna(), "Анна", true, 1, 1, 0, 0),
				member(p.boris(), "Борис", false, 0, 0, 0, 0)), response);
	}

	@Test
	@DisplayName("[groups/R8-S7] No name, title or answer reaches the logs, and no answer text is returned")
	void noNameTitleOrAnswerReachesTheLogs() {
		// given "Анна Иванова" in "Секретная группа" with "Тайный урок", the item "Лес" and the answer "ёлка"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Тайный урок", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID item = createGapFillItem(teacher, part, "Лес", 1, 1, gap("ёлка"));
		UUID group = insertGroup(teacher, "Секретная группа");
		UUID anna = openMember(teacher, group, course, lesson, "Анна Иванова", "anna@example.com");
		createAnswer(anna, item, CORRECT, "[\"ёлка\"]");
		TestClient client = loggedInAs("a@example.com");
		UUID unknown = UUID.randomUUID();
		// the application's own loggers are opened fully, so that a debug line of the new classes is captured too
		Logger application = (Logger) LoggerFactory.getLogger("com.teachdash");
		Level level = application.getLevel();
		application.setLevel(Level.TRACE);

		// by full name: the inherited StudentContentApiTest.LogCapture hides an import and skips key-value pairs
		try (var capture = new com.teachdash.media.support.LogCapture()) {
			LoggerFactory.getLogger("com.teachdash.groups").debug("capture-is-live");

			// when teacher A reads both for the group and both with an unknown group id
			Response results = client.get(resultsPath(group, lesson));
			Response members = client.get(membersPath(group, lesson));
			Response unknownResults = client.get(resultsPath(unknown, lesson));
			Response unknownMembers = client.get(membersPath(unknown, lesson));

			// then the statuses are 200, 200, 404, 404 and neither log nor body leaks
			assertEquals(200, results.statusCode(), results.asString());
			assertEquals(200, members.statusCode(), members.asString());
			assertEquals(404, unknownResults.statusCode(), unknownResults.asString());
			assertEquals(404, unknownMembers.statusCode(), unknownMembers.asString());
			String log = capture.text();
			assertTrue(log.contains("capture-is-live"));
			for (String secret : List.of("Секретная группа", "Анна Иванова", "Тайный урок", "Лес", "ёлка")) {
				assertFalse(log.contains(secret), secret);
			}
			assertFalse(results.asString().contains("ёлка"), results.asString());
			assertFalse(members.asString().contains("ёлка"), members.asString());
		}
		finally {
			application.setLevel(level);
		}
	}

	/** Adds a member with the given id a second after the previous one. */
	private UUID addMember(UUID teacher, UUID group, UUID id, String name, String email) {
		testClock().advance(Duration.ofSeconds(1));
		insertOwnStudent(id, teacher, name, email);
		insertGroupMember(group, id);
		return id;
	}
}
