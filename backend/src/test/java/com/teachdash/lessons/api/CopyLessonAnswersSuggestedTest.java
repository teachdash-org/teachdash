package com.teachdash.lessons.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.lessons.support.LessonCopyApiTest;
import com.teachdash.support.TestClient;

/** items R15: a lesson copy keeps the flag of proposed answers. */
class CopyLessonAnswersSuggestedTest extends LessonCopyApiTest {

	private static final String GAPS = "{\"segments\": [{\"type\": \"text\", \"text\": \"She \"}, "
			+ "{\"type\": \"gap\", \"answers\": [\"walks\"]}]}";

	private List<Boolean> flags(List<ItemContent> items) {
		return items.stream().map(item -> storedAnswersSuggested(item.id())).toList();
	}

	@Test
	@DisplayName("[items/R15-S10] A lesson copy keeps each value")
	void aLessonCopyKeepsEachValue() {
		// given an English lesson with a flagged and an unflagged gap fill and a flagged image item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID flagged = createItem(teacher, part, "gap-fill", GAPS, 1);
		createItem(teacher, part, "gap-fill", GAPS, 2);
		UUID image = imageItem(teacher, part,
				createStoredFile(teacher, "image", "image/png", new byte[] { 1, 2, 3 }).id(), 3);
		setAnswersSuggested(flagged, true);
		setAnswersSuggested(image, true);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A copies the lesson
		Response response = copy(client, course, lesson);
		LessonContent copied = readLesson(copiedId(response));

		// then the response is 201, the copy has true, false and true and the originals keep theirs
		assertEquals(201, response.statusCode(), response.asString());
		assertAll(
				() -> assertEquals(List.of(1, 2, 3), copied.items().stream().map(ItemContent::position).toList()),
				() -> assertEquals(List.of("gap-fill", "gap-fill", "image"),
						copied.items().stream().map(ItemContent::type).toList()),
				() -> assertEquals(List.of(true, false, true), flags(copied.items()), "copy"),
				() -> assertEquals(List.of(true, false, true), flags(readLesson(lesson).items()), "originals"));
	}
}
