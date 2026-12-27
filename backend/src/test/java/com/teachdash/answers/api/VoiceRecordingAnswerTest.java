package com.teachdash.answers.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.VoiceAnswersApiTest;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-voice-recording R2: answering with an answer file (R2-S1 to R2-S4, R2-S7, R2-S8, R2-S12, R2-S13). */
class VoiceRecordingAnswerTest extends VoiceAnswersApiTest {

	private static void assertInvalidFormat(Response response) {
		response.then().statusCode(400)
				.body("code", equalTo("VALIDATION_FAILED"))
				.body("errors", equalTo(List.of(error("mediaId", "INVALID_FORMAT"))))
				.body(not(containsString("rejectedValue")));
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S1] A first submit stores the answer unchecked and links the file, in English and Russian")
	void aFirstSubmitStoresTheAnswerUncheckedAndLinksTheFile() {
		// given the logged-in students "Anna Smith" (course "English B1", instruction "en", target "en") and "Борис Петров" (course "Литература 9 класс", instruction "ru"), each of teacher A
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen anna = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		VoiceOpen boris = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Борис Петров",
				"boris@example.com");
		// and each with a lesson open for them holding a voice-recording item and with an answer file uploaded
		UUID annaItem = voiceItem(teacher, anna.part(), 1);
		UUID borisItem = voiceItem(teacher, boris.part(), 1);
		Row f1 = files().create(anna.student(), teacher, RecordingFixtures.webm(800));
		Row f2 = files().create(boris.student(), teacher, RecordingFixtures.mp4("mp42", 700), "audio/mp4",
				Instant.now(clock));
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when Anna submits {"mediaId": "<F1>"} to her item and Борис submits {"mediaId": "<F2>"} to his
		Response annaResponse = submitRaw(annaClient, anna.course(), anna.lesson(), annaItem, mediaBody(f1.id()));
		Response borisResponse = submitRaw(borisClient, boris.course(), boris.lesson(), borisItem, mediaBody(f2.id()));

