package com.teachdash.items.api;

import static com.teachdash.items.support.MatchingPayloads.pair;
import static com.teachdash.items.support.MatchingPayloads.payload;
import static com.teachdash.items.support.MatchingPayloads.withExtraRights;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-matching R4: teacher scoping of an item with extra right options. */
class MatchingExtraRightsAccessTest extends ChoiceAnswersApiTest {

	private static Map<String, Object> english(String extraRight) {
		return withExtraRights(
				payload(pair("Anna", "chess"), pair("Ben", "swimming"), pair("Clara", "drawing")), extraRight);
	}

	@Test
	@DisplayName("[item-matching/R4-S11] Another teacher and another teacher's student cannot reach an item with extra rights")
	void anotherTeacherAndTheirStudentCannotReachTheItem() {
		// given teacher A with a part, the student "Anna" and an open lesson, and teacher B with the student "Борис"
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID part = createPart(teacherA, lesson, "Hello", 1);
		UUID anna = assignedStudent(teacherA, course, "Anna", "anna@example.com");
		createAccess(course, anna, lesson);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		teacherStudent(teacherB, "Борис", "boris@example.com");
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		String items = ItemApiTest.items(course, lesson, part);
		var sent = english("cycling");

		// when teacher A adds the item and Anna answers it with "cycling" for the first left
		Response added = a.post(items, Map.of("type", "matching", "payload", sent));
		added.then().statusCode(201);
		UUID item = UUID.fromString(added.path("id"));
		String answer = body("[\"cycling\", null, null]");
		Response answered = submitRaw(annaClient, course, lesson, item, answer);
		// and Борис and teacher B try to reach it
		Response borisRead = read(boris, course, lesson);
		Response bAdds = b.post(items, Map.of("type", "matching", "payload", sent));
		Response bEdits = b.patch(itemUrl(course, lesson, part, item),
				Map.of("version", 1, "payload", english("бег")));
		Response bLists = b.get(items);
		Response bReads = teacherReads(b, course, anna, lesson);
		Response borisSubmits = submitRaw(boris, course, lesson, item, answer);

		// then Anna's submit succeeds
		answered.then().statusCode(200);
		// and every request of teacher B and of Борис is 404 NOT_FOUND
		assertHidden(borisRead);
		assertNotFoundResponse(bAdds);
		assertNotFoundResponse(bEdits);
		assertNotFoundResponse(bLists);
		assertNotFoundResponse(bReads);
		assertNotFoundResponse(borisSubmits);
		// and Борис's read holds no text of a pair or an extra
		EchoCheck.assertAbsent(borisRead, "Anna", "Ben", "Clara", "chess", "swimming", "drawing", "cycling");
		// and A's part has only the one item with its payload and version unchanged
		assertEquals(1, countItems(part));
		assertEquals(1, readItem(item).version());
		assertEquals(json(MatchingPayloads.json(sent)), storedPayload(item));
	}
}
