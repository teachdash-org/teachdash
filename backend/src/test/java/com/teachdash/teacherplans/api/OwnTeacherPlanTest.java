package com.teachdash.teacherplans.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.TestClient;
import com.teachdash.teacherplans.support.TeacherPlanApiTestBase;

import io.restassured.response.Response;

/** plans R5: a teacher reads the own plan and usage. */
class OwnTeacherPlanTest extends TeacherPlanApiTestBase {

	private static final LocalDate DATE = LocalDate.of(2030, 1, 31);

	@Test
	@DisplayName("[plans/R5-S1] A teacher with nothing yet reads the own plan")
	void aTeacherWithNothingYetReadsTheOwnPlan() {
		// given a teacher on pro with no date, no students and no files
		createTeacher("teacher@example.com", "teacher-pass-1");
		createBystander();
		TestClient own = loggedInAs("teacher@example.com");

		// when the teacher reads the own plan
		Response read = own.get(OWN_PLAN);

		// then the answer is 200 with no-store and exactly this body
		read.then().statusCode(200)
				.header("Cache-Control", containsString("no-store"))
				.body("$", equalTo(view("pro", null, 0, 0)));
	}

	@Test
	@DisplayName("[plans/R5-S2] A teacher never reads another teacher's plan")
	void aTeacherNeverReadsAnotherTeachersPlan() {
		// given teacher A on standard with a date, two students, a 700-byte file and 900 tokens today, and teacher B on free with one student, a 30-byte file and 41 tokens today
		noonToday();
		UUID a = createTeacher("a@example.com", "teacher-pass-1");
		testPlans().set(a, "standard", DATE);
		createStudentsOf(a, "a", 2);
		createLibraryFile(a, 700);
		recordTokens(a, 800, 100);
		createAnswerFile(a, createStudent("a-answer@example.com", "student-pass-1"), 500);
		UUID b = createTeacher("b@example.com", "teacher-pass-1");
		testPlans().set(b, "free");
		createStudentsOf(b, "b", 1);
		createLibraryFile(b, 30);
		recordTokens(b, 40, 1);
		TestClient own = loggedInAs("b@example.com");

		// when teacher B reads the own plan with A's id in the query
		Response read = own.get(OWN_PLAN + "?id=" + a + "&teacherId=" + a);

		// then the answer is 200 with B's values
		read.then().statusCode(200).body("$", equalTo(view("free", null, 1, 30, 41)));
	}

	@Test
	@DisplayName("[plans/R5-S3] Usage counts the students and the library files")
	void usageCountsTheStudentsAndTheLibraryFiles() {
		// given two students with a password, one without, an active join link, library files of 1000 and 234 bytes and an answer file of 500 bytes, and usage rows of 100 and 20 and of 30 and 5 tokens today
		noonToday();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		UUID first = createStudent("first@example.com", "student-pass-1");
		assignStudent(teacher, first);
		assignStudent(teacher, createStudent("second@example.com", "student-pass-1"));
		insertOwnStudent(teacher, "Third", "third@example.com");
		createJoinLink(teacher);
		createLibraryFile(teacher, 1000);
		createLibraryFile(teacher, 234);
		createAnswerFile(teacher, first, 500);
		recordTokens(teacher, 100, 20);
		recordTokens(teacher, 30, 5);
		createBystander();
		TestClient own = loggedInAs("teacher@example.com");

		// when the teacher reads the own plan, then again with a file above 2 GiB, stored as a row only
		Response read = own.get(OWN_PLAN);
		createLibraryFile(teacher, 3_000_000_000L);
		Response large = own.get(OWN_PLAN);

		// then usage is exactly 3 students, 1234 bytes and 155 tokens
		read.then().statusCode(200).body("usage",
				equalTo(Map.of("students", 3, "mediaBytes", 1234, "llmTokensToday", 155)));
		// and the sum above 2 GiB is whole
		large.then().statusCode(200).body("$", equalTo(view("pro", null, 3, 3_000_001_234L, 155)));
	}

	@Test
	@DisplayName("[plans/R5-S4] Only a teacher reads the own plan")
	void onlyATeacherReadsTheOwnPlan() {
		// given a teacher, an admin, a student and a client without a session
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		testPlans().set(teacher, "free", DATE);
		createStudentsOf(teacher, "own", 1);
		createLibraryFile(teacher, 40);
		createBystander();
		createStudent("student@example.com", "student-pass-1");
		TestClient own = loggedInAs("teacher@example.com");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("student@example.com");
		TestClient visitor = newClient();

		// when each of them reads the own plan
		Response ownRead = own.get(OWN_PLAN);
		List<Response> refusals = List.of(admin.get(OWN_PLAN), student.get(OWN_PLAN), visitor.get(OWN_PLAN));

		// then the teacher gets 200 with the own plan
		ownRead.then().statusCode(200).body("$", equalTo(view("free", "2030-01-31", 1, 40)));
		// and the admin and the student get 403 and the client without a session 401, with no plan in the body
		List<Answer> answers = new ArrayList<>();
		for (Response refusal : refusals) {
			answers.add(answerOf(refusal));
			Map<String, Object> body = refusal.jsonPath().getMap("$");
			assertEquals(List.of(), List.of("plan", "validUntil", "usage").stream().filter(body::containsKey).toList(),
					refusal.asString());
		}
		Answer forbidden = new Answer(403, "FORBIDDEN", null);
		assertEquals(List.of(forbidden, forbidden, new Answer(401, "UNAUTHENTICATED", null)), answers);
	}
}
