package com.teachdash.items.api;

import static com.teachdash.items.support.LabelPicturesPayloads.EMOJI;
import static com.teachdash.items.support.LabelPicturesPayloads.json;
import static com.teachdash.items.support.LabelPicturesPayloads.payload;
import static com.teachdash.items.support.LabelPicturesPayloads.picture;
import static com.teachdash.items.support.LabelPicturesPayloads.pictures;
import static com.teachdash.items.support.LabelPicturesPayloads.uploadImages;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-label-pictures R5: the caption of a picture. */
class LabelPicturesCaptionTest extends ItemApiTest {

	private static Map<String, Object> with(Map<String, Object> picture, String property, Object value) {
		Map<String, Object> changed = new LinkedHashMap<>(picture);
		changed.put(property, value);
		return changed;
	}

	private static Map<String, Object> captioned(Object file, String label, Object caption) {
		return with(picture(file, label), "caption", caption);
	}

	private void assertCreated(String input, Response response, Map<String, Object> expected) {
		assertEquals(201, response.statusCode(), input + ": " + response.asString());
		assertEquals(expected, response.<Map<String, Object>>path("payload"), input);
		assertStoredPayload(UUID.fromString(response.path("id")), json(expected));
	}

	@Test
	@DisplayName("[item-label-pictures/R5-S1] A caption is stored as sent in every mode, and a blank, too long or non-string one is refused")
	void aCaptionIsStoredAsSentAndABlankTooLongOrNonStringOneIsRefused() {
		// given teacher A with a part in "English B1" and in "Литература 9 класс", and uploaded images F1 and F2
		var setup = teacherWithPart();
		UUID russian = createCourse(setup.teacher(), "Литература 9 класс", "ru", null);
		UUID russianLesson = createLesson(setup.teacher(), russian, "Лес", 1);
		UUID russianPart = createPart(setup.teacher(), russianLesson, "Картинки", 1);
		String russianItems = items(russian, russianLesson, russianPart);
		List<UUID> f = uploadImages(setup.client(), 2);
		UUID f1 = f.get(0);
		UUID f2 = f.get(1);
		TestClient client = setup.client();

		// when teacher A adds the three items with captions
		String raw = "  Who is <b>this</b>? $x^2$\nSecond line  ";
		var typeSent = payload("type", pictures(captioned(f1, "a", raw), captioned(f2, "b", null)));
		var typeExpected = payload("type", pictures(captioned(f1, "a", raw), picture(f2, "b")));
		var pickSent = payload("pick",
				pictures(captioned(f1, "cat", "A cat on a mat"), captioned(f2, "dog", "a".repeat(300))));
		var dragSent = payload("drag",
				pictures(captioned(f1, "ёж", "Это ёж в лесу"), captioned(f2, "лиса", EMOJI.repeat(150))));
		Response type = client.post(setup.items(), body("label-pictures", typeSent));
		Response pick = client.post(setup.items(), body("label-pictures", pickSent));
		Response drag = client.post(russianItems, body("label-pictures", dragSent));

		// then the three adds are 201 with the payload as sent, the null caption absent
		assertCreated("type", type, typeExpected);
		assertCreated("pick", pick, pickSent);
		assertCreated("drag", drag, dragSent);
		// and the listed payloads equal the sent ones
		assertEquals(List.of(typeExpected, pickSent), client.get(setup.items()).jsonPath().getList("payload"));
		assertEquals(List.of(dragSent), client.get(russianItems).jsonPath().getList("payload"));

		// when teacher A edits the first item with its first caption changed
		var edited = payload("type", pictures(captioned(f1, "a", "What is it?"), picture(f2, "b")));
		UUID first = UUID.fromString(type.path("id"));
		Response edit = client.patch(item(setup.course(), setup.lesson(), setup.part(), first),
				Map.of("version", 1, "payload", edited));

		// then the edit is 200 with the new caption as sent
		assertEquals(200, edit.statusCode(), edit.asString());
		assertEquals(edited, edit.<Map<String, Object>>path("payload"));
		assertStoredPayload(first, json(edited));

		// when teacher A adds items whose second picture has a refused caption
		record Refused(
				String input,
				Object caption,
				String code) {
		}
		List<Refused> refused = List.of(
				new Refused("empty", "", "REQUIRED"),
				new Refused("spaces", "  ", "REQUIRED"),
				new Refused("301 я", "я".repeat(301), "TOO_LONG"),
				new Refused("151 emoji", EMOJI.repeat(151), "TOO_LONG"),
				new Refused("number 5", 5, "INVALID_TYPE"));
		for (Refused bad : refused) {
			Response response = client.post(setup.items(), body("label-pictures",
					payload("pick", pictures(picture(f1, "a"), captioned(f2, "b", bad.caption())))));

			// then it is 400 VALIDATION_FAILED with exactly one entry at the caption
			assertEquals(400, response.statusCode(), bad.input() + ": " + response.asString());
			assertEquals("VALIDATION_FAILED", response.path("code"), bad.input());
			assertEquals(List.of(error("payload.pictures[1].caption", bad.code())), response.path("errors"),
					bad.input());
		}
		// and they add no item
		assertEquals(2, countItems(setup.part()));
		assertEquals(1, countItems(russianPart));
	}

	@Test
	@DisplayName("[item-label-pictures/R5-S3] A student reads the captions of an open lesson")
	void aStudentReadsTheCaptionsOfAnOpenLesson() {
		// given a logged-in student "Anna Smith" with a lesson open holding a captioned pick item and type item
		var setup = teacherWithPart();
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(setup.teacher(), anna);
		assignCourse(setup.course(), anna);
		jdbc.sql("insert into lesson_access (course_id, student_id, lesson_id, opened_at) values (:c, :s, :l, :t)")
				.param("c", setup.course()).param("s", anna).param("l", setup.lesson())
				.param("t", Timestamp.from(Instant.now(clock))).update();
		UUID f1 = UUID.randomUUID();
		UUID f2 = UUID.randomUUID();
		UUID f3 = UUID.randomUUID();
		createItem(setup.teacher(), setup.part(), "label-pictures", json(payload("pick", pictures(
				captioned(f1, "a", "In the park"), captioned(f2, "b", "Кот на окне"), picture(f3, "c")))), 1);
		createItem(setup.teacher(), setup.part(), "label-pictures", json(payload("type", pictures(
				with(captioned(f1, "ran", "Что он делает?"), "otherAnswers", List.of("sprinted")),
				picture(f2, "sat")))), 2);
		TestClient student = loggedInAs("anna@example.com");

		// when Anna reads the lesson
		Response response = student.get("/api/student/courses/" + setup.course() + "/lessons/" + setup.lesson());

		// then the response is 200 and each picture has url and, where stored, the caption as stored
		assertEquals(200, response.statusCode(), response.asString());
		assertEquals(List.of(
				Map.of("url", "/api/media/" + f1, "caption", "In the park"),
				Map.of("url", "/api/media/" + f2, "caption", "Кот на окне"),
				Map.of("url", "/api/media/" + f3)),
				response.path("parts[0].items[0].content.pictures"), "pick");
		assertEquals(List.of(
				Map.of("url", "/api/media/" + f1, "caption", "Что он делает?"),
				Map.of("url", "/api/media/" + f2)),
				response.path("parts[0].items[1].content.pictures"), "type");
		// and the body has no otherAnswers key and no "sprinted"
		assertFalse(response.asString().contains("otherAnswers"), response.asString());
		assertFalse(response.asString().contains("sprinted"), response.asString());
	}
}
