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

/** parts R8: an item of a hidden part is not translated for the student. */
class HiddenPartTranslationTest extends TranslationApiTest {

	private static void assertItemNotFound(Response response) {
		assertEquals(404, response.statusCode(), response.asString());
		assertEquals("NOT_FOUND", response.jsonPath().getString("code"));
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"));
	}

	@Test
	@DisplayName("[parts/R8-S11] An item of a hidden part is not translated for the student")
	void anItemOfAHiddenPartIsNotTranslatedForTheStudent() {
		// given an open en/en lesson and an open ru/ru lesson, each with a theory item in a hidden part
		UUID teacherId = teacher("teacher@example.com", "uk");
		UUID studentId = student(teacherId, "Anna Smith", "anna@example.com", "uk");
		Item english = item(teacherId, createCourse(teacherId, "English", "en", "en"), "theory", null,
				theory("I like green apples."));
		Item russian = item(teacherId, createCourse(teacherId, "Русский", "ru", "ru"), "theory", null,
				theory("Я люблю зелёные яблоки."));
		for (Item item : List.of(english, russian)) {
			open(item, studentId);
			hidePart(item.partId());
		}
		TestClient student = loggedInAs("anna@example.com");
		llm.willAnswer("переклад", 1, 1);
		llm.willAnswer("переклад", 1, 1);

		// when the student asks for words of each
		Response studentEnglish = translate(student, english.studentPath(), "green apples", "I like green apples.");
		Response studentRussian = translate(student, russian.studentPath(), "яблоки", "Я люблю зелёные яблоки.");

		// then both are 404 NOT_FOUND with no errors property and no provider call
		assertAll(
				() -> assertItemNotFound(studentEnglish),
				() -> assertItemNotFound(studentRussian),
				() -> assertEquals(0, llm.requests().size()));
	}
}
