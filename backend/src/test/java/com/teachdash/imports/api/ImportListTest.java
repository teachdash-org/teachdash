package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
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

/** content-import R2-S1 and R2-S2: the list of the teacher's own imports and its paging. */
class ImportListTest extends ImportApiTest {

	private static final Instant BASE = Instant.parse("2030-03-01T10:00:00Z");

	private List<String> ids(Response response) {
		return response.jsonPath().getList("items.id");
	}

	@Test
	@DisplayName("[content-import/R2-S1] The list shows the teacher's own imports, newest first, in pages")
	void listShowsOwnImportsNewestFirst() {
		// given teacher A with 25 imports at different times, two of them at the same time at newest-first positions 9 and 10, across the edge of page 0 and page 1, and teacher B with 3
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		List<ImportRow> own = new ArrayList<>();
		for (int i = 0; i < 25; i++) {
			int hour = (i == 14) ? 15 : i;
			own.add(createImport(teacherA, ImportFixtures.png(10, 10, 100), "image/png", 10, 10,
					BASE.plusSeconds(hour * 3600L)));
		}
		Set<String> idsOfB = new HashSet<>();
		for (int i = 0; i < 3; i++) {
			idsOfB.add(createImport(teacherB, ImportFixtures.png(10, 10, 100), "image/png", 10, 10,
					BASE.plusSeconds(i * 60L))
					.id().toString());
		}
		List<String> expected = own.stream()
				.sorted(Comparator.comparing(ImportRow::createdAt).reversed().thenComparing(row -> row.id().toString()))
				.map(row -> row.id().toString())
				.toList();

		// when teacher A lists with size 10 and page 0, 1 and 2, and with no page and no size
		Response page0 = teacher.getWithQuery(IMPORTS, "size", "10", "page", "0");
		Response page1 = teacher.getWithQuery(IMPORTS, "size", "10", "page", "1");
		Response page2 = teacher.getWithQuery(IMPORTS, "size", "10", "page", "2");
		Response defaults = teacher.get(IMPORTS);

		// then the pages are 200 with 10, 10 and 5 items and total 25
		assertEquals(200, page0.statusCode());
		assertEquals(200, page1.statusCode());
		assertEquals(200, page2.statusCode());
		assertEquals(10, ids(page0).size());
		assertEquals(10, ids(page1).size());
		assertEquals(5, ids(page2).size());
		assertEquals(25, page0.jsonPath().getInt("total"));
		assertEquals(25, page2.jsonPath().getInt("total"));
		// and the 25 items are all different, ordered by createdAt descending and then by id, and none is teacher B's
		List<String> all = new ArrayList<>(ids(page0));
		all.addAll(ids(page1));
		all.addAll(ids(page2));
		assertEquals(25, new HashSet<>(all).size());
		assertEquals(expected, all);
		assertFalse(all.stream().anyMatch(idsOfB::contains));
		List<OffsetDateTime> times = page0.jsonPath().getList("items.createdAt", String.class).stream()
				.map(OffsetDateTime::parse)
				.toList();
		assertTrue(times.get(0).isAfter(times.get(9)) || times.get(0).isEqual(times.get(9)));
		// and the default response has 20 items and total 25
		assertEquals(20, ids(defaults).size());
		assertEquals(25, defaults.jsonPath().getInt("total"));
		// and each item has exactly the properties id, contentType, sizeBytes, status, pageCount, createdAt, expiresAt,
		// fileName
		Set<String> properties = Set.of("id", "contentType", "sizeBytes", "status", "pageCount", "createdAt",
				"expiresAt", "fileName");
		List<Map<String, Object>> items = page0.jsonPath().getList("items");
		for (Map<String, Object> item : items) {
			assertEquals(properties, item.keySet());
		}
	}

	@Test
	@DisplayName("[content-import/R2-S2] Paging parameters follow list-paging, and a search text is ignored")
	void pagingParametersFollowListPaging() {
		// given teacher A with 2 imports
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createImport(teacherA, ImportFixtures.png(10, 10, 100), "image/png", 10, 10, BASE);
		createImport(teacherA, ImportFixtures.png(11, 11, 100), "image/png", 11, 11, BASE.plusSeconds(60));

		// when teacher A lists with invalid page and size values, with size 100, with page 5 and with q "x"
		Response pageMinusOne = teacher.getWithQuery(IMPORTS, "page", "-1");
		Response sizeZero = teacher.getWithQuery(IMPORTS, "size", "0");
		Response sizeTooBig = teacher.getWithQuery(IMPORTS, "size", "101");
		Response sizeFraction = teacher.getWithQuery(IMPORTS, "size", "1.5");
		Response pageText = teacher.getWithQuery(IMPORTS, "page", "abc");
		Response sizeMax = teacher.getWithQuery(IMPORTS, "size", "100");
		Response pageFive = teacher.getWithQuery(IMPORTS, "page", "5");
		Response search = teacher.getWithQuery(IMPORTS, "q", "x");

		// then the first five are 400 VALIDATION_FAILED with exactly one error each
		assertValidation(pageMinusOne, "page", "INVALID_FORMAT");
		assertValidation(sizeZero, "size", "INVALID_FORMAT");
		assertValidation(sizeTooBig, "size", "INVALID_FORMAT");
		assertValidation(sizeFraction, "size", "INVALID_TYPE");
		assertValidation(pageText, "page", "INVALID_TYPE");
		// and size 100 is 200 with both imports
		assertEquals(200, sizeMax.statusCode());
		assertEquals(2, ids(sizeMax).size());
		// and page 5 is 200 with empty items and total 2
		assertEquals(200, pageFive.statusCode());
		assertEquals(List.of(), ids(pageFive));
		assertEquals(2, pageFive.jsonPath().getInt("total"));
		// and q "x" is 200 with both imports
		assertEquals(200, search.statusCode());
		assertEquals(2, ids(search).size());
	}

	private static void assertValidation(Response response, String field, String code) {
		assertEquals(400, response.statusCode());
		assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code"));
		assertEquals(List.of(Map.of("field", field, "code", code)), response.jsonPath().getList("errors"));
	}
}
