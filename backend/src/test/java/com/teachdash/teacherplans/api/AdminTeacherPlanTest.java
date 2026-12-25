package com.teachdash.teacherplans.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.TestClient;
import com.teachdash.support.TestPlans;
import com.teachdash.teacherplans.support.TeacherPlanApiTestBase;

import io.restassured.response.Response;

/** plans R3: the admin sets and reads a teacher's plan. */
class AdminTeacherPlanTest extends TeacherPlanApiTestBase {

	private static final LocalDate DATE = LocalDate.of(2030, 1, 31);

	@Test
	@DisplayName("[plans/R3-S1] The admin sets a plan with a date and reads it back")
	void theAdminSetsAPlanWithADateAndReadsItBack() {
		// given an admin, a teacher with 2 students, one library file of 1000 bytes and 120 tokens today, and another teacher with one student, a 30-byte file and 45 tokens today
		noonToday();
		TestClient admin = loggedInAdmin();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		createStudentsOf(teacher, "own", 2);
		createLibraryFile(teacher, 1000);
		recordTokens(teacher, 100, 20);
		UUID other = createTeacher("other@example.com", "teacher-pass-1");
		createStudentsOf(other, "their", 1);
		createLibraryFile(other, 30);
		recordTokens(other, 40, 5);
		testPlans().set(other, "free", LocalDate.of(2040, 12, 31));
		var otherPlan = testPlans().find(other);

		// when the admin sends {"planCode":"standard","validUntil":"2030-01-31"} for the teacher and then reads the teacher's plan
		var put = admin.put(planPath(teacher), "{\"planCode\":\"standard\",\"validUntil\":\"2030-01-31\"}");
		var read = admin.get(planPath(teacher));

		// then both answers are 200 with a Cache-Control that contains no-store and exactly this body
		for (Response response : List.of(put, read)) {
			response.then().statusCode(200)
					.header("Cache-Control", containsString("no-store"))
					.body("$", equalTo(view("standard", "2030-01-31", 2, 1000, 120)));
		}
		assertEquals(otherPlan, testPlans().find(other));
	}

	@Test
	@DisplayName("[plans/R3-S2] A new PUT replaces the whole plan")
	void aNewPutReplacesTheWholePlan() {
		// given a teacher on pro with validUntil 2030-01-31
		TestClient admin = loggedInAdmin();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		testPlans().set(teacher, "pro", DATE);
		UUID other = createTeacher("other@example.com", "teacher-pass-1");
		testPlans().set(other, "pro", DATE);
		var otherPlan = testPlans().find(other);

		// when the admin sends three bodies, one after another and each at a later time
		List<Response> answers = new ArrayList<>();
		List<TestPlans.Row> stored = new ArrayList<>();
		List<TestPlans.Row> expected = new ArrayList<>();
		for (String[] step : new String[][] {
				{ "{\"planCode\":\"free\",\"validUntil\":null}", "free", null },
				{ "{\"planCode\":\"standard\",\"validUntil\":\"2031-05-01\"}", "standard", "2031-05-01" },
				{ "{\"planCode\":\"standard\",\"note\":1}", "standard", null } }) {
			testClock().advance(Duration.ofHours(1));
			answers.add(admin.put(planPath(teacher), step[0]));
			testPlans().find(teacher).ifPresent(stored::add);
			expected.add(new TestPlans.Row(teacher, step[1], step[2] == null ? null : LocalDate.parse(step[2]),
					testClock().instant().truncatedTo(ChronoUnit.MICROS)));
		}
		var read = admin.get(planPath(teacher));

		// then each answer is 200 and shows the code just sent, with validUntil null, "2031-05-01" and null in that order
		answers.get(0).then().statusCode(200).body("plan.code", equalTo("free")).body("validUntil", equalTo(null));
		answers.get(1).then().statusCode(200).body("plan.code", equalTo("standard"))
				.body("validUntil", equalTo("2031-05-01"));
		answers.get(2).then().statusCode(200).body("plan.code", equalTo("standard"))
				.body("validUntil", equalTo(null));
		// and a read after the last one shows standard with validUntil null, and one plan is stored for the teacher
		read.then().statusCode(200).body("$", equalTo(view("standard", null, 0, 0)));
		assertEquals(1, testPlans().all().stream().filter(row -> row.teacherId().equals(teacher)).count());
		// and each PUT moves the stored plan's time of change to the time it was made
		assertEquals(expected, stored);
		assertEquals(otherPlan, testPlans().find(other));
	}

