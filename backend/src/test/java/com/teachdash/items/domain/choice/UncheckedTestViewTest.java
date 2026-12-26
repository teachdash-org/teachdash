package com.teachdash.items.domain.choice;

import static com.teachdash.items.support.ChoicePayloads.json;
import static com.teachdash.items.support.UncheckedTestPayloads.freeDayEnglish;
import static com.teachdash.items.support.UncheckedTestPayloads.freeDayRussian;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static com.teachdash.items.support.UncheckedTestPayloads.withUnchecked;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.junit.jupiter.api.Assertions.assertAll;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import org.springframework.context.annotation.Import;

import com.teachdash.common.StrictJsonTestConfig;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** item-test R5, the student view. The payloads are read from JSON, so no {@code TestPayload} is built here. */
@JsonTest
@Import(StrictJsonTestConfig.class)
class UncheckedTestViewTest {

	@Autowired
	private JsonMapper mapper;

	private final TestItemType type = new TestItemType();

	/** The view of a payload as the application reads and writes it. */
	private JsonNode view(Map<String, Object> payload) {
		TestPayload stored = mapper.readValue(json(payload), TestPayload.class);
		return mapper.readTree(mapper.writeValueAsString(type.studentView(stored)));
	}

	/** The payload of one question with a null option. */
	@SuppressWarnings("unchecked")
	private static Map<String, Object> withNullOption(Map<String, Object> payload) {
		Map<String, Object> question = new LinkedHashMap<>(
				(Map<String, Object>) ((List<Object>) payload.get("questions")).get(0));
		List<Object> options = new ArrayList<>((List<Object>) question.get("options"));
		options.add(null);
		question.put("options", options);
		Map<String, Object> copy = new LinkedHashMap<>(payload);
		copy.put("questions", List.of(question));
		return copy;
	}

	@Test
	@DisplayName("[item-test/R5-S5] The student view says `unchecked: true` only for an unchecked item")
	void theStudentViewSaysUncheckedOnlyForAnUncheckedItem() {
		// given the test type and the English and Russian payloads with unchecked true, false, null and absent
		List<Map<String, Object>> sources = List.of(freeDayEnglish(), freeDayRussian());

		// when each payload is read, studentView is called and the view serialised
		List<Executable> checks = new ArrayList<>();
		for (Map<String, Object> source : sources) {
			JsonNode on = view(unchecked(source));
			List<JsonNode> off = List.of(view(withUnchecked(source, false)), view(withUnchecked(source, null)),
					view(source));
			Throwable corrupt = catchThrowable(() -> view(withNullOption(unchecked(source))));

			// then with true the view has questions and unchecked true, otherwise only questions, never correct
			checks.add(() -> assertThat(on.propertyNames()).containsExactly("questions", "unchecked"));
			checks.add(() -> assertThat(on.path("unchecked").isBoolean() && on.path("unchecked").asBoolean())
					.as("unchecked is true in %s", on).isTrue());
			checks.add(() -> assertThat(on.findValue("correct")).isNull());
			for (JsonNode view : off) {
				checks.add(() -> assertThat(view.propertyNames()).containsExactly("questions"));
				checks.add(() -> assertThat(view.findValue("correct")).isNull());
			}
			// and the null option throws IllegalStateException with no stored text
			checks.add(() -> assertThat(corrupt).isInstanceOf(IllegalStateException.class));
			checks.add(() -> assertThat(corrupt.getMessage()).doesNotContain("free day", "свободный", "read",
					"читаю", "cook", "готовлю"));
		}
		assertAll(checks);
	}
}
