package com.teachdash.items.api;

import static com.teachdash.items.support.LabelPicturesPayloads.json;
import static com.teachdash.items.support.LabelPicturesPayloads.payload;
import static com.teachdash.items.support.LabelPicturesPayloads.picture;
import static com.teachdash.items.support.LabelPicturesPayloads.pictures;
import static com.teachdash.items.support.LabelPicturesPayloads.uploadImage;
import static com.teachdash.items.support.LabelPicturesPayloads.uploadImages;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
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

/** item-label-pictures R1, add, edit, delete and the student read. */
class LabelPicturesItemTest extends ItemApiTest {

	private static Map<String, Object> labelPictures(Object payload) {
		return body("label-pictures", payload);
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

	/** The files linked to the item, as sorted ids. */
	private List<UUID> links(UUID itemId) {
		return jdbc.sql("select media_id from item_media where item_id = :item order by media_id")
				.param("item", itemId)
				.query(UUID.class)
				.list();
	}

	private static List<UUID> sorted(UUID... ids) {
		return List.of(ids).stream().sorted(Comparator.comparing(UUID::toString)).toList();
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

	/** A label-pictures item with one picture per file, written directly with its link rows. */
	private UUID labelPicturesItem(UUID teacher, UUID part, int position, UUID... files) {
		List<Object> list = new ArrayList<>();
		for (int i = 0; i < files.length; i++) {
			list.add(picture(files[i], "label" + (i + 1)));
		}
		UUID item = createItem(teacher, part, "label-pictures", json(payload("pick", list, List.of("x"))), position);
		for (UUID file : files) {
			link(item, file);
		}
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
	@DisplayName("[item-label-pictures/R1-S1] Add an English pick item and a Russian drag item, each is stored and linked, Cyrillic is kept exactly")
	void addAnEnglishPickItemAndARussianDragItem() {
		// given teacher A with the courses "English B1" and "Литература 9 класс", each with a part, and uploaded images F1 to F3 and F4, F5
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID englishLesson = createLesson(teacher, english, "Transport", 1);
		UUID englishPart = createPart(teacher, englishLesson, "Pictures", 1);
		UUID russian = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID russianLesson = createLesson(teacher, russian, "Деревья", 1);
		UUID russianPart = createPart(teacher, russianLesson, "Картинки", 1);
		TestClient client = loggedInAs("a@example.com");
		List<UUID> englishFiles = uploadImages(client, 3);
		List<UUID> russianFiles = uploadImages(client, 2);

		// when teacher A adds the English pick item and lists the items, and adds the Russian drag item
		var sentEnglish = payload("pick", pictures(
				picture(englishFiles.get(0), "a red bus", "A red double-decker bus"),
				picture(englishFiles.get(1), "a black cab"),
				picture(englishFiles.get(2), "a tube train")), List.of("a ferry"));
		var englishResponse = client.post(items(english, englishLesson, englishPart), labelPictures(sentEnglish));
		var listed = client.get(items(english, englishLesson, englishPart));
		var sentRussian = payload("drag", pictures(
				picture(russianFiles.get(0), "Ёлка", "Ёлка с шишками"),
				picture(russianFiles.get(1), "Ёж")), List.of("Ель", "Еж"));
		var russianResponse = client.post(items(russian, russianLesson, russianPart), labelPictures(sentRussian));

		// then both add responses are 201 with the type label-pictures, position 1 and version 1
		for (Response response : List.of(englishResponse, russianResponse)) {
			response.then().statusCode(201)
					.body("type", equalTo("label-pictures"))
					.body("position", equalTo(1))
					.body("version", equalTo(1));
		}
		// and the payloads equal the sent ones, with no property that was not sent
		englishResponse.then().body("payload", equalTo(sentEnglish));
		russianResponse.then().body("payload", equalTo(sentRussian));
		assertEquals(Set.of("mode", "pictures", "extraLabels"), keys(englishResponse));
		assertEquals(Set.of("mode", "pictures", "extraLabels"), keys(russianResponse));
		// and the stored and the listed payloads equal the sent ones
		UUID englishItem = UUID.fromString(englishResponse.path("id"));
		UUID russianItem = UUID.fromString(russianResponse.path("id"));
		assertStoredPayload(englishItem, json(sentEnglish));
		assertStoredPayload(russianItem, json(sentRussian));
		listed.then().statusCode(200).body("[0].payload", equalTo(sentEnglish));
		// and item_media has exactly three rows for the first item and two for the second
		assertEquals(5, countLinks());
		assertEquals(sorted(englishFiles.toArray(UUID[]::new)), links(englishItem));
		assertEquals(sorted(russianFiles.toArray(UUID[]::new)), links(russianItem));
	}

	@Test
	@DisplayName("[item-label-pictures/R1-S2] The values are stored raw, a null or missing optional value is not stored, and the type mode needs no extra labels")
	void theValuesAreStoredRaw() {
		// given teacher A with a part and uploaded images F1 and F2
		var setup = teacherWithPart();
		UUID f1 = uploadImage(setup.client());
		UUID f2 = uploadImage(setup.client());

		// when teacher A adds the three items
		var sentType = payload("type", pictures(
				picture(f1, "  Spaced   <b>bus</b> $x^2$  ", "  Alt  "),
				picture(f2, "GO")));
		var raw = setup.client().post(setup.items(), labelPictures(sentType));
		var nulls = setup.client().post(setup.items(), rawBody("label-pictures",
				"{\"mode\": \"pick\", \"pictures\": [{\"mediaId\": \"" + f1 + "\", \"label\": \"a\", \"alt\": null},"
						+ " {\"mediaId\": \"" + f2 + "\", \"label\": \"b\"}], \"extraLabels\": null}"));
		var sentDrag = payload("drag", pictures(picture(f1, "a"), picture(f2, "b")), List.of());
		var empty = setup.client().post(setup.items(), labelPictures(sentDrag));

		// then all three responses are 201 in the positions 1 to 3
		List<Response> responses = List.of(raw, nulls, empty);
		for (int i = 0; i < 3; i++) {
			responses.get(i).then().statusCode(201).body("position", equalTo(i + 1));
		}
		// and the first payload is exactly as sent
		raw.then().body("payload", equalTo(sentType));
		// and the second has no alt and no extraLabels
		assertEquals(Set.of("mode", "pictures"), keys(nulls));
		assertEquals(Set.of("mediaId", "label"), nulls.<Map<String, Object>>path("payload.pictures[0]").keySet());
		// and the third keeps extraLabels as an empty array
		empty.then().body("payload.extraLabels", equalTo(List.of()));
		// and the stored payloads equal the responses
		for (Response response : responses) {
			assertStoredPayload(UUID.fromString(response.path("id")), json(response.path("payload")));
		}
		// and item_media has two rows per item, for F1 and F2
		assertEquals(6, countLinks());
		for (Response response : responses) {
			assertEquals(sorted(f1, f2), links(UUID.fromString(response.path("id"))));
		}
	}

	@Test
	@DisplayName("[item-label-pictures/R1-S3] Edit a label-pictures item: the payload and the links are replaced")
	void editReplacesThePayloadAndTheLinks() {
		// given teacher A with a pick item for F1 and F2 with extraLabels ["x"], version 1, and a third uploaded image F3
		var setup = teacherWithPart();
		UUID f1 = uploadImage(setup.client());
		UUID f2 = uploadImage(setup.client());
		UUID f3 = uploadImage(setup.client());
		UUID item = labelPicturesItem(setup.teacher(), setup.part(), 1, f1, f2);
		String path = item(setup.course(), setup.lesson(), setup.part(), item);

		// when teacher A edits it with version 1 and the type payload for F2 and F3
		var replaced = payload("type", pictures(picture(f2, "two"), picture(f3, "three")));
		var response = setup.client().patch(path, edit(1, replaced));

		// then the response is 200 with the type label-pictures, the new payload exactly as sent, version 2 and the same position
		response.then().statusCode(200)
				.body("type", equalTo("label-pictures"))
				.body("payload", equalTo(replaced))
				.body("version", equalTo(2))
				.body("position", equalTo(1));
		assertEquals(Set.of("mode", "pictures"), keys(response));
		assertStoredPayload(item, json(replaced));
		// and item_media has exactly two rows for this item, for F2 and F3
		assertEquals(sorted(f2, f3), links(item));
		assertEquals(2, countLinks());
		// and F1 is still in teacher A's library
		assertTrue(libraryHas(setup.teacher(), f1));
	}

	@Test
	@DisplayName("[item-label-pictures/R1-S4] Another teacher cannot add or edit a label-pictures item at any level")
	void anotherTeacherCannotAddOrEditAtAnyLevel() {
		// given teacher B with a course, a lesson, a part and images G1 and G2 of their own
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID courseB = createCourse(teacherB, "French A1", "en", "fr");
		UUID lessonB = createLesson(teacherB, courseB, "Bonjour", 1);
		UUID partB = createPart(teacherB, lessonB, "Intro", 1);
		TestClient clientB = loggedInAs("b@example.com");
		List<UUID> g = uploadImages(clientB, 2);
		// and teacher A with a course, a lesson, a part, images F1 and F2 and a label-pictures item in the part
		var setup = teacherWithPart();
		UUID f1 = uploadImage(setup.client());
		UUID f2 = uploadImage(setup.client());
		UUID item = labelPicturesItem(setup.teacher(), setup.part(), 1, f1, f2);
		String before = readItem(item).payload();
		var forB = labelPictures(payload("pick", pictures(picture(g.get(0), "a"), picture(g.get(1), "b"))));
		var editForB = edit(1, payload("pick", pictures(picture(g.get(0), "a"), picture(g.get(1), "b"))));

		// when teacher B adds with A's ids, with B's course and A's lesson and part, and with B's course and lesson and A's part
		List<Response> responses = new ArrayList<>();
		responses.add(clientB.post(setup.items(), forB));
		responses.add(clientB.post(items(courseB, setup.lesson(), setup.part()), forB));
		responses.add(clientB.post(items(courseB, lessonB, setup.part()), forB));
		// and edits A's item with A's ids, B's course, B's course and lesson, and B's course, lesson and part
		responses.add(clientB.patch(item(setup.course(), setup.lesson(), setup.part(), item), editForB));
		responses.add(clientB.patch(item(courseB, setup.lesson(), setup.part(), item), editForB));
		responses.add(clientB.patch(item(courseB, lessonB, setup.part(), item), editForB));
		responses.add(clientB.patch(item(courseB, lessonB, partB, item), editForB));
		// and teacher A adds an item with pictures for G1 and F1
		var mixed = setup.client().post(setup.items(),
				labelPictures(payload("pick", pictures(picture(g.get(0), "a"), picture(f1, "b")))));

		// then the seven requests of teacher B are 404
		assertEquals(7, responses.size());
		for (Response response : responses) {
			expectNotFound(response);
		}
		// and A's last request is 400 with errors exactly the picture 0 media id
		expectValidation(mixed, error("payload.pictures[0].mediaId", "INVALID_FORMAT"));
		// and teacher A's part still has exactly the one item with its payload and version unchanged
		assertEquals(1, countItems(setup.part()));
		assertEquals(before, readItem(item).payload());
		assertEquals(1, readItem(item).version());
		// and item_media has exactly the rows of A's item, and G1 and G2 are not linked
		assertEquals(2, countLinks());
		assertEquals(sorted(f1, f2), links(item));
		assertEquals(0, jdbc.sql("select count(*) from item_media where media_id in (:ids)").param("ids", g)
				.query(Long.class).single());
	}

	@Test
	@DisplayName("[item-label-pictures/R1-S5] Deleting an item removes its links and keeps the files")
	void deletingAnItemRemovesItsLinksAndKeepsTheFiles() {
		// given teacher A with a part holding an item for F1, F2 and F3 and a second item for F3 and F4
		var setup = teacherWithPart();
		List<UUID> f = uploadImages(setup.client(), 4);
		UUID first = labelPicturesItem(setup.teacher(), setup.part(), 1, f.get(0), f.get(1), f.get(2));
		UUID second = labelPicturesItem(setup.teacher(), setup.part(), 2, f.get(2), f.get(3));
		assertEquals(5, countLinks());

		// when teacher A deletes the first item
		var response = setup.client().delete(item(setup.course(), setup.lesson(), setup.part(), first));

		// then the response is 204
		response.then().statusCode(204);
		// and item_media has no row for the first item and exactly the two rows of the second
		assertEquals(0, links(first).size());
		assertEquals(sorted(f.get(2), f.get(3)), links(second));
		assertEquals(2, countLinks());
		// and F1 to F4 are still in teacher A's library, stored, and served to teacher A
		for (UUID file : f) {
			assertTrue(libraryHas(setup.teacher(), file));
			assertEquals(200, setup.client().get("/api/media/" + file).statusCode());
		}
	}

	@Test
	@DisplayName("[item-label-pictures/R1-S10] A student reads an open lesson with a pick item and reads each picture")
	void aStudentReadsAnOpenLessonWithAPickItemAndEachPicture() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" of teacher A, with the lesson "Pictures" open for her
		var setup = teacherWithPart();
		List<UUID> f = uploadImages(setup.client(), 3);
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(setup.teacher(), anna);
		assignCourse(setup.course(), anna);
		jdbc.sql("insert into lesson_access (course_id, student_id, lesson_id, opened_at) values (:c, :s, :l, :t)")
				.param("c", setup.course()).param("s", anna).param("l", setup.lesson())
				.param("t", Timestamp.from(Instant.now(clock))).update();
		// with a part holding a pick item "London" for three images and the extra label "a ferry"
		String stored = json(payload("pick", pictures(
				picture(f.get(0), "a red bus"),
				picture(f.get(1), "a black cab"),
				picture(f.get(2), "a tube train")), List.of("a ferry")));
		UUID item = createItem(setup.teacher(), setup.part(), "label-pictures", "London", stored, 1, 1);
		for (UUID file : f) {
			link(item, file);
		}
		TestClient student = loggedInAs("anna@example.com");
		String lessonPath = "/api/student/courses/" + setup.course() + "/lessons/" + setup.lesson();

		// when Anna reads the lesson twice, and then requests the url "/api/media/<F>" of each picture
		var response = student.get(lessonPath);
		var again = student.get(lessonPath);
		List<Response> pictureResponses = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			pictureResponses.add(student.get("/api/media/" + f.get(i)));
		}

		// then the lesson response is 200 and the item has exactly id, type, title, hint and content
		response.then().statusCode(200);
		Map<String, Object> read = response.path("parts[0].items[0]");
		assertEquals(Set.of("id", "type", "title", "hint", "maxAttempts", "content"), read.keySet());
		assertEquals(null, read.get("hint"));
		assertEquals("label-pictures", read.get("type"));
		assertEquals("London", read.get("title"));
		// and the content has exactly mode "pick", three pictures in the stored order, each with exactly the url
		Map<String, Object> content = response.path("parts[0].items[0].content");
		assertEquals(Set.of("mode", "pictures", "labels"), content.keySet());
		assertEquals("pick", content.get("mode"));
		List<Map<String, Object>> shownPictures = response.path("parts[0].items[0].content.pictures");
		assertEquals(3, shownPictures.size());
		for (int i = 0; i < 3; i++) {
			assertEquals(Map.of("url", "/api/media/" + f.get(i)), shownPictures.get(i));
		}
		// and labels holds the four labels once each in a random order
		List<String> labels = response.path("parts[0].items[0].content.labels");
		assertEquals(Set.of("a red bus", "a black cab", "a tube train", "a ferry"), Set.copyOf(labels));
		assertEquals(4, labels.size());
		assertEquals(Set.copyOf(labels), Set.copyOf(again.<List<String>>path("parts[0].items[0].content.labels")));
		// and the body has no mediaId, payload, label or extraLabels key, and no label is next to a picture
		for (String key : List.of("mediaId", "payload", "\"label\"", "extraLabels")) {
			assertFalse(response.asString().contains(key), key);
		}
		for (Map<String, Object> shown : shownPictures) {
			assertEquals(Set.of("url"), shown.keySet());
		}
		// and each picture url request is 200 with the stored Content-Type of the image and its bytes
		for (Response pictureResponse : pictureResponses) {
			pictureResponse.then().statusCode(200).header("Content-Type", equalTo("image/png"));
			assertArrayEquals(MediaFixtures.png(), pictureResponse.asByteArray());
		}
	}
}
