package com.teachdash.sharelinks.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.sharelinks.support.SharePreviewApiTest;
import com.teachdash.support.TestClient;

/** content-sharing R5. */
class LessonSharePreviewTest extends SharePreviewApiTest {

	private static final String THEORY = "{\"text\":\"Rule text\"}";

	private static final String GAP_FILL = "{\"segments\":[{\"type\":\"text\",\"text\":\"I \"},{\"type\":\"gap\","
			+ "\"answers\":[\"ZXQ-answer\"]},{\"type\":\"text\",\"text\":\" home.\"}]}";

	private static final String CHOICE = "{\"questions\":[{\"text\":\"Кто автор басни?\",\"options\":"
			+ "[{\"text\":\"Крылов\",\"correct\":true},{\"text\":\"Пушкин\",\"correct\":false}]}]}";

	private static final String RUSSIAN_GAP = "{\"segments\":[{\"type\":\"text\",\"text\":\"Вороне бог послал \"},"
			+ "{\"type\":\"gap\",\"answers\":[\"ZXQ-верно\"]},{\"type\":\"text\",\"text\":\".\"}]}";

	@Test
	@DisplayName("[content-sharing/R5-S1] Teacher B previews a lesson link, in en and ru")
	void teacherBPreviewsALessonLinkInEnAndRu() {
		// given teacher A "Ольга Петрова" with the lesson "Greetings" in the course "English B1" (a part with a theory item and a gap-fill item with the stored answer "ZXQ-answer")
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		StoredPart hello = storedPart(teacherA, greetings, 1, "Hello",
				item("theory", "Rule", THEORY), item("gap-fill", "Gap", GAP_FILL));
		// and the lesson "Басни Крылова" in the course "Литература 9 класс" (a part with a test item and a gap-fill item with the stored answer "ZXQ-верно")
		UUID literature = createCourse(teacherA, "Литература 9 класс", "en", "ru");
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		StoredPart crow = storedPart(teacherA, fables, 1, "Ворона и лисица",
				item("test", "Вопрос", CHOICE), item("gap-fill", "Пропуск", RUSSIAN_GAP));
		// each lesson with a link, no course link, and a logged-in teacher B
		String greetingsToken = insertLessonLink(teacherA, greetings);
		String fablesToken = insertLessonLink(teacherA, fables);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient teacherB = loggedInAs("b@example.com");

		// when teacher B previews each lesson link
		Response englishResponse = preview(teacherB, greetingsToken);
		Response russianResponse = preview(teacherB, fablesToken);

		// then both responses are 200 with exactly kind "lesson", teacherName "Ольга Петрова" and lesson
		JsonNode englishBody = assertLessonPreview(englishResponse);
		JsonNode russianBody = assertLessonPreview(russianResponse);
		assertEquals("Ольга Петрова", englishBody.get("teacherName").asString());
		assertEquals("Ольга Петрова", russianBody.get("teacherName").asString());
		// and the first has "ru" and "en", the second "en" and "ru"
		assertLanguages(englishBody, "ru", "en");
		assertLanguages(russianBody, "en", "ru");
		// and each lesson equals the student projection of that lesson
		assertSameLesson(expectedLesson(greetings, "Greetings", hello), englishBody.get("lesson"));
		assertSameLesson(expectedLesson(fables, "Басни Крылова", crow), russianBody.get("lesson"));
		// and neither "ZXQ-answer" nor "ZXQ-верно" appears in the body
		assertNoText(englishResponse, "ZXQ-answer", "ZXQ-верно", "payload", "\"correct\"");
		assertNoText(russianResponse, "ZXQ-answer", "ZXQ-верно", "payload", "\"correct\"");
	}

