package com.teachdash.studentcontent.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.teachdash.studentcontent.support.StudentContentApiTest;
import com.teachdash.support.TestClient;

/** student-content R3. */
class ReadStudentLessonTest extends StudentContentApiTest {

	/** Written from the item specs, not from studentView: statements, options and segments only; the image and audio urls and texts. */
	private static final Map<String, String> HAND_WRITTEN_VIEWS = Map.of(
			"audio", "{\"url\":\"/api/media/" + AUDIO_MEDIA_ID + "\"}",
			"image", "{\"url\":\"/api/media/" + IMAGE_MEDIA_ID + "\",\"caption\":\"Image caption\","
					+ "\"alt\":\"Image alt\"}",
			"gap-fill", "{\"segments\":[{\"type\":\"text\",\"text\":\"I \"},{\"type\":\"gap\"},"
					+ "{\"type\":\"text\",\"text\":\" home.\"}]}",
			"test", "{\"questions\":[{\"text\":\"Capital of France?\",\"multiple\":false,"
					+ "\"options\":[{\"text\":\"Paris\"},{\"text\":\"Rome\"}]}]}",
			"true-false", "{\"allowNotStated\":true,\"statements\":[{\"text\":\"The sky is green\"},"
					+ "{\"text\":\"Water is wet\"}]}",
			"dropdown", "{\"segments\":[{\"type\":\"text\",\"text\":\"He \"},"
					+ "{\"type\":\"gap\",\"options\":[\"go\",\"goes\"]},{\"type\":\"text\",\"text\":\" home.\"}]}",
			"voice-recording", "{\"prompt\":\"Read the text aloud\",\"text\":\"The cat sat on the mat.\","
					+ "\"timeLimitSeconds\":90}",
			"photo-answer", "{\"prompt\":\"Photograph your written answer\",\"maxPhotos\":3}");

	private static List<String> names(JsonNode node) {
		List<String> names = new ArrayList<>();
		node.propertyNames().forEach(names::add);
		return names;
	}

	@Test
	@DisplayName("[student-content/R3-S1] An English lesson is returned in position order with the exact properties")
	void anEnglishLessonIsReturnedInPositionOrderWithTheExactProperties() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" of teacher A
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID anna = assignedStudent(teacherA, course, "Anna Smith", "anna@example.com");
		// the lesson "Greetings" open for her, with the parts "Goodbye" (position 2) created first and "Hello" (position 1) second
		UUID greetings = createLesson(teacherA, course, "Greetings", 1);
		UUID goodbye = createPart(teacherA, greetings, "Goodbye", 2);
		UUID hello = createPart(teacherA, greetings, "Hello", 1);
		// "Hello" holding a theory item "Rule" and a link item without a title, created in the reverse order
		createItem(teacherA, hello, "link", "{\"url\":\"https://example.com/page\",\"title\":\"Link title\"}", 2);
		createItem(teacherA, hello, "theory", "{\"text\":\"Rule text\"}", 1, "Rule");
		createItem(teacherA, goodbye, "theory", "{\"text\":\"Bye text\"}", 1, "Bye");
		createAccess(course, anna, greetings);
		// and another lesson "Food" of the course that is closed
		UUID food = createLesson(teacherA, course, "Food", 2);
		UUID foodPart = createPart(teacherA, food, "Menu", 1);
		createItem(teacherA, foodPart, "theory", "{\"text\":\"Pizza\"}", 1, "Dish");
		TestClient student = loggedInAs("anna@example.com");

		// when Anna reads "Greetings"
		Response response = read(student, course, greetings);

