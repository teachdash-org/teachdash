package com.teachdash.sharelinks.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.sharelinks.support.SharePreviewApiTest;
import com.teachdash.support.TestClient;

/** content-sharing R4. */
class CourseSharePreviewTest extends SharePreviewApiTest {

	private static final String THEORY = "{\"text\":\"Rule text\"}";

	private static final String GAP_FILL = "{\"segments\":[{\"type\":\"text\",\"text\":\"I \"},{\"type\":\"gap\","
			+ "\"answers\":[\"ZXQ-answer\"]},{\"type\":\"text\",\"text\":\" home.\"}]}";

	private static final String AUDIO = "{\"mediaId\":\"" + AUDIO_MEDIA_ID + "\",\"script\":\"ZXQ-script\","
			+ "\"scriptHidden\":true}";

	private static final String CHOICE = "{\"questions\":[{\"text\":\"Кто автор басни?\",\"options\":"
			+ "[{\"text\":\"Крылов\",\"correct\":true},{\"text\":\"Пушкин\",\"correct\":false}]}]}";

	private static final String RUSSIAN_GAP = "{\"segments\":[{\"type\":\"text\",\"text\":\"Вороне бог послал \"},"
			+ "{\"type\":\"gap\",\"answers\":[\"ZXQ-верно\"]},{\"type\":\"text\",\"text\":\".\"}]}";

	@Test
	@DisplayName("[content-sharing/R4-S1] Teacher B previews a course link, in en and ru")
	void teacherBPreviewsACourseLinkInEnAndRu() {
		// given teacher A "Ольга Петрова" with the course "English B1" (instruction "en", target "en") with the lessons "Food" (position 2) and "Greetings" (position 1)
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID english = createCourse(teacherA, "English B1", "en", "en");
		UUID food = createLesson(teacherA, english, "Food", 2);
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		// and the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Басни Крылова"
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		// each course with a share link, and a logged-in teacher B
		String englishToken = insertCourseLink(teacherA, english);
		String literatureToken = insertCourseLink(teacherA, literature);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient teacherB = loggedInAs("b@example.com");
		CourseRow englishBefore = readCourse(english);

		// when teacher B previews each course link
		Response englishResponse = preview(teacherB, englishToken);
		Response literatureResponse = preview(teacherB, literatureToken);

		// then both responses are 200 with exactly the properties kind "course", title, instructionLanguage, targetLanguage, teacherName and lessons
		JsonNode englishBody = assertCoursePreview(englishResponse);
		JsonNode literatureBody = assertCoursePreview(literatureResponse);
		// and the first has "English B1", "en", "en", "Ольга Петрова" and the lessons "Greetings" (position 1) then "Food" (position 2)
		assertEquals("English B1", englishBody.get("title").asString());
		assertEquals("en", englishBody.get("instructionLanguage").asString());
		assertEquals("en", englishBody.get("targetLanguage").asString());
		assertEquals("Ольга Петрова", englishBody.get("teacherName").asString());
		JsonNode englishLessons = englishBody.get("lessons");
		assertEquals(2, englishLessons.size());
		assertEquals(greetings.toString(), englishLessons.get(0).get("id").asString());
		assertEquals("Greetings", englishLessons.get(0).get("title").asString());
		assertEquals(1, englishLessons.get(0).get("position").asInt());
		assertEquals(food.toString(), englishLessons.get(1).get("id").asString());
		assertEquals("Food", englishLessons.get(1).get("title").asString());
		assertEquals(2, englishLessons.get(1).get("position").asInt());
		// and the second has "Литература 9 класс", "ru", targetLanguage null and the one lesson "Басни Крылова"
		assertEquals("Литература 9 класс", literatureBody.get("title").asString());
		assertEquals("ru", literatureBody.get("instructionLanguage").asString());
		assertTrue(literatureBody.get("targetLanguage").isNull());
		assertEquals(1, literatureBody.get("lessons").size());
		assertEquals(fables.toString(), literatureBody.get("lessons").get(0).get("id").asString());
		assertEquals("Басни Крылова", literatureBody.get("lessons").get(0).get("title").asString());
		// and each lesson has exactly id, title and position
		for (JsonNode lesson : List.of(englishLessons.get(0), englishLessons.get(1),
				literatureBody.get("lessons").get(0))) {
			assertEquals(Set.of("id", "title", "position"), propertyNames(lesson));
		}
		// and Cache-Control contains no-store (asserted with the properties)
		// and teacher A's course is unchanged
		assertEquals(englishBefore, readCourse(english));
	}

