package com.teachdash.items.domain.truefalse;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ChoiceAnswerBody;
import com.teachdash.items.domain.ItemType;

import tools.jackson.databind.JsonNode;

@Component
public class TrueFalseItemType implements ItemType<TrueFalsePayload> {

	private static final String TRUE = "true";

	private static final String FALSE = "false";

	private static final String NOT_STATED = "not-stated";

	@Override
	public String code() {
		return "true-false";
	}

	@Override
	public Class<TrueFalsePayload> payloadClass() {
		return TrueFalsePayload.class;
	}

	/** Built field by field, so that a field added to the stored record never reaches a student by default. */
	@Override
	public Object studentView(TrueFalsePayload payload) {
		if (payload == null) {
			throw new IllegalStateException("Cannot build a student view of a corrupt true-false payload");
		}
		if (payload.statements() == null) {
			throw new IllegalStateException("Cannot build a student view of a true-false item without statements");
		}
		List<StatementView> statements = payload.statements().stream()
				.map(this::statementView)
				.toList();
		return new StudentView(Boolean.TRUE.equals(payload.allowNotStated()), statements);
	}

	private StatementView statementView(TrueFalseStatement statement) {
		if (statement == null || statement.text() == null) {
			throw new IllegalStateException("Cannot build a student view of a true-false statement without text");
		}
		return new StatementView(statement.text());
	}

	@Override
	public List<FieldErrorDetail> extraChecks(TrueFalsePayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		if (payload.statements() == null) {
			return errors;
		}
		boolean allowNotStated = Boolean.TRUE.equals(payload.allowNotStated());
		Set<String> seenTexts = new HashSet<>();
		for (int i = 0; i < payload.statements().size(); i++) {
			TrueFalseStatement statement = payload.statements().get(i);
			String path = "statements[" + i + "]";
			if (statement == null) {
				errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
				continue;
			}
			if (!isAllowedAnswer(statement.answer(), allowNotStated)) {
				errors.add(new FieldErrorDetail(path + ".answer", FieldErrorCodes.INVALID_FORMAT));
			}
			if (statement.text() != null && !seenTexts.add(statement.text())) {
				errors.add(new FieldErrorDetail(path + ".text", FieldErrorCodes.INVALID_FORMAT));
			}
		}
		return errors;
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
	public AnswerValidation validateAnswer(TrueFalsePayload payload, JsonNode body, AnswerContext context) {
		boolean allowNotStated = Boolean.TRUE.equals(payload.allowNotStated());
		return ChoiceAnswerBody.validate(body, storedStatements(payload).size(), (unit, element) -> {
			if (!element.isString()) {
				return FieldErrorCodes.INVALID_TYPE;
			}
			return isAllowedAnswer(element.asString(), allowNotStated) ? null : FieldErrorCodes.INVALID_FORMAT;
		});
	}

	@Override
	public AnswerResult check(TrueFalsePayload payload, JsonNode answer, AnswerContext context) {
		return ChoiceAnswerBody.overall(marks(payload, answer, context));
	}

	@Override
	public List<AnswerResult> marks(TrueFalsePayload payload, JsonNode answer, AnswerContext context) {
		List<TrueFalseStatement> statements = storedStatements(payload);
		List<AnswerResult> marks = new ArrayList<>();
		for (int i = 0; i < statements.size(); i++) {
			JsonNode given = ChoiceAnswerBody.element(answer, i);
			boolean correct = given != null && given.isString() && given.asString().equals(statements.get(i).answer());
			marks.add(correct ? AnswerResult.CORRECT : AnswerResult.WRONG);
		}
		return marks;
	}

	@Override
	public List<List<String>> acceptedAnswers(TrueFalsePayload payload, JsonNode answer) {
		return storedStatements(payload).stream()
				.map(statement -> List.of(statement.answer()))
				.toList();
	}

	@Override
	public int unitOptions(TrueFalsePayload payload, int unit) {
		return Boolean.TRUE.equals(payload.allowNotStated()) ? 3 : 2;
	}

	/** The statements of a stored payload; a payload that the validation would have refused is corrupt. */
	private List<TrueFalseStatement> storedStatements(TrueFalsePayload payload) {
		if (payload == null || payload.statements() == null || payload.statements().isEmpty()) {
			throw corruptStored();
		}
		for (TrueFalseStatement statement : payload.statements()) {
			if (statement == null || statement.text() == null
					|| !isAllowedAnswer(statement.answer(), Boolean.TRUE.equals(payload.allowNotStated()))) {
				throw corruptStored();
			}
		}
		return payload.statements();
	}

	private IllegalStateException corruptStored() {
		return new IllegalStateException("Corrupt stored true-false payload");
	}

	private boolean isAllowedAnswer(String answer, boolean allowNotStated) {
		return TRUE.equals(answer) || FALSE.equals(answer) || (allowNotStated && NOT_STATED.equals(answer));
	}

	record StudentView(
			boolean allowNotStated,
			List<StatementView> statements) {
	}

	record StatementView(
			String text) {
	}
}
