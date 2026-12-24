package com.teachdash.lessons.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.lessons.support.LessonCopyApiTest;
import com.teachdash.support.TestClient;

/** content-copy R1: a copy keeps the attempt limits of its items, and they are its own. */
class CopyLessonAttemptsTest extends LessonCopyApiTest {

	private static final String GAP_PAYLOAD = "{\"segments\": [{\"type\": \"text\", \"text\": \"She \"}, "
			+ "{\"type\": \"gap\", \"answers\": [\"walks\"]}]}";

	/** A lesson of one part with a limited item a student used up, an unlimited item and another limited one. */
	private record Source(
			UUID course,
			UUID lesson,
			UUID part,
			List<UUID> items) {
	}

	private Source source(UUID teacher, String language, String title, String studentEmail) {
		UUID course = createCourse(teacher, title, language, language);
		UUID lesson = createLesson(teacher, course, title, 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID one = createItem(teacher, part, "gap-fill", title + " one", GAP_PAYLOAD, 1, 1);
		UUID two = createItem(teacher, part, "gap-fill", title + " two", GAP_PAYLOAD, 2, 1);
		UUID three = createItem(teacher, part, "gap-fill", title + " three", GAP_PAYLOAD, 3, 1);
		setMaxAttempts(one, 2);
		setMaxAttempts(three, 9);
		UUID student = assignedStudent(teacher, course, "Student " + language, studentEmail);
		createAnswer(student, one);
		jdbc.sql("update answers set result = 'wrong' where item_id = :item").param("item", one).update();
		setAttempts(student, one, 2);
		return new Source(course, lesson, part, List.of(one, two, three));
	}

	private static final List<Integer> LIMITS = Arrays.asList(2, null, 9);

	private static String itemsPath(Object course, Object lesson, Object part) {
		return lessonPath(course, lesson) + "/parts/" + part + "/items";
	}

	private static void assertLimits(Response listed, List<Integer> limits) {
		assertEquals(200, listed.statusCode(), listed.asString());
		assertEquals(List.of(1, 2, 3), listed.jsonPath().getList("position"));
		List<Map<String, Object>> items = listed.jsonPath().getList("$");
		assertEquals(List.of(true, true, true), items.stream().map(item -> item.containsKey("maxAttempts")).toList(),
				listed.asString());
		assertEquals(limits, listed.jsonPath().getList("maxAttempts"));
	}

	private List<Integer> storedLimits(List<UUID> items) {
		List<Integer> limits = new ArrayList<>();
		items.forEach(item -> limits.add(storedMaxAttempts(item)));
		return limits;
	}

	/** The item ids of the copy; random ids when the copy has not three items, so the test goes on to its THEN. */
	private static List<UUID> itemIds(LessonContent copy) {
		if (copy.items().size() != 3) {
			return List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
		}
		return copy.items().stream().map(ItemContent::id).toList();
	}

	@Test
	@DisplayName("[content-copy/R1-S9] A copy keeps the attempt limits, and its limits are its own")
	void aCopyKeepsTheAttemptLimitsAndItsLimitsAreItsOwn() {
		// given an English and a Russian lesson of teacher A, each with a used-up limited item and an item without a limit
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Source english = source(teacher, "en", "Greetings", "anna@example.com");
		Source russian = source(teacher, "ru", "Приветствия", "boris@example.com");
		TestClient client = loggedInAs("a@example.com");

		// when teacher A copies each, lists the copies, then sets another limit on one copy and clears one on the other
		LessonContent englishCopy = readLesson(copiedId(copy(client, english.course(), english.lesson())));
		LessonContent russianCopy = readLesson(copiedId(copy(client, russian.course(), russian.lesson())));
		String englishItems = itemsPath(english.course(), englishCopy.id(), englishCopy.firstPartIdOrRandom());
		String russianItems = itemsPath(russian.course(), russianCopy.id(), russianCopy.firstPartIdOrRandom());
		Response englishListed = client.get(englishItems);
		Response russianListed = client.get(russianItems);
		long englishAnswers = answersOfLesson(englishCopy.id());
		long russianAnswers = answersOfLesson(russianCopy.id());
		Response replaced = client.put(englishItems + "/" + itemIds(englishCopy).get(0) + "/attempts",
				Map.of("maxAttempts", 5));
		Response cleared = client.delete(russianItems + "/" + itemIds(russianCopy).get(0) + "/attempts");
		Response englishAfter = client.get(englishItems);
		Response russianAfter = client.get(russianItems);

		// then each copy has the same limits at the same positions and no answers
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertLimits(englishListed, LIMITS));
		checks.add(() -> assertLimits(russianListed, LIMITS));
		checks.add(() -> assertEquals(0L, englishAnswers));
		checks.add(() -> assertEquals(0L, russianAnswers));
		// and after the changes the copies have the new limits and both originals keep theirs
		checks.add(() -> assertEquals(200, replaced.statusCode(), replaced.asString()));
		checks.add(() -> assertEquals(200, cleared.statusCode(), cleared.asString()));
		checks.add(() -> assertLimits(englishAfter, Arrays.asList(5, null, 9)));
		checks.add(() -> assertLimits(russianAfter, Arrays.asList(null, null, 9)));
		checks.add(() -> assertEquals(LIMITS, storedLimits(english.items())));
		checks.add(() -> assertEquals(LIMITS, storedLimits(russian.items())));
		assertAll(checks);
	}
}