	@Test
	@DisplayName("[content-sharing/R4-S2] Teacher B opens a lesson through a course link in the student projection")
	void teacherBOpensALessonThroughACourseLinkInTheStudentProjection() {
		// given teacher A with the course "English B1" with the lesson "Greetings"
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		// (part "Hello" with a theory item and a gap-fill item whose stored answer is "ZXQ-answer")
		StoredPart hello = storedPart(teacherA, greetings, 1, "Hello",
				item("theory", "Rule", THEORY), item("gap-fill", "Gap", GAP_FILL));
		// (part "Listen" with an audio item with a hidden script "ZXQ-script" and a label-pictures item with three labelled pictures)
		StoredPart listen = storedPart(teacherA, greetings, 2, "Listen",
				item("audio", "Track", AUDIO),
				item("label-pictures", "Pictures", allTypePayloads().get("label-pictures")));
		// and the course "Литература 9 класс" with the lesson "Басни Крылова" (a part "Ворона и лисица" with a test item and a gap-fill item whose stored answer is "ZXQ-верно")
		UUID literature = createCourse(teacherA, "Литература 9 класс", "en", "ru");
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		StoredPart crow = storedPart(teacherA, fables, 1, "Ворона и лисица",
				item("test", "Вопрос", CHOICE), item("gap-fill", "Пропуск", RUSSIAN_GAP));
		// each course with a link, no lesson open for any student, and a logged-in teacher B
		String englishToken = insertCourseLink(teacherA, english);
		String literatureToken = insertCourseLink(teacherA, literature);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient teacherB = loggedInAs("b@example.com");

		// when teacher B opens "Greetings" through the first link and "Басни Крылова" through the second
		Response englishResponse = previewLesson(teacherB, englishToken, greetings);
		Response literatureResponse = previewLesson(teacherB, literatureToken, fables);

		// then both responses are 200 with exactly kind "lesson", teacherName and lesson
		JsonNode englishBody = assertLessonPreview(englishResponse);
		JsonNode literatureBody = assertLessonPreview(literatureResponse);
		assertEquals("Ольга Петрова", englishBody.get("teacherName").asString());
		assertEquals("Ольга Петрова", literatureBody.get("teacherName").asString());
		// and the first has "ru" and "en", the second "en" and "ru"
		assertLanguages(englishBody, "ru", "en");
		assertLanguages(literatureBody, "en", "ru");
		// and each lesson equals the student projection of that lesson
		assertSameLesson(expectedLesson(greetings, "Greetings", hello, listen), englishBody.get("lesson"));
		assertSameLesson(expectedLesson(fables, "Басни Крылова", crow), literatureBody.get("lesson"));
		// and none of "ZXQ-answer", "ZXQ-script" and "ZXQ-верно" and no answer key appears in the body
		assertNoText(englishResponse, "ZXQ-answer", "ZXQ-script", "ZXQ-верно");
		assertNoText(literatureResponse, "ZXQ-answer", "ZXQ-script", "ZXQ-верно");
		for (Response response : List.of(englishResponse, literatureResponse)) {
			for (String key : List.of("correct", "answer", "answers", "tolerance", "payload")) {
				assertFalse(response.asString().contains("\"" + key + "\""), "body has key " + key);
			}
		}
		// and the labels of the label-pictures item appear only in its labels array, not next to a picture
		for (String label : LABEL_PICTURE_LABELS) {
			assertEquals(1, englishResponse.asString().split(Pattern.quote(label), -1).length - 1, label);
		}
	}

	@Test
	@DisplayName("[content-sharing/R4-S6] A lesson of a course without a target carries its instruction language and a null target")
	void aLessonOfACourseWithoutATargetCarriesItsInstructionLanguageAndANullTarget() {
		// given teacher A with the course "Maths" (instruction "en", no target) with the lesson "Algebra"
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID maths = createCourse(teacherA, "Maths", "en", null);
		UUID algebra = createLesson(teacherA, maths, "Algebra", 1);
		// and the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Басни Крылова"
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		// each course with a link, and a logged-in teacher B
		String mathsToken = insertCourseLink(teacherA, maths);
		String literatureToken = insertCourseLink(teacherA, literature);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient teacherB = loggedInAs("b@example.com");

		// when teacher B opens "Algebra" through the first link and "Басни Крылова" through the second
		Response mathsResponse = previewLesson(teacherB, mathsToken, algebra);
		Response literatureResponse = previewLesson(teacherB, literatureToken, fables);

		// then both responses are 200 with exactly kind "lesson", teacherName, instructionLanguage, targetLanguage and lesson
		JsonNode mathsBody = assertLessonPreview(mathsResponse);
		JsonNode literatureBody = assertLessonPreview(literatureResponse);
		// and the first has instructionLanguage "en", the second "ru"; in both targetLanguage is present and null
		assertLanguages(mathsBody, "en", null);
		assertLanguages(literatureBody, "ru", null);
		// and each lesson has the title of the opened lesson
		assertEquals("Algebra", mathsBody.get("lesson").get("title").asString());
		assertEquals("Басни Крылова", literatureBody.get("lesson").get("title").asString());
	}

