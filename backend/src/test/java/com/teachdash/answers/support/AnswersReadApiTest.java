package com.teachdash.answers.support;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.lessThan;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Base of the tests of the answer reads (answers R8, R9): the paths, the exact entry checks and the corruptions. */
public abstract class AnswersReadApiTest extends PhotoAnswersApiTest {

	protected static final String VOICE_NO_TEXT = "{\"prompt\":\"Say hello.\",\"timeLimitSeconds\":60}";

	protected static final String PHOTO_PAYLOAD = "{\"prompt\":\"Photograph your answer.\",\"maxPhotos\":3}";

	protected static final Set<String> STUDENT_ENTRY = Set.of("itemId", "result", "answer", "submittedAt",
			"itemChanged", "acceptedAnswers", "marks", "checkedAt", "comment", "commentedAt", "previous", "locked",
			"attempts", "maxAttempts", "complete", "units");

	protected static final Set<String> TEACHER_ENTRY = Set.of("itemId", "result", "answer", "submittedAt",
			"itemChanged", "acceptedAnswers", "marks", "checkedAt", "comment", "commentedAt", "previous", "item",
			"teacherOnly", "attempts", "maxAttempts", "complete", "units");

	protected static String studentAnswersPath(Object courseId, Object lessonId) {
		return "/api/student/courses/" + courseId + "/lessons/" + lessonId + "/answers";
	}

	protected static String teacherAnswersPath(Object courseId, Object studentId, Object lessonId) {
		return "/api/teacher/courses/" + courseId + "/students/" + studentId + "/lessons/" + lessonId + "/answers";
	}

	protected static Response studentReads(TestClient client, Object courseId, Object lessonId) {
		return client.get(studentAnswersPath(courseId, lessonId));
	}

	protected static Response teacherReads(TestClient client, Object courseId, Object studentId, Object lessonId) {
		return client.get(teacherAnswersPath(courseId, studentId, lessonId));
	}

