package com.teachdash.items.domain.dropdown;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ChoiceAnswerBody;
import com.teachdash.items.domain.ItemType;

import tools.jackson.databind.JsonNode;

@Component
public class DropdownItemType implements ItemType<DropdownPayload> {

	private static final String TEXT = "text";

	private static final String GAP = "gap";

	public static final int MAX_SEGMENTS = 51;

	public static final int MAX_TEXT_LENGTH = 500;

	public static final int MIN_OPTIONS = 2;

	public static final int MAX_OPTIONS = 5;

	public static final int MAX_GAPS = 25;

	public static final int MAX_OPTION_LENGTH = 100;

	@Override
	public String code() {
		return "dropdown";
	}

	@Override
	public Class<DropdownPayload> payloadClass() {
		return DropdownPayload.class;
	}

	@Override
	public Object studentView(DropdownPayload payload) {
		if (payload == null || payload.segments() == null || payload.segments().isEmpty()) {
			throw corrupt();
		}
		List<StudentSegment> segments = payload.segments().stream()
				.map(this::studentSegment)
				.toList();
		return new StudentView(segments);
	}

	private StudentSegment studentSegment(DropdownSegment segment) {
		if (segment == null) {
			throw corrupt();
		}
		String type = segment.type();
		if (TEXT.equals(type) && segment.text() != null) {
			return new TextView(segment.text());
		}
		if (GAP.equals(type) && isCorrectGap(segment)) {
			return new GapView(List.copyOf(segment.options()));
		}
		throw corrupt();
	}

	private boolean isCorrectGap(DropdownSegment gap) {
		List<String> options = gap.options();
		if (options == null || options.size() < MIN_OPTIONS || options.stream().anyMatch(Objects::isNull)) {
			return false;
		}
		Integer correct = gap.correct();
		return correct != null && correct >= 0 && correct < options.size();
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
	public AnswerValidation validateAnswer(DropdownPayload payload, JsonNode body, AnswerContext context) {
		List<DropdownSegment> gaps = gaps(payload);
		return ChoiceAnswerBody.validate(body, gaps.size(), (unit, element) -> {
			if (!ChoiceAnswerBody.isInt(element)) {
				return FieldErrorCodes.INVALID_TYPE;
			}
			int index = element.asInt();
			return index < 0 || index >= gaps.get(unit).options().size() ? FieldErrorCodes.INVALID_FORMAT : null;
		});
	}

	@Override
	public AnswerResult check(DropdownPayload payload, JsonNode answer, AnswerContext context) {
		return ChoiceAnswerBody.overall(marks(payload, answer, context));
	}

	@Override
	public List<AnswerResult> marks(DropdownPayload payload, JsonNode answer, AnswerContext context) {
		List<DropdownSegment> gaps = gaps(payload);
		List<AnswerResult> marks = new ArrayList<>();
		for (int i = 0; i < gaps.size(); i++) {
			JsonNode chosen = ChoiceAnswerBody.element(answer, i);
			boolean correct = chosen != null && chosen.asInt() == gaps.get(i).correct();
			marks.add(correct ? AnswerResult.CORRECT : AnswerResult.WRONG);
		}
		return marks;
	}

	@Override
	public List<List<String>> acceptedAnswers(DropdownPayload payload, JsonNode answer) {
		return gaps(payload).stream()
				.map(gap -> List.of(gap.options().get(gap.correct())))
				.toList();
	}

	@Override
	public int unitOptions(DropdownPayload payload, int unit) {
		return gaps(payload).get(unit).options().size();
	}

	/** The gaps of a stored payload in order; a payload that the validation would have refused is corrupt. */
	private List<DropdownSegment> gaps(DropdownPayload payload) {
		if (payload == null || payload.segments() == null || payload.segments().isEmpty()) {
			throw corruptStored();
		}
		List<DropdownSegment> gaps = new ArrayList<>();
		for (DropdownSegment segment : payload.segments()) {
			if (segment == null) {
				throw corruptStored();
			}
			if (GAP.equals(segment.type()) && isCorrectGap(segment)) {
				gaps.add(segment);
			}
			else if (!TEXT.equals(segment.type()) || segment.text() == null) {
				throw corruptStored();
			}
		}
		if (gaps.isEmpty()) {
			throw corruptStored();
		}
		return gaps;
	}

	private IllegalStateException corruptStored() {
		return new IllegalStateException("Corrupt stored dropdown payload");
	}

	private IllegalStateException corrupt() {
		return new IllegalStateException("Cannot build a student view for a corrupt dropdown payload");
	}

	record StudentView(
			List<StudentSegment> segments) {
	}

	sealed interface StudentSegment permits TextView, GapView {
	}

	record TextView(
			String text) implements StudentSegment {

		@JsonProperty(value = "type", index = 0)
		public String type() {
			return TEXT;
		}
	}

	record GapView(
			List<String> options) implements StudentSegment {

		@JsonProperty(value = "type", index = 0)
		public String type() {
			return GAP;
		}
	}

	@Override
	public List<FieldErrorDetail> extraChecks(DropdownPayload payload) {
		List<FieldErrorDetail> limitErrors = checkLimits(payload);
		if (!limitErrors.isEmpty()) {
			return limitErrors;
		}
		List<FieldErrorDetail> errors = new ArrayList<>();
		int gaps = 0;
		boolean previousIsText = false;
		for (int i = 0; i < payload.segments().size(); i++) {
			DropdownSegment segment = payload.segments().get(i);
			String path = "segments[" + i + "]";
			if (segment == null) {
				errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
				previousIsText = false;
				continue;
			}
			String type = segment.type();
			checkType(type, path, errors);
			if (GAP.equals(type)) {
				gaps++;
				checkGap(segment, path, errors);
			}
			boolean isText = TEXT.equals(type);
			if (isText) {
				checkText(segment, path, previousIsText, errors);
			}
			previousIsText = isText;
		}
		checkGapCount(gaps, errors);
		return errors;
	}

	private List<FieldErrorDetail> checkLimits(DropdownPayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		int gaps = 0;
		for (int i = 0; i < payload.segments().size(); i++) {
			DropdownSegment segment = payload.segments().get(i);
			if (segment == null || !GAP.equals(segment.type())) {
				continue;
			}
			gaps++;
			checkOptionLengths(segment.options(), "segments[" + i + "]", errors);
		}
		if (gaps > MAX_GAPS) {
			errors.add(new FieldErrorDetail("segments", FieldErrorCodes.TOO_LONG));
		}
		return errors;
	}

	private void checkOptionLengths(List<String> options, String path, List<FieldErrorDetail> errors) {
		if (options == null) {
			return;
		}
		for (int j = 0; j < options.size(); j++) {
			String option = options.get(j);
			if (option != null && option.length() > MAX_OPTION_LENGTH) {
				errors.add(new FieldErrorDetail(path + ".options[" + j + "]", FieldErrorCodes.TOO_LONG));
			}
		}
	}

	private void checkType(String type, String path, List<FieldErrorDetail> errors) {
		if (type == null || type.isBlank()) {
			errors.add(new FieldErrorDetail(path + ".type", FieldErrorCodes.REQUIRED));
		}
		else if (!TEXT.equals(type) && !GAP.equals(type)) {
			errors.add(new FieldErrorDetail(path + ".type", FieldErrorCodes.INVALID_FORMAT));
		}
	}

	private void checkGapCount(int gaps, List<FieldErrorDetail> errors) {
		if (gaps == 0) {
			errors.add(new FieldErrorDetail("segments", FieldErrorCodes.REQUIRED));
		}
	}

	private void checkText(DropdownSegment segment, String path, boolean previousIsText,
			List<FieldErrorDetail> errors) {
		if (segment.text() == null || segment.text().isEmpty()) {
			errors.add(new FieldErrorDetail(path + ".text", FieldErrorCodes.REQUIRED));
		}
		if (segment.options() != null) {
			errors.add(new FieldErrorDetail(path + ".options", FieldErrorCodes.UNKNOWN_FIELD));
		}
		if (segment.correct() != null) {
			errors.add(new FieldErrorDetail(path + ".correct", FieldErrorCodes.UNKNOWN_FIELD));
		}
		if (previousIsText) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
		}
	}