		// then the response is 200 with a Cache-Control containing no-store
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		// and its properties are exactly id, title and parts
		Map<String, Object> lesson = response.jsonPath().getMap("$");
		assertEquals(Set.of("id", "title", "parts"), lesson.keySet());
		assertEquals(greetings.toString(), lesson.get("id"));
		assertEquals("Greetings", lesson.get("title"));
		// and the parts are "Hello" then "Goodbye", each with exactly id, title and items
		List<Map<String, Object>> parts = response.jsonPath().getList("parts");
		assertEquals(List.of("Hello", "Goodbye"), parts.stream().map(p -> p.get("title")).toList());
		for (Map<String, Object> part : parts) {
			assertEquals(Set.of("id", "title", "items"), part.keySet());
		}
		assertEquals(hello.toString(), parts.get(0).get("id"));
		// and the items of "Hello" are in position order, each with exactly id, type, title, hint and content
		List<Map<String, Object>> items = response.jsonPath().getList("parts[0].items");
		assertEquals(List.of("theory", "link"), items.stream().map(i -> i.get("type")).toList());
		for (Map<String, Object> item : items) {
			assertEquals(Set.of("id", "type", "title", "hint", "maxAttempts", "content"), item.keySet());
			assertEquals(null, item.get("hint"));
			assertEquals(null, item.get("maxAttempts"));
		}
		// and the item title "Rule" is present and the title of the link item is present and null
		assertEquals("Rule", items.get(0).get("title"));
		assertTrue(items.get(1).containsKey("title"));
		assertEquals(null, items.get(1).get("title"));
		// and there is no position, createdAt, updatedAt, version, teacherId, courseId or payload anywhere in the body
		String body = response.asString();
		for (String name : List.of("position", "createdAt", "updatedAt", "version", "teacherId", "courseId",
				"payload")) {
			assertFalse(body.contains("\"" + name + "\""), "body has " + name);
		}
		// and nothing about "Food" appears
		response.then().body(not(containsString("Food"))).body(not(containsString("Menu")))
				.body(not(containsString("Dish"))).body(not(containsString("Pizza")));
	}

	@Test
	@DisplayName("[student-content/R3-S2] A Russian lesson with Cyrillic content is returned unchanged")
	void aRussianLessonWithCyrillicContentIsReturnedUnchanged() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID anna = assignedStudent(teacherA, course, "Анна Иванова", "anna@example.com");
		// the lesson "Басни Крылова" open for her, with the part "Ворона и лисица" holding a theory item "Сыр" whose text is Cyrillic
		UUID lesson = createLesson(teacherA, course, "Басни Крылова", 1);
		UUID part = createPart(teacherA, lesson, "Ворона и лисица", 1);
		createItem(teacherA, part, "theory", "{\"text\":\"Вороне где-то бог послал кусочек сыра\"}", 1, "Сыр");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when "Анна Иванова" reads the lesson
		Response response = read(student, course, lesson);

		// then the response is 200
		response.then().statusCode(200);
		// and the lesson title, the part title, the item title and the item content are returned exactly as stored, readable as UTF-8
		String body = new String(response.asByteArray(), StandardCharsets.UTF_8);
		assertTrue(body.contains("Басни Крылова"));
		assertTrue(body.contains("Ворона и лисица"));
		assertTrue(body.contains("Сыр"));
		assertEquals("Басни Крылова", response.jsonPath().getString("title"));
		assertEquals("Ворона и лисица", response.jsonPath().getString("parts[0].title"));
		assertEquals("Сыр", response.jsonPath().getString("parts[0].items[0].title"));
		assertEquals("Вороне где-то бог послал кусочек сыра",
				response.jsonPath().getString("parts[0].items[0].content.text"));
	}

	@Test
	@DisplayName("[student-content/R3-S3] An empty lesson and an empty part")
	void anEmptyLessonAndAnEmptyPart() {
		// given a logged-in student assigned to a course of teacher A
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID anna = assignedStudent(teacherA, course, "Anna", "anna@example.com");
		// with two lessons open for them: "Empty" with no parts, and "Half" with an empty part and a part with one item
		UUID empty = createLesson(teacherA, course, "Empty", 1);
		UUID half = createLesson(teacherA, course, "Half", 2);
		createPart(teacherA, half, "Nothing here", 1);
		UUID something = createPart(teacherA, half, "Something", 2);
		createItem(teacherA, something, "theory", "{\"text\":\"Some text\"}", 1, "Only");
		createAccess(course, anna, empty);
		createAccess(course, anna, half);
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads "Empty" and then "Half"
		Response emptyResponse = read(student, course, empty);
		Response halfResponse = read(student, course, half);

		// then both responses are 200
		emptyResponse.then().statusCode(200);
		halfResponse.then().statusCode(200);
		// and "Empty" has parts equal to an empty array
		JsonNode emptyParts = tree(emptyResponse).get("parts");
		assertTrue(emptyParts != null && emptyParts.isArray() && emptyParts.size() == 0, "parts of Empty");
		// and in "Half" the part "Nothing here" has items equal to an empty array and "Something" has its one item
		assertEquals("Nothing here", halfResponse.jsonPath().getString("parts[0].title"));
		JsonNode nothingItems = tree(halfResponse).get("parts").get(0).get("items");
		assertTrue(nothingItems != null && nothingItems.isArray() && nothingItems.size() == 0, "items of Nothing here");
		assertEquals(1, halfResponse.jsonPath().getList("parts[1].items").size());
		assertEquals("Only", halfResponse.jsonPath().getString("parts[1].items[0].title"));
	}

	@Test
	@DisplayName("[student-content/R3-S4] Every item type returns its student view and no stored answer")
	void everyItemTypeReturnsItsStudentViewAndNoStoredAnswer() {
		// given a logged-in student assigned to a course of teacher A
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID anna = assignedStudent(teacherA, course, "Anna", "anna@example.com");
		// with a lesson open for them that holds one item of each of the 19 item types, with distinctive answer strings
		UUID lesson = createLesson(teacherA, course, "All types", 1);
		UUID part = createPart(teacherA, lesson, "Everything", 1);
		createAllTypeItems(teacherA, part);
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads the lesson
		Response response = read(student, course, lesson);

		// then the response is 200
		response.then().statusCode(200);
		// and the content of each item equals that item type's student view of its stored payload
		JsonNode items = tree(response).get("parts").get(0).get("items");
		List<Map.Entry<String, String>> expected = List.copyOf(allTypePayloads().entrySet());
		assertEquals(19, items.size());
		for (int i = 0; i < expected.size(); i++) {
			String code = expected.get(i).getKey();
			assertEquals(code, response.jsonPath().getString("parts[0].items[" + i + "].type"));
			if (!"label-pictures".equals(code)) {
				assertEquals(expectedContent(code, expected.get(i).getValue()), items.get(i).get("content"), code);
			}
			// and, for the types with answer flags, the content equals a hand-written view with no answer
			if (HAND_WRITTEN_VIEWS.containsKey(code)) {
				assertEquals(JsonMapper.builder().build().readTree(HAND_WRITTEN_VIEWS.get(code)),
						items.get(i).get("content"),
						"hand-written " + code);
			}
		}
		// and the label-pictures content has exactly mode, pictures (each exactly url, and alt when stored) and labels
		JsonNode labelPictures = items.get(16).get("content");
		assertEquals(List.of("mode", "pictures", "labels"), names(labelPictures));
		assertEquals("pick", labelPictures.get("mode").asString());
		assertEquals(3, labelPictures.get("pictures").size());
		for (int i = 0; i < 3; i++) {
			JsonNode picture = labelPictures.get("pictures").get(i);
			assertEquals(i == 1 ? List.of("url", "alt") : List.of("url"), names(picture));
			assertEquals("/api/media/" + LABEL_PICTURE_IDS.get(i), picture.get("url").asString());
		}
		// and the labels array holds the three labels and the extra label once each
		List<String> labels = new ArrayList<>();
		labelPictures.get("labels").forEach(label -> labels.add(label.asString()));
		List<String> everyLabel = new ArrayList<>(LABEL_PICTURE_LABELS);
		everyLabel.add(LABEL_PICTURE_EXTRA);
		assertEquals(everyLabel.stream().sorted().toList(), labels.stream().sorted().toList());
		// and the labels appear only in the labels array, not next to any picture
		assertEquals(everyLabel.size(), labels.size());
		for (String label : everyLabel) {
			assertEquals(1, response.asString().split(Pattern.quote(label), -1).length - 1, label);
		}
		// and the voice-recording content has exactly prompt, text and timeLimitSeconds, and no media id
		JsonNode voiceRecording = items.get(17).get("content");
		assertEquals(List.of("prompt", "text", "timeLimitSeconds"), names(voiceRecording));
		assertEquals(90, voiceRecording.get("timeLimitSeconds").asInt());
		assertFalse(voiceRecording.toString().contains("mediaId"));
		// and the photo-answer content has exactly prompt and maxPhotos, and no media id
		JsonNode photoAnswer = items.get(18).get("content");
		assertEquals(List.of("prompt", "maxPhotos"), names(photoAnswer));
		assertEquals(3, photoAnswer.get("maxPhotos").asInt());
		assertFalse(photoAnswer.toString().contains("mediaId"));
		// and none of the distinctive answer strings and not the hidden audio script appears anywhere in the body
		for (String secret : List.of(GAP_ANSWER_1, GAP_ANSWER_2, NUMERIC_ANSWER, NUMERIC_TOLERANCE,
				AUDIO_SECRET_SCRIPT)) {
			response.then().body(not(containsString(secret)));
		}
		// and no answer key such as correct appears
		for (String key : List.of("correct", "answer", "answers", "tolerance")) {
			assertFalse(response.asString().contains("\"" + key + "\""), "body has key " + key);
		}
	}

	@Test
	@DisplayName("[student-content/R3-S5] A corrupt stored item makes the whole request fail")
	void aCorruptStoredItemMakesTheWholeRequestFail() {
		// given a logged-in student assigned to a course of teacher A
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID anna = assignedStudent(teacherA, course, "Anna", "anna@example.com");
		// with a lesson open for them with two parts, a valid item in the first
		UUID lesson = createLesson(teacherA, course, "Broken lesson", 1);
		UUID first = createPart(teacherA, lesson, "Part one", 1);
		UUID second = createPart(teacherA, lesson, "Part two", 2);
		createItem(teacherA, first, "theory", "{\"text\":\"Valid text\"}", 1, "Valid item");
		// and in the second an item whose stored payload its type cannot project, written directly, with a distinctive text
		createItem(teacherA, second, "gap-fill",
				"{\"segments\":[{\"type\":\"bogus\",\"text\":\"" + CORRUPT_TEXT + "\"}]}",
				1, "Corrupt item");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");

		// and the log output being captured
		try (LogCapture log = new LogCapture()) {
			// when the student reads the lesson
			Response response = read(student, course, lesson);

			// then the response is 500 with code INTERNAL_ERROR and a Cache-Control containing no-store
			response.then().statusCode(500).header("Cache-Control", containsString("no-store"));
			assertEquals("INTERNAL_ERROR", response.jsonPath().getString("code"));
			// and the body contains no part or item of the lesson and none of the stored payload text
			for (String text : List.of("Broken lesson", "Part one", "Part two", "Valid item", "Valid text",
					"Corrupt item", CORRUPT_TEXT)) {
				response.then().body(not(containsString(text)));
			}
			// and the captured log output contains none of the stored payload text
			assertTrue(log.size() > 0, "the 500 produced no log event");
			assertFalse(log.text().contains(CORRUPT_TEXT), "log holds the stored text");
			// and the valid item is not returned alone
			assertFalse(response.asString().contains("\"items\""));
		}
	}
}
