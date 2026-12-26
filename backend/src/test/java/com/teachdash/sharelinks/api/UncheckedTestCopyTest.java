package com.teachdash.sharelinks.api;

import static com.teachdash.items.support.UncheckedTestPayloads.freeDayRussian;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.sharelinks.support.ShareCopyCourseApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-test R5: the copies and the share preview of a lesson with an unchecked test item. */
class UncheckedTestCopyTest extends ShareCopyCourseApiTest {

	/** The student view of the unchecked Russian free-day question. */
	private static final String STUDENT_VIEW = """
			{"questions": [{"text": "Как вы проводите свободный день?", "multiple": true, "options": [
			{"text": "читаю"}, {"text": "готовлю"}, {"text": "гуляю"}, {"text": "рисую"}, {"text": "сплю"}]}],
			"unchecked": true}""";

	@Test
	@DisplayName("[item-test/R5-S14] A copied lesson or course keeps the flag, and the share preview shows the student view")
	void aCopyKeepsTheFlagAndThePreviewShowsTheStudentView() {
		// given teacher A with a lesson holding an unchecked Russian test item, links to the lesson and its course, and teacher B
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID russian = createCourse(teacherA, "Русский язык", "ru", null);
		UUID lesson = createLesson(teacherA, russian, "Свободный день", 1);
		UUID part = createPart(teacherA, lesson, "Вопросы", 1);
		String payload = ChoicePayloads.json(unchecked(freeDayRussian()));
		createItem(teacherA, part, "test", payload, 1, "Опрос");
		String lessonToken = insertLessonLink(teacherA, lesson);
		String courseToken = insertCourseLink(teacherA, russian);
		UUID own = createCourse(teacherA, "Русский язык 2", "ru", null);
		UUID teacherB = namedTeacher("Борис Орлов", "b@example.com");
		UUID target = createCourse(teacherB, "Мой русский", "ru", null);
		TestClient clientA = loggedInAs("a@example.com");
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher A copies the lesson, and teacher B previews the shared lesson, copies it and copies the course
		Response ownCopy = copy(clientA, own, lesson);
		Response preview = clientB.post("/api/teacher/share/preview", Map.of("token", lessonToken));
		Response lessonCopy = copyShared(clientB, lessonToken, lesson, target);
		Response courseCopy = copyCourse(clientB, courseToken, "Копия курса");

		// then the item of each of the three copies has the payload with "unchecked": true and no option correct
		assertLessonCreated(ownCopy);
		assertLessonCreated(lessonCopy);
		assertCourseCreated(courseCopy);
		JsonNode expected = json(payload);
		JsonNode ownPayload = readLesson(copiedId(ownCopy)).items().get(0).payload();
		JsonNode lessonPayload = readLesson(copiedId(lessonCopy)).items().get(0).payload();
		JsonNode coursePayload = firstLessonOf(copiedCourseId(courseCopy)).items().get(0).payload();
		assertAll(
				() -> assertEquals(expected, ownPayload, "own lesson copy"),
				() -> assertEquals(expected, lessonPayload, "shared lesson copy"),
				() -> assertEquals(expected, coursePayload, "course copy"),
				// and the preview's content is the student view, with "unchecked": true and no correct
				() -> assertEquals(200, preview.statusCode(), preview.asString()),
				() -> assertEquals(json(STUDENT_VIEW),
						tree(preview).get("lesson").get("parts").get(0).get("items").get(0).get("content")));
	}
}
