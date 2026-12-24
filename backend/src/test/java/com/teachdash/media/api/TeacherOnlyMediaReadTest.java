package com.teachdash.media.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.Random;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

import io.restassured.response.Response;

import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.MediaApiTest;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.sharelinks.support.ShareFixtures;
import com.teachdash.support.TestClient;

/** media-files R3: files of teacher-only items. */
class TeacherOnlyMediaReadTest extends MediaApiTest {

	private static final String MEDIA = "/api/media/";

	@Autowired
	private JdbcIndexedSessionRepository sessions;

	private static byte[] randomBytes(int size, long seed) {
		byte[] bytes = new byte[size];
		new Random(seed).nextBytes(bytes);
		return bytes;
	}

	private static String etag(MediaRow file) {
		return "\"" + file.sha256() + "\"";
	}

	private static void assertNotFound(Response response) {
		assertEquals(404, response.statusCode());
		assertEquals("NOT_FOUND", response.jsonPath().getString("code"));
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"));
		assertNull(response.header("ETag"));
	}

	private UUID linkedItem(UUID teacher, UUID part, String type, String payload, MediaRow file, int position) {
		UUID item = createItem(teacher, part, type, payload.formatted(file.id()), position);
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", item).param("media", file.id()).update();
		return item;
	}

	@Test
	@DisplayName("[media-files/R3-S29] A file used only by teacher-only items is not served to the student")
	void aFileUsedOnlyByTeacherOnlyItemsIsNotServedToTheStudent() {
		// given an open lesson the student read, with an image F1 of one item and an audio F2 of two items
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(teacher, anna);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		assignCourse(course, anna);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		jdbc.sql("insert into lesson_access (course_id, student_id, lesson_id, opened_at) values (:c, :s, :l, :now)")
				.param("c", course).param("s", anna).param("l", lesson)
				.param("now", Timestamp.from(Instant.now(clock))).update();
		UUID part = createPart(teacher, lesson, "Hello", 1);
		MediaRow f1 = createImageFile(teacher, randomBytes(300, 1), "image/png");
		MediaRow f2 = createAudioFile(teacher, randomBytes(400, 2), "audio/mpeg");
		String image = "{\"mediaId\":\"%s\",\"caption\":\"Caption\",\"alt\":\"Alt\"}";
		String audio = "{\"mediaId\":\"%s\",\"script\":\"Script\",\"scriptHidden\":false}";
		UUID onlyF1 = linkedItem(teacher, part, "image", image, f1, 1);
		UUID hiddenF2 = linkedItem(teacher, part, "audio", audio, f2, 2);
		linkedItem(teacher, part, "audio", audio, f2, 3);
		// and a visible item with F1 in a lesson that is not open to the student
		UUID closed = createLesson(teacher, course, "Closed", 2);
		linkedItem(teacher, createPart(teacher, closed, "Later", 1), "image", image, f1, 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		student.get("/api/student/courses/" + course + "/lessons/" + lesson).then().statusCode(200);
		assertEquals(etag(f1), student.get(MEDIA + f1.id()).then().statusCode(200).extract().header("ETag"));
		assertEquals(etag(f2), student.get(MEDIA + f2.id()).then().statusCode(200).extract().header("ETag"));
		hideItem(onlyF1);
		hideItem(hiddenF2);

		// when the student requests F1 with and without If-None-Match and F2, the teacher and the admin request F1,
		// then the teacher clears the flag and the student requests F1
		Response plain = student.get(MEDIA + f1.id());
		Response conditional = student.get(MEDIA + f1.id(), Map.of("If-None-Match", etag(f1)));
		Response shared = student.get(MEDIA + f2.id());
		Response byTeacher = owner.get(MEDIA + f1.id());
		Response byAdmin = admin.get(MEDIA + f1.id());
		Response cleared = owner.delete("/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part
				+ "/items/" + onlyF1 + "/teacher-only");
		Response afterClear = student.get(MEDIA + f1.id());

		// then F1 is the uniform 404 and not 304, F2 and the teacher and admin reads are 200, and F1 is back
		assertAll(
				() -> assertNotFound(plain),
				() -> assertNotFound(conditional),
				() -> assertEquals(200, shared.statusCode()),
				() -> assertEquals(200, byTeacher.statusCode()),
				() -> assertEquals(200, byAdmin.statusCode()),
				() -> assertEquals(200, cleared.statusCode(), cleared.asString()),
				() -> assertEquals(200, afterClear.statusCode()));
	}

	@Test
	@DisplayName("[media-files/R3-S30] A share preview does not open files of teacher-only items")
	void aSharePreviewDoesNotOpenFilesOfTeacherOnlyItems() {
		// given a lesson link and a course link to a lesson with an image of a hidden item and one of a visible item
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		MediaRow hiddenFile = createImageFile(teacher, randomBytes(300, 1), "image/png");
		MediaRow visibleFile = createImageFile(teacher, randomBytes(300, 2), "image/png");
		UUID hidden = linkedItem(teacher, part, "image", "{\"mediaId\":\"%s\"}", hiddenFile, 1);
		linkedItem(teacher, part, "image", "{\"mediaId\":\"%s\"}", visibleFile, 2);
		hideItem(hidden);
		// and a visible item with the hidden item's file in a lesson that neither link shares
		UUID unshared = createLesson(teacher, createCourse(teacher, "English C1", "en", "en"), "Unshared", 1);
		linkedItem(teacher, createPart(teacher, unshared, "Later", 1), "image", "{\"mediaId\":\"%s\"}", hiddenFile, 1);
		ShareFixtures shares = new ShareFixtures(jdbc, clock, sessions);
		String lessonToken = shares.lessonLink(teacher, lesson);
		String courseToken = shares.courseLink(teacher, course);
		// and teacher B who previewed them
		createTeacher("b@example.com", "teacher-pass-1");
		TestClient reader = loggedInAs("b@example.com");
		shares.grant(reader, lessonToken, courseToken);

		// when teacher B requests both files
		Response hiddenRead = reader.get(MEDIA + hiddenFile.id());
		Response visibleRead = reader.get(MEDIA + visibleFile.id());

		// then the hidden item's file is the uniform 404 and the visible one's is 200
		assertAll(
				() -> assertNotFound(hiddenRead),
				() -> assertEquals(200, visibleRead.statusCode()));
	}

	@Test
	@DisplayName("[media-files/R3-S31] Answer files are not affected by the flag")
	void answerFilesAreNotAffectedByTheFlag() {
		// given a student's voice answer file for an item that is then hidden
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(teacher, anna);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		assignCourse(course, anna);
		UUID part = createPart(teacher, createLesson(teacher, course, "Greetings", 1), "Hello", 1);
		UUID item = createItem(teacher, part, "voice-recording", "{\"prompt\":\"Read the text aloud\"}", 1);
		byte[] recording = RecordingFixtures.webm(500);
		AnswerFiles.Row file = answerFiles().linkedFile(anna, teacher, item, recording);
		hideItem(item);
		assertTrue(isHidden(item));
		assertEquals(1, answerFiles().linkCount(file.id()));

		// when the student and the teacher request the file
		Response byStudent = loggedInAs("anna@example.com").get(MEDIA + file.id());
		Response byTeacher = loggedInAs("a@example.com").get(MEDIA + file.id());

		// then both get 200 with the stored bytes
		assertEquals(200, byStudent.statusCode());
		assertArrayEquals(recording, byStudent.asByteArray());
		assertEquals(200, byTeacher.statusCode());
		assertArrayEquals(recording, byTeacher.asByteArray());
	}
}
