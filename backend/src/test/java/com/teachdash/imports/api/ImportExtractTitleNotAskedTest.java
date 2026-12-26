package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Import;

import com.teachdash.imports.support.ImportExtractApiTest;
import com.teachdash.imports.support.TestPlainNoteExtractorConfig;
import com.teachdash.llm.LlmRequest;

import io.restassured.response.Response;

/** content-import R23-S4: a type that is not asked for the task line, one of them test-only. */
@Import(TestPlainNoteExtractorConfig.class)
class ImportExtractTitleNotAskedTest extends ImportExtractApiTest {

	private static final String TASK = "Read the text about the bakery.";

	@Test
	@DisplayName("[content-import/R23-S4] A type that is not asked ignores a task line the model sends")
	void aTypeThatIsNotAskedIgnoresATaskLineTheModelSends() {
		// given teacher A, and a theory and a test-only answer that each also hold an instruction
		Scene a = scene("a@example.com");
		Map<String, String> answers = new LinkedHashMap<>();
		answers.put("theory", instructed(Map.of("text", "The bakery opens at seven."), null, TASK));
		answers.put("test-note", instructed(Map.of("note", "The baker gets up early."), null, TASK));

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		answers.forEach((type, answer) -> {
			llm.reset();
			willAnswer(answer);
			Response response = a.client().post(a.path(), extractBody(a.course(), FULL, type));
			List<LlmRequest> requests = llm.requests();
			Map<String, Object> body = response.jsonPath().getMap("$");
			boolean asked = requests.stream()
					.anyMatch(request -> (request.systemText() + request.userText()).contains("\"instruction\""));
			actual.put(type, outcome(response) + " title present " + body.containsKey("title") + " "
					+ "null " + (body.get("title") == null) + " payload " + body.get("payload") + " requests "
					+ requests.size()
					+ " asked " + asked);
		});

		// then
		assertEquals(Map.of(
				"theory",
				"200 title present true null true payload {text=The bakery opens at seven.} requests 1 asked false",
				"test-note",
				"200 title present true null true payload {text=The baker gets up early.} requests 1 asked false"),
				actual);
	}
}
