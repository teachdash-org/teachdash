package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportCropApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.support.TestClient;
import com.teachdash.support.TestPlans;

import io.restassured.response.Response;

/** content-import R17-S5, S6 and S9: bad bodies, who may crop, and the media limits. */
class ImportCropRefusalTest extends ImportCropApiTest {

	private static final String VALID = rect("0", "0", "0.5", "0.5");

	@Override
	protected String newTeacherTier() {
		return TestPlans.QUOTA_5000;
	}

	@Test
	@DisplayName("[content-import/R17-S5] A body that is missing, mistyped or out of range is refused and names the field")
	void badBodyIsRefusedAndNamesTheField() {
		// given a logged-in teacher A with an import of one page
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		UUID id = createImport(teacherA, ImportFixtures.png(200, 200), "image/png", 200, 200).id();
		UUID unknown = UUID.randomUUID();
		String negativeX = rect("-0.1", "0", "0.5", "0.5");
		String sumOver = rect("0.5", "0", "0.6", "0.5");

		// when teacher A sends each body
		Response empty = crop(teacher, id, "{}");
		Response onlyYAndWidth = crop(teacher, id, "{\"rect\":{\"y\":0,\"width\":1}}");
		Response textX = crop(teacher, id, rect("\"0.1\"", "0", "0.5", "0.5"));
		Response booleanWidth = crop(teacher, id, rect("0", "0", "true", "0.5"));
		Response textRect = crop(teacher, id, "{\"rect\":\"all\"}");
		Response belowZero = crop(teacher, id, negativeX);
		Response noWidth = crop(teacher, id, rect("0", "0", "0", "0.5"));
		Response tooHigh = crop(teacher, id, rect("0", "0", "0.5", "1.1"));
		Response infinite = crop(teacher, id, rect("\"Infinity\"", "0", "0.5", "0.5"));
		Response wideSum = crop(teacher, id, sumOver);
		Response highSum = crop(teacher, id, rect("0", "0.5", "0.5", "0.6"));
		Response broken = crop(teacher, id, "{\"rect\":");
		Response negativeUnknown = crop(teacher, unknown, negativeX);
		Response negativeMalformed = teacher.post(cropPath("not-a-uuid", 1), negativeX);
		Response sumUnknown = crop(teacher, unknown, sumOver);
		Response sumMalformed = teacher.post(cropPath("not-a-uuid", 1), sumOver);
		UUID processing = new PdfImportRows(jdbc, clock, importRoot())
				.processing(teacherA, PdfFixtures.onePage())
				.id();
		Response negativeProcessing = crop(teacher, processing, negativeX);
		Response sumProcessing = crop(teacher, processing, sumOver);

		// then each is 400 with exactly the named errors
		assertInvalid(empty, "rect", "REQUIRED");
		assertInvalid(onlyYAndWidth, "rect.height", "REQUIRED", "rect.x", "REQUIRED");
		assertInvalid(textX, "rect.x", "INVALID_TYPE");
		assertInvalid(booleanWidth, "rect.width", "INVALID_TYPE");
		assertInvalid(textRect, "rect", "INVALID_TYPE");
		assertInvalid(belowZero, "rect.x", "INVALID_FORMAT");
		assertInvalid(noWidth, "rect.width", "INVALID_FORMAT");
		assertInvalid(tooHigh, "rect.height", "INVALID_FORMAT");
		assertInvalid(infinite, "rect.x", "INVALID_FORMAT");
		assertInvalid(wideSum, "rect.width", "INVALID_FORMAT");
		assertInvalid(highSum, "rect.height", "INVALID_FORMAT");
		assertProblem(broken, 400, "MALFORMED_REQUEST");
		// and a range error comes before the import is looked up
		assertInvalid(negativeUnknown, "rect.x", "INVALID_FORMAT");
		assertInvalid(negativeMalformed, "rect.x", "INVALID_FORMAT");
		// and the sum over 1 is refused for the unknown id, while the malformed one is not found
		assertInvalid(sumUnknown, "rect.width", "INVALID_FORMAT");
		assertProblem(sumMalformed, 404, "NOT_FOUND");
		// and the body is checked before the state of the import (R17)
		assertInvalid(negativeProcessing, "rect.x", "INVALID_FORMAT");
		assertInvalid(sumProcessing, "rect.width", "INVALID_FORMAT");
		// and nothing is stored
		assertNothingStored();
	}

	@Test
	@DisplayName("[content-import/R17-S5] An empty string for a number is a wrong type, not a missing field")
	void emptyStringForANumberIsAWrongType() {
		// given a logged-in teacher A with an import of one page
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		UUID id = createImport(teacherA, ImportFixtures.png(200, 200), "image/png", 200, 200).id();

		// when teacher A sends x as the empty string
		Response emptyX = crop(teacher, id, rect("\"\"", "0", "0.5", "0.5"));

		// then it is refused as a wrong type and nothing is stored
		assertInvalid(emptyX, "rect.x", "INVALID_TYPE");
		assertNothingStored();
	}

	@Test
	@DisplayName("[content-import/R17-S5] A y below 0 and a missing y or width are refused and name the field")
	void badYAndMissingYAndWidthAreRefused() {
		// given a logged-in teacher A with an import of one page
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		UUID id = createImport(teacherA, ImportFixtures.png(200, 200), "image/png", 200, 200).id();

		// when teacher A sends y -0.1, and a rect with only x and height
		Response belowZero = crop(teacher, id, rect("0", "-0.1", "0.5", "0.5"));
		Response onlyXAndHeight = crop(teacher, id, "{\"rect\":{\"x\":0,\"height\":1}}");

		// then each is 400 with exactly the named errors and nothing is stored
		assertInvalid(belowZero, "rect.y", "INVALID_FORMAT");
		assertInvalid(onlyXAndHeight, "rect.width", "REQUIRED", "rect.y", "REQUIRED");
		assertNothingStored();
	}

