package com.teachdash.items.domain.choice;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ChoiceAnswerBody;
import com.teachdash.items.domain.ItemType;

import tools.jackson.databind.JsonNode;

@Component
public class TestItemType implements ItemType<TestPayload> {

	@Override
	public String code() {
		return "test";
	}

	@Override
	public Class<TestPayload> payloadClass() {
		return TestPayload.class;
	}

	@Override
	public Object studentView(TestPayload payload) {
		if (payload == null || payload.questions() == null) {
			throw corrupt("question list");
		}
		List<StudentQuestion> questions = payload.questions().stream()
				.map(this::studentQuestion)
				.toList();
		return new StudentView(questions, isUnchecked(payload) ? true : null);
	}

	/** Only {@code true} makes the item unchecked: no option is marked and no answer is checked. */
	private static boolean isUnchecked(TestPayload payload) {
		return Boolean.TRUE.equals(payload.unchecked());
	}

	private StudentQuestion studentQuestion(TestQuestion question) {
		if (question == null || question.text() == null || question.options() == null) {
			throw corrupt("question");
		}
		List<StudentOption> options = new ArrayList<>();
		for (TestOption option : question.options()) {
			requireComplete(option);
			options.add(new StudentOption(option.text()));
		}
		return new StudentQuestion(question.text(), Boolean.TRUE.equals(question.multiple()), options);
	}

	private void requireComplete(TestOption option) {
		if (option == null || option.text() == null || option.correct() == null) {
			throw corrupt("option");
		}
	}

	@Override
	public boolean answerable() {
		return true;
	}

	@Override
	public boolean autoChecked() {
		return true;
	}

	@Override
	public boolean autoChecked(TestPayload payload) {
		return !isUnchecked(payload);
	}

	@Override
	public AnswerValidation validateAnswer(TestPayload payload, JsonNode body, AnswerContext context) {
		List<TestQuestion> questions = storedQuestions(payload);
		return ChoiceAnswerBody.validate(body, questions.size(),
				(unit, element) -> selectionError(questions.get(unit), element));
	}

	/** One error per question: a type error wins over a range, repeat or multiple error. */
	private static String selectionError(TestQuestion question, JsonNode selection) {
		if (!selection.isArray()) {
			return FieldErrorCodes.INVALID_TYPE;
		}
		for (JsonNode index : selection) {
			if (!ChoiceAnswerBody.isInt(index)) {
				return FieldErrorCodes.INVALID_TYPE;
			}
		}
		Set<Integer> seen = new HashSet<>();
		boolean invalid = selection.size() > 1 && !Boolean.TRUE.equals(question.multiple());
		for (JsonNode index : selection) {
			int value = index.asInt();
			invalid |= value < 0 || value >= question.options().size() || !seen.add(value);
		}
		return invalid ? FieldErrorCodes.INVALID_FORMAT : null;
	}

	@Override
	public AnswerResult check(TestPayload payload, JsonNode answer, AnswerContext context) {
		List<AnswerResult> marks = marks(payload, answer, context);
		return marks == null ? AnswerResult.UNCHECKED : ChoiceAnswerBody.overall(marks);
	}

	@Override
	public List<AnswerResult> marks(TestPayload payload, JsonNode answer, AnswerContext context) {
		List<TestQuestion> questions = storedQuestions(payload);
		if (isUnchecked(payload)) {
			return null;
		}
		List<AnswerResult> marks = new ArrayList<>();
		for (int i = 0; i < questions.size(); i++) {
			JsonNode selection = ChoiceAnswerBody.element(answer, i);
			boolean correct = selection != null && selected(selection).equals(correctIndexes(questions.get(i)));
			marks.add(correct ? AnswerResult.CORRECT : AnswerResult.WRONG);
		}
		return marks;
	}

	@Override
	public List<List<String>> acceptedAnswers(TestPayload payload, JsonNode answer) {
		List<TestQuestion> questions = storedQuestions(payload);
		if (isUnchecked(payload)) {
			return null;
		}
		return questions.stream()
				.map(question -> question.options().stream()
						.filter(TestOption::correct)
						.map(TestOption::text)
						.toList())
				.toList();
	}

