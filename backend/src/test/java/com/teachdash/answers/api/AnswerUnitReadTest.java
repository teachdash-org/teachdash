package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerUnitApiTest.assertComplete;
import static com.teachdash.answers.support.AnswerUnitApiTest.assertKeys;
import static com.teachdash.answers.support.AnswerUnitApiTest.assertResult;
import static com.teachdash.answers.support.AnswerUnitApiTest.ok;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R32: an answer filled in part counts as not answered, and every read gives the units. */
class AnswerUnitReadTest extends HomeworkReviewApiTest {

	private static final String STUDENT = "anna@example.com";

	private static final String TEACHER = "a@example.com";

	@Test
	@DisplayName("[answers/R32-S1] An answer filled in part counts as not answered")
	void anAnswerFilledInPartCountsAsNotAnswered() {
		// given a student whose only answers in an open lesson and a homework are a two-gap item with one gap filled
		// and a right one-gap item
		Setup s = englishSetup();
		UUID two = createGapFillItem(s.teacher(), s.part(), "Two", 1, 1, gap("cat"), gap("dog"));
		UUID one = createGapFillItem(s.teacher(), s.part(), "One", 2, 1, gap("cat"));
		UUID homework = homeworkOf(s.teacher(), s.course(), s.student(), "new", two, one);
		UUID group = insertGroup(s.teacher(), "Morning");
		insertGroupMember(group, s.student());
		TestClient student = loggedInAs(STUDENT);
		TestClient teacher = loggedInAs(TEACHER);
		Response partly = put(student, s, two, "[\"cat\", \"\"]");
		Response right = put(student, s, one, "[\"cat\"]");

		// when the reads are made, then the student fills the second gap and they are made again
		List<Executable> checks = new ArrayList<>(reads(s, student, teacher, group, homework, two, one, false));
		Response filled = put(student, s, two, "[\"\", \"dog\"]");
		checks.addAll(reads(s, student, teacher, group, homework, two, one, true));

		// then the two-gap item counts as unanswered at first, and as correct after the fill
		checks.add(() -> {
			JsonNode body = ok(partly);
			assertResult(body, "wrong");
			assertComplete(body, false);
		});
		checks.add(() -> assertComplete(ok(right)));
		checks.add(() -> {
			JsonNode body = ok(filled);
			assertResult(body, "correct");
			assertComplete(body);
		});
		assertAll(checks);
	}

	/** The entry, progress, homework and group reads, made now, as checks of the two-gap item filled or not. */
	private List<Executable> reads(Setup s, TestClient student, TestClient teacher, UUID group, UUID homework,
			UUID two, UUID one, boolean filled) {
		JsonNode own = okEntries(studentReads(student, s.course(), s.lesson()), 2);
		JsonNode seen = okEntries(teacherReads(teacher, s.course(), s.student(), s.lesson()), 2);
		Response ownProgress = student.get("/api/student/courses/" + s.course() + "/progress");
		Response progress = teacher.get(
				"/api/teacher/courses/" + s.course() + "/students/" + s.student() + "/progress");
		Response list = listHomework(student);
		JsonNode read = okHomework(readHomework(student, homework));
		String lessonPath = "/api/teacher/groups/" + group + "/lessons/" + s.lesson();
		Response results = teacher.get(lessonPath + "/results");
		Response members = teacher.get(lessonPath + "/members");

		String when = filled ? "after the fill" : "before the fill";
		int counted = filled ? 2 : 1;
		List<Executable> checks = new ArrayList<>();
		for (JsonNode entries : List.of(own, seen)) {
			checks.add(() -> {
				assertResult(entryOf(entries, two), filled ? "correct" : "wrong");
				assertComplete(entryOf(entries, two), filled);
				assertComplete(entryOf(entries, one));
			});
		}
		checks.add(() -> {
			for (JsonNode item : read.get("items")) {
				boolean isTwo = two.toString().equals(item.get("id").asString());
				assertComplete(item.get("answer"), filled || !isTwo);
			}
		});
		for (Response response : List.of(ownProgress, progress)) {
			checks.add(() -> assertEquals(
					json("{\"answerable\": 2, \"correct\": %d, \"wrong\": 0, \"unchecked\": 0, \"unanswered\": %d}"
							.formatted(counted, 2 - counted)),
					tree(response).get("total"), "progress " + when));
		}
		checks.add(() -> assertEquals(counted, okList(list, 1).get(0).get("answeredCount").asInt(),
				"answeredCount " + when));
		checks.add(() -> {
			JsonNode items = tree(results).get("items");
			assertEquals(2, items.size(), results.asString());
			for (JsonNode item : items) {
				int answered = filled || !two.toString().equals(item.get("itemId").asString()) ? 1 : 0;
				assertEquals(List.of(answered, 0, 0, 1 - answered),
						List.of(item.get("correct").asInt(), item.get("wrong").asInt(),
								item.get("unchecked").asInt(), item.get("notAnswered").asInt()),
						"group item counts " + when + ": " + results.asString());
			}
		});
		checks.add(() -> {
			JsonNode member = tree(members).get(0);
			assertEquals(List.of(counted, counted, 0, 0),
					List.of(member.get("answered").asInt(), member.get("correct").asInt(),
							member.get("wrong").asInt(), member.get("unchecked").asInt()),
					"group member counts " + when + ": " + members.asString());
		});
		return checks;
	}

