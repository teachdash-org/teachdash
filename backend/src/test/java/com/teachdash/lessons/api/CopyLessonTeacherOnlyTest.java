package com.teachdash.lessons.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.lessons.support.LessonCopyApiTest;
import com.teachdash.support.TestClient;

/** content-copy R1: a copy keeps the teacher-only flag of its items. */
class CopyLessonTeacherOnlyTest extends LessonCopyApiTest {

	/** A lesson with a hidden item between two visible ones, and the hidden item. */
	private record Source(
			UUID course,
			UUID lesson,
			UUID hidden) {
	}

	private Source source(UUID teacher, String language, String title) {
		UUID course = createCourse(teacher, title, language, language);
		UUID lesson = createLesson(teacher, course, title, 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		createItem(teacher, part, "theory", "{\"text\":\"One\"}", 1, title + " one");
		UUID hidden = createItem(teacher, part, "theory", "{\"text\":\"Two\"}", 2, title + " two");
		createItem(teacher, part, "theory", "{\"text\":\"Three\"}", 3, title + " three");
		hideItem(hidden);
		return new Source(course, lesson, hidden);
	}

	private static String itemsPath(Object course, Object lesson, Object part) {
		return lessonPath(course, lesson) + "/parts/" + part + "/items";
	}

	private static void assertFlags(Response listed, List<Boolean> flags) {
		assertEquals(200, listed.statusCode(), listed.asString());
		assertEquals(List.of(1, 2, 3), listed.jsonPath().getList("position"));
		assertEquals(flags, listed.jsonPath().getList("teacherOnly"));
	}

	@Test
	@DisplayName("[content-copy/R1-S7] A copy keeps the teacher-only flag")
	void aCopyKeepsTheTeacherOnlyFlag() {
		// given an English and a Russian lesson of teacher A, each with a hidden item between two visible ones
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Source english = source(teacher, "en", "Greetings");
		Source russian = source(teacher, "ru", "Приветствия");
		TestClient client = loggedInAs("a@example.com");

		// when teacher A copies each, lists the copies, and clears the flag on the copy of the English one
		LessonContent englishCopy = readLesson(copiedId(copy(client, english.course(), english.lesson())));
		LessonContent russianCopy = readLesson(copiedId(copy(client, russian.course(), russian.lesson())));
		String englishItems = itemsPath(english.course(), englishCopy.id(), englishCopy.firstPartIdOrRandom());
		Response englishListed = client.get(englishItems);
		Response russianListed = client.get(
				itemsPath(russian.course(), russianCopy.id(), russianCopy.firstPartIdOrRandom()));
		UUID copiedHidden = englishCopy.items().size() > 1 ? englishCopy.items().get(1).id() : UUID.randomUUID();
		Response cleared = client.delete(englishItems + "/" + copiedHidden + "/teacher-only");
		Response afterClear = client.get(englishItems);

		// then each copy has the same positions and flags, and the original item stays hidden
		assertAll(
				() -> assertFlags(englishListed, List.of(false, true, false)),
				() -> assertFlags(russianListed, List.of(false, true, false)),
				() -> assertEquals(200, cleared.statusCode(), cleared.asString()),
				() -> assertFlags(afterClear, List.of(false, false, false)),
				() -> assertTrue(isHidden(english.hidden())),
				() -> assertTrue(isHidden(russian.hidden())));
	}
}
