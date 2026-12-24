package com.teachdash.items.api;

import static com.teachdash.items.support.ImagePayloads.json;
import static com.teachdash.items.support.ImagePayloads.payload;
import static com.teachdash.items.support.ImagePayloads.uploadJpeg;
import static com.teachdash.items.support.ImagePayloads.uploadPng;
import static com.teachdash.items.support.ImagePayloads.uploadWebp;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-image R1, add, edit, delete and the student read. */
class ImageItemTest extends ItemApiTest {

	private static Map<String, Object> image(Object payload) {
		return body("image", payload);
	}

	private static Map<String, Object> edit(Object version, Object payload) {
		Map<String, Object> request = new HashMap<>();
		request.put("version", version);
		request.put("payload", payload);
		return request;
	}

	private static Set<String> keys(Response response) {
		return response.<Map<String, Object>>path("payload").keySet();
	}

	/** The files linked to the item, as ids. */
	private List<UUID> links(UUID itemId) {
		return jdbc.sql("select media_id from item_media where item_id = :item order by media_id")
				.param("item", itemId)
				.query(UUID.class)
				.list();
	}

	private long countLinks() {
		return countRows("item_media");
	}

	/** Writes the link row directly, as the add and edit endpoints will. */
	private void link(UUID itemId, UUID mediaId) {
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", itemId)
				.param("media", mediaId)
				.update();
	}

	/** An image item written directly with its link row. */
	private UUID imageItem(UUID teacher, UUID part, UUID mediaId, int position) {
		UUID item = createItem(teacher, part, "image", json(payload(mediaId)), position);
		link(item, mediaId);
		return item;
	}

	private boolean libraryHas(UUID teacher, UUID mediaId) {
		return jdbc.sql("select count(*) from media_files where id = :id and teacher_id = :teacher")
				.param("id", mediaId)
				.param("teacher", teacher)
				.query(Long.class)
				.single() == 1;
	}

	@Test
	@DisplayName("[item-image/R1-S1] Add an English and a Russian image item, each is stored and linked, Cyrillic is kept exactly")
	void addAnEnglishAndARussianImageItem() {
		// given teacher A with the courses "English B1" and "Литература 9 класс", each with a part, and an uploaded PNG F1 and JPEG F2
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID englishLesson = createLesson(teacher, english, "Present Simple", 1);
		UUID englishPart = createPart(teacher, englishLesson, "Warm-up", 1);
		UUID russian = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID russianLesson = createLesson(teacher, russian, "Падежи", 1);
		UUID russianPart = createPart(teacher, russianLesson, "Разминка", 1);
		TestClient client = loggedInAs("a@example.com");
		UUID f1 = uploadPng(client);
		UUID f2 = uploadJpeg(client);

		// when teacher A adds the English item and lists the items, and adds the Russian item
		var sentEnglish = payload(f1, "A red bus in London", "A red double-decker bus on a street");
		var englishResponse = client.post(items(english, englishLesson, englishPart), image(sentEnglish));
		var listed = client.get(items(english, englishLesson, englishPart));
		var sentRussian = payload(f2, "Иллюстрация к басне «Ворона и лисица»", "Ворона на ёлке держит сыр");
		var russianResponse = client.post(items(russian, russianLesson, russianPart), image(sentRussian));

		// then both add responses are 201 with the type image, position 1, version 1 and the payload exactly as sent
		for (Response response : List.of(englishResponse, russianResponse)) {
			response.then().statusCode(201)
					.body("type", equalTo("image"))
					.body("position", equalTo(1))
					.body("version", equalTo(1));
			assertEquals(Set.of("mediaId", "caption", "alt"), keys(response));
		}
		englishResponse.then().body("payload", equalTo(sentEnglish));
		russianResponse.then().body("payload", equalTo(sentRussian));
		// and the stored and listed payloads equal the sent ones
		UUID englishItem = UUID.fromString(englishResponse.path("id"));
		UUID russianItem = UUID.fromString(russianResponse.path("id"));
		assertStoredPayload(englishItem, json(sentEnglish));
		assertStoredPayload(russianItem, json(sentRussian));
		listed.then().statusCode(200).body("[0].payload", equalTo(sentEnglish));
		// and item_media has exactly one row per item, for that item and its file
		assertEquals(2, countLinks());
		assertEquals(List.of(f1), links(englishItem));
		assertEquals(List.of(f2), links(russianItem));
	}

