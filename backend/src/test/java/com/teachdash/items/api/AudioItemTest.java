package com.teachdash.items.api;

import static com.teachdash.items.support.AudioPayloads.payload;
import static com.teachdash.items.support.AudioPayloads.uploadM4a;
import static com.teachdash.items.support.AudioPayloads.uploadMp3;
import static com.teachdash.items.support.ImagePayloads.json;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.MediaFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-audio R1, add, edit, delete and the student read. */
class AudioItemTest extends ItemApiTest {

	private static Map<String, Object> audio(Object payload) {
		return body("audio", payload);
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

	/** Writes the link row directly. */
	private void link(UUID itemId, UUID mediaId) {
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", itemId)
				.param("media", mediaId)
				.update();
	}

	/** An audio item written directly with its link row. */
	private UUID audioItem(UUID teacher, UUID part, UUID mediaId, int position) {
		UUID item = createItem(teacher, part, "audio", json(payload(mediaId)), position);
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
	@DisplayName("[item-audio/R1-S1] Add an English and a Russian audio item, each is stored and linked, Cyrillic is kept exactly")
	void addAnEnglishAndARussianAudioItem() {
		// given teacher A with the courses "English B1" and "Литература 9 класс", each with a part, an MP3 A1 and an M4A A2
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID englishLesson = createLesson(teacher, english, "Present Simple", 1);
		UUID englishPart = createPart(teacher, englishLesson, "Listening", 1);
		UUID russian = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID russianLesson = createLesson(teacher, russian, "Басни", 1);
		UUID russianPart = createPart(teacher, russianLesson, "Слушаем", 1);
		TestClient client = loggedInAs("a@example.com");
		UUID a1 = uploadMp3(client);
		UUID a2 = uploadM4a(client);

		// when teacher A adds the English item and lists the items, and adds the Russian item
		var sentEnglish = payload(a1, "**Clerk:** Good morning.\n**Tom:** Two tickets, please.", false);
		var englishResponse = client.post(items(english, englishLesson, englishPart), audio(sentEnglish));
		var listed = client.get(items(english, englishLesson, englishPart));
		var sentRussian = payload(a2, "Вороне где-то бог послал кусочек сыра…\n«Ёлка» и «ёж»", true);
		var russianResponse = client.post(items(russian, russianLesson, russianPart), audio(sentRussian));

		// then both add responses are 201 with the type audio, position 1, version 1 and the payload exactly as sent
		for (Response response : List.of(englishResponse, russianResponse)) {
			response.then().statusCode(201)
					.body("type", equalTo("audio"))
					.body("position", equalTo(1))
					.body("version", equalTo(1));
			assertEquals(Set.of("mediaId", "script", "scriptHidden"), keys(response));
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
		assertEquals(List.of(a1), links(englishItem));
		assertEquals(List.of(a2), links(russianItem));
	}

	@Test
	@DisplayName("[item-audio/R1-S2] The values are stored raw, a missing or null optional value is not stored, and a hidden flag without a script is accepted")
	void theValuesAreStoredRaw() {
		// given teacher A with a part and an uploaded MP3 file A1
		var setup = teacherWithPart();
		UUID a1 = uploadMp3(setup.client());

		// when teacher A adds the four payloads
		var sent = payload(a1, "  # Heading\n\n<i>raw</i> $y$  ", null);
		var raw = setup.client().post(setup.items(), audio(sent));
		var onlyFile = setup.client().post(setup.items(), rawBody("audio", "{\"mediaId\": \"" + a1 + "\"}"));
		var nulls = setup.client().post(setup.items(),
				rawBody("audio", "{\"mediaId\": \"" + a1 + "\", \"script\": null, \"scriptHidden\": null}"));
		var hiddenOnly = setup.client().post(setup.items(),
				rawBody("audio", "{\"mediaId\": \"" + a1 + "\", \"scriptHidden\": true}"));

		// then all four responses are 201 in the positions 1 to 4
		List<Response> responses = List.of(raw, onlyFile, nulls, hiddenOnly);
		for (int i = 0; i < 4; i++) {
			responses.get(i).then().statusCode(201).body("position", equalTo(i + 1));
		}
		// and the first payload is exactly as sent, the second and the third have exactly mediaId
		raw.then().body("payload", equalTo(sent));
		assertEquals(Set.of("mediaId"), keys(onlyFile));
		assertEquals(Set.of("mediaId"), keys(nulls));
		// and the fourth has exactly mediaId and scriptHidden true
		assertEquals(Set.of("mediaId", "scriptHidden"), keys(hiddenOnly));
		hiddenOnly.then().body("payload.scriptHidden", equalTo(true));
		// and the stored payloads equal the responses
		for (Response response : responses) {
			assertStoredPayload(UUID.fromString(response.path("id")), json(response.path("payload")));
		}
		// and item_media has four rows, one per item, all for A1
		assertEquals(4, countLinks());
		for (Response response : responses) {
			assertEquals(List.of(a1), links(UUID.fromString(response.path("id"))));
		}
	}

	@Test
	@DisplayName("[item-audio/R1-S3] Edit an audio item: the payload and the link are replaced")
	void editReplacesThePayloadAndTheLink() {
		// given teacher A with an audio item for A1 with a script and a hidden flag, version 1, and a second audio file A2
		var setup = teacherWithPart();
		UUID a1 = uploadMp3(setup.client());
		UUID a2 = uploadM4a(setup.client());
		UUID item = createItem(setup.teacher(), setup.part(), "audio", json(payload(a1, "Old script", true)), 1);
		link(item, a1);
		String path = item(setup.course(), setup.lesson(), setup.part(), item);

		// when teacher A edits it with version 1 and the payload {mediaId: A2}
		var replaced = payload(a2);
		var response = setup.client().patch(path, edit(1, replaced));

		// then the response is 200 with the type audio, the new payload exactly as sent, version 2 and the same position
		response.then().statusCode(200)
				.body("type", equalTo("audio"))
				.body("payload", equalTo(replaced))
				.body("version", equalTo(2))
				.body("position", equalTo(1));
		assertEquals(Set.of("mediaId"), keys(response));
		// and item_media has exactly one row for this item and it is for A2
		assertEquals(List.of(a2), links(item));
		assertEquals(1, countLinks());
		// and A1 is still in teacher A's library
		assertTrue(libraryHas(setup.teacher(), a1));
	}

	@Test
	@DisplayName("[item-audio/R1-S4] A failed edit changes neither the payload nor the link")
	void aFailedEditChangesNothing() {
		// given teacher A with an audio item for A1 with a script, version 1, a second audio file A2 and an audio file G of teacher B
		var setup = teacherWithPart();
		UUID a1 = uploadMp3(setup.client());
		UUID a2 = uploadM4a(setup.client());
		createTeacher("b@example.com", "teacher-pass-1");
		UUID g = uploadMp3(loggedInAs("b@example.com"));
		var original = payload(a1, "Keep", null);
		UUID item = createItem(setup.teacher(), setup.part(), "audio", json(original), 1);
		link(item, a1);
		String path = item(setup.course(), setup.lesson(), setup.part(), item);

		// when teacher A edits it as separate requests
		var foreign = setup.client().patch(path, edit(1, payload(g)));
		var unknown = setup.client().patch(path, edit(1, Map.of("mediaId", a2.toString(), "answer", "x")));
		var stale = setup.client().patch(path, edit(7, payload(a2)));
		var staleForeign = setup.client().patch(path, edit(7, payload(g)));

		// then each response is asserted on its own, and after each the item and its link are unchanged
		expectValidation(foreign, error("payload.mediaId", "INVALID_FORMAT"));
		assertUnchanged(item, original, a1);
		expectValidation(unknown, error("payload", "UNKNOWN_FIELD"));
		assertUnchanged(item, original, a1);
		stale.then().statusCode(409).body("code", equalTo("VERSION_CONFLICT"));
		assertUnchanged(item, original, a1);
		staleForeign.then().statusCode(409).body("code", equalTo("VERSION_CONFLICT"));
		assertUnchanged(item, original, a1);
	}

	private void assertUnchanged(UUID item, Map<String, Object> payload, UUID file) {
		assertStoredPayload(item, json(payload));
		assertEquals(1, readItem(item).version());
		assertEquals(List.of(file), links(item));
		assertEquals(1, countLinks());
	}

	@Test
	@DisplayName("[item-audio/R1-S5] Another teacher cannot add, edit or read an audio item at any level")
	void anotherTeacherCannotAddEditOrRead() {
		// given teacher B with a course, a lesson, a part and an audio file G
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID courseB = createCourse(teacherB, "French A1", "en", "fr");
		UUID lessonB = createLesson(teacherB, courseB, "Bonjour", 1);
		UUID partB = createPart(teacherB, lessonB, "Intro", 1);
		TestClient clientB = loggedInAs("b@example.com");
		UUID g = uploadMp3(clientB);
		// and teacher A with a course, a lesson, a part, an audio file A1 and an audio item in the part
		var setup = teacherWithPart();
		UUID a1 = uploadMp3(setup.client());
		UUID item = audioItem(setup.teacher(), setup.part(), a1, 1);
		String before = readItem(item).payload();

		// when teacher B adds with A's ids, with B's course and A's lesson and part, and with B's course and lesson and A's part
		List<Response> responses = new java.util.ArrayList<>();
		responses.add(clientB.post(setup.items(), audio(payload(g))));
		responses.add(clientB.post(items(courseB, setup.lesson(), setup.part()), audio(payload(g))));
		responses.add(clientB.post(items(courseB, lessonB, setup.part()), audio(payload(g))));
		// and edits A's item with A's ids, B's course, B's course and lesson, and B's course, lesson and part
		responses.add(clientB.patch(item(setup.course(), setup.lesson(), setup.part(), item), edit(1, payload(g))));
		responses.add(clientB.patch(item(courseB, setup.lesson(), setup.part(), item), edit(1, payload(g))));
		responses.add(clientB.patch(item(courseB, lessonB, setup.part(), item), edit(1, payload(g))));
		responses.add(clientB.patch(item(courseB, lessonB, partB, item), edit(1, payload(g))));
		// and lists A's items with A's ids
		responses.add(clientB.get(setup.items()));

		// then all eight responses are 404
		assertEquals(8, responses.size());
		for (Response response : responses) {
			expectNotFound(response);
		}
		// and teacher A's part still has exactly the one item with its payload and version unchanged
		assertEquals(1, countItems(setup.part()));
		assertEquals(before, readItem(item).payload());
		assertEquals(1, readItem(item).version());
		// and item_media has exactly one row and it is for A's item and A1, and G is not linked
		assertEquals(1, countLinks());
		assertEquals(List.of(a1), links(item));
		assertEquals(0, jdbc.sql("select count(*) from item_media where media_id = :id").param("id", g)
				.query(Long.class).single());
	}

	@Test
	@DisplayName("[item-audio/R1-S6] Adding, editing to another file and deleting an audio item writes, replaces and removes its link and keeps the files")
	void addEditAndDeleteWriteReplaceAndRemoveTheLink() {
		// given teacher A with a part and two uploaded audio files A1 and A2
		var setup = teacherWithPart();
		UUID a1 = uploadMp3(setup.client());
		UUID a2 = uploadM4a(setup.client());

		// when teacher A adds an audio item for A1
		var added = setup.client().post(setup.items(), audio(payload(a1)));
		added.then().statusCode(201);
		UUID item = UUID.fromString(added.path("id"));
		// then item_media has exactly one row for the item and A1
		assertEquals(List.of(a1), links(item));
		assertEquals(1, countLinks());

		// when teacher A edits it to the payload for A2
		setup.client().patch(item(setup.course(), setup.lesson(), setup.part(), item), edit(1, payload(a2)))
				.then().statusCode(200);
		// then exactly one row for the item and A2
		assertEquals(List.of(a2), links(item));
		assertEquals(1, countLinks());

		// when teacher A deletes the item
		setup.client().delete(item(setup.course(), setup.lesson(), setup.part(), item)).then().statusCode(204);
		// then no row for the item
		assertEquals(0, countLinks());
		// and A1 and A2 are still in teacher A's library, stored, and served to teacher A
		for (UUID file : List.of(a1, a2)) {
			assertTrue(libraryHas(setup.teacher(), file));
			assertEquals(200, setup.client().get("/api/media/" + file).statusCode());
		}
	}

	@Test
	@DisplayName("[item-audio/R1-S8] A student reads an open lesson with audio items and then the audio with a Range request")
	void aStudentReadsAnOpenLessonWithAudioItemsAndTheAudio() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" of teacher A, with the lesson "Listening" open
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Listening", 1);
		UUID part = createPart(teacher, lesson, "Dialogues", 1);
		TestClient teacherClient = loggedInAs("a@example.com");
		UUID a1 = uploadMp3(teacherClient, 500);
		UUID a2 = uploadMp3(teacherClient);
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(teacher, anna);
		assignCourse(course, anna);
		jdbc.sql("insert into lesson_access (course_id, student_id, lesson_id, opened_at) values (:c, :s, :l, :t)")
				.param("c", course).param("s", anna).param("l", lesson)
				.param("t", Timestamp.from(Instant.now(clock))).update();
		// with a part holding an audio item "Dialogue" for A1 and a second audio item with a hidden script for A2
		UUID first = createItem(teacher, part, "audio", "Dialogue",
				json(payload(a1, "Tom: Hello", false)), 1, 1);
		link(first, a1);
		UUID second = createItem(teacher, part, "audio",
				json(payload(a2, "Hidden text", true)), 2);
		link(second, a2);
		TestClient student = loggedInAs("anna@example.com");

		// when Anna reads the lesson, and then requests the url of the first item with the header Range: bytes=0-99
		var response = student.get("/api/student/courses/" + course + "/lessons/" + lesson);
		var audioResponse = student.get("/api/media/" + a1, Map.of("Range", "bytes=0-99"));

		// then the lesson response is 200 and the first item has exactly id, type, title, hint and the content with url and script
		response.then().statusCode(200);
		Map<String, Object> firstRead = response.path("parts[0].items[0]");
		assertEquals(Set.of("id", "type", "title", "hint", "maxAttempts", "content"), firstRead.keySet());
		assertEquals(null, firstRead.get("hint"));
		assertEquals("audio", firstRead.get("type"));
		assertEquals("Dialogue", firstRead.get("title"));
		assertEquals(Map.of("url", "/api/media/" + a1, "script", "Tom: Hello"), firstRead.get("content"));
		// and the second item has only the url
		assertEquals(Map.of("url", "/api/media/" + a2),
				response.<Map<String, Object>>path("parts[0].items[1].content"));
		// and the body has no mediaId, scriptHidden, "Hidden text" or payload
		for (String text : List.of("mediaId", "scriptHidden", "Hidden text", "payload")) {
			assertFalse(response.asString().contains(text), text);
		}
		// and the file response is 206 with Content-Range, the stored Content-Type and the first 100 bytes
		audioResponse.then().statusCode(206)
				.header("Content-Range", equalTo("bytes 0-99/500"))
				.header("Content-Type", equalTo("audio/mpeg"));
		byte[] stored = MediaFixtures.padded(MediaFixtures.mp3WithId3(), 500);
		assertArrayEquals(Arrays.copyOfRange(stored, 0, 100), audioResponse.asByteArray());
	}
}