	@Test
	@DisplayName("[content-sharing/R5-S2] A lesson link opens only its own lesson")
	void aLessonLinkOpensOnlyItsOwnLesson() {
		// given teacher A with the course "English B1" with the lessons "Greetings" (link G1) and "Food" (no link)
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID food = createLesson(teacherA, english, "Food", 2);
		String g1 = insertLessonLink(teacherA, greetings);
		// and teacher B's course "Грамматика" with the lesson "Падежи"
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", null);
		UUID cases = createLesson(teacherB, grammar, "Падежи", 1);
		TestClient client = loggedInAs("b@example.com");

		// when teacher B opens through G1 the lessons: (1) "Greetings", (2) "Food", (3) "Падежи", (4) an unknown lesson id
		Response own = previewLesson(client, g1, greetings);
		List<Response> others = List.of(
				previewLesson(client, g1, food),
				previewLesson(client, g1, cases),
				previewLesson(client, g1, UUID.randomUUID()));

		// then (1) is 200 with "Greetings" in the student projection
		JsonNode body = assertLessonPreview(own);
		assertSameLesson(expectedLesson(greetings, "Greetings"), body.get("lesson"));
		// with instructionLanguage "ru" and targetLanguage "en"
		assertLanguages(body, "ru", "en");
		// and (2), (3) and (4) are 404 with code NOT_FOUND, no errors property, equal apart from instance, containing none of the other lessons' titles
		assertUniformNotFound(others, "Food", "Падежи");
	}

	@Test
	@DisplayName("[content-sharing/R5-S4] A lesson link of a course without a target carries a null target")
	void aLessonLinkOfACourseWithoutATargetCarriesANullTarget() {
		// given teacher A with the lesson "Algebra" in the course "Maths" (instruction "en", no target)
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID maths = createCourse(teacherA, "Maths", "en", null);
		UUID algebra = createLesson(teacherA, maths, "Algebra", 1);
		// and the lesson "Басни Крылова" in the course "Литература 9 класс" (instruction "ru", no target)
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		// each lesson with a link, and a logged-in teacher B
		String algebraToken = insertLessonLink(teacherA, algebra);
		String fablesToken = insertLessonLink(teacherA, fables);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient teacherB = loggedInAs("b@example.com");

		// when teacher B previews each lesson link
		Response mathsResponse = preview(teacherB, algebraToken);
		Response literatureResponse = preview(teacherB, fablesToken);

		// then both responses are 200 with exactly kind "lesson", teacherName, instructionLanguage, targetLanguage and lesson
		JsonNode mathsBody = assertLessonPreview(mathsResponse);
		JsonNode literatureBody = assertLessonPreview(literatureResponse);
		// and the first has instructionLanguage "en", the second "ru"; in both targetLanguage is present and null
		assertLanguages(mathsBody, "en", null);
		assertLanguages(literatureBody, "ru", null);
		// and each lesson has the title of the linked lesson
		assertEquals("Algebra", mathsBody.get("lesson").get("title").asString());
		assertEquals("Басни Крылова", literatureBody.get("lesson").get("title").asString());
	}

	@Test
	@DisplayName("[content-sharing/R5-S3] The preview shows the current content")
	void thePreviewShowsTheCurrentContent() {
		// given teacher A with the lesson "Басни Крылова" with a link, and a logged-in teacher B
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, course, "Басни Крылова", 1);
		String token = insertLessonLink(teacherA, lesson);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient teacherB = loggedInAs("b@example.com");

		// when teacher B previews the link, teacher A renames the lesson to "Басни Крылова, 2 часть", and teacher B previews the link again
		Response first = preview(teacherB, token);
		jdbc.sql("update lessons set title = 'Басни Крылова, 2 часть' where id = :id").param("id", lesson).update();
		Response second = preview(teacherB, token);

		// then the first response is 200 with the old title and the second is 200 with the new title
		assertEquals("Басни Крылова", assertLessonPreview(first).get("lesson").get("title").asString());
		assertEquals("Басни Крылова, 2 часть", assertLessonPreview(second).get("lesson").get("title").asString());
	}
}