	@Test
	@DisplayName("[item-image/R1-S2] The values are stored raw and a missing or null caption and alt are not stored")
	void theValuesAreStoredRaw() {
		// given teacher A with a part and an uploaded WebP image F1
		var setup = teacherWithPart();
		UUID f1 = uploadWebp(setup.client());

		// when teacher A adds an item with raw values, and items with the payloads {mediaId} and {mediaId, caption: null, alt: null}
		var sent = payload(f1, "  Spaced   caption <b>Hi</b> $x^2$  ", "  Alt  ");
		var raw = setup.client().post(setup.items(), image(sent));
		var onlyFile = setup.client().post(setup.items(), rawBody("image", "{\"mediaId\": \"" + f1 + "\"}"));
		var nulls = setup.client().post(setup.items(),
				rawBody("image", "{\"mediaId\": \"" + f1 + "\", \"caption\": null, \"alt\": null}"));

		// then all three responses are 201 in the positions 1, 2 and 3
		raw.then().statusCode(201).body("position", equalTo(1));
		onlyFile.then().statusCode(201).body("position", equalTo(2));
		nulls.then().statusCode(201).body("position", equalTo(3));
		// and the first payload is exactly as sent, the others have exactly the property mediaId
		raw.then().body("payload", equalTo(sent));
		assertEquals(Set.of("mediaId"), keys(onlyFile));
		assertEquals(Set.of("mediaId"), keys(nulls));
		// and the stored payloads equal the responses
		for (Response response : List.of(raw, onlyFile, nulls)) {
			assertStoredPayload(UUID.fromString(response.path("id")), json(response.path("payload")));
		}
		// and item_media has three rows, one per item, all for F1
		assertEquals(3, countLinks());
		for (Response response : List.of(raw, onlyFile, nulls)) {
			assertEquals(List.of(f1), links(UUID.fromString(response.path("id"))));
		}
	}

	@Test
	@DisplayName("[item-image/R1-S3] Edit an image item: the payload and the link are replaced")
	void editReplacesThePayloadAndTheLink() {
		// given teacher A with an image item for F1 with a caption and alt, version 1, and a second image F2
		var setup = teacherWithPart();
		UUID f1 = uploadPng(setup.client());
		UUID f2 = uploadJpeg(setup.client());
		UUID item = createItem(setup.teacher(), setup.part(), "image", json(payload(f1, "Old", "Old alt")), 1);
		link(item, f1);
		String path = item(setup.course(), setup.lesson(), setup.part(), item);

		// when teacher A edits it with version 1 and the payload {mediaId: F2}
		var replaced = payload(f2);
		var response = setup.client().patch(path, edit(1, replaced));

		// then the response is 200 with the type image, the new payload exactly as sent, version 2 and the same position
		response.then().statusCode(200)
				.body("type", equalTo("image"))
				.body("payload", equalTo(replaced))
				.body("version", equalTo(2))
				.body("position", equalTo(1));
		assertEquals(Set.of("mediaId"), keys(response));
		// and item_media has exactly one row for this item and it is for F2
		assertEquals(List.of(f2), links(item));
		assertEquals(1, countLinks());
		// and F1 is still in teacher A's library
		assertTrue(libraryHas(setup.teacher(), f1));
	}

