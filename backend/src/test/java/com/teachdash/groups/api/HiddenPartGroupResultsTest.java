package com.teachdash.groups.api;

import static org.junit.jupiter.api.Assertions.assertAll;

import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.groups.support.GroupResultsApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** parts R8: group results and members leave a hidden part out. */
class HiddenPartGroupResultsTest extends GroupResultsApiTest {

	@Test
	@DisplayName("[parts/R8-S8] Group results leave a hidden part out")
	void groupResultsLeaveAHiddenPartOut() {
		// given a group whose members answered items of a visible and of a hidden part of an English lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID visiblePart = createPart(teacher, lesson, "Warm-up", 1);
		UUID secretPart = createPart(teacher, lesson, "Practice", 2);
		UUID cats = createCats(teacher, visiblePart, "Cats", 1);
		UUID dogs = createCats(teacher, secretPart, "Dogs", 1);
		UUID day = createFreeText(teacher, secretPart, "My day", 2);
		UUID group = insertGroup(teacher, "Morning");
		UUID anna = openMember(teacher, group, course, lesson, "Anna", "anna@example.com");
		UUID boris = openMember(teacher, group, course, lesson, "Boris", "boris@example.com");
		createAnswer(anna, cats, CORRECT, "[\"cat\"]");
		createAnswer(boris, cats, WRONG, "[\"dog\"]");
		createAnswer(anna, dogs, WRONG, "[\"dog\"]");
		createAnswer(boris, dogs, CORRECT, "[\"cat\"]");
		createAnswer(anna, day, UNCHECKED, "[\"My day\"]");
		hidePart(secretPart);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads the results and the member list, then shows the part and reads them again
		Response results = client.get(resultsPath(group, lesson));
		Response members = client.get(membersPath(group, lesson));
		showPart(secretPart);
		Response resultsShown = client.get(resultsPath(group, lesson));
		Response membersShown = client.get(membersPath(group, lesson));

		// then the first reads count only the visible part, and after the show the hidden part is included
		assertAll(
				() -> assertBody(results(2, 2, item(cats, visiblePart, "gap-fill", "Cats", 1, 1, 0, 0)), results),
				() -> assertBody(memberList(
						member(anna, "Anna", true, 1, 1, 0, 0),
						member(boris, "Boris", true, 1, 0, 1, 0)), members),
				() -> assertBody(results(2, 2,
						item(cats, visiblePart, "gap-fill", "Cats", 1, 1, 0, 0),
						item(dogs, secretPart, "gap-fill", "Dogs", 1, 1, 0, 0),
						item(day, secretPart, "free-text", "My day", 0, 0, 1, 1)), resultsShown),
				() -> assertBody(memberList(
						member(anna, "Anna", true, 3, 1, 1, 1),
						member(boris, "Boris", true, 2, 1, 1, 0)), membersShown));
	}
}
