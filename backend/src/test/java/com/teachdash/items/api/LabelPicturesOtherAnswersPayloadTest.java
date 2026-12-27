package com.teachdash.items.api;

import static com.teachdash.items.support.LabelPicturesPayloads.EMOJI;
import static com.teachdash.items.support.LabelPicturesPayloads.json;
import static com.teachdash.items.support.LabelPicturesPayloads.numberedPictures;
import static com.teachdash.items.support.LabelPicturesPayloads.payload;
import static com.teachdash.items.support.LabelPicturesPayloads.picture;
import static com.teachdash.items.support.LabelPicturesPayloads.pictures;
import static com.teachdash.items.support.LabelPicturesPayloads.uploadImages;
import static com.teachdash.support.EchoCheck.assertNoEcho;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

/** item-label-pictures R2 and R6: the further answers of a picture. */
class LabelPicturesOtherAnswersPayloadTest extends ItemApiTest {

	private static Map<String, Object> with(Map<String, Object> picture, String property, Object value) {
		Map<String, Object> changed = new LinkedHashMap<>(picture);
		changed.put(property, value);
		return changed;
	}

	private static Map<String, Object> accepting(Object file, String label, Object otherAnswers) {
		return with(picture(file, label), "otherAnswers", otherAnswers);
	}

	private Response add(Setup setup, Object payload) {
		return setup.client().post(setup.items(), body("label-pictures", payload));
	}

	@SafeVarargs
	private static void assertRefused(String input, Response response, Map<String, String>... expected) {
		assertEquals(400, response.statusCode(), input + ": " + response.asString());
		assertEquals("VALIDATION_FAILED", response.path("code"), input);
		assertEquals(List.of(expected), response.path("errors"), input);
	}

	private void assertCreated(String input, Response response, Map<String, Object> expected) {
		assertEquals(201, response.statusCode(), input + ": " + response.asString());
		assertEquals(expected, response.<Map<String, Object>>path("payload"), input);
		assertStoredPayload(UUID.fromString(response.path("id")), json(expected));
	}

	@Test
	@DisplayName("[item-label-pictures/R2-S9] The limits of captions and further answers come before the structure rules, and errors keep the numeric order")
	void theLimitsComeBeforeTheStructureRulesAndErrorsKeepTheNumericOrder() {
		// given teacher A with a part and 12 uploaded images
		var setup = teacherWithPart();
		List<UUID> f = uploadImages(setup.client(), 12);
		UUID f1 = f.get(0);
		UUID f2 = f.get(1);

		// when teacher A adds the items (a) to (d)
		var a = add(setup, payload("pick", pictures(accepting(f1, "a", List.of("", "a")),
				with(picture(f1, "a"), "caption", "  "))));
		var b = add(setup, payload("pick", pictures(accepting(f1, "a", List.of("b", "b")), picture(f2, "a"))));
		List<Object> twelve = new ArrayList<>(numberedPictures(f));
		twelve.set(2, accepting(f.get(2), "w3", List.of("x", "x")));
		twelve.set(10, accepting(f.get(10), "w11", List.of("x", "x")));
		var c = add(setup, payload("type", twelve));
		var d = add(setup, payload("type",
				pictures(accepting(f1, "ran", List.of("ran")), picture(f2, "sat")), List.of("x")));

		// then (a) has the limit errors only
		assertRefused("(a)", a, error("payload.pictures[0].otherAnswers[0]", "REQUIRED"),
				error("payload.pictures[1].caption", "REQUIRED"));
		// and (b) refuses the list for the mode without checking it for repeats
		assertRefused("(b)", b, error("payload.pictures[0].otherAnswers", "INVALID_FORMAT"),
				error("payload.pictures[1].label", "INVALID_FORMAT"));
		// and (c) has index 2 before index 10
		assertRefused("(c)", c, error("payload.pictures[2].otherAnswers[1]", "INVALID_FORMAT"),
				error("payload.pictures[10].otherAnswers[1]", "INVALID_FORMAT"));
		// and (d) has the extra labels and the repeated label
		assertRefused("(d)", d, error("payload.extraLabels", "INVALID_FORMAT"),
				error("payload.pictures[0].otherAnswers[0]", "INVALID_FORMAT"));
		// and the part has no item
		assertEquals(0, countItems(setup.part()));
	}