	@Test
	@DisplayName("[item-image/R1-S4] A failed edit changes neither the payload nor the link")
	void aFailedEditChangesNothing() {
		// given teacher A with an image item for F1 with a caption, version 1, a second image F2 of A and an image G of teacher B
		var setup = teacherWithPart();
		UUID f1 = uploadPng(setup.client());
		UUID f2 = uploadJpeg(setup.client());
		createTeacher("b@example.com", "teacher-pass-1");
		UUID g = uploadPng(loggedInAs("b@example.com"));
		var original = payload(f1, "Keep", null);
		UUID item = createItem(setup.teacher(), setup.part(), "image", json(original), 1);
		link(item, f1);
		String path = item(setup.course(), setup.lesson(), setup.part(), item);

		// when teacher A edits it with version 1 and G, with version 1 and F2 plus an unknown property, and with version 7 and F2
		var foreign = setup.client().patch(path, edit(1, payload(g)));
		var unknown = setup.client().patch(path, edit(1, Map.of("mediaId", f2.toString(), "answer", "x")));
		var stale = setup.client().patch(path, edit(7, payload(f2)));

		// then each response is asserted on its own
		expectValidation(foreign, error("payload.mediaId", "INVALID_FORMAT"));
		assertUnchanged(item, original, f1);
		expectValidation(unknown, error("payload", "UNKNOWN_FIELD"));
		assertUnchanged(item, original, f1);
		stale.then().statusCode(409).body("code", equalTo("VERSION_CONFLICT"));
		assertUnchanged(item, original, f1);
	}

	private void assertUnchanged(UUID item, Map<String, Object> payload, UUID file) {
		assertStoredPayload(item, json(payload));
		assertEquals(1, readItem(item).version());
		assertEquals(List.of(file), links(item));
		assertEquals(1, countLinks());
	}

	@Test
	@DisplayName("[item-image/R1-S5] Another teacher cannot add or edit an image item")
	void anotherTeacherCannotAddOrEdit() {
		// given teacher B with an image G, and teacher A with a part, an image F1 and an image item in the part
		var setup = teacherWithPart();
		UUID f1 = uploadPng(setup.client());
		UUID item = imageItem(setup.teacher(), setup.part(), f1, 1);
		String before = readItem(item).payload();
		createTeacher("b@example.com", "teacher-pass-1");
		TestClient teacherB = loggedInAs("b@example.com");
		UUID g = uploadPng(teacherB);

		// when teacher B adds an image item to teacher A's part and edits teacher A's item, both with G
		var add = teacherB.post(setup.items(), image(payload(g)));
		var editResponse = teacherB.patch(item(setup.course(), setup.lesson(), setup.part(), item),
				edit(1, payload(g)));

		// then both responses are 404
		expectNotFound(add);
		expectNotFound(editResponse);
		// and teacher A's part still has exactly the one item with its payload and version unchanged
		assertEquals(1, countItems(setup.part()));
		assertEquals(before, readItem(item).payload());
		assertEquals(1, readItem(item).version());
		// and item_media has exactly one row for it and it is for F1
		assertEquals(1, countLinks());
		assertEquals(List.of(f1), links(item));
	}

