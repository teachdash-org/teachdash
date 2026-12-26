package com.teachdash.parts.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import com.teachdash.homework.support.HomeworkApiTest;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** parts R8: the teacher and the admin keep hidden parts, and the answer entries are marked. */
@Import(FakeLlmClient.class)
class HiddenPartTeacherReadsTest extends HomeworkApiTest {

	private static final String FREE_TEXT = "{\"prompt\":\"Write about your day\",\"minLength\":1,\"maxLength\":100}";

	@Autowired
	private FakeLlmClient llm;

	private static JsonNode ok(Response response) {
		assertEquals(200, response.statusCode(), response.asString());
		return tree(response);
	}

	private static List<String> ids(JsonNode array) {
		List<String> ids = new ArrayList<>();
		for (JsonNode entry : array) {
			ids.add(entry.get("id").asString());
		}
		return ids;
	}

	private static void assertMarked(JsonNode answer) {
		assertTrue(answer.path("teacherOnly").isBoolean(), "no boolean teacherOnly in " + answer);
		assertTrue(answer.path("teacherOnly").asBoolean(), answer.toString());
	}

	@Test
	@DisplayName("[parts/R8-S5] The teacher and the admin keep hidden parts, with the answer entry marked")
	void theTeacherAndTheAdminKeepHiddenPartsWithTheAnswerEntryMarked() {
		llm.reset();
		// given a lesson of teacher A with a hidden part with a plain image item and a free-text item answered by a
		// student, unchecked and in a completed homework, and an admin
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD, "uk");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Secret part", 1);
		byte[] bytes = PhotoFixtures.png(400);
		Row file = files().createLibraryImage(teacher, bytes, "image/png", Instant.now(clock));
		UUID image = createItem(teacher, part, "image",
				"{\"mediaId\":\"" + file.id() + "\",\"caption\":\"A cat\",\"alt\":\"Cat\"}", 1, "Picture");
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", image)
				.param("media", file.id())
				.update();
		UUID text = createItem(teacher, part, "free-text", FREE_TEXT, 2, "My day");
		createAnswer(student, text, "unchecked", "\"My day is good\"");
		UUID homework = createHomework(teacher, course, student, null, null, null, "completed", Instant.now(clock),
				text);
		hidePart(part);
		TestClient owner = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		llm.willAnswer("день", 1, 1);

		// when teacher A lists the parts and items, reads the file, the answers, the homework, the unchecked list and
		// translates a word of the item, and the admin reads the lesson
		String base = "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts";
		Response parts = owner.get(base);
		Response items = owner.get(base + "/" + part + "/items");
		Response media = owner.get("/api/media/" + file.id());
		Response answers = owner.get("/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson
				+ "/answers");
		Response ofHomework = owner.get(homeworkPath(course, student, homework));
		Response unchecked = owner
				.get("/api/teacher/courses/" + course + "/students/" + student + "/answers/unchecked");
		Response translated = owner.post(base + "/" + part + "/items/" + text + "/translate",
				"{\"selection\": \"day\", \"context\": \"Write about your day\"}");
		Response byAdmin = admin.get(
				"/api/admin/teachers/" + teacher + "/courses/" + course + "/lessons/" + lesson);

		// then every read is 200 and holds the part and its items, both answer entries are marked, the items are not
		// teacher-only and the admin part has no hidden property
		assertAll(
				() -> assertEquals(List.of(part.toString()), ids(ok(parts))),
				() -> {
					JsonNode listed = ok(items);
					assertEquals(List.of(image.toString(), text.toString()), ids(listed));
					for (JsonNode item : listed) {
						assertFalse(item.path("teacherOnly").asBoolean(true), item.toString());
					}
				},
				() -> {
					assertEquals(200, media.statusCode());
					assertEquals(bytes.length, media.asByteArray().length);
				},
				() -> {
					JsonNode entries = ok(answers);
					assertEquals(1, entries.size(), entries.toString());
					assertEquals(text.toString(), entries.get(0).get("itemId").asString());
					assertMarked(entries.get(0));
				},
				() -> {
					JsonNode held = ok(ofHomework).get("items");
					assertEquals(1, held.size(), held.toString());
					assertEquals(text.toString(), held.get(0).get("itemId").asString());
					assertMarked(held.get(0).get("answer"));
				},
				() -> {
					JsonNode entries = ok(unchecked);
					assertEquals(1, entries.size(), entries.toString());
					assertEquals(text.toString(), entries.get(0).get("itemId").asString());
				},
				() -> assertEquals(200, translated.statusCode(), translated.asString()),
				() -> {
					JsonNode body = ok(byAdmin);
					assertEquals(List.of(part.toString()), ids(body.get("parts")));
					assertEquals(List.of(image.toString(), text.toString()),
							ids(body.get("parts").get(0).get("items")));
					assertFalse(body.get("parts").get(0).has("hidden"), body.toString());
				});
	}
}