	@Test
	@DisplayName("[item-label-pictures/R6-S1] Further answers and shared labels are stored and listed as sent")
	void furtherAnswersAndSharedLabelsAreStoredAndListedAsSent() {
		// given teacher A with a part in "English B1" and in "Литература 9 класс", and uploaded images F1, F2 and F3
		var setup = teacherWithPart();
		UUID russian = createCourse(setup.teacher(), "Литература 9 класс", "ru", null);
		UUID russianLesson = createLesson(setup.teacher(), russian, "Движения", 1);
		UUID russianPart = createPart(setup.teacher(), russianLesson, "Картинки", 1);
		String russianItems = items(russian, russianLesson, russianPart);
		List<UUID> f = uploadImages(setup.client(), 3);

		// when teacher A adds the English and the Russian type items and lists them
		var english = payload("type", pictures(
				accepting(f.get(0), "ran", List.of("sprinted", "jogged", "sat")),
				accepting(f.get(1), "ran", List.of("sprinted", "jogged")),
				accepting(f.get(2), "sat", List.of("ran"))));
		List<String> fourLong = List.of("я".repeat(100), "ё".repeat(100), "б".repeat(100), EMOJI.repeat(50));
		var russianSent = payload("type", pictures(
				accepting(f.get(0), "шёл", fourLong),
				accepting(f.get(1), "бежал", List.of()),
				accepting(f.get(2), "сидел", null)));
		var russianExpected = payload("type", pictures(
				accepting(f.get(0), "шёл", fourLong),
				accepting(f.get(1), "бежал", List.of()),
				picture(f.get(2), "сидел")));
		var englishResponse = add(setup, english);
		var russianResponse = setup.client().post(russianItems, body("label-pictures", russianSent));

		// then both adds are 201 with the payload as sent, the null list absent and [] an empty array
		assertCreated("English", englishResponse, english);
		assertCreated("Russian", russianResponse, russianExpected);
		// and the listed payloads equal the sent ones
		assertEquals(List.of(english), setup.client().get(setup.items()).jsonPath().getList("payload"));
		assertEquals(List.of(russianExpected), setup.client().get(russianItems).jsonPath().getList("payload"));
	}

	@Test
	@DisplayName("[item-label-pictures/R6-S2] A further answer list outside the limits or of a wrong JSON type is refused")
	void aFurtherAnswerListOutsideTheLimitsOrOfAWrongJsonTypeIsRefused() {
		// given teacher A with a part and uploaded images F1 and F2
		var setup = teacherWithPart();
		List<UUID> f = uploadImages(setup.client(), 2);
		String list = "payload.pictures[0].otherAnswers";

		// when teacher A adds "type" items whose first picture has each of the lists
		record Refused(
				String input,
				Object otherAnswers,
				String field,
				String code,
				String[] absent) {
		}
		List<Refused> refused = List.of(
				new Refused("5 entries", List.of("x1", "x2", "x3", "x4", "x5"), list, "TOO_LONG",
						new String[] { "x1", "x5" }),
				new Refused("blank entry", List.of("ok", "  "), list + "[1]", "REQUIRED", new String[] { "\"ok\"" }),
				new Refused("null entry", Arrays.asList("ok", null), list + "[1]", "REQUIRED",
						new String[] { "\"ok\"" }),
				new Refused("101 Я", List.of("ok", "Я".repeat(101)), list + "[1]", "TOO_LONG",
						new String[] { "ЯЯЯ" }),
				new Refused("51 emoji", List.of(EMOJI.repeat(51)), list + "[0]", "TOO_LONG", new String[] { EMOJI }),
				new Refused("string", "ran", list, "INVALID_TYPE", new String[] { "\"ran\"" }),
				new Refused("number", List.of(5), list + "[0]", "INVALID_TYPE", new String[] { "[5]" }),
				new Refused("NUL", List.of("a\u0000b"), "payload", "INVALID_FORMAT",
						new String[] { "a\u0000b", "u0000" }));

		for (Refused bad : refused) {
			Response response = add(setup, payload("type",
					pictures(accepting(f.get(0), "a", bad.otherAnswers()), picture(f.get(1), "b"))));

			// then the response is 400 with exactly one entry and no sent value
			assertRefused(bad.input(), response, error(bad.field(), bad.code()));
			assertNoEcho(response, bad.absent());
		}
		// and the part has no item
		assertEquals(0, countItems(setup.part()));
	}

	@Test
	@DisplayName("[item-label-pictures/R6-S3] The pick and drag modes keep their rules, and a picture file stays used once")
	void thePickAndDragModesKeepTheirRulesAndAPictureFileStaysUsedOnce() {
		// given teacher A with a part and uploaded images F1 and F2
		var setup = teacherWithPart();
		List<UUID> f = uploadImages(setup.client(), 2);
		UUID f1 = f.get(0);
		UUID f2 = f.get(1);

		// when teacher A adds the six items
		var first = add(setup, payload("pick", pictures(accepting(f1, "a", List.of("x")), picture(f2, "b"))));
		var second = add(setup,
				payload("drag", pictures(accepting(f1, "a", List.of("x")), accepting(f2, "b", List.of("x")))));
		var thirdSent = payload("pick", pictures(accepting(f1, "a", List.of()), accepting(f2, "b", null)));
		var third = add(setup, thirdSent);
		var fourthSent = payload("drag", pictures(accepting(f1, "a", List.of()), accepting(f2, "b", List.of())));
		var fourth = add(setup, fourthSent);
		var fifth = add(setup, payload("pick", pictures(picture(f1, "cat"), picture(f2, "cat"))));
		var sixth = add(setup, payload("type", pictures(picture(f1, "ran"), picture(f1, "ran"))));

		// then the first two are refused on the lists
		assertRefused("first", first, error("payload.pictures[0].otherAnswers", "INVALID_FORMAT"));
		assertRefused("second", second, error("payload.pictures[0].otherAnswers", "INVALID_FORMAT"),
				error("payload.pictures[1].otherAnswers", "INVALID_FORMAT"));
		// and the third and fourth are 201, [] stored and null not
		assertCreated("third", third, payload("pick", pictures(accepting(f1, "a", List.of()), picture(f2, "b"))));
		assertCreated("fourth", fourth, fourthSent);
		// and the fifth is refused on the label and the sixth on the media id only
		assertRefused("fifth", fifth, error("payload.pictures[1].label", "INVALID_FORMAT"));
		assertRefused("sixth", sixth, error("payload.pictures[1].mediaId", "INVALID_FORMAT"));
		// and the part has two items
		assertEquals(2, countItems(setup.part()));
	}

