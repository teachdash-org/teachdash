package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.imports.support.ImportExtractApiTest;
import com.teachdash.support.TestClient;

/** plans R10-S6: an extraction spends the limit of the teacher's tier. */
class ImportExtractTierLimitTest extends ImportExtractApiTest {

	@Test
	@DisplayName("[plans/R10-S6] Import extraction spends the teacher's limit")
	void importExtractionSpendsTheTeachersLimit() {
		// given A on free and B on standard, each with an import, a course and 200000 tokens today
		Scene a = scene("a@example.com");
		Scene b = scene("b@example.com");
		testPlans().set(a.teacherId(), "free");
		testPlans().set(b.teacherId(), "standard");
		insertUsage(a.teacherId(), 200_000);
		insertUsage(b.teacherId(), 200_000);
		List<String> rowsBefore = usage();
		willAnswer(theory("text"));
		willAnswer(theory("text"));
		TestClient admin = loggedInAdmin();

		// when
		Response ofA = a.extract();
		int providerCallsAfterA = llm.requests().size();
		List<String> rowsAfterA = usage();
		Response ofB = b.extract();
		List<String> rowsAfterB = usage();
		Response put = admin.put("/api/admin/teachers/" + a.teacherId() + "/plan", "{\"planCode\":\"standard\"}");
		Response again = a.extract();

		// then
		assertEquals("429 LLM_LIMIT_REACHED", outcome(ofA));
		assertNotNull(ofA.header("Retry-After"));
		assertEquals(0, providerCallsAfterA);
		assertEquals(rowsBefore, rowsAfterA);
		assertEquals("200", outcome(ofB), ofB.asString());
		List<String> expectedAfterB = new ArrayList<>(rowsBefore);
		expectedAfterB.add(b.teacherId() + " import 10/5");
		assertEquals(expectedAfterB.stream().sorted().toList(), rowsAfterB);
		assertEquals(200, put.statusCode(), put.asString());
		assertEquals("200", outcome(again), again.asString());
	}
}
