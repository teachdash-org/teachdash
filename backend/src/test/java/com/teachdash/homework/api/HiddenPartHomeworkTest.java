package com.teachdash.homework.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** parts R8: the student's homework and the items a homework takes, for a hidden part. */
class HiddenPartHomeworkTest extends HomeworkReviewApiTest {

	private static void assertTeacherOnlyRefusal(Response response) {
		assertEquals(409, response.statusCode(), response.asString());
		assertEquals("ITEM_TEACHER_ONLY", response.jsonPath().getString("code"), response.asString());
	}

	@Test
	@DisplayName("[parts/R8-S6] A completed homework leaves a hidden part out")
	void aCompletedHomeworkLeavesAHiddenPartOut() {
		// given a completed English homework with answered items of two parts, one then hidden
		Setup setup = englishSetup();
		UUID shown = answeredItem(setup, "Visible task");
		UUID secretPart = createPart(setup.teacher(), setup.lesson(), "Secret part", 2);
		UUID hidden = createGapFillItem(setup.teacher(), secretPart, "Secret task", 1, 1, gap("cat"));
		createAnswer(setup.student(), hidden, "correct", "[\"cat\"]");
		UUID english = homeworkOf(setup.teacher(), setup.course(), setup.student(), "completed", shown, hidden);
		// and a completed Russian homework whose only item's part is then hidden
		UUID course = createCourse(setup.teacher(), "Литература 9 класс", "ru", null);
		assignCourse(course, setup.student());
		UUID lesson = createLesson(setup.teacher(), course, "Сказки", 1);
		createAccess(course, setup.student(), lesson);
		UUID russianPart = createPart(setup.teacher(), lesson, "Тайная часть", 1);
		UUID secret = createGapFillItem(setup.teacher(), russianPart, "Тайное задание", 1, 1, gap("кот"));
		createAnswer(setup.student(), secret, "correct", "[\"кот\"]");
		UUID russian = homeworkOf(setup.teacher(), course, setup.student(), "completed", secret);
		hidePart(secretPart);
		hidePart(russianPart);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student lists their homework and reads both
		Response list = listHomework(anna);
		Response first = readHomework(anna, english);
		Response second = readHomework(anna, russian);

		// then the English one counts 1 and holds the visible item, and the Russian one is listed and read empty
		JsonNode entries = okList(list, 2);
		Map<String, JsonNode> listed = new HashMap<>();
		for (JsonNode entry : entries) {
			listed.put(entry.get("id").asString(), entry);
		}
		JsonNode one = okHomework(first).get("items");
		JsonNode none = okHomework(second).get("items");
		assertAll(
				() -> assertEquals(1, listed.get(english.toString()).get("itemCount").asInt(), "English itemCount"),
				() -> assertEquals(1, listed.get(english.toString()).get("answeredCount").asInt(),
						"English answeredCount"),
				() -> assertEquals(0, listed.get(russian.toString()).get("itemCount").asInt(), "Russian itemCount"),
				() -> assertEquals(0, listed.get(russian.toString()).get("answeredCount").asInt(),
						"Russian answeredCount"),
				() -> assertEquals(1, one.size(), one.toString()),
				() -> assertEquals(shown.toString(), one.get(0).get("id").asString()),
				() -> assertEquals(0, none.size(), none.toString()),
				// and no id or title of a hidden item appears
				() -> assertAll(List.of(list, first, second).stream().map(response -> () -> {
					for (String secretText : List.of(hidden.toString(), secret.toString(), "Secret task",
							"Тайное задание", "Secret part", "Тайная часть")) {
						assertFalse(response.asString().contains(secretText), response.asString());
					}
				})));
	}

	@Test
	@DisplayName("[parts/R8-S7] A homework takes no item of a hidden part")
	void aHomeworkTakesNoItemOfAHiddenPart() {
		// given a student of teacher A, an open Russian lesson with a visible answerable item, a hidden part with
		// an answerable and a theory item, and a new homework
		Setup setup = setup("Литература 9 класс", "ru", null, "Анна", "anna@example.com");
		UUID visible = item(setup, "Видимое задание");
		UUID secretPart = createPart(setup.teacher(), setup.lesson(), "Тайная часть", 2);
		UUID hidden = createGapFillItem(setup.teacher(), secretPart, "Тайное задание", 1, 1, gap("кот"));
		UUID theory = createItem(setup.teacher(), secretPart, "theory", allTypePayloads().get("theory"), 2,
				"Правило");
		UUID homework = homeworkOf(setup.teacher(), setup.course(), setup.student(), "new",
				item(setup, "Другое задание"));
		hidePart(secretPart);
		Rows before = rows();
		List<String> items = itemSnapshot();
		TestClient client = loggedInAs("a@example.com");

		// when teacher A creates with the visible and the hidden item, with the theory item alone, and adds the
		// hidden answerable item to the homework
		String path = homeworkPath(setup.course(), setup.student());
		Response mixed = client.post(path, "{\"itemIds\": [\"" + visible + "\", \"" + hidden + "\"]}");
		Response alone = client.post(path, "{\"itemIds\": [\"" + theory + "\"]}");
		Response added = client.put(homeworkItemPath(setup.course(), setup.student(), homework, hidden));

		// then all three are 409 ITEM_TEACHER_ONLY and nothing is stored or changed
		assertAll(
				() -> assertTeacherOnlyRefusal(mixed),
				() -> assertTeacherOnlyRefusal(alone),
				() -> assertTeacherOnlyRefusal(added),
				() -> assertEquals(before, rows()),
				() -> assertEquals(items, itemSnapshot()));
	}
}