	@Test
	@DisplayName("[item-label-pictures/R6-S4] A further answer repeating the label or an earlier entry is refused on an exact match only")
	void aFurtherAnswerRepeatingTheLabelOrAnEarlierEntryIsRefusedOnAnExactMatchOnly() {
		// given teacher A with a part and uploaded images F1 and F2
		var setup = teacherWithPart();
		List<UUID> f = uploadImages(setup.client(), 2);
		UUID f1 = f.get(0);
		Object second = picture(f.get(1), "dog");

		// when teacher A adds "type" items with the five first pictures
		var a = add(setup, payload("type", pictures(accepting(f1, "ran", List.of("sprinted", "ran")), second)));
		var b = add(setup, payload("type", pictures(accepting(f1, "бежал", List.of("мчался", "мчался")), second)));
		var c = add(setup, payload("type", pictures(accepting(f1, "ran", List.of("ran", "ran")), second)));
		var dSent = payload("type", pictures(accepting(f1, "ran", List.of("Ran", "ran.", "ran ")), second));
		var d = add(setup, dSent);
		var eSent = payload("type", pictures(accepting(f1, "ёж", List.of("еж", "Ёж")), second));
		var e = add(setup, eSent);

		// then the first three are refused at the later entries
		assertRefused("ran", a, error("payload.pictures[0].otherAnswers[1]", "INVALID_FORMAT"));
		assertRefused("бежал", b, error("payload.pictures[0].otherAnswers[1]", "INVALID_FORMAT"));
		assertRefused("ran twice", c, error("payload.pictures[0].otherAnswers[0]", "INVALID_FORMAT"),
				error("payload.pictures[0].otherAnswers[1]", "INVALID_FORMAT"));
		// and the last two are 201 with the payload as sent
		assertCreated("Ran, ran., ran ", d, dSent);
		assertCreated("еж, Ёж", e, eSent);
		assertEquals(2, countItems(setup.part()));
	}

	@Test
	@DisplayName("[item-label-pictures/R6-S5] An edit from type to pick or drag with shared labels or further answers is refused and changes nothing")
	void anEditFromTypeToPickOrDragWithSharedLabelsOrFurtherAnswersIsRefused() {
		// given teacher A with a "type" item with version 1, stored directly with its two links
		var setup = teacherWithPart();
		List<UUID> f = uploadImages(setup.client(), 2);
		UUID f1 = f.get(0);
		UUID f2 = f.get(1);
		var shared = pictures(accepting(f1, "ran", List.of("sprinted")), picture(f2, "ran"));
		String stored = json(payload("type", shared));
		UUID item = createItem(setup.teacher(), setup.part(), "label-pictures", stored, 1);
		for (UUID file : f) {
			jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
					.param("item", item).param("media", file).update();
		}
		String path = item(setup.course(), setup.lesson(), setup.part(), item);

		// when teacher A edits it to pick, to drag without further answers, and to pick with other labels
		var pick = setup.client().patch(path, Map.of("version", 1, "payload", payload("pick", shared)));
		var drag = setup.client().patch(path, Map.of("version", 1, "payload",
				payload("drag", pictures(picture(f1, "ran"), picture(f2, "ran")))));
		var otherLabels = setup.client().patch(path, Map.of("version", 1, "payload",
				payload("pick", pictures(accepting(f1, "ran", List.of("sprinted")), picture(f2, "sat")))));

		// then all three are refused
		assertRefused("to pick", pick, error("payload.pictures[0].otherAnswers", "INVALID_FORMAT"),
				error("payload.pictures[1].label", "INVALID_FORMAT"));
		assertRefused("to drag", drag, error("payload.pictures[1].label", "INVALID_FORMAT"));
		assertRefused("to pick with other labels", otherLabels,
				error("payload.pictures[0].otherAnswers", "INVALID_FORMAT"));
		// and the item keeps its payload, version 1 and its two item_media rows
		assertStoredPayload(item, stored);
		assertEquals(1, readItem(item).version());
		assertEquals(f.stream().sorted(Comparator.comparing(UUID::toString)).toList(),
				jdbc.sql("select media_id from item_media where item_id = :item order by media_id")
						.param("item", item).query(UUID.class).list());
	}
}
