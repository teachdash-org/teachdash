package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R2-S8 and R2-S9: who may read imports, and the limits and the usage. */
class ImportAccessAndLimitsTest extends ImportApiTest {

	@Test
	@DisplayName("[content-import/R2-S8] Only a teacher reads imports, and a student or an admin never does")
	void onlyATeacherReadsImports() {
		// given an import I of teacher A, a client with no session, a logged-in admin and a student of teacher A
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		ImportRow imported = createImport(teacherA, ImportFixtures.png(10, 10, 200), "image/png", 10, 10);
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient anonymous = newClient();
		TestClient admin = loggedInAdmin();
		UUID student = createStudent("s@example.com", "student-pass-1");
		assignStudent(teacherA, student);
		TestClient studentClient = loggedInAs("s@example.com");
		List<String> paths = List.of(
				IMPORTS,
				IMPORTS + "/" + imported.id(),
				IMPORTS + "/" + imported.id() + "/pages/1/image",
				IMPORTS + "/limits");

		// when each requests the list, the detail, the page image and the limits
		// then the client with no session gets 401 UNAUTHENTICATED
		for (String path : paths) {
			Response response = anonymous.get(path);
			assertEquals(401, response.statusCode(), path);
			assertEquals("UNAUTHENTICATED", response.jsonPath().getString("code"), path);
			assertLeaksNothing(response, imported);
		}
		// and the admin and the student get 403 FORBIDDEN
		for (TestClient client : List.of(admin, studentClient)) {
			for (String path : paths) {
				Response response = client.get(path);
				assertEquals(403, response.statusCode(), path);
				assertEquals("FORBIDDEN", response.jsonPath().getString("code"), path);
				assertLeaksNothing(response, imported);
			}
		}
		// and the owning teacher reads the same four paths with 200
		for (String path : paths) {
			assertEquals(200, teacherClient.get(path).statusCode(), path);
		}
	}

	private static void assertLeaksNothing(Response response, ImportRow imported) {
		String body = response.asString();
		assertFalse(body.contains(imported.id().toString()));
		assertFalse(body.contains(imported.storageKey()));
		assertFalse(body.contains("pageCount"));
	}

	@Test
	@DisplayName("[content-import/R2-S9] A teacher reads the limits and the usage")
	void teacherReadsLimitsAndUsage() {
		// given teacher A with a PNG import of 1000 bytes and a JPEG import of 2000 bytes, and teacher B with one of 500
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createImport(teacherA, new byte[1000], "image/png", 10, 10);
		createImport(teacherA, new byte[2000], "image/jpeg", 10, 10);
		createImport(teacherB, new byte[500], "image/png", 10, 10);

		// when teacher A requests the limits
		Response response = teacher.get(IMPORTS + "/limits");

		// then the response is 200 with exactly the types, the quota, the usage of teacher A alone and the retention
		assertEquals(200, response.statusCode());
		assertEquals(Set.of("types", "quotaBytes", "usedBytes", "maxImports", "usedImports", "retentionDays"),
				response.jsonPath().getMap("$").keySet());
		assertEquals(
				List.of(Map.of("contentType", "application/pdf", "maxBytes", 1500),
						Map.of("contentType", "image/jpeg", "maxBytes", 1000),
						Map.of("contentType", "image/png", "maxBytes", 1000)),
				response.jsonPath().getList("types"));
		assertEquals(5000, response.jsonPath().getInt("quotaBytes"));
		assertEquals(3000, response.jsonPath().getInt("usedBytes"));
		assertEquals(3, response.jsonPath().getInt("maxImports"));
		assertEquals(2, response.jsonPath().getInt("usedImports"));
		assertEquals(14, response.jsonPath().getInt("retentionDays"));
	}
}