	@Test
	@DisplayName("[plans/R3-S3] The bounds of the date and past dates are accepted")
	void theBoundsOfTheDateAndPastDatesAreAccepted() {
		// given a teacher
		TestClient admin = loggedInAdmin();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");

		// when the admin sets pro with validUntil 0001-01-01, 9999-12-31, 2020-06-15 and 2028-02-29 in turn, reading the plan after each
		List<String> dates = List.of("0001-01-01", "9999-12-31", "2020-06-15", "2028-02-29");
		List<String> answers = new ArrayList<>();
		List<String> expected = new ArrayList<>();
		for (String date : dates) {
			var put = admin.put(planPath(teacher), Map.of("planCode", "pro", "validUntil", date));
			var read = admin.get(planPath(teacher));
			answers.add("PUT " + put.statusCode() + " " + validUntilOf(put));
			answers.add("GET " + read.statusCode() + " " + validUntilOf(read));
			expected.add("PUT 200 " + date);
			expected.add("GET 200 " + date);
		}

		// then every PUT and GET answers 200 with validUntil equal to the string sent
		assertEquals(expected, answers);
	}

	private static String validUntilOf(Response response) {
		return response.statusCode() == 200 ? response.jsonPath().getString("validUntil") : "";
	}

	/** One request on the plan path of an id and what it answered; compared as values, not as text. */
	private record Call(
			String id,
			String request,
			Answer answer) {
	}

	@Test
	@DisplayName("[plans/R3-S8] An id that is not a teacher is not found")
	void anIdThatIsNotATeacherIsNotFound() {
		// given an admin, another admin, a student, an unused UUID and the id abc
		createAdmin("admin@example.com", "admin-password-1");
		TestClient client = loggedInAs("admin@example.com");
		UUID otherAdmin = createAdmin("admin2@example.com", "admin-password-1");
		UUID student = createStudent("student@example.com", "student-pass-1");
		createTeacher("teacher@example.com", "teacher-pass-1");
		var stored = testPlans().all();
		List<String> ids = List.of(otherAdmin.toString(), student.toString(), UUID.randomUUID().toString(), "abc");

		// when the admin calls GET, and PUT with a valid, an unknown-tier and a broken body, on the plan path of each of the four
		List<Call> answers = new ArrayList<>();
		List<Call> expected = new ArrayList<>();
		for (String id : ids) {
			answers.add(new Call(id, "GET", answerOf(client.get(planPath(id)))));
			answers.add(new Call(id, "valid", answerOf(client.put(planPath(id), "{\"planCode\":\"pro\"}"))));
			answers.add(new Call(id, "gold", answerOf(client.put(planPath(id), "{\"planCode\":\"gold\"}"))));
			answers.add(new Call(id, "broken", answerOf(client.put(planPath(id), "{\"planCode\":"))));
			boolean malformedId = id.equals("abc");
			Answer notFound = new Answer(404, "NOT_FOUND", null);
			expected.add(new Call(id, "GET", notFound));
			expected.add(new Call(id, "valid", notFound));
			expected.add(new Call(id, "gold", malformedId ? notFound : invalid("planCode", "INVALID_FORMAT")));
			expected.add(new Call(id, "broken", malformedId ? notFound : new Answer(400, "MALFORMED_REQUEST", null)));
		}

		// then every GET and every valid PUT answers 404 NOT_FOUND
		// and for the two ids of existing users and the unused UUID the gold body gets 400 VALIDATION_FAILED and the broken body 400 MALFORMED_REQUEST, while for abc both get 404 NOT_FOUND
		assertEquals(expected, answers);
		// and no plan is stored for any of them
		assertEquals(stored, testPlans().all());
	}