	/** A successful read: 200, no-store and a JSON array of the given size; returns the array. */
	protected static JsonNode okEntries(Response response, int size) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		JsonNode entries = tree(response);
		assertTrue(entries.isArray());
		assertEquals(size, entries.size());
		return entries;
	}

	protected static Set<String> names(JsonNode node) {
		return new HashSet<>(node.propertyNames());
	}

	/** A JSON array of strings. */
	protected static JsonNode strings(String... values) {
		return json(com.teachdash.items.support.GapFillPayloads.json(List.of(values)));
	}

	/** A JSON array with one array of strings per gap. */
	protected static JsonNode perGap(String[]... gaps) {
		List<List<String>> lists = new ArrayList<>();
		for (String[] gap : gaps) {
			lists.add(List.of(gap));
		}
		return json(com.teachdash.items.support.GapFillPayloads.json(lists));
	}

	protected static Instant submittedAt(JsonNode entry) {
		return OffsetDateTime.parse(entry.get("submittedAt").asString()).toInstant();
	}

	/** The properties of the student entry and its values; acceptedAnswers and marks null mean a JSON null. */
	protected static void assertStudentEntry(
			JsonNode entry,
			UUID item,
			String result,
			JsonNode answer,
			boolean itemChanged,
			JsonNode acceptedAnswers,
			JsonNode marks) {
		assertEquals(STUDENT_ENTRY, names(entry));
		assertEquals(item.toString(), entry.get("itemId").asString());
		assertEquals(result, entry.get("result").asString());
		assertEquals(answer, entry.get("answer"));
		assertEquals(itemChanged, entry.get("itemChanged").asBoolean());
		if (acceptedAnswers == null) {
			assertTrue(entry.get("acceptedAnswers").isNull());
		}
		else {
			assertEquals(acceptedAnswers, entry.get("acceptedAnswers"));
		}
		assertMarks(entry, marks);
		assertCompleteAndUnits(entry, acceptedAnswers != null || marks != null);
	}

	/** No entry has a verdict time: checkedAt is present and null in each. */
	protected static void assertCheckedAtNull(JsonNode entries) {
		for (JsonNode entry : entries) {
			assertTrue(entry.get("checkedAt").isNull());
		}
	}

	/** No entry has a kept review: previous is present and null in each. */
	protected static void assertPreviousNull(JsonNode entries) {
		for (JsonNode entry : entries) {
			assertTrue(entry.has("previous"));
			assertTrue(entry.get("previous").isNull());
		}
	}

	/** No entry has a comment: comment and commentedAt are present and null in each. */
	protected static void assertCommentNull(JsonNode entries) {
		for (JsonNode entry : entries) {
			assertTrue(entry.has("comment"));
			assertTrue(entry.get("comment").isNull());
			assertTrue(entry.has("commentedAt"));
			assertTrue(entry.get("commentedAt").isNull());
		}
	}

	private static void assertMarks(JsonNode entry, JsonNode marks) {
		if (marks == null) {
			assertTrue(entry.get("marks").isNull());
		}
		else {
			assertEquals(marks, entry.get("marks"));
		}
	}

	/** The properties of the teacher entry, of its item, and the values of both. */
	protected static void assertTeacherEntry(
			JsonNode entry,
			UUID item,
			String result,
			JsonNode answer,
			boolean itemChanged,
			JsonNode acceptedAnswers,
			JsonNode marks,
			String type,
			String title,
			JsonNode payload) {
		assertEquals(TEACHER_ENTRY, names(entry));
		assertEquals(item.toString(), entry.get("itemId").asString());
		assertEquals(result, entry.get("result").asString());
		assertEquals(answer, entry.get("answer"));
		assertEquals(itemChanged, entry.get("itemChanged").asBoolean());
		if (acceptedAnswers == null) {
			assertTrue(entry.get("acceptedAnswers").isNull());
		}
		else {
			assertEquals(acceptedAnswers, entry.get("acceptedAnswers"));
		}
		assertMarks(entry, marks);
		assertCompleteAndUnits(entry, acceptedAnswers != null || marks != null);
		JsonNode stored = entry.get("item");
		assertEquals(Set.of("type", "title", "payload"), names(stored));
		assertEquals(type, stored.get("type").asString());
		if (title == null) {
			assertTrue(stored.get("title").isNull());
		}
		else {
			assertEquals(title, stored.get("title").asString());
		}
		assertEquals(payload, stored.get("payload"));
	}

	/** A voice-recording item with no title and no text. */
	protected UUID untitledVoiceItem(UUID teacher, UUID part, int position) {
		return createItem(teacher, part, "voice-recording", VOICE_NO_TEXT, position);
	}

	protected UUID titledPhotoItem(UUID teacher, UUID part, int position, String title) {
		return createItem(teacher, part, "photo-answer", PHOTO_PAYLOAD, position, title);
	}

	/** Gives a free audio file to the student and submits it as the answer through the existing endpoint. */
	protected Row submitVoice(TestClient client, UUID teacher, UUID student, UUID course, UUID lesson, UUID item) {
		Row file = files().create(student, teacher, RecordingFixtures.webm(800));
		submitRaw(client, course, lesson, item, mediaBody(file.id())).then().statusCode(200);
		return file;
	}

	/** Gives free photos to the student and submits them, in order, as the answer through the existing endpoint. */
	protected List<Row> submitPhotos(
			TestClient client,
			UUID teacher,
			UUID student,
			UUID course,
			UUID lesson,
			UUID item,
			int count) {
		List<Row> photos = new ArrayList<>();
		for (int i = 0; i < count; i++) {
			photos.add(freePhoto(student, teacher));
		}
		submitRaw(client, course, lesson, item, idsBody(photos.stream().map(Row::id).toList())).then().statusCode(200);
		return photos;
	}

	/** The student's answer JSON as submitted for a voice file. */
	protected static JsonNode voiceAnswer(Row file) {
		return json(mediaBody(file.id()));
	}

	protected static JsonNode photoAnswer(List<Row> photos) {
		return json(idsBody(photos.stream().map(Row::id).toList()));
	}

	/** A setup call of an existing endpoint that must succeed. */
	protected static void succeeds(Response response) {
		response.then().statusCode(lessThan(300));
	}

	protected static Map<String, Object> editBody(long version, String title, Map<String, Object> payload) {
		return Map.of("version", version, "title", title, "payload", payload);
	}

	protected static Map<String, Object> positionBody(int position) {
		return Map.of("position", position);
	}

	protected void storeSnapshot(UUID student, UUID item, JsonNode snapshot) {
		jdbc.sql(
				"update answers set item_snapshot = cast(:snapshot as jsonb) where student_id = :student and item_id = :item")
				.param("snapshot", snapshot.toString())
				.param("student", student)
				.param("item", item)
				.update();
	}

	protected void storeItemType(UUID student, UUID item, String type) {
		jdbc.sql("update answers set item_type = :type where student_id = :student and item_id = :item")
				.param("type", type)
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** A copy of the stored snapshot of the answer, to corrupt. */
	protected ObjectNode snapshotCopy(UUID student, UUID item) {
		return (ObjectNode) json(readAnswer(student, item).snapshot());
	}

	/** The first segment of the snapshot payload of the given type. */
	protected static ObjectNode segmentOf(ObjectNode snapshot, String type) {
		for (JsonNode segment : snapshot.get("payload").get("segments")) {
			if (type.equals(segment.get("type").asString())) {
				return (ObjectNode) segment;
			}
		}
		throw new IllegalStateException("No segment of type " + type);
	}

	protected void deleteItem(UUID item) {
		jdbc.sql("delete from items where id = :item").param("item", item).update();
	}
}
