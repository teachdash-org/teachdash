package com.teachdash.media.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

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

/** parts R8: files used only in hidden parts. */
class HiddenPartMediaReadTest extends MediaApiTest {

	private static final String MEDIA = "/api/media/";

	private static final String IMAGE = "{\"mediaId\":\"%s\",\"caption\":\"Caption\",\"alt\":\"Alt\"}";

	private static final String AUDIO = "{\"mediaId\":\"%s\",\"script\":\"Script\",\"scriptHidden\":false}";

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

	private static void assertNotFound(Response response, String name) {
		assertEquals(404, response.statusCode(), name);
		assertEquals("NOT_FOUND", response.jsonPath().getString("code"), name);
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"), name);
		assertNull(response.header("ETag"), name);
	}

	private UUID linkedItem(UUID teacher, UUID part, String type, String payload, MediaRow file, int position) {
		UUID item = createItem(teacher, part, type, payload.formatted(file.id()), position);
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", item).param("media", file.id()).update();
		return item;
	}

	private void open(UUID course, UUID student, UUID lesson) {
		jdbc.sql("insert into lesson_access (course_id, student_id, lesson_id, opened_at) values (:c, :s, :l, :now)")
				.param("c", course).param("s", student).param("l", lesson)
				.param("now", Timestamp.from(Instant.now(clock))).update();
	}

	@Test
	@DisplayName("[parts/R8-S9] A file used only in hidden parts is not served to the student")
	void aFileUsedOnlyInHiddenPartsIsNotServedToTheStudent() {
		// given a student who read an open lesson and its ETags: image F1 used only in the part, audio F2 used in it
		// and in a visible one, image F3 used in it and in another open lesson, and a voice answer file for an item of
		// the part
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(teacher, anna);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		assignCourse(course, anna);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		open(course, anna, lesson);
		UUID secretPart = createPart(teacher, lesson, "Secret", 1);
		UUID visiblePart = createPart(teacher, lesson, "Hello", 2);
		MediaRow f1 = createImageFile(teacher, randomBytes(300, 1), "image/png");
		MediaRow f2 = createAudioFile(teacher, randomBytes(400, 2), "audio/mpeg");
		MediaRow f3 = createImageFile(teacher, randomBytes(350, 3), "image/png");
		linkedItem(teacher, secretPart, "image", IMAGE, f1, 1);
		linkedItem(teacher, secretPart, "audio", AUDIO, f2, 2);
		linkedItem(teacher, visiblePart, "audio", AUDIO, f2, 1);
		linkedItem(teacher, secretPart, "image", IMAGE, f3, 3);
		UUID other = createLesson(teacher, course, "Other", 2);
		open(course, anna, other);
		linkedItem(teacher, createPart(teacher, other, "Later", 1), "image", IMAGE, f3, 1);
		UUID voice = createItem(teacher, secretPart, "voice-recording",
				"{\"prompt\":\"Read the text aloud\",\"text\":\"The cat sat on the mat.\",\"timeLimitSeconds\":90}", 4);
		byte[] recording = RecordingFixtures.webm(500);
		AnswerFiles.Row answer = answerFiles().linkedFile(anna, teacher, voice, recording);
		TestClient student = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		student.get("/api/student/courses/" + course + "/lessons/" + lesson).then().statusCode(200);
		for (MediaRow file : new MediaRow[] { f1, f2, f3 }) {
			assertEquals(etag(file), student.get(MEDIA + file.id()).then().statusCode(200).extract().header("ETag"));
		}
		hidePart(secretPart);

		// when the student requests F1 plainly, with If-None-Match and with Range, then F2, F3 and the answer file,
		// the teacher and the admin request F1, then the teacher shows the part and the student requests F1
		Response plain = student.get(MEDIA + f1.id());
		Response conditional = student.get(MEDIA + f1.id(), Map.of("If-None-Match", etag(f1)));
		Response ranged = student.get(MEDIA + f1.id(), Map.of("Range", "bytes=0-9"));
		Response shared = student.get(MEDIA + f2.id());
		Response elsewhere = student.get(MEDIA + f3.id());
		Response own = student.get(MEDIA + answer.id());
		Response byTeacher = owner.get(MEDIA + f1.id());
		Response byAdmin = admin.get(MEDIA + f1.id());
		showPart(secretPart);
		Response afterShow = student.get(MEDIA + f1.id());

		// then F1 is the uniform 404 for all three, the other reads are 200, and after the show F1 is back
		assertAll(
				() -> assertNotFound(plain, "plain"),
				() -> assertNotFound(conditional, "If-None-Match"),
				() -> assertNotFound(ranged, "Range"),
				() -> assertEquals(200, shared.statusCode(), "F2"),
				() -> assertEquals(200, elsewhere.statusCode(), "F3"),
				() -> assertEquals(200, own.statusCode(), "answer file"),
				() -> assertArrayEquals(recording, own.asByteArray()),
				() -> assertEquals(200, byTeacher.statusCode(), "teacher"),
				() -> assertEquals(200, byAdmin.statusCode(), "admin"),
				() -> assertEquals(200, afterShow.statusCode(), "after the show"));
	}

	@Test
	@DisplayName("[parts/R8-S10] A share visitor does not get the files of a hidden part")
	void aShareVisitorDoesNotGetTheFilesOfAHiddenPart() {
		// given a lesson link and a course link to a lesson with an image only in a hidden part and an image of a
		// visible item, and teacher B who previewed them
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID secretPart = createPart(teacher, lesson, "Secret", 1);
		UUID visiblePart = createPart(teacher, lesson, "Hello", 2);
		MediaRow hiddenFile = createImageFile(teacher, randomBytes(300, 1), "image/png");
		MediaRow visibleFile = createImageFile(teacher, randomBytes(300, 2), "image/png");
		linkedItem(teacher, secretPart, "image", IMAGE, hiddenFile, 1);
		linkedItem(teacher, visiblePart, "image", IMAGE, visibleFile, 1);
		hidePart(secretPart);
		ShareFixtures shares = new ShareFixtures(jdbc, clock, sessions);
		String lessonToken = shares.lessonLink(teacher, lesson);
		String courseToken = shares.courseLink(teacher, course);
		createTeacher("b@example.com", "teacher-pass-1");
		TestClient reader = loggedInAs("b@example.com");
		shares.grant(reader, lessonToken, courseToken);

		// when teacher B requests both files
		Response hiddenRead = reader.get(MEDIA + hiddenFile.id());
		Response visibleRead = reader.get(MEDIA + visibleFile.id());

		// then the hidden part's file is the uniform 404 and the visible one is 200
		assertAll(
				() -> assertNotFound(hiddenRead, "hidden part's file"),
				() -> assertEquals(200, visibleRead.statusCode()));
	}
}