		// then both responses are 200 with exactly the properties itemId, result, submittedAt, complete and units, result "unchecked" and submittedAt equal to the fixed clock
		for (Response response : List.of(annaResponse, borisResponse)) {
			response.then().statusCode(200);
			assertEquals(SUBMIT_PROPERTIES, response.jsonPath().getMap("$").keySet());
			assertCompleteAndUnits(tree(response), NOT_CHECKED);
			assertEquals("unchecked", response.jsonPath().getString("result"));
			assertEquals(Instant.now(clock), timeOf(response));
		}
		assertEquals(annaItem.toString(), annaResponse.jsonPath().getString("itemId"));
		assertEquals(borisItem.toString(), borisResponse.jsonPath().getString("itemId"));
		// and answers has one row for each, with the item type, the result unchecked, the answer, the item version and a snapshot with the prompt, the text and the time limit
		assertEquals(2, countAnswers());
		for (Object[] expected : List.of(new Object[] { anna.student(), annaItem, f1 },
				new Object[] { boris.student(), borisItem, f2 })) {
			AnswerRow row = readAnswer((UUID) expected[0], (UUID) expected[1]);
			assertNotNull(row);
			assertEquals("voice-recording", row.itemType());
			assertEquals("unchecked", row.result());
			assertEquals(json(mediaBody(((Row) expected[2]).id())), answerOf(row));
			assertEquals(1, row.itemVersion());
			JsonNode payload = json(row.snapshot()).get("payload");
			assertEquals("Read the text.", payload.get("prompt").asString());
			assertEquals("The cat sat on the mat.", payload.get("text").asString());
			assertEquals(60, payload.get("timeLimitSeconds").asInt());
		}
		// and answer_media has exactly two rows
		assertEquals(Set.of(
				new AnswerFiles.Link(anna.student(), annaItem, f1.id()),
				new AnswerFiles.Link(boris.student(), borisItem, f2.id())),
				Set.copyOf(files().links()));
		assertEquals(2, files().links().size());
		// and the files keep their rows and bytes
		assertTrue(files().rowExists(f1.id()) && files().rowExists(f2.id()));
		assertTrue(files().bytesExist(f1) && files().bytesExist(f2));
		// and the bodies contain no prompt or text
		for (Response response : List.of(annaResponse, borisResponse)) {
			response.then().body(not(containsString("Read the text"))).body(not(containsString("The cat sat")));
		}
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S2] A re-submit with the same file keeps the link, with a new file replaces it and deletes the old file, so a retake does not burn quota")
	void aReSubmitReplacesTheLinkAndDeletesTheOldFile() {
		// given the test limits (student quota 3000), a logged-in student Anna with a voice-recording item of an open lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID item = voiceItem(teacher, open.part(), 1);
		TestClient anna = loggedInAs("anna@example.com");
		// and two answer files F1 and F2 of 1000 bytes of hers, and a third file F3 of 500 bytes uploaded and never submitted
		Row f1 = files().create(open.student(), teacher, RecordingFixtures.webm(1000));
		Row f2 = files().create(open.student(), teacher, RecordingFixtures.webm(1000));
		Row f3 = files().create(open.student(), teacher, RecordingFixtures.webm(500));

		// when Anna submits F1, advances the clock by one minute and submits F1 again, then submits F2
		Response first = submitRaw(anna, open.course(), open.lesson(), item, mediaBody(f1.id()));
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), item, mediaBody(f1.id()));
		List<AnswerFiles.Link> linksAfterSecond = files().links();
		Response third = submitRaw(anna, open.course(), open.lesson(), item, mediaBody(f2.id()));
		Response readOld = anna.get("/api/media/" + f1.id());

		// then the first two responses are 200 unchecked with submittedAt one minute apart and one answer_media row for F1 after the second
		first.then().statusCode(200).body("result", equalTo("unchecked"));
		second.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(Duration.ofMinutes(1), Duration.between(timeOf(first), timeOf(second)));
		assertEquals(List.of(new AnswerFiles.Link(open.student(), item, f1.id())), linksAfterSecond);
		// and the third is 200 unchecked, answers still has exactly one row for Anna and the item with the answer {"mediaId": "<F2>"}
		third.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(1, countAnswers());
		assertEquals(json(mediaBody(f2.id())), answerOf(readAnswer(open.student(), item)));
		// and answer_media has exactly one row, for F2
		assertEquals(List.of(new AnswerFiles.Link(open.student(), item, f2.id())), files().links());
		// and the media_files row of F1 is gone and its bytes are gone, and reading F1 gives 404
		assertFalse(files().rowExists(f1.id()));
		assertFalse(files().bytesExist(f1));
		assertNotFoundResponse(readOld);
		// and Anna's answer files hold 1500 bytes (F2 and F3)
		assertEquals(1500, files().usedBytes(open.student()));
		assertTrue(files().rowExists(f2.id()) && files().rowExists(f3.id()));
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S3] An unknown, foreign, library, linked or malformed file id is one identical 400, and nothing changes")
	void anUnknownForeignLibraryLinkedOrMalformedFileIdIsOneIdentical400() {
		// given teacher A with the students Anna and Борис and teacher B with a student Вера
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		VoiceOpen anna = openVoiceLesson(teacherA, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID borisId = anotherVoiceStudent(anna, "Борис", "boris@example.com");
		VoiceOpen vera = openVoiceLesson(teacherB, "Грамматика", "ru", null, "Вера", "vera@example.com");
		// and a lesson open for Anna and Борис holding the voice-recording items I1 and I2
		UUID i1 = voiceItem(teacherA, anna.part(), 1);
		UUID i2 = voiceItem(teacherA, anna.part(), 2);
		// and Anna's answer files F1 (free), F2 (linked by her answer to I2) and F3 (linked by her answer to I1)
		Row f1 = files().create(anna.student(), teacherA, RecordingFixtures.webm(300));
		Row f2 = files().linkedFile(anna.student(), teacherA, i2, RecordingFixtures.webm(300));
		Row f3 = files().linkedFile(anna.student(), teacherA, i1, RecordingFixtures.webm(300));
		// and Борис's answer file G1, Вера's answer file H1, a library audio file L1 of teacher A
		Row g1 = files().create(borisId, teacherA, RecordingFixtures.webm(300));
		Row h1 = files().create(vera.student(), teacherB, RecordingFixtures.webm(300));
		Row l1 = files().createLibrary(teacherA, RecordingFixtures.mp4("M4A ", 300), Instant.now(clock));
		Row deleted = files().create(anna.student(), teacherA, RecordingFixtures.webm(300));
		jdbc.sql("delete from media_files where id = :id").param("id", deleted.id()).update();
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");
		List<AnswerRow> answersBefore = readAnswers();
		List<AnswerFiles.Link> linksBefore = files().links();

		// when Anna submits to I1 {"mediaId": ...} with a random unknown uuid, the id of a deleted file, G1, H1, L1, F2, the uppercase form of F1, F1 without hyphens, "not-a-uuid" and ""
		List<String> ids = List.of(
				UUID.randomUUID().toString(),
				deleted.id().toString(),
				g1.id().toString(),
				h1.id().toString(),
				l1.id().toString(),
				f2.id().toString(),
				f1.id().toString().toUpperCase(),
				f1.id().toString().replace("-", ""),
				"not-a-uuid",
				"");
		List<Response> responses = new ArrayList<>();
		for (String id : ids) {
			responses.add(submitRaw(annaClient, anna.course(), anna.lesson(), i1, mediaBody(id)));
		}
		// and Борис submits F3 (Anna's file, linked to her answer) to I1
		responses.add(submitRaw(borisClient, anna.course(), anna.lesson(), i1, mediaBody(f3.id())));

		// then every response is 400 VALIDATION_FAILED with errors exactly mediaId INVALID_FORMAT
		assertEquals(11, responses.size());
		for (Response response : responses) {
			assertInvalidFormat(response);
		}
		// and all the bodies are equal apart from instance, none contains a submitted id
		for (Response response : responses) {
			assertEquals(bodyOf(responses.get(0)), bodyOf(response));
			for (String id : ids) {
				if (!id.isEmpty()) {
					assertAbsent(response, id);
				}
			}
		}
		// and Anna's answer to I1 still holds F3 with its link, F1 and G1 are free and unlinked
		assertEquals(json(mediaBody(f3.id())), answerOf(readAnswer(anna.student(), i1)));
		assertEquals(0, files().linkCount(f1.id()));
		assertEquals(0, files().linkCount(g1.id()));
		assertEquals(1, files().linkCount(f3.id()));
		// and answers and answer_media are unchanged
		assertEquals(answersBefore, readAnswers());
		assertEquals(linksBefore, files().links());
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S4] A missing or mistyped body is a validation error, and the lookup comes first")
	void aMissingOrMistypedBodyIsAValidationErrorAndTheLookupComesFirst() {
		// given a logged-in student with a voice-recording item and a theory item in an open lesson, and a free answer file F1 of theirs
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID voice = voiceItem(teacher, open.part(), 1);
		UUID theory = createItem(teacher, open.part(), "theory", allTypePayloads().get("theory"), 2, "Rule");
		Row f1 = files().create(open.student(), teacher, RecordingFixtures.webm(300));
		TestClient student = loggedInAs("anna@example.com");
		String id = f1.id().toString();

		// when the student submits to the voice item {}, {"mediaId": null}, an empty body, the JSON null, {"mediaId": 5}, {"mediaId": ["<F1>"]}, {"mediaId": "<F1>"} xyz and the broken JSON
		List<String> bodies = List.of(
				"{}",
				"{\"mediaId\": null}",
				"",
				"null",
				"{\"mediaId\": 5}",
				"{\"mediaId\": [\"" + id + "\"]}",
				"{\"mediaId\": \"" + id + "\"} xyz",
				"{\"mediaId\": \"" + id + "\"");
		List<Response> responses = new ArrayList<>();
		for (String body : bodies) {
			responses.add(submitRaw(student, open.course(), open.lesson(), voice, body));
		}
		// and submits {"mediaId": "<F1>"} to the theory item and to an unknown item id
		Response theoryResponse = submitRaw(student, open.course(), open.lesson(), theory, mediaBody(id));
		Response unknownResponse = submitRaw(student, open.course(), open.lesson(), UUID.randomUUID(), mediaBody(id));

		// then the responses are 400 VALIDATION_FAILED with errors exactly mediaId REQUIRED for the first four and mediaId INVALID_TYPE for the next two
		for (int i = 0; i < 4; i++) {
			assertErrors(responses.get(i), List.of(error("mediaId", "REQUIRED")));
		}
		for (int i = 4; i < 6; i++) {
			assertErrors(responses.get(i), List.of(error("mediaId", "INVALID_TYPE")), id);
		}
		// and 400 MALFORMED_REQUEST with no errors property for the last two of the bodies
		for (int i = 6; i < 8; i++) {
			responses.get(i).then().statusCode(400)
					.body("code", equalTo("MALFORMED_REQUEST"))
					.body("$", not(hasKey("errors")));
		}
		// and 404 NOT_FOUND for the theory item and the unknown item
		assertNotFoundResponse(theoryResponse);
		assertNotFoundResponse(unknownResponse);
		// and answers and answer_media have no row
		assertEquals(0, countAnswers());
		assertEquals(0, countRows("answer_media"));
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S7] No prompt, text or file content reaches the log")
	void noPromptTextOrFileContentReachesTheLog() {
		// given a logged-in student with a voice-recording item with the prompt "geheimeraufgabe" and the text "secretreadtext"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Speaking", 1);
		UUID part = createPart(teacher, lesson, "Read aloud", 1);
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com");
		createAccess(course, student, lesson);
		TestClient studentClient = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");
		String items = "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
		// and a free answer file whose bytes contain "secretaudiobytes"
		byte[] recording = RecordingFixtures.webm(300);
		byte[] secret = "secretaudiobytes".getBytes(java.nio.charset.StandardCharsets.UTF_8);
		System.arraycopy(secret, 0, recording, 100, secret.length);
		Row file = files().create(student, teacher, recording);

		// and the log output being captured
		try (LogCapture log = new LogCapture()) {
			// when the teacher adds and edits the item
			Response added = teacherClient.post(items, Map.of("type", "voice-recording", "payload", Map.of(
					"prompt", "geheimeraufgabe", "text", "secretreadtext", "timeLimitSeconds", 60)));
			String itemId = added.path("id");
			Response edited = teacherClient.patch(items + "/" + itemId, "{\"version\":1,\"payload\":"
					+ "{\"prompt\":\"geheimeraufgabe\",\"text\":\"secretreadtext\",\"timeLimitSeconds\":90}}");
			// and the student uploads the file, submits it, submits an unknown id and reads the file
			Response uploaded = AnswerFiles.upload(studentClient, recording);
			Response submitted = submitRaw(studentClient, course, lesson, UUID.fromString(itemId),
					mediaBody(file.id()));
			Response unknown = submitRaw(studentClient, course, lesson, UUID.fromString(itemId),
					mediaBody(UUID.randomUUID()));
			Response read = studentClient.get("/api/media/" + file.id());

			// then the requests were answered as expected: 201, 200, 201, 200, 400 and 200
			added.then().statusCode(201);
			edited.then().statusCode(200);
			uploaded.then().statusCode(201);
			submitted.then().statusCode(200);
			unknown.then().statusCode(400);
			read.then().statusCode(200);
			// and the captured log output contains none of "geheimeraufgabe", "secretreadtext" and "secretaudiobytes"
			String text = log.text();
			for (String value : List.of("geheimeraufgabe", "secretreadtext", "secretaudiobytes")) {
				assertFalse(text.contains(value), "the log contains " + value);
			}
		}
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S8] An extra key in the answer body is ignored")
	void anExtraKeyInTheAnswerBodyIsIgnored() {
		// given a logged-in student Anna with a voice-recording item of an open lesson and a free answer file F1 of hers
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID item = voiceItem(teacher, open.part(), 1);
		Row f1 = files().create(open.student(), teacher, RecordingFixtures.webm(300));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"mediaId": "<F1>", "x": "Привет", "result": "correct", "nested": {"a": 1}}
		Response response = submitRaw(anna, open.course(), open.lesson(), item,
				"{\"mediaId\": \"" + f1.id()
						+ "\", \"x\": \"Привет\", \"result\": \"correct\", \"nested\": {\"a\": 1}}");

		// then the response is 200 with the result unchecked and none of the extra keys is echoed
		response.then().statusCode(200).body("result", equalTo("unchecked")).body(not(containsString("Привет")));
		// and the stored answer is exactly {"mediaId": "<F1>"}
		AnswerRow row = readAnswer(open.student(), item);
		assertNotNull(row);
		assertEquals(json(mediaBody(f1.id())), answerOf(row));
		// and answer_media has the one row for F1
		assertEquals(List.of(new AnswerFiles.Link(open.student(), item, f1.id())), files().links());
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S12] A file of a previous teacher cannot be submitted after the student changes teachers")
	void aFileOfAPreviousTeacherCannotBeSubmittedAfterTheStudentChangesTeachers() {
		// given a student Anna with an answer file F (a WebM, teacher_id of teacher A, not linked), teacher B with a voice-recording item of a lesson open to Anna, and a clock that has not passed the cleanup grace
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID anna = teacherStudent(teacherA, "Anna", "anna@example.com");
		Row f = files().create(anna, teacherA, RecordingFixtures.webm(300));
		UUID course = createCourse(teacherB, "English B1", "en", "en");
		UUID lesson = createLesson(teacherB, course, "Speaking", 1);
		UUID part = createPart(teacherB, lesson, "Read aloud", 1);
		UUID item = voiceItem(teacherB, part, 1);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient teacherAClient = loggedInAs("a@example.com");

		// when teacher A removes Anna, teacher B adds Anna, and Anna submits {"mediaId": "<F>"} to the item of teacher B
		teacherAClient.delete("/api/teacher/students/" + anna).then().statusCode(204);
		assignStudent(teacherB, anna);
		assignCourse(course, anna);
		createAccess(course, anna, lesson);
		Response response = submitRaw(annaClient, course, lesson, item, mediaBody(f.id()));
		Response unknown = submitRaw(annaClient, course, lesson, item, mediaBody(UUID.randomUUID()));

		// then the response is 400 VALIDATION_FAILED with errors exactly mediaId INVALID_FORMAT
		assertInvalidFormat(response);
		// and a body equal apart from instance to the 400 of an unknown id
		assertEquals(bodyOf(unknown), bodyOf(response));
		// and no answers row and no answer_media row exist, and F is unlinked
		assertEquals(0, countAnswers());
		assertEquals(0, files().linkCount(f.id()));
		assertEquals(List.of(), files().links());
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S13] An image answer file is refused by a voice-recording item, an audio file is still accepted")
	void anImageAnswerFileIsRefusedByAVoiceRecordingItem() {
		// given a logged-in student Anna with a voice-recording item I1 of an open lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID i1 = voiceItem(teacher, open.part(), 1);
		// and a free image answer file P1 (a JPEG) and a free audio answer file F1 (a WebM)
		Row p1 = files().createImage(open.student(), teacher, PhotoFixtures.jpeg(300), "image/jpeg");
		Row f1 = files().create(open.student(), teacher, RecordingFixtures.webm(300));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"mediaId": "<P1>"} to I1
		Response image = submitRaw(anna, open.course(), open.lesson(), i1, mediaBody(p1.id()));
		Response unknown = submitRaw(anna, open.course(), open.lesson(), i1, mediaBody(UUID.randomUUID()));
		long answersAfterImage = countAnswers();
		List<AnswerFiles.Link> linksAfterImage = files().links();
		long p1LinksAfterImage = files().linkCount(p1.id());
		// and then {"mediaId": "<F1>"}
		Response audio = submitRaw(anna, open.course(), open.lesson(), i1, mediaBody(f1.id()));

		// then the first response is 400 VALIDATION_FAILED with errors exactly mediaId INVALID_FORMAT
		assertInvalidFormat(image);
		// and a body equal to the 400 of an unknown file apart from instance, with no rejectedValue and no file id
		assertEquals(bodyOf(unknown), bodyOf(image));
		image.then().body(not(containsString(p1.id().toString())));
		// and answers and answer_media have no row for Anna and P1 is still free
		assertEquals(0, answersAfterImage);
		assertEquals(List.of(), linksAfterImage);
		assertEquals(0, p1LinksAfterImage);
		// and the second is 200 unchecked with the one link for F1
		audio.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(List.of(new AnswerFiles.Link(open.student(), i1, f1.id())), files().links());
	}
}