	@Test
	@DisplayName("[item-image/R1-S6] Deleting an item, a part, a lesson or a course removes the links and keeps the files, and a linked file cannot be deleted")
	void deletingRemovesTheLinksAndKeepsTheFiles() {
		// given teacher A with a course with two lessons, each with a part holding an image item for F1,
		var setup = teacherWithPart();
		UUID f1 = uploadPng(setup.client());
		UUID f2 = uploadJpeg(setup.client());
		UUID f3 = uploadWebp(setup.client());
		UUID f4 = uploadPng(setup.client());
		UUID firstItem = imageItem(setup.teacher(), setup.part(), f1, 1);
		// a second item of the first lesson's part for F2
		UUID f2Item = imageItem(setup.teacher(), setup.part(), f2, 2);
		// a further part of the first lesson holding an image item for F4
		UUID furtherPart = createPart(setup.teacher(), setup.lesson(), "Further", 2);
		UUID f4Item = imageItem(setup.teacher(), furtherPart, f4, 1);
		UUID secondLesson = createLesson(setup.teacher(), setup.course(), "Past Simple", 2);
		UUID secondPart = createPart(setup.teacher(), secondLesson, "Practice", 1);
		UUID secondItem = imageItem(setup.teacher(), secondPart, f1, 1);
		// and a second course with an image item for F3
		UUID course2 = createCourse(setup.teacher(), "French A1", "en", "fr");
		UUID lesson2 = createLesson(setup.teacher(), course2, "Bonjour", 1);
		UUID part2 = createPart(setup.teacher(), lesson2, "Intro", 1);
		UUID thirdItem = imageItem(setup.teacher(), part2, f3, 1);
		assertEquals(5, countLinks());

		// when teacher A deletes the item for F2
		setup.client().delete(item(setup.course(), setup.lesson(), setup.part(), f2Item)).then().statusCode(204);
		// then its link is gone and the others are unchanged
		assertEquals(4, countLinks());
		assertEquals(List.of(f1), links(firstItem));
		assertEquals(List.of(f4), links(f4Item));
		assertEquals(List.of(f1), links(secondItem));
		assertEquals(List.of(f3), links(thirdItem));

		// when teacher A deletes the further part
		setup.client().delete("/api/teacher/courses/" + setup.course() + "/lessons/" + setup.lesson()
				+ "/parts/" + furtherPart).then().statusCode(204);
		// then the link of its item is gone and the others are unchanged
		assertEquals(3, countLinks());
		assertEquals(List.of(f1), links(firstItem));
		assertEquals(List.of(f1), links(secondItem));
		assertEquals(List.of(f3), links(thirdItem));

		// when teacher A deletes the first lesson
		setup.client().delete("/api/teacher/courses/" + setup.course() + "/lessons/" + setup.lesson())
				.then().statusCode(204);
		// then F1 is still linked to the item of the second lesson
		assertEquals(2, countLinks());
		assertEquals(List.of(f1), links(secondItem));
		assertEquals(List.of(f3), links(thirdItem));

		// when the second course is deleted (there is no endpoint, so directly)
		jdbc.sql("delete from courses where id = :id").param("id", course2).update();
		// then only the link of the second lesson's item remains
		assertEquals(List.of(secondItem), jdbc.sql("select item_id from item_media").query(UUID.class).list());

		// and F1 to F4 are still in teacher A's library, stored and served to teacher A
		for (UUID file : List.of(f1, f2, f3, f4)) {
			assertTrue(libraryHas(setup.teacher(), file));
			assertEquals(200, setup.client().get("/api/media/" + file).statusCode());
		}
		// and a direct delete of the linked F1 fails with a foreign-key violation and leaves the row and the link
		assertThrows(DataIntegrityViolationException.class,
				() -> jdbc.sql("delete from media_files where id = :id").param("id", f1).update());
		assertTrue(libraryHas(setup.teacher(), f1));
		assertEquals(List.of(f1), links(secondItem));
		assertEquals(200, setup.client().get("/api/media/" + f1).statusCode());
	}

	@Test
	@DisplayName("[item-image/R1-S8] A student reads an open lesson with an image item")
	void aStudentReadsAnOpenLessonWithAnImageItem() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" of teacher A, with the lesson "Pictures" open for her
		var setup = teacherWithPart();
		UUID f1 = uploadPng(setup.client());
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(setup.teacher(), anna);
		assignCourse(setup.course(), anna);
		jdbc.sql("insert into lesson_access (course_id, student_id, lesson_id, opened_at) values (:c, :s, :l, :t)")
				.param("c", setup.course()).param("s", anna).param("l", setup.lesson())
				.param("t", Timestamp.from(Instant.now(clock))).update();
		// with a part holding an image item with the title "Bus"
		UUID item = createItem(setup.teacher(), setup.part(), "image", "Bus",
				json(payload(f1, "A red bus", "Red bus")), 1, 1);
		link(item, f1);
		TestClient student = loggedInAs("anna@example.com");

		// when Anna reads the lesson
		var response = student.get("/api/student/courses/" + setup.course() + "/lessons/" + setup.lesson());

		// then the response is 200 and the item has exactly id, type "image", title "Bus" and the content with the url, caption and alt
		response.then().statusCode(200);
		Map<String, Object> read = response.path("parts[0].items[0]");
		assertEquals(Set.of("id", "type", "title", "hint", "maxAttempts", "content"), read.keySet());
		assertEquals(null, read.get("hint"));
		assertEquals("image", read.get("type"));
		assertEquals("Bus", read.get("title"));
		assertEquals(Map.of("url", "/api/media/" + f1, "caption", "A red bus", "alt", "Red bus"), read.get("content"));
		// and the body has no mediaId and no payload
		assertFalse(response.asString().contains("mediaId"));
		assertFalse(response.asString().contains("payload"));
	}
}