	private void checkGap(DropdownSegment segment, String path, List<FieldErrorDetail> errors) {
		if (segment.text() != null) {
			errors.add(new FieldErrorDetail(path + ".text", FieldErrorCodes.UNKNOWN_FIELD));
		}
		boolean optionsValid = checkOptions(segment.options(), path, errors);
		Integer correct = segment.correct();
		if (correct == null) {
			errors.add(new FieldErrorDetail(path + ".correct", FieldErrorCodes.REQUIRED));
		}
		else if (optionsValid && (correct < 0 || correct >= segment.options().size())) {
			errors.add(new FieldErrorDetail(path + ".correct", FieldErrorCodes.INVALID_FORMAT));
		}
	}

	/** Returns true when the options are present and have no error. */
	private boolean checkOptions(List<String> options, String path, List<FieldErrorDetail> errors) {
		if (options == null) {
			errors.add(new FieldErrorDetail(path + ".options", FieldErrorCodes.REQUIRED));
			return false;
		}
		boolean valid = true;
		Set<String> seen = new HashSet<>();
		for (int j = 0; j < options.size(); j++) {
			String option = options.get(j);
			String optionPath = path + ".options[" + j + "]";
			if (option == null || option.isBlank()) {
				errors.add(new FieldErrorDetail(optionPath, FieldErrorCodes.REQUIRED));
				valid = false;
			}
			else if (!seen.add(option)) {
				errors.add(new FieldErrorDetail(optionPath, FieldErrorCodes.INVALID_FORMAT));
				valid = false;
			}
		}
		return valid;
	}
}
