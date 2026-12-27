package com.teachdash.imports.support;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;

import tools.jackson.databind.json.JsonMapper;

import com.teachdash.imports.domain.extract.ItemExtractor;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * Base of the extraction tests: the crop base (stored pages, media rows and files) with the fake provider, teachers
 * with a course and an import, the request body, scripted answers and usage rows by SQL.
 */
@Import(FakeLlmClient.class)
public abstract class ImportExtractApiTest extends ImportCropApiTest {

	protected static final String EXTRACTORS = IMPORTS + "/extractors";

	protected static final String FULL = "0,0,1,1";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	protected FakeLlmClient llm;

	@BeforeEach
	void resetProvider() {
		llm.reset();
	}

	/** A logged-in teacher with a course (instruction language en) and an import of a 400 by 200 pixel page. */
	public record Scene(
			UUID teacherId,
			TestClient client,
			UUID course,
			UUID importId) {

		public String path() {
			return extractPath(importId, 1);
		}

		/** A theory extraction of the whole of the page. */
		public String body() {
			return extractBody(course, FULL, "theory");
		}

		public Response extract() {
			return client.post(path(), body());
		}

		public Response extract(Object otherImport, String rect) {
			return client.post(extractPath(otherImport, 1), extractBody(course, rect, "theory"));
		}
	}

	protected Scene scene(String email) {
		UUID teacherId = createTeacher(email, "teacher-pass-1");
		return new Scene(
				teacherId,
				loggedInAs(email),
				createCourse(teacherId, "English B1", "en", null),
				importOf(teacherId, ImportFixtures.png(400, 200), 400, 200));
	}

	protected UUID importOf(UUID teacherId, byte[] png, int width, int height) {
		return createImport(teacherId, png, "image/png", width, height).id();
	}

	/** A PNG cut off in the middle of its pixel data. */
	protected UUID cutImportOf(UUID teacherId) {
		return importOf(teacherId, CropFixtures.cutPng(CropFixtures.pngOf(CropFixtures.noise(200, 200))), 200, 200);
	}

	protected static String extractPath(Object importId, Object n) {
		return IMPORTS + "/" + importId + "/pages/" + n + "/extract";
	}

	/** The rectangle is "x,y,width,height", written into the JSON exactly as given. */
	protected static String extractBody(Object courseId, String rect, String type) {
		String[] r = rect.split(",");
		return "{\"courseId\":\"" + courseId + "\",\"rect\":{\"x\":" + r[0] + ",\"y\":" + r[1] + ",\"width\":" + r[2]
				+ ",\"height\":" + r[3] + "},\"type\":\"" + type + "\"}";
	}

	protected static String json(Object value) {
		return JSON.writeValueAsString(value);
	}

	/** An answer of status ok; a null answerSource is left out. */
	protected static String answer(Map<String, ?> item, String answerSource) {
		Map<String, Object> envelope = new LinkedHashMap<>();
		envelope.put("status", "ok");
		if (answerSource != null) {
			envelope.put("answerSource", answerSource);
		}
		envelope.put("item", item);
		return json(envelope);
	}

	/** An answer of status ok with this {@code instruction}; a null one is written as JSON null. */
	protected static String instructed(Map<String, ?> item, String answerSource, Object instruction) {
		Map<String, Object> envelope = new LinkedHashMap<>();
		envelope.put("status", "ok");
		if (answerSource != null) {
			envelope.put("answerSource", answerSource);
		}
		envelope.put("instruction", instruction);
		envelope.put("item", item);
		return json(envelope);
	}

	protected static String theory(String text) {
		return answer(Map.of("text", text), null);
	}

	protected void willAnswer(String answer) {
		llm.willAnswer(answer, 10, 5);
	}

	/** "200", or the status, the code and, when there are any, the errors as field:CODE. */
	protected static String outcome(Response response) {
		if (response.statusCode() == 200) {
			return "200";
		}
		String result = response.statusCode() + " " + response.jsonPath().getString("code");
		List<Map<String, String>> errors = response.jsonPath().getList("errors");
		if (errors == null) {
			return result;
		}
		return result + " " + errors.stream().map(error -> error.get("field") + ":" + error.get("code")).toList();
	}

	/** The type codes of the extractor beans of the context, sorted. */
	protected static List<String> extractorCodes(ApplicationContext context) {
		return context.getBeansOfType(ItemExtractor.class).values().stream().map(ItemExtractor::type).sorted().toList();
	}

	protected UUID insertUsage(UUID userId, long tokens) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into llm_usage (id, user_id, feature, model, input_tokens, output_tokens, created_at)
				values (:id, :user, 'import', 'test-model', :tokens, 0, :created)
				""")
				.param("id", id)
				.param("user", userId)
				.param("tokens", tokens)
				.param("created", Timestamp.from(Instant.now(clock)))
				.update();
		return id;
	}

	protected void deleteUsage(UUID id) {
		jdbc.sql("delete from llm_usage where id = :id").param("id", id).update();
	}

	/** Each usage row as "user feature input/output", sorted. */
	protected List<String> usage() {
		return jdbc.sql("select user_id, feature, input_tokens, output_tokens from llm_usage")
				.query((rs, i) -> rs.getString("user_id") + " " + rs.getString("feature") + " "
						+ rs.getLong("input_tokens") + "/" + rs.getLong("output_tokens"))
				.list()
				.stream()
				.sorted()
				.toList();
	}
}
