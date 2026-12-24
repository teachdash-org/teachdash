package com.teachdash.teacherplans.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.TestClient;
import com.teachdash.support.TestPlans;
import com.teachdash.teacherplans.support.TeacherPlanApiTestBase;

/** plans R3: what the PUT refuses, and that a refused request changes nothing. */
class TeacherPlanValidationTest extends TeacherPlanApiTestBase {

	/** What one refused request answered and what was stored for the teacher right after it. */
	private record Outcome(
			String body,
			Answer answer,
			Optional<TestPlans.Row> stored) {
	}

	private TestClient admin;
	private UUID teacher;
	private Optional<TestPlans.Row> before;
	private final List<Outcome> outcomes = new ArrayList<>();
	private final List<Outcome> expected = new ArrayList<>();

	private void givenATeacherOnStandard() {
		admin = loggedInAdmin();
		teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		testPlans().set(teacher, "standard", LocalDate.of(2030, 1, 31));
		before = testPlans().find(teacher);
	}

	/** Sends the body, later than the stored time of change, and records the answer and the stored row. */
	private void send(String body, Answer refusal) {
		testClock().advance(Duration.ofMinutes(1));
		var response = body == null ? admin.put(planPath(teacher)) : admin.put(planPath(teacher), body);
		outcomes.add(new Outcome(body, answerOf(response), testPlans().find(teacher)));
		expected.add(new Outcome(body, refusal, before));
	}

	@Test
	@DisplayName("[plans/R3-S4] A date in any other form is refused")
	void aDateInAnyOtherFormIsRefused() {
		// given a teacher on standard with validUntil 2030-01-31
		givenATeacherOnStandard();

		// when the admin sends planCode pro with each of these dates, written here as JSON strings
		for (String date : List.of("\"\"", "\"   \"", "\"2026-02-30\"", "\"2027-02-29\"", "\"0000-01-01\"",
				"\"+10000-01-01\"", "\"10000-01-01\"", "\"2030-1-31\"", "\"31.01.2030\"",
				"\"2030-01-31T00:00:00Z\"", "\" 2030-01-31\"", "\"2030-01-31 \"",
				"\"\u0662\u0660\u0663\u0660-\u0660\u0661-\u0663\u0661\"", "\"2030-01-31\\u0000\"", "\"\\ud800\"")) {
			send("{\"planCode\":\"pro\",\"validUntil\":" + date + "}", invalid("validUntil", "INVALID_FORMAT"));
		}

		// then each answer is 400 VALIDATION_FAILED with exactly validUntil INVALID_FORMAT
		// and the stored plan, its time of change included, is unchanged
		assertEquals(expected, outcomes);
	}

	@Test
	@DisplayName("[plans/R3-S5] A missing or unknown plan code is refused")
	void aMissingOrUnknownPlanCodeIsRefused() {
		// given a teacher on standard with validUntil 2030-01-31
		givenATeacherOnStandard();

		// when the admin sends a body without planCode, and one with each of these codes
		send("{\"validUntil\":\"2031-05-01\"}", invalid("planCode", "REQUIRED"));
		for (String code : List.of("null", "\"\"", "\"  \"")) {
			send("{\"planCode\":" + code + ",\"validUntil\":\"2031-05-01\"}", invalid("planCode", "REQUIRED"));
		}
		for (String code : List.of("\"gold\"", "\"PRO\"", "\" pro\"", "\"pro\\u0000\"", "\"\\ud800\"")) {
			send("{\"planCode\":" + code + ",\"validUntil\":\"2031-05-01\"}",
					invalid("planCode", "INVALID_FORMAT"));
		}

		// then each answer is 400 VALIDATION_FAILED with one error on planCode: REQUIRED for the first four and INVALID_FORMAT for the other five
		// and the stored plan, its time of change included, is unchanged
		assertEquals(expected, outcomes);
	}

	@Test
	@DisplayName("[plans/R3-S6] Errors of both fields are reported together")
	void errorsOfBothFieldsAreReportedTogether() {
		// given a teacher on standard
		givenATeacherOnStandard();

		// when the admin sends two bodies with both fields wrong
		send("{\"planCode\":\"gold\",\"validUntil\":\"2026-02-30\"}",
				invalid("planCode", "INVALID_FORMAT", "validUntil", "INVALID_FORMAT"));
		send("{\"validUntil\":\"tomorrow\"}", invalid("planCode", "REQUIRED", "validUntil", "INVALID_FORMAT"));

		// then both answers are 400 VALIDATION_FAILED with exactly those errors
		// and the stored plan is unchanged
		assertEquals(expected, outcomes);
	}

	@Test
	@DisplayName("[plans/R3-S7] A wrong type or a malformed body is refused")
	void aWrongTypeOrAMalformedBodyIsRefused() {
		// given a teacher on standard with validUntil 2030-01-31
		givenATeacherOnStandard();

		// when the admin sends wrong types of each field, then no body, a broken body and an array
		for (String code : List.of("1", "true", "[\"pro\"]", "{}")) {
			send("{\"planCode\":" + code + "}", invalid("planCode", "INVALID_TYPE"));
		}
		for (String date : List.of("20300131", "false", "[\"2030-01-31\"]", "{}")) {
			send("{\"planCode\":\"pro\",\"validUntil\":" + date + "}", invalid("validUntil", "INVALID_TYPE"));
		}
		Answer malformed = new Answer(400, "MALFORMED_REQUEST", null);
		send(null, malformed);
		send("{\"planCode\":", malformed);
		send("[]", malformed);

		// then the first four answers are planCode INVALID_TYPE, the next four validUntil INVALID_TYPE, and the last three 400 MALFORMED_REQUEST
		// and the stored plan, its time of change included, is unchanged
		assertEquals(expected, outcomes);
	}
}