	@Test
	@DisplayName("[content-import/R17-S6] Only the owning teacher can crop an import")
	void onlyTheOwningTeacherCanCrop() {
		// given an import I of teacher A, a second one of A without its bytes, teacher B with an import, an admin, a
		// student of A, a client with no session and teacher D with an import, deactivated while the session is open
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID teacherD = createTeacher("d@example.com", "teacher-pass-1");
		UUID imported = storedPage(teacherA).id();
		ImportRow withoutBytes = storedPage(teacherA);
		storedPage(teacherB);
		UUID ofD = storedPage(teacherD).id();
		try {
			Files.delete(importRoot().resolve(withoutBytes.storageKey()));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		TestClient admin = loggedInAdmin();
		UUID studentId = createStudent("s@example.com", "student-pass-1");
		assignStudent(teacherA, studentId);
		TestClient student = loggedInAs("s@example.com");
		TestClient anonymous = newClient();
		TestClient deactivated = loggedInAs("d@example.com");
		jdbc.sql("update users set active = false where id = :id").param("id", teacherD).update();
		TestClient a = loggedInAs("a@example.com");
		TestClient withoutCsrf = loggedInAs("a@example.com").withoutCsrfHeader();
		TestClient b = loggedInAs("b@example.com");

		// when each of them crops as the scenario says, all with a valid rect
		Response byAnonymous = crop(anonymous, imported, VALID);
		Response byAdmin = crop(admin, imported, VALID);
		Response byStudent = crop(student, imported, VALID);
		Response byDeactivated = crop(deactivated, ofD, VALID);
		Response noCsrf = crop(withoutCsrf, imported, VALID);
		Response byB = crop(b, imported, VALID);
		Response unknownId = crop(a, UUID.randomUUID(), VALID);
		Response malformedId = a.post(cropPath("not-a-uuid", 1), VALID);
		Response pageTwo = a.post(cropPath(imported, 2), VALID);
		Response pageZero = a.post(cropPath(imported, 0), VALID);
		Response pageX = a.post(cropPath(imported, "x"), VALID);
		Response noBytes = crop(a, withoutBytes.id(), VALID);

		// then 401, 403, 403, 401 and 403 CSRF_INVALID
		assertProblem(byAnonymous, 401, "UNAUTHENTICATED");
		assertProblem(byAdmin, 403, "FORBIDDEN");
		assertProblem(byStudent, 403, "FORBIDDEN");
		assertProblem(byDeactivated, 401, "UNAUTHENTICATED");
		assertProblem(noCsrf, 403, "CSRF_INVALID");
		// and 404 NOT_FOUND with no errors for all the rest
		assertProblemWithoutErrors(byB, 404, "NOT_FOUND");
		assertProblemWithoutErrors(unknownId, 404, "NOT_FOUND");
		assertProblemWithoutErrors(malformedId, 404, "NOT_FOUND");
		assertProblemWithoutErrors(pageTwo, 404, "NOT_FOUND");
		assertProblemWithoutErrors(pageZero, 404, "NOT_FOUND");
		assertProblemWithoutErrors(pageX, 404, "NOT_FOUND");
		assertProblemWithoutErrors(noBytes, 404, "NOT_FOUND");
		// and teacher B's answer equals the unknown id's apart from instance
		assertEquals(withoutInstance(unknownId), withoutInstance(byB));
		// and no media_files row exists
		assertNothingStored();
	}

	@Test
	@DisplayName("[content-import/R17-S9] A crop over the image limit or the library quota stores nothing")
	void cropOverTheMediaLimitsStoresNothing() {
		// given the test media limits (image 1000 bytes, quota 5000), a noise page of 100 by 100 pixels and a
		// one-colour page of 200 by 200 pixels
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		UUID noisy = createImport(teacherA, CropFixtures.pngOf(CropFixtures.noise(100, 100)), "image/png", 100, 100)
				.id();
		UUID plain = createImport(teacherA, ImportFixtures.png(200, 200), "image/png", 200, 200).id();

		// when teacher A crops the whole noise page
		Response tooLarge = crop(teacher, noisy, rect("0", "0", "1", "1"));
		List<MediaRow> rowsAfterTooLarge = mediaRows();
		List<String> filesAfterTooLarge = mediaFiles();
		// and then, with the library holding 4900 bytes, a 32 by 32 pixel rectangle of the one-colour page
		MediaRow held = createLibraryFile(teacherA, 4900);
		Response overQuota = crop(teacher, plain, rect("0", "0", "0.16", "0.16"));

		// then the first is 413 FILE_TOO_LARGE with limitBytes 1000 and adds nothing
		assertProblem(tooLarge, 413, "FILE_TOO_LARGE");
		assertEquals(1000, tooLarge.jsonPath().getLong("limitBytes"));
		assertEquals(List.of(), rowsAfterTooLarge);
		assertEquals(List.of(), filesAfterTooLarge);
		// and the second is 409 MEDIA_QUOTA_EXCEEDED with limitBytes 5000 and adds nothing
		assertProblem(overQuota, 409, "MEDIA_QUOTA_EXCEEDED");
		assertEquals(5000, overQuota.jsonPath().getLong("limitBytes"));
		assertEquals(List.of(held), mediaRows());
		assertEquals(List.of(held.storageKey()), mediaFiles());
	}

	private ImportRow storedPage(UUID teacherId) {
		return createImport(teacherId, ImportFixtures.png(200, 200), "image/png", 200, 200);
	}

	private static Map<String, Object> withoutInstance(Response response) {
		Map<String, Object> body = response.jsonPath().getMap("$");
		body.remove("instance");
		return body;
	}
}
