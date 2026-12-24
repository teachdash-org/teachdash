package com.teachdash.translation.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.translation.support.TranslationApiTest;

/** translation R1: a teacher-only item is not found for the student. */
class TeacherOnlyTranslationTest extends TranslationApiTest {

	private static void assertItemNotFound(Response response) {
		assertEquals(404, response.statusCode(), response.asString());
		assertEquals("NOT_FOUND", response.jsonPath().getString("code"));
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"));
	}

	@Test
	@DisplayName("[translation/R1-S13] A teacher-only item is not found for the student and translates for the teacher")
	void aTeacherOnlyItemIsNotFoundForTheStudentAndTranslatesForTheTeacher() {
		// given an open en/en lesson and an open ru/ru lesson, each with a hidden theory item
		UUID teacherId = teacher("teacher@example.com", "uk");
		UUID studentId = student(teacherId, "Anna Smith", "anna@example.com", "uk");
		Item english = item(teacherId, createCourse(teacherId, "English", "en", "en"), "theory", null,
				theory("I like green apples."));
		Item russian = item(teacherId, createCourse(teacherId, "Русский", "ru", "ru"), "theory", null,
				theory("Я люблю зелёные яблоки."));
		for (Item item : List.of(english, russian)) {
			open(item, studentId);
			hideItem(item.itemId());
		}
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("teacher@example.com");
		for (int i = 0; i < 4; i++) {
			llm.willAnswer("переклад", 1, 1);
		}

		// when the student asks for words of each, and then the owning teacher asks for the same words
		Response studentEnglish = translate(student, english.studentPath(), "green apples", "I like green apples.");
		Response studentRussian = translate(student, russian.studentPath(), "яблоки", "Я люблю зелёные яблоки.");
		int callsForTheStudent = llm.requests().size();
		Response teacherEnglish = translate(teacher, english.teacherPath(), "green apples", "I like green apples.");
		Response teacherRussian = translate(teacher, russian.teacherPath(), "яблоки", "Я люблю зелёные яблоки.");

		// then the student gets 404 without errors and no provider call, the teacher gets 200
		assertAll(
				() -> assertItemNotFound(studentEnglish),
				() -> assertItemNotFound(studentRussian),
				() -> assertEquals(0, callsForTheStudent),
				() -> assertEquals(200, teacherEnglish.statusCode(), teacherEnglish.asString()),
				() -> assertEquals(200, teacherRussian.statusCode(), teacherRussian.asString()));
	}
}
