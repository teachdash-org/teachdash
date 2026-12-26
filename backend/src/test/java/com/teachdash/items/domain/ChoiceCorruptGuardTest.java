package com.teachdash.items.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.domain.choice.TestItemType;
import com.teachdash.items.domain.choice.TestOption;
import com.teachdash.items.domain.choice.TestPayload;
import com.teachdash.items.domain.choice.TestQuestion;
import com.teachdash.items.domain.dropdown.DropdownItemType;
import com.teachdash.items.domain.dropdown.DropdownPayload;
import com.teachdash.items.domain.dropdown.DropdownSegment;
import com.teachdash.items.domain.truefalse.TrueFalseItemType;
import com.teachdash.items.domain.truefalse.TrueFalsePayload;
import com.teachdash.items.domain.truefalse.TrueFalseStatement;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Design decision 7: marks and projections of the choice types throw without a stored value on a corrupt snapshot. */
class ChoiceCorruptGuardTest {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	private static final String SECRET = "secretvalue";

	private static final AnswerContext CONTEXT = new AnswerContext(null, null, null, null, null);

	private static JsonNode json(String text) {
		return MAPPER.readTree(text);
	}

	private static void assertGuard(Runnable call) {
		assertThatThrownBy(call::run)
				.isInstanceOf(IllegalStateException.class)
				.satisfies(e -> assertThat(String.valueOf(e.getMessage())).doesNotContain(SECRET));
	}

	@Test
	@DisplayName("A corrupt stored dropdown payload makes marks and acceptedAnswers throw without a stored value")
	void aCorruptDropdownSnapshotThrowsWithoutAStoredValue() {
		// given the dropdown type, corrupt payloads that hold the secret value
		DropdownItemType type = new DropdownItemType();
		List<DropdownPayload> corrupt = List.of(
				new DropdownPayload(null),
				new DropdownPayload(List.of()),
				new DropdownPayload(Arrays.asList((DropdownSegment) null)),
				new DropdownPayload(List.of(new DropdownSegment("mystery", SECRET, null, null))),
				new DropdownPayload(List.of(new DropdownSegment("gap", null, null, 0))),
				new DropdownPayload(List.of(new DropdownSegment("gap", null, List.of(SECRET), 0))),
				new DropdownPayload(List.of(new DropdownSegment("gap", null, List.of("a", SECRET), 2))),
				new DropdownPayload(List.of(new DropdownSegment("gap", null, List.of("a", SECRET), null))),
				new DropdownPayload(List.of(new DropdownSegment("text", null, null, null))));
		JsonNode answer = json("[1]");

		// when marks and acceptedAnswers are read from each corrupt payload
		// then each call throws IllegalStateException and the message does not hold a stored value
		for (DropdownPayload payload : corrupt) {
			assertGuard(() -> type.marks(payload, answer, CONTEXT));
			assertGuard(() -> type.acceptedAnswers(payload, answer));
		}
	}

	@Test
	@DisplayName("A corrupt stored test payload, checked or unchecked, makes check, marks and acceptedAnswers throw without a stored value")
	void aCorruptTestSnapshotThrowsWithoutAStoredValue() {
		// given the test type, corrupt payloads that hold the secret value, each without the flag and unchecked
		TestItemType type = new TestItemType();
		List<TestPayload> corrupt = Stream.of((Boolean) null, true)
				.flatMap(unchecked -> Stream.of(
						new TestPayload(null, unchecked),
						new TestPayload(List.of(), unchecked),
						new TestPayload(Arrays.asList((TestQuestion) null), unchecked),
						new TestPayload(List.of(question(option(SECRET, null), option("b", false))), unchecked),
						new TestPayload(List.of(new TestQuestion(SECRET, false, null)), unchecked)))
				.toList();
		JsonNode answer = json("[[0]]");

		// when check, marks and acceptedAnswers are read from each corrupt payload
		// then each call throws IllegalStateException and the message does not hold a stored value
		for (TestPayload payload : corrupt) {
			assertGuard(() -> type.check(payload, answer, CONTEXT));
			assertGuard(() -> type.marks(payload, answer, CONTEXT));
			assertGuard(() -> type.acceptedAnswers(payload, answer));
		}
	}

	@Test
	@DisplayName("A corrupt stored true-false payload makes marks and acceptedAnswers throw without a stored value")
	void aCorruptTrueFalseSnapshotThrowsWithoutAStoredValue() {
		// given the true-false type, corrupt payloads that hold the secret value
		TrueFalseItemType type = new TrueFalseItemType();
		List<TrueFalsePayload> corrupt = List.of(
				new TrueFalsePayload(false, null),
				new TrueFalsePayload(false, List.of()),
				new TrueFalsePayload(false, Arrays.asList((TrueFalseStatement) null)),
				new TrueFalsePayload(false, List.of(new TrueFalseStatement(null, "true"))),
				new TrueFalsePayload(false, List.of(new TrueFalseStatement(SECRET, null))),
				new TrueFalsePayload(false, List.of(new TrueFalseStatement(SECRET, SECRET))));
		JsonNode answer = json("[\"true\"]");

		// when marks and acceptedAnswers are read from each corrupt payload
		// then each call throws IllegalStateException and the message does not hold a stored value
		for (TrueFalsePayload payload : corrupt) {
			assertGuard(() -> type.marks(payload, answer, CONTEXT));
			assertGuard(() -> type.acceptedAnswers(payload, answer));
		}
	}

	private static TestOption option(String text, Boolean correct) {
		return new TestOption(text, correct);
	}

	private static TestQuestion question(TestOption... options) {
		return new TestQuestion(SECRET, false, List.of(options));
	}
}