	@Test
	@DisplayName("[plans/R3-S9] A deactivated teacher's plan is read and set, and kept on reactivation")
	void aDeactivatedTeachersPlanIsReadAndSetAndKept() {
		// given a teacher on pro with one student, one library file of 100 bytes and 70 tokens today, deactivated by the admin
		noonToday();
		TestClient admin = loggedInAdmin();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		createStudentsOf(teacher, "own", 1);
		createLibraryFile(teacher, 100);
		recordTokens(teacher, 60, 10);
		UUID other = createTeacher("other@example.com", "teacher-pass-1");
		createStudentsOf(other, "their", 2);
		createLibraryFile(other, 7);
		recordTokens(other, 8, 1);
		admin.post("/api/admin/teachers/" + teacher + "/deactivate").then().statusCode(204);

		// when the admin reads the plan, sets standard with a date, reactivates the teacher and reads the plan again
		var first = admin.get(planPath(teacher));
		var put = admin.put(planPath(teacher), "{\"planCode\":\"standard\",\"validUntil\":\"2030-01-31\"}");
		var reactivated = admin.post("/api/admin/teachers/" + teacher + "/reactivate");
		var last = admin.get(planPath(teacher));

		// then the first read answers 200 with pro and usage {"students":0,"mediaBytes":100,"llmTokensToday":70}
		reactivated.then().statusCode(204);
		first.then().statusCode(200).body("$", equalTo(view("pro", null, 0, 100, 70)));
		// and the PUT and the last read answer 200 with standard, 2030-01-31 and the same usage
		put.then().statusCode(200).body("$", equalTo(view("standard", "2030-01-31", 0, 100, 70)));
		last.then().statusCode(200).body("$", equalTo(view("standard", "2030-01-31", 0, 100, 70)));
	}

	@Test
	@DisplayName("[plans/R3-S10] Only an admin with a CSRF token reaches the admin paths")
	void onlyAnAdminWithACsrfTokenReachesTheAdminPaths() {
		// given a teacher on standard, another teacher, a student, a client without a session and an admin
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		testPlans().set(teacher, "standard");
		var stored = testPlans().find(teacher);
		createTeacher("other@example.com", "teacher-pass-1");
		createStudent("student@example.com", "student-pass-1");
		TestClient own = loggedInAs("teacher@example.com");
		TestClient other = loggedInAs("other@example.com");
		TestClient student = loggedInAs("student@example.com");
		TestClient visitor = newClient();
		TestClient admin = loggedInAdmin();

		// when the four non-admins call GET and PUT pro with a valid CSRF header, and the admin sends that PUT without one
		List<Answer> answers = new ArrayList<>();
		for (TestClient client : List.of(own, other, student, visitor)) {
			answers.add(answerOf(client.get(planPath(teacher))));
			answers.add(answerOf(client.put(planPath(teacher), "{\"planCode\":\"pro\"}")));
		}
		answers.add(answerOf(admin.snapshot().withoutCsrfHeader()
				.put(planPath(teacher), "{\"planCode\":\"pro\"}")));
		var read = admin.get(planPath(teacher));

		// then the teachers and the student get 403 FORBIDDEN, the client without a session 401 and the admin's PUT 403 CSRF_INVALID
		List<Answer> expected = new ArrayList<>();
		Answer forbidden = new Answer(403, "FORBIDDEN", null);
		Answer unauthenticated = new Answer(401, "UNAUTHENTICATED", null);
		for (int i = 0; i < 6; i++) {
			expected.add(forbidden);
		}
		expected.add(unauthenticated);
		expected.add(unauthenticated);
		expected.add(new Answer(403, "CSRF_INVALID", null));
		assertEquals(expected, answers);
		// and the admin's read then answers 200 with standard
		read.then().statusCode(200).body("plan.code", equalTo("standard"));
		assertEquals(stored, testPlans().find(teacher));
	}
}