	@Test
	@DisplayName("[content-sharing/R4-S3] A preview carries no student data")
	void aPreviewCarriesNoStudentData() {
		// given teacher A with the course "English B1" with the lesson "Greetings" and a link to the course
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID english = createCourse(teacherA, "English B1", "en", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		StoredPart hello = storedPart(teacherA, greetings, 1, "Hello", item("gap-fill", "Gap", GAP_FILL));
		String token = insertCourseLink(teacherA, english);
		// the students "Анна Иванова" and "Borys" assigned to the course with the lesson open for them, stored answers, results and lesson access of both
		UUID anna = assignedStudent(teacherA, english, "Анна Иванова", "anna@example.com");
		UUID borys = assignedStudent(teacherA, english, "Borys", "borys@example.com");
		createAccess(english, anna, greetings);
		createAccess(english, borys, greetings);
		UUID gap = hello.items().get(0).id();
		createAnswer(anna, gap, "correct", "[\"ZXQ-ответ-анны\"]");
		createAnswer(borys, gap, "wrong", "[\"ZXQ-answer-of-borys\"]");
		// and a logged-in teacher B
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient teacherB = loggedInAs("b@example.com");

		// when teacher B previews the link and opens "Greetings" through it
		Response course = preview(teacherB, token);
		Response lesson = previewLesson(teacherB, token, greetings);

		// then both responses are 200 and the properties are exactly those of R4
		assertCoursePreview(course);
		assertLessonPreview(lesson);
		// and their bodies contain no student name or id, no email, no answer, no result and no assignment or access information
		for (Response response : List.of(course, lesson)) {
			assertNoText(response, "Анна", "Иванова", "Borys", anna.toString(), borys.toString(), "example.com",
					"ZXQ-ответ-анны", "ZXQ-answer-of-borys", "result", "unchecked", "assign", "access", "openedAt",
					"studentId", "submittedAt");
		}
	}

	@Test
	@DisplayName("[content-sharing/R4-S4] A lesson outside the linked course is not found")
	void aLessonOutsideTheLinkedCourseIsNotFound() {
		// given teacher A with the courses "English B1" (link C1, lesson "Greetings") and "Maths" (lesson "Algebra", no link)
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID english = createCourse(teacherA, "English B1", "en", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID maths = createCourse(teacherA, "Maths", "en", null);
		UUID algebra = createLesson(teacherA, maths, "Algebra", 1);
		String c1 = insertCourseLink(teacherA, english);
		// and teacher B's course "Грамматика" with the lesson "Падежи" and its own link
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", null);
		UUID cases = createLesson(teacherB, grammar, "Падежи", 1);
		insertCourseLink(teacherB, grammar);
		TestClient client = loggedInAs("b@example.com");

		// when teacher B opens through C1 the lessons: (1) "Algebra", (2) "Падежи", (3) an unknown lesson id
		List<Response> responses = List.of(
				previewLesson(client, c1, algebra),
				previewLesson(client, c1, cases),
				previewLesson(client, c1, UUID.randomUUID()));
		Response own = previewLesson(client, c1, greetings);

		// then all three responses are 404 with code NOT_FOUND and no errors property, equal apart from instance
		// and none contains "Algebra", "Падежи" or "Грамматика"
		assertUniformNotFound(responses, "Algebra", "Падежи", "Грамматика");
		// and opening "Greetings" through C1 is 200
		assertLessonPreview(own);
		assertEquals("Greetings", tree(own).get("lesson").get("title").asString());
	}

	@Test
	@DisplayName("[content-sharing/R4-S5] A teacher previews their own link")
	void aTeacherPreviewsTheirOwnLink() {
		// given a logged-in teacher A with the course "Литература 9 класс" with the lesson "Басни Крылова" and a link
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, course, "Басни Крылова", 1);
		String token = insertCourseLink(teacherA, course);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A previews the link and opens the lesson through it
		Response courseResponse = preview(client, token);
		Response lessonResponse = previewLesson(client, token, lesson);

		// then both responses are 200 as for another teacher
		JsonNode courseBody = assertCoursePreview(courseResponse);
		assertEquals("Литература 9 класс", courseBody.get("title").asString());
		JsonNode lessonBody = assertLessonPreview(lessonResponse);
		assertEquals("Басни Крылова", lessonBody.get("lesson").get("title").asString());
	}
}