	@Test
	@DisplayName("[answers/R32-S3] Units are given on the response and every read")
	void unitsAreGivenOnTheResponseAndEveryRead() {
		// given a Russian and an English gap-fill item of an open homework answered in one gap, one not answered,
		// and an answered free text item
		Setup s = setup("Русский язык", "ru", null, "Анна Иванова", STUDENT);
		UUID russian = createGapFillItem(s.teacher(), s.part(), "Животные", 1, 1, gap("кот"), gap("собака"));
		UUID english = createGapFillItem(s.teacher(), s.part(), "Animals", 2, 1, gap("cat"), gap("dog"));
		UUID untouched = createGapFillItem(s.teacher(), s.part(), "Пусто", 3, 1, gap("ёж"));
		UUID essay = createItem(s.teacher(), s.part(), "free-text", "Сочинение",
				FreeTextPayloads.json(FreeTextPayloads.payload("Опишите день.")), 4, 1);
		UUID homework = homeworkOf(s.teacher(), s.course(), s.student(), "new", russian, english, untouched, essay);
		TestClient student = loggedInAs(STUDENT);
		TestClient teacher = loggedInAs(TEACHER);

		// when the student submits and reads the answers and the homework, and the teacher reads them
		Response russianResponse = put(student, s, russian, "[\"кот\", \"\"]");
		Response englishResponse = put(student, s, english, "[\"\", \"dog\"]");
		Response essayResponse = put(student, s, essay, "\"Долгая прогулка\"");
		JsonNode own = okEntries(studentReads(student, s.course(), s.lesson()), 3);
		JsonNode seen = okEntries(teacherReads(teacher, s.course(), s.student(), s.lesson()), 3);
		JsonNode ownHomework = okHomework(readHomework(student, homework));
		Response teacherHomework = teacher.get(homeworkPath(s.course(), s.student(), homework));

		// then the response and every entry have complete and the units, null for the free text, and the
		// unanswered item has no entry
		List<Executable> checks = new ArrayList<>();
		for (Response response : List.of(russianResponse, englishResponse, essayResponse)) {
			checks.add(() -> {
				ok(response);
				assertEquals(SUBMIT_PROPERTIES, response.jsonPath().getMap("$").keySet());
			});
		}
		checks.add(() -> assertRussianUnits(ok(russianResponse)));
		checks.add(() -> assertEnglishUnits(ok(englishResponse)));
		checks.add(() -> assertCompleteAndUnits(ok(essayResponse), NOT_CHECKED));
		for (JsonNode entries : List.of(own, seen)) {
			checks.add(() -> assertRussianUnits(entryOf(entries, russian)));
			checks.add(() -> assertEnglishUnits(entryOf(entries, english)));
			checks.add(() -> assertCompleteAndUnits(entryOf(entries, essay), NOT_CHECKED));
		}
		checks.add(() -> assertHomeworkAnswers(ownHomework.get("items"), "id", russian, english, untouched, essay));
		checks.add(() -> {
			teacherHomework.then().statusCode(200);
			assertHomeworkAnswers(tree(teacherHomework).get("items"), "itemId", russian, english, untouched, essay);
		});
		assertAll(checks);
	}

	private static void assertRussianUnits(JsonNode responseOrEntry) {
		assertComplete(responseOrEntry, false);
		assertKeys(responseOrEntry, "0", "1");
		assertUnit(responseOrEntry, "0", "correct", 1, null, true, List.of("кот"));
		assertUnit(responseOrEntry, "1", null, 0, null, false, List.of("собака"));
	}

	private static void assertEnglishUnits(JsonNode responseOrEntry) {
		assertComplete(responseOrEntry, false);
		assertKeys(responseOrEntry, "0", "1");
		assertUnit(responseOrEntry, "0", null, 0, null, false, List.of("cat"));
		assertUnit(responseOrEntry, "1", "correct", 1, null, true, List.of("dog"));
	}

	private static void assertHomeworkAnswers(JsonNode items, String idProperty, UUID russian, UUID english,
			UUID untouched, UUID essay) {
		assertEquals(4, items.size());
		for (JsonNode item : items) {
			String id = item.get(idProperty).asString();
			JsonNode answer = item.get("answer");
			if (russian.toString().equals(id)) {
				assertRussianUnits(answer);
			}
			else if (english.toString().equals(id)) {
				assertEnglishUnits(answer);
			}
			else if (essay.toString().equals(id)) {
				assertCompleteAndUnits(answer, NOT_CHECKED);
			}
			else {
				assertEquals(untouched.toString(), id);
				assertEquals(json("null"), answer);
			}
		}
	}

	private static Response put(TestClient student, Setup setup, UUID item, String answerJson) {
		return submitRaw(student, setup.course(), setup.lesson(), item, "{\"answer\": " + answerJson + "}");
	}
}
