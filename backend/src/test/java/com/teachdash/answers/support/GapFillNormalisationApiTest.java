package com.teachdash.answers.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;

/** Base of the gap-fill normalisation tests (answers R4, R5): one student, several courses of one teacher. */
public abstract class GapFillNormalisationApiTest extends AnswersApiTest {

	protected static final String ANNA = "anna@example.com";

	protected static String resultOf(Response response) {
		response.then().statusCode(200);
		return response.jsonPath().getString("result");
	}

	/** Asserts the result of each response, in order. */
	protected static void assertResults(List<Response> responses, String... expected) {
		assertEquals(expected.length, responses.size());
		List<String> actual = new ArrayList<>();
		for (Response response : responses) {
			actual.add(resultOf(response));
		}
		assertEquals(List.of(expected), actual);
	}

	/** Submits each answer (an array of strings, one per gap) to the item, in order, each as a first answer. */
	protected List<Response> submitAll(TestClient student, Open open, String[]... answers) {
		List<Response> responses = new ArrayList<>();
		for (String[] answer : answers) {
			responses.add(submitFirstAnswer(student, open, answer));
		}
		return responses;
	}

	protected static String[] answer(String... strings) {
		return strings;
	}

	/** English B1 (en, en), Anna, one gap-fill item. */
	protected Open englishItem(String[]... gaps) {
		return openGapFill("Anna", ANNA, gaps);
	}

	/** A course (instruction, target) with an item and a student "Anna" of a new teacher. */
	protected Open courseItem(String instruction, String target, String[]... gaps) {
		return openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "Course", instruction, target,
				"Anna", ANNA, "Cats", gaps);
	}

	/** Another course of the same teacher and student, with one open lesson holding one gap-fill item. */
	protected Open anotherCourseItem(Open first, String instruction, String target, String[]... gaps) {
		UUID course = createCourse(first.teacher(), "Course " + UUID.randomUUID(), instruction, target);
		UUID lesson = createLesson(first.teacher(), course, "Greetings", 1);
		UUID part = createPart(first.teacher(), lesson, "Hello", 1);
		UUID item = createGapFillItem(first.teacher(), part, "Cats", 1, 1, gaps);
		assignCourse(course, first.student());
		createAccess(course, first.student(), lesson);
		return new Open(first.teacher(), course, lesson, part, item, first.student());
	}
}