	/** From {@code multiple}, never from the number of right options, which the attempts would then show. */
	@Override
	public int unitOptions(TestPayload payload, int unit) {
		TestQuestion question = storedQuestions(payload).get(unit);
		return Boolean.TRUE.equals(question.multiple()) ? 0 : question.options().size();
	}

	/** No option selected is an answer only to a question without a right option. */
	@Override
	public boolean emptyUnit(TestPayload payload, int unit, JsonNode value, AnswerResult mark) {
		return value.isEmpty() && !correctIndexes(storedQuestions(payload).get(unit)).isEmpty();
	}

	@Override
	public boolean sameValue(JsonNode sent, JsonNode stored) {
		return selected(sent).equals(selected(stored));
	}

	private static Set<Integer> selected(JsonNode selection) {
		Set<Integer> indexes = new HashSet<>();
		selection.forEach(index -> indexes.add(index.asInt()));
		return indexes;
	}

	private static Set<Integer> correctIndexes(TestQuestion question) {
		Set<Integer> indexes = new HashSet<>();
		for (int i = 0; i < question.options().size(); i++) {
			if (question.options().get(i).correct()) {
				indexes.add(i);
			}
		}
		return indexes;
	}

	/** The questions of a stored payload; a payload that the validation would have refused is corrupt. */
	private List<TestQuestion> storedQuestions(TestPayload payload) {
		if (payload == null || payload.questions() == null || payload.questions().isEmpty()) {
			throw corruptStored();
		}
		for (TestQuestion question : payload.questions()) {
			if (question == null || question.options() == null || question.options().isEmpty()) {
				throw corruptStored();
			}
			question.options().forEach(this::requireComplete);
		}
		return payload.questions();
	}

	private IllegalStateException corruptStored() {
		return new IllegalStateException("Corrupt stored test payload");
	}

	private IllegalStateException corrupt(String part) {
		return new IllegalStateException("Cannot build a student view for a test " + part + " with missing data");
	}

	record StudentView(
			List<StudentQuestion> questions,
			@JsonInclude(JsonInclude.Include.NON_NULL) Boolean unchecked) {
	}

	@JsonPropertyOrder({ "text", "multiple", "options" })
	record StudentQuestion(
			String text,
			boolean multiple,
			List<StudentOption> options) {
	}

	record StudentOption(
			String text) {
	}

	/** Runs only when Bean Validation passed, so the lists are non-empty and the texts are set. */
	@Override
	public List<FieldErrorDetail> extraChecks(TestPayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		for (int i = 0; i < payload.questions().size(); i++) {
			TestQuestion question = payload.questions().get(i);
			String path = "questions[" + i + "]";
			if (question == null) {
				errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
				continue;
			}
			checkOptions(question.options(), path + ".options", errors);
			if (isUnchecked(payload)) {
				checkNoneMarked(question.options(), path + ".options", errors);
			}
			else {
				checkSeveralCorrect(question, path + ".options", errors);
			}
		}
		return errors;
	}

	private void checkSeveralCorrect(TestQuestion question, String path, List<FieldErrorDetail> errors) {
		long correct = question.options().stream()
				.filter(option -> option != null && Boolean.TRUE.equals(option.correct()))
				.count();
		if (correct > 1 && !Boolean.TRUE.equals(question.multiple())) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
		}
	}

	private void checkNoneMarked(List<TestOption> options, String path, List<FieldErrorDetail> errors) {
		for (int j = 0; j < options.size(); j++) {
			TestOption option = options.get(j);
			if (option != null && Boolean.TRUE.equals(option.correct())) {
				errors.add(new FieldErrorDetail(path + "[" + j + "].correct", FieldErrorCodes.INVALID_FORMAT));
			}
		}
	}

	private void checkOptions(List<TestOption> options, String path, List<FieldErrorDetail> errors) {
		Set<String> seen = new HashSet<>();
		for (int j = 0; j < options.size(); j++) {
			TestOption option = options.get(j);
			String optionPath = path + "[" + j + "]";
			if (option == null) {
				errors.add(new FieldErrorDetail(optionPath, FieldErrorCodes.REQUIRED));
			}
			else if (!seen.add(option.text())) {
				errors.add(new FieldErrorDetail(optionPath + ".text", FieldErrorCodes.INVALID_FORMAT));
			}
		}
	}
}
