package com.teachdash.answers.api;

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

import com.teachdash.answers.support.PhotoAnswersApiTest;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.AnswerFiles.Link;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** item-photo-answer R2: answering with photos (R2-S1 to R2-S5, R2-S7, R2-S10, R2-S11, R2-S14). */
class PhotoAnswerTest extends PhotoAnswersApiTest {

	private static JsonNode withoutInstanceAndErrors(JsonNode body) {
		ObjectNode copy = (ObjectNode) body.deepCopy();
		copy.remove("instance");
		copy.remove("errors");
		return copy;
	}

	private void assertInvalidFormatAt(Response response, String field) {
		assertErrors(response, List.of(error(field, "INVALID_FORMAT")));
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S1] A first submit stores the answer unchecked and links the photos in the sent order, in English and Russian")
	void aFirstSubmitStoresTheAnswerUncheckedAndLinksThePhotosInTheSentOrder() {
		// given the logged-in students "Anna Smith" (course "English B1", instruction "en", target "en") and "Борис Петров" (course "Литература 9 класс", instruction "ru"), each of teacher A
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen anna = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		VoiceOpen boris = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Борис Петров",
				"boris@example.com");
		// and each with a lesson open for them holding a photo-answer item (maxPhotos 3 for Anna, 1 for Борис)
		UUID annaItem = photoItem(teacher, anna.part(), 1, 3);
		UUID borisItem = photoItem(teacher, boris.part(), 1, 1);
		// and with image answer files (JPEG F1, PNG F2 and WebP F3 for Anna, JPEG G1 for Борис)
		Row f1 = files().createImage(anna.student(), teacher, PhotoFixtures.jpegWithExif(900), "image/jpeg");
		Row f2 = files().createImage(anna.student(), teacher, PhotoFixtures.png(700), "image/png");
		Row f3 = files().createImage(anna.student(), teacher, PhotoFixtures.webp(600), "image/webp");
		Row g1 = files().createImage(boris.student(), teacher, PhotoFixtures.jpeg(500), "image/jpeg");
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when Anna submits {"mediaIds": ["<F3>", "<F1>", "<F2>"]} to her item and Борис submits {"mediaIds": ["<G1>"]} to his
		Response annaResponse = submitRaw(annaClient, anna.course(), anna.lesson(), annaItem,
				idsBody(f3.id(), f1.id(), f2.id()));
		Response borisResponse = submitRaw(borisClient, boris.course(), boris.lesson(), borisItem, idsBody(g1.id()));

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
		// and answers has one row for each, with the item type, the result unchecked, the answer in the sent order, the item version and a snapshot with the prompt and maxPhotos
		assertEquals(2, countAnswers());
		for (Object[] expected : List.of(
				new Object[] { anna.student(), annaItem, idsBody(f3.id(), f1.id(), f2.id()), 3 },
				new Object[] { boris.student(), borisItem, idsBody(g1.id()), 1 })) {
			AnswerRow row = readAnswer((UUID) expected[0], (UUID) expected[1]);
			assertNotNull(row);
			assertEquals("photo-answer", row.itemType());
			assertEquals("unchecked", row.result());
			assertEquals(json((String) expected[2]), answerOf(row));
			assertEquals(1, row.itemVersion());
			JsonNode payload = json(row.snapshot()).get("payload");
			assertEquals("Photograph your answer.", payload.get("prompt").asString());
			assertEquals(expected[3], payload.get("maxPhotos").asInt());
		}
		// and answer_media has exactly four rows
		assertEquals(Set.of(
				new Link(anna.student(), annaItem, f1.id()),
				new Link(anna.student(), annaItem, f2.id()),
				new Link(anna.student(), annaItem, f3.id()),
				new Link(boris.student(), borisItem, g1.id())),
				Set.copyOf(files().links()));
		assertEquals(4, files().links().size());
		// and the files keep their rows and bytes
		for (Row file : List.of(f1, f2, f3, g1)) {
			assertTrue(files().rowExists(file.id()));
			assertTrue(files().bytesExist(file));
		}
		// and the bodies contain no prompt
		for (Response response : List.of(annaResponse, borisResponse)) {
			response.then().body(not(containsString("Photograph your answer")));
		}
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S2] The count is checked against the current limit of the item, and the boundaries are accepted")
	void theCountIsCheckedAgainstTheCurrentLimitOfTheItem() {
		// given a logged-in student Anna with photo-answer items I1 (maxPhotos 1), I5 (maxPhotos 5) and I3 (maxPhotos 3) of an open lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID i1 = photoItem(teacher, open.part(), 1, 1);
		UUID i5 = photoItem(teacher, open.part(), 2, 5);
		UUID i3 = photoItem(teacher, open.part(), 3, 3);
		// and free image answer files E1 of hers for I1 and K1 to K5 for I5
		Row e1 = freePhoto(open.student(), teacher);
		List<Row> k = List.of(freePhoto(open.student(), teacher), freePhoto(open.student(), teacher),
				freePhoto(open.student(), teacher), freePhoto(open.student(), teacher),
				freePhoto(open.student(), teacher));
		// and files F1 to F4 for I3, with an answer to I3 that links F1, F2 and F3
		List<Row> linked = files().linkedImages(open.student(), teacher, i3,
				PhotoFixtures.png(300), PhotoFixtures.png(301), PhotoFixtures.png(302));
		Row f1 = linked.get(0);
		Row f2 = linked.get(1);
		Row f3 = linked.get(2);
		Row f4 = freePhoto(open.student(), teacher);
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");
		String i3Url = itemUrl(open.course(), open.lesson(), open.part(), i3);
		// and the teacher then edits I3 to maxPhotos 2
		teacherClient
				.patch(i3Url,
						Map.of("version", 1, "payload", Map.of("prompt", "Photograph your answer.", "maxPhotos", 2)))
				.then().statusCode(200);

		// when Anna submits [E1] to I1, [K1, K2, K3, K4, K5] to I5, [F1, F2, F3] to I3, [F1, F2] to I3
		Response atOne = submitRaw(anna, open.course(), open.lesson(), i1, idsBody(e1.id()));
		Response atFive = submitRaw(anna, open.course(), open.lesson(), i5,
				idsBody(k.stream().map(Row::id).toList()));
		Response overLimit = submitRaw(anna, open.course(), open.lesson(), i3, idsBody(f1.id(), f2.id(), f3.id()));
		JsonNode answerAfterOver = answerOf(readAnswer(open.student(), i3));
		long linksAfterOver = files().links().stream().filter(link -> link.itemId().equals(i3)).count();
		Response atLimit = submitRaw(anna, open.course(), open.lesson(), i3, idsBody(f1.id(), f2.id()));
		atLimit.then().statusCode(200);
		JsonNode answerAfterLimit = answerOf(readAnswer(open.student(), i3));
		// and the teacher then edits I3 to maxPhotos 5 and Anna submits [F1, F4] to I3
		teacherClient
				.patch(i3Url,
						Map.of("version", 2, "payload", Map.of("prompt", "Photograph your answer.", "maxPhotos", 5)))
				.then().statusCode(200);
		Response afterRaise = submitRaw(anna, open.course(), open.lesson(), i3, idsBody(f1.id(), f4.id()));

		// then the first two are 200 unchecked
		atOne.then().statusCode(200).body("result", equalTo("unchecked"));
		atFive.then().statusCode(200).body("result", equalTo("unchecked"));
		// and the third is 400 VALIDATION_FAILED with errors exactly mediaIds TOO_LONG and I3's stored answer still holds [F1, F2, F3] with its three links
		assertErrors(overLimit, List.of(error("mediaIds", "TOO_LONG")));
		assertEquals(json(idsBody(f1.id(), f2.id(), f3.id())), answerAfterOver);
		assertEquals(3, linksAfterOver);
		// and the fourth is 200 with the answer [F1, F2] and F3 deleted
		atLimit.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(json(idsBody(f1.id(), f2.id())), answerAfterLimit);
		assertFalse(files().rowExists(f3.id()));
		assertFalse(files().bytesExist(f3));
		// and the last is 200 with the answer [F1, F4] and F2 deleted, so the limit is the item's current maxPhotos and not a stored one
		afterRaise.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(json(idsBody(f1.id(), f4.id())), answerOf(readAnswer(open.student(), i3)));
		assertFalse(files().rowExists(f2.id()));
		assertFalse(files().bytesExist(f2));
		assertTrue(files().rowExists(f1.id()) && files().rowExists(f4.id()));
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S3] A re-submit replaces all links, keeps the files that stay, deletes the others and frees their quota")
	void aReSubmitReplacesAllLinksKeepsTheFilesThatStayAndDeletesTheOthers() {
		// given the test limits (student quota 3000), a logged-in student Anna with a photo-answer item (maxPhotos 3) of an open lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID item = photoItem(teacher, open.part(), 1, 3);
		TestClient anna = loggedInAs("anna@example.com");
		// and answer files F1, F2, F3 and F4 of 600 bytes each, and F5 of 400 bytes uploaded and never submitted
		Row f1 = files().createImage(open.student(), teacher, PhotoFixtures.png(600), "image/png");
		Row f2 = files().createImage(open.student(), teacher, PhotoFixtures.jpeg(600), "image/jpeg");
		Row f3 = files().createImage(open.student(), teacher, PhotoFixtures.webp(600), "image/webp");
		Row f4 = files().createImage(open.student(), teacher, PhotoFixtures.png(600), "image/png");
		Row f5 = files().createImage(open.student(), teacher, PhotoFixtures.png(400), "image/png");

		// when Anna submits [F1, F2, F3], advances the clock by one minute and submits [F1, F2, F3] again
		Response first = submitRaw(anna, open.course(), open.lesson(), item, idsBody(f1.id(), f2.id(), f3.id()));
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), item, idsBody(f1.id(), f2.id(), f3.id()));
		first.then().statusCode(200);
		second.then().statusCode(200);
		int linksAfterSecond = files().links().size();
		// and then submits [F3, F4]
		Response third = submitRaw(anna, open.course(), open.lesson(), item, idsBody(f3.id(), f4.id()));
		third.then().statusCode(200);
		JsonNode answerAfterThird = answerOf(readAnswer(open.student(), item));
		long answersAfterThird = countAnswers();
		List<Link> linksAfterThird = files().links();
		boolean f1Gone = !files().rowExists(f1.id()) && !files().bytesExist(f1);
		boolean f2Gone = !files().rowExists(f2.id()) && !files().bytesExist(f2);
		Response readOld = anna.get("/api/media/" + f1.id());
		boolean f3Kept = files().rowExists(f3.id()) && files().bytesExist(f3);
		// and then submits [F4]
		Response fourth = submitRaw(anna, open.course(), open.lesson(), item, idsBody(f4.id()));

		// then the first two responses are 200 unchecked with submittedAt one minute apart and three answer_media rows after the second
		first.then().statusCode(200).body("result", equalTo("unchecked"));
		second.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(Duration.ofMinutes(1), Duration.between(timeOf(first), timeOf(second)));
		assertEquals(3, linksAfterSecond);
		// and after the third answers still has exactly one row for Anna and the item with the answer [F3, F4]
		third.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(1, answersAfterThird);
		assertEquals(json(idsBody(f3.id(), f4.id())), answerAfterThird);
		// and answer_media has exactly two rows (F3 and F4)
		assertEquals(Set.of(new Link(open.student(), item, f3.id()), new Link(open.student(), item, f4.id())),
				Set.copyOf(linksAfterThird));
		assertEquals(2, linksAfterThird.size());
		// and the media_files rows of F1 and F2 are gone and their bytes, reading F1 gives 404, and F3 keeps its row and bytes
		assertTrue(f1Gone);
		assertTrue(f2Gone);
		assertNotFoundResponse(readOld);
		assertTrue(f3Kept);
		// and after the fourth the answer is [F4], F3 is gone too, and Anna's answer files hold 1000 bytes (F4 and F5)
		fourth.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(json(idsBody(f4.id())), answerOf(readAnswer(open.student(), item)));
		assertFalse(files().rowExists(f3.id()));
		assertFalse(files().bytesExist(f3));
		assertEquals(1000, files().usedBytes(open.student()));
		assertTrue(files().rowExists(f4.id()) && files().rowExists(f5.id()));
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S4] An unknown, foreign, library, audio, linked or malformed entry is one identical INVALID_FORMAT at its index, and nothing changes")
	void anUnknownForeignLibraryAudioLinkedOrMalformedEntryIsOneIdenticalInvalidFormat() {
		// given teacher A with the students Anna and Борис and teacher B with a student Вера
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		VoiceOpen anna = openVoiceLesson(teacherA, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID borisId = anotherVoiceStudent(anna, "Борис", "boris@example.com");
		VoiceOpen vera = openVoiceLesson(teacherB, "Грамматика", "ru", null, "Вера", "vera@example.com");
		// and a lesson open for Anna and Борис holding the photo-answer items I1 and I2 (maxPhotos 5)
		UUID i1 = photoItem(teacherA, anna.part(), 1, 5);
		UUID i2 = photoItem(teacherA, anna.part(), 2, 5);
		// and Anna's image answer files F1 (free), F2 (linked by her answer to I2) and F3 (linked by her answer to I1)
		Row f1 = freePhoto(anna.student(), teacherA);
		Row f2 = files().linkedImages(anna.student(), teacherA, i2, PhotoFixtures.png(300)).get(0);
		Row f3 = files().linkedImages(anna.student(), teacherA, i1, PhotoFixtures.png(300)).get(0);
		// and Anna's audio answer file A1 (WebM), Борис's image answer file G1, Вера's image answer file H1, a library image L1 of teacher A
		Row a1 = files().create(anna.student(), teacherA, RecordingFixtures.webm(300));
		Row g1 = freePhoto(borisId, teacherA);
		Row h1 = freePhoto(vera.student(), teacherB);
		Row l1 = files().createLibraryImage(teacherA, PhotoFixtures.png(300), "image/png", Instant.now(clock));
		// and an image answer file P1 of Anna with teacher_id of teacher B (a previous teacher, written directly to the database)
		Row p1 = files().createImage(anna.student(), teacherB, PhotoFixtures.png(300), "image/png");
		Row deleted = freePhoto(anna.student(), teacherA);
		jdbc.sql("delete from media_files where id = :id").param("id", deleted.id()).update();
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");
		List<AnswerRow> answersBefore = readAnswers();
		List<Link> linksBefore = files().links();
		String unknown = UUID.randomUUID().toString();

		// when Anna submits to I1 {"mediaIds": ["<F1>", X]} with X in turn the fifteen values of the scenario
		List<String> raw = List.of(
				quoted(unknown),
				quoted(deleted.id()),
				quoted(g1.id()),
				quoted(h1.id()),
				quoted(l1.id()),
				quoted(a1.id()),
				quoted(p1.id()),
				quoted(f2.id()),
				quoted(f1.id().toString().toUpperCase()),
				quoted(f1.id().toString().replace("-", "")),
				quoted("abc"),
				quoted(""),
				"null",
				"5",
				"{}");
		List<Response> single = new ArrayList<>();
		for (String x : raw) {
			single.add(submitRaw(annaClient, anna.course(), anna.lesson(), i1,
					"{\"mediaIds\": [" + quoted(f1.id()) + ", " + x + "]}"));
		}
		// and submits [X1, F1, X2] with two bad entries and [F3, F2]
		Response twoBad = submitRaw(annaClient, anna.course(), anna.lesson(), i1,
				"{\"mediaIds\": [" + quoted(unknown) + ", " + quoted(f1.id()) + ", " + quoted(h1.id()) + "]}");
		Response linkedElsewhere = submitRaw(annaClient, anna.course(), anna.lesson(), i1, idsBody(f3.id(), f2.id()));
		// and Борис submits [G1, F3] to I1
		Response boris = submitRaw(borisClient, anna.course(), anna.lesson(), i1, idsBody(g1.id(), f3.id()));
		List<AnswerRow> answersAfter = readAnswers();
		List<Link> linksAfter = files().links();
		// and last Anna submits [F3] to I1
		Response last = submitRaw(annaClient, anna.course(), anna.lesson(), i1, idsBody(f3.id()));

		// then every response but the last is 400 VALIDATION_FAILED with errors exactly mediaIds[1] INVALID_FORMAT for the first group
		assertEquals(15, single.size());
		for (Response response : single) {
			assertInvalidFormatAt(response, "mediaIds[1]");
		}
		// and mediaIds[0] and mediaIds[2] in that order for the two bad entries
		assertErrors(twoBad, List.of(error("mediaIds[0]", "INVALID_FORMAT"), error("mediaIds[2]", "INVALID_FORMAT")));
		// and mediaIds[1] for [F3, F2] and for Борис
		assertInvalidFormatAt(linkedElsewhere, "mediaIds[1]");
		assertInvalidFormatAt(boris, "mediaIds[1]");
		// and the bodies are equal per error, none contains a submitted id
		List<Response> oneError = new ArrayList<>(single);
		oneError.add(linkedElsewhere);
		oneError.add(boris);
		List<String> ids = new ArrayList<>(List.of(unknown, deleted.id().toString(), g1.id().toString(),
				h1.id().toString(),
				l1.id().toString(), a1.id().toString(), p1.id().toString(), f1.id().toString().toUpperCase(),
				f1.id().toString().replace("-", ""), f1.id().toString(), f2.id().toString(), f3.id().toString()));
		for (Response response : oneError) {
			assertEquals(bodyOf(oneError.get(0)), bodyOf(response));
		}
		for (Response response : List.of(twoBad, linkedElsewhere, boris, single.get(0), single.get(8), single.get(9))) {
			for (String id : ids) {
				response.then().body(not(containsString(id)));
			}
		}
		// and after the 400s answers and answer_media were unchanged
		assertEquals(answersBefore, answersAfter);
		assertEquals(linksBefore, linksAfter);
		// and F1, G1 and P1 are free and unlinked
		assertEquals(0, files().linkCount(f1.id()));
		assertEquals(0, files().linkCount(g1.id()));
		assertEquals(0, files().linkCount(p1.id()));
		// and the last response is 200 unchecked (F3 is linked to this same answer, so it is allowed) with the answer [F3] and F3 still linked
		last.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(json(idsBody(f3.id())), answerOf(readAnswer(anna.student(), i1)));
		assertEquals(1, files().linkCount(f3.id()));
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S5] A missing, mistyped, empty, too long or duplicate list is a validation error, and the lookup comes first")
	void aMissingMistypedEmptyTooLongOrDuplicateListIsAValidationError() {
		// given a logged-in student with a photo-answer item (maxPhotos 2) and a theory item in an open lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID photo = photoItem(teacher, open.part(), 1, 2);
		UUID theory = createItem(teacher, open.part(), "theory", allTypePayloads().get("theory"), 2, "Rule");
		// and free image answer files F1, F2 and F3 of theirs
		Row f1 = freePhoto(open.student(), teacher);
		Row f2 = freePhoto(open.student(), teacher);
		Row f3 = freePhoto(open.student(), teacher);
		TestClient student = loggedInAs("anna@example.com");
		String id = f1.id().toString();

		// when the student submits to the photo item the twelve bodies of the scenario
		List<String> bodies = List.of(
				"{}",
				"{\"mediaIds\": null}",
				"",
				"null",
				"{\"mediaIds\": \"" + id + "\"}",
				"{\"mediaIds\": {\"a\": \"" + id + "\"}}",
				"{\"mediaIds\": 5}",
				"{\"mediaIds\": []}",
				idsBody(f1.id(), f2.id(), f3.id()),
				idsBody(f1.id(), f1.id()),
				"{\"mediaIds\": [\"" + id + "\"]} xyz",
				"{\"mediaIds\": [\"" + id + "\"");
		List<Response> responses = new ArrayList<>();
		for (String body : bodies) {
			responses.add(submitRaw(student, open.course(), open.lesson(), photo, body));
		}
		// and submits {"mediaIds": ["<F1>"]} to the theory item and to an unknown item id
		Response theoryResponse = submitRaw(student, open.course(), open.lesson(), theory, idsBody(f1.id()));
		Response unknownResponse = submitRaw(student, open.course(), open.lesson(), UUID.randomUUID(),
				idsBody(f1.id()));

		// then the responses are 400 VALIDATION_FAILED with errors exactly mediaIds REQUIRED for the first four
		for (int i = 0; i < 4; i++) {
			assertErrors(responses.get(i), List.of(error("mediaIds", "REQUIRED")));
		}
		// and mediaIds INVALID_TYPE for the next three
		for (int i = 4; i < 7; i++) {
			assertErrors(responses.get(i), List.of(error("mediaIds", "INVALID_TYPE")), id);
		}
		// and mediaIds TOO_SHORT for the empty list, mediaIds TOO_LONG for the list over the limit, and mediaIds[1] INVALID_FORMAT for the duplicate
		assertErrors(responses.get(7), List.of(error("mediaIds", "TOO_SHORT")));
		assertErrors(responses.get(8), List.of(error("mediaIds", "TOO_LONG")));
		assertErrors(responses.get(9), List.of(error("mediaIds[1]", "INVALID_FORMAT")));
		// and 400 MALFORMED_REQUEST with no errors property for the last two of the bodies
		for (int i = 10; i < 12; i++) {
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
	@DisplayName("[item-photo-answer/R2-S7] Another teacher's student cannot answer the item, and a student's photos stay in the student's teacher's scope")
	void anotherTeachersStudentCannotAnswerTheItem() {
		// given teacher A with a student Anna and a course, a lesson open for her and a photo-answer item
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen anna = openVoiceLesson(teacherA, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID itemA = photoItem(teacherA, anna.part(), 1, 3);
		// and teacher B with a student Вера with her own course, a lesson open for her and a photo-answer item
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		VoiceOpen vera = openVoiceLesson(teacherB, "Грамматика", "ru", null, "Вера", "vera@example.com");
		UUID itemB = photoItem(teacherB, vera.part(), 1, 3);
		// and Вера's image answer file H1 and Anna's image answer file F1
		Row h1 = freePhoto(vera.student(), teacherB);
		Row f1 = freePhoto(anna.student(), teacherA);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient veraClient = loggedInAs("vera@example.com");

		// when Вера submits {"mediaIds": ["<H1>"]} to teacher A's item, Anna submits {"mediaIds": ["<F1>"]} to teacher B's item, and Вера submits {"mediaIds": ["<F1>"]} to her own item
		Response veraToA = submitRaw(veraClient, anna.course(), anna.lesson(), itemA, idsBody(h1.id()));
		Response annaToB = submitRaw(annaClient, vera.course(), vera.lesson(), itemB, idsBody(f1.id()));
		Response veraOwn = submitRaw(veraClient, vera.course(), vera.lesson(), itemB, idsBody(f1.id()));

		// then the first two responses are 404 NOT_FOUND, the third is 400 VALIDATION_FAILED mediaIds[0] INVALID_FORMAT
		assertNotFoundResponse(veraToA);
		assertNotFoundResponse(annaToB);
		assertErrors(veraOwn, List.of(error("mediaIds[0]", "INVALID_FORMAT")), f1.id().toString());
		// and answers and answer_media have no row, and F1 and H1 are free
		assertEquals(0, countAnswers());
		assertEquals(0, countRows("answer_media"));
		assertEquals(0, files().linkCount(f1.id()));
		assertEquals(0, files().linkCount(h1.id()));
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S14] A free photo uploaded under a previous teacher is refused after the student moves to another teacher")
	void aFreePhotoUploadedUnderAPreviousTeacherIsRefusedAfterTheStudentMoves() {
		// given a student Anna of teacher A with a free image answer file F1 (uploaded under teacher A, linked to no answer)
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen anna = openVoiceLesson(teacherA, "English B1", "en", "en", "Anna", "anna@example.com");
		Row f1 = freePhoto(anna.student(), teacherA);
		// and Anna then removed by teacher A and added by teacher B, a lesson of teacher B open to Anna holding the photo-answer item I1' (maxPhotos 5)
		jdbc.sql("delete from course_assignments where student_id = :student").param("student", anna.student())
				.update();
		jdbc.sql("delete from teacher_students where student_id = :student").param("student", anna.student()).update();
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		assignStudent(teacherB, anna.student());
		UUID courseB = createCourse(teacherB, "Грамматика", "ru", null);
		assignCourse(courseB, anna.student());
		UUID lessonB = createLesson(teacherB, courseB, "Speaking", 1);
		UUID partB = createPart(teacherB, lessonB, "Read aloud", 1);
		createAccess(courseB, anna.student(), lessonB);
		UUID i1 = photoItem(teacherB, partB, 1, 5);
		// and a new image answer file F2 of Anna uploaded under teacher B
		Row f2 = freePhoto(anna.student(), teacherB);
		TestClient annaClient = loggedInAs("anna@example.com");

		// when Anna submits [F1] to I1', then [F2, F1] to I1', then [F2] to I1'
		Response onlyOld = submitRaw(annaClient, courseB, lessonB, i1, idsBody(f1.id()));
		Response newAndOld = submitRaw(annaClient, courseB, lessonB, i1, idsBody(f2.id(), f1.id()));
		List<AnswerRow> answersBefore = readAnswers();
		List<Link> linksBefore = files().links();
		Response onlyNew = submitRaw(annaClient, courseB, lessonB, i1, idsBody(f2.id()));

		// then the first two responses are 400 VALIDATION_FAILED with errors exactly mediaIds[0] and mediaIds[1] INVALID_FORMAT, with no submitted id
		assertErrors(onlyOld, List.of(error("mediaIds[0]", "INVALID_FORMAT")), f1.id().toString(), f2.id().toString());
		assertErrors(newAndOld, List.of(error("mediaIds[1]", "INVALID_FORMAT")), f1.id().toString(),
				f2.id().toString());
		// and the bodies are equal per error, and answers and answer_media are unchanged
		assertEquals(withoutInstanceAndErrors(bodyOf(onlyOld)), withoutInstanceAndErrors(bodyOf(newAndOld)));
		assertEquals(bodyOf(onlyOld).get("errors").get(0).get("code"),
				bodyOf(newAndOld).get("errors").get(0).get("code"));
		assertEquals(bodyOf(onlyOld).get("errors").get(0).get("message"),
				bodyOf(newAndOld).get("errors").get(0).get("message"));
		assertEquals(List.of(), answersBefore);
		assertEquals(List.of(), linksBefore);
		// and the third is 200 unchecked with the answer [F2] and one answer_media row
		onlyNew.then().statusCode(200).body("result", equalTo("unchecked"));
		assertEquals(json(idsBody(f2.id())), answerOf(readAnswer(anna.student(), i1)));
		assertEquals(1, files().links().size());
		assertEquals(0, files().linkCount(f1.id()));
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S10] No prompt or file content reaches the log")
	void noPromptOrFileContentReachesTheLog() {
		// given a logged-in student with a photo-answer item with the prompt "geheimeraufgabe"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Homework", 1);
		UUID part = createPart(teacher, lesson, "Writing", 1);
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com");
		createAccess(course, student, lesson);
		TestClient studentClient = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");
		String items = "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
		// and an image answer file whose bytes contain "secretphotobytes"
		byte[] photo = PhotoFixtures.png(300);
		byte[] secret = "secretphotobytes".getBytes(java.nio.charset.StandardCharsets.UTF_8);
		System.arraycopy(secret, 0, photo, 100, secret.length);
		Row file = files().createImage(student, teacher, photo, "image/png");

		// and the log output being captured
		try (LogCapture log = new LogCapture()) {
			// when the teacher adds and edits the item
			Response added = teacherClient.post(items, Map.of("type", "photo-answer", "payload", Map.of(
					"prompt", "geheimeraufgabe", "maxPhotos", 3)));
			String itemId = added.path("id");
			Response edited = teacherClient.patch(items + "/" + itemId,
					"{\"version\":1,\"payload\":{\"prompt\":\"geheimeraufgabe\",\"maxPhotos\":4}}");
			// and the student uploads the file, submits it, submits an unknown id and reads the file
			Response uploaded = AnswerFiles.uploadImage(studentClient, photo, "photo.png", "image/png");
			Response submitted = submitRaw(studentClient, course, lesson, UUID.fromString(itemId), idsBody(file.id()));
			Response unknown = submitRaw(studentClient, course, lesson, UUID.fromString(itemId),
					idsBody(UUID.randomUUID()));
			Response read = studentClient.get("/api/media/" + file.id());

			// then the requests were answered as expected: 201, 200, 201, 200, 400 and 200
			added.then().statusCode(201);
			edited.then().statusCode(200);
			uploaded.then().statusCode(201);
			submitted.then().statusCode(200);
			unknown.then().statusCode(400);
			read.then().statusCode(200);
			// and the captured log output contains neither "geheimeraufgabe" nor "secretphotobytes"
			String text = log.text();
			for (String value : List.of("geheimeraufgabe", "secretphotobytes")) {
				assertFalse(text.contains(value), "the log contains " + value);
			}
		}
	}

	@Test
	@DisplayName("[item-photo-answer/R2-S11] An extra key in the answer body is ignored")
	void anExtraKeyInTheAnswerBodyIsIgnored() {
		// given a logged-in student Anna with a photo-answer item of an open lesson and a free image answer file F1 of hers
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID item = photoItem(teacher, open.part(), 1, 3);
		Row f1 = freePhoto(open.student(), teacher);
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"mediaIds": ["<F1>"], "x": "Привет", "result": "correct", "nested": {"a": 1}}
		Response response = submitRaw(anna, open.course(), open.lesson(), item,
				"{\"mediaIds\": [\"" + f1.id()
						+ "\"], \"x\": \"Привет\", \"result\": \"correct\", \"nested\": {\"a\": 1}}");

		// then the response is 200 with the result unchecked and none of the extra keys is echoed
		response.then().statusCode(200).body("result", equalTo("unchecked")).body(not(containsString("Привет")));
		// and the stored answer is exactly {"mediaIds": ["<F1>"]}
		AnswerRow row = readAnswer(open.student(), item);
		assertNotNull(row);
		assertEquals(json(idsBody(f1.id())), answerOf(row));
		// and answer_media has the one row for F1
		assertEquals(List.of(new Link(open.student(), item, f1.id())), files().links());
	}

	private static String quoted(Object value) {
		return "\"" + value + "\"";
	}
}
