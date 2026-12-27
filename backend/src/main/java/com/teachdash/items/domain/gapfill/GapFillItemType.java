package com.teachdash.items.domain.gapfill;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerText;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.normalise.CourseNormalisation;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;

@Component
public class GapFillItemType implements ItemType<GapFillPayload> {

	private static final String TEXT = "text";

	private static final String GAP = "gap";

	private static final int MAX_GAPS = 25;

	private static final int MAX_ANSWER_LENGTH = 100;

	private static final int MAX_ANSWER_STRING_LENGTH = 200;

	@Override
	public String code() {
		return "gap-fill";
	}

	@Override
	public Class<GapFillPayload> payloadClass() {
		return GapFillPayload.class;
	}

	@Override
	public Object studentView(GapFillPayload payload) {
		if (payload == null || payload.segments() == null || payload.segments().isEmpty()) {
			throw corrupt();
		}
		List<StudentSegment> segments = payload.segments().stream()
				.map(this::studentSegment)
				.toList();
		return new StudentView(segments);
	}

	private StudentSegment studentSegment(GapFillSegment segment) {
		if (segment == null) {
			throw corrupt();
		}
		String type = segment.type();
		if (TEXT.equals(type) && segment.text() != null) {
			return new TextView(segment.text());
		}
		if (GAP.equals(type)) {
			return new GapView();
		}
		throw corrupt();
	}

	private IllegalStateException corrupt() {
		return new IllegalStateException("Corrupt gap-fill payload");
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

	record GapView() implements StudentSegment {

		@JsonProperty("type")
		public String type() {
			return GAP;
		}
	}

	@Override
	public boolean answerable() {
		return true;
	}

	@Override
	public boolean comparesText() {
		return true;
	}

	@Override
	public AnswerValidation validateAnswer(GapFillPayload payload, JsonNode body, AnswerContext context) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		JsonNode answer = body == null || !body.isObject() ? null : body.get("answer");
		if (answer == null || answer.isNull()) {
			errors.add(new FieldErrorDetail("answer", FieldErrorCodes.REQUIRED));
			return new AnswerValidation(null, errors);
		}
		if (!answer.isArray()) {
			errors.add(new FieldErrorDetail("answer", FieldErrorCodes.INVALID_TYPE));
			return new AnswerValidation(null, errors);
		}
		int gaps = gaps(payload).size();
		if (answer.size() < gaps) {
			errors.add(new FieldErrorDetail("answer", FieldErrorCodes.TOO_SHORT));
		}
		else if (answer.size() > gaps) {
			errors.add(new FieldErrorDetail("answer", FieldErrorCodes.TOO_LONG));
		}
		for (int i = 0; i < answer.size(); i++) {
			String code = entryError(answer.get(i));
			if (code != null) {
				errors.add(new FieldErrorDetail("answer[" + i + "]", code));
			}
		}
		return new AnswerValidation(answer, errors);
	}

	private static String entryError(JsonNode entry) {
		if (entry == null || entry.isNull()) {
			return FieldErrorCodes.REQUIRED;
		}
		if (!entry.isString()) {
			return FieldErrorCodes.INVALID_TYPE;
		}
		String text = entry.asString();
		if (text.length() > MAX_ANSWER_STRING_LENGTH) {
			return FieldErrorCodes.TOO_LONG;
		}
		return AnswerText.hasForbiddenCharacter(text) ? FieldErrorCodes.INVALID_FORMAT : null;
	}

	@Override
	public boolean autoChecked() {
		return true;
	}

	@Override
	public AnswerResult check(GapFillPayload payload, JsonNode answer, AnswerContext context) {
		List<GapFillSegment> gaps = gaps(payload);
		if (answer.size() != gaps.size()) {
			return AnswerResult.WRONG;
		}
		CourseNormalisation normalisation = normalisation(context);
		for (int i = 0; i < gaps.size(); i++) {
			if (gapResult(payload, gaps.get(i), answer.get(i), normalisation) != AnswerResult.CORRECT) {
				return AnswerResult.WRONG;
			}
		}
		return AnswerResult.CORRECT;
	}

	@Override
	public List<AnswerResult> marks(GapFillPayload payload, JsonNode answer, AnswerContext context) {
		List<GapFillSegment> gaps = storedGaps(payload);
		CourseNormalisation normalisation = normalisation(context);
		List<AnswerResult> marks = new ArrayList<>();
		for (int i = 0; i < gaps.size(); i++) {
			marks.add(gapResult(payload, gaps.get(i), answer == null ? null : answer.get(i), normalisation));
		}
		return marks;
	}

	/** An empty gap is an empty string: the validation refuses null. */
	@Override
	public JsonNode emptied(JsonNode value, Set<String> units) {
		ArrayNode result = (ArrayNode) value.deepCopy();
		units.forEach(key -> result.set(Integer.parseInt(key), JsonNodeFactory.instance.stringNode("")));
		return result;
	}

	private static CourseNormalisation normalisation(AnswerContext context) {
		CourseNormalisation normalisation = context.normalisation();
		if (normalisation == null) {
			throw new IllegalStateException(
					"Item type gap-fill compares text but the answer context has no normalisation");
		}
		return normalisation;
	}

	private static AnswerResult gapResult(GapFillPayload payload, GapFillSegment gap, JsonNode given,
			CourseNormalisation normalisation) {
		if (given == null || !given.isString()) {
			return AnswerResult.WRONG;
		}
		boolean ignorePunctuation = Boolean.TRUE.equals(payload.ignorePunctuation());
		boolean accepted = gap.answers().stream()
				.anyMatch(candidate -> ignorePunctuation
						? normalisation.normaliseIgnoringPunctuation(candidate)
								.equals(normalisation.normaliseIgnoringPunctuation(given.asString()))
						: AnswerText.sameNormalised(normalisation, candidate, given.asString()));
		return accepted ? AnswerResult.CORRECT : AnswerResult.WRONG;
	}

	@Override
	public List<List<String>> acceptedAnswers(GapFillPayload payload, JsonNode answer) {
		return storedGaps(payload).stream()
				.map(gap -> List.copyOf(gap.answers()))
				.toList();
	}

	/** The gaps of a stored payload in order; a payload that the validation would have refused is corrupt. */
	private List<GapFillSegment> storedGaps(GapFillPayload payload) {
		if (payload == null || payload.segments() == null || payload.segments().isEmpty()) {
			throw corrupt();
		}
		List<GapFillSegment> gaps = new ArrayList<>();
		for (GapFillSegment segment : payload.segments()) {
			if (segment == null) {
				throw corrupt();
			}
			if (GAP.equals(segment.type())) {
				requireAnswers(segment);
				gaps.add(segment);
			}
			else if (!TEXT.equals(segment.type())) {
				throw corrupt();
			}
		}
		return gaps;
	}

	private void requireAnswers(GapFillSegment gap) {
		if (gap.answers() == null || gap.answers().isEmpty()) {
			throw corrupt();
		}
	}

	private static List<GapFillSegment> gaps(GapFillPayload payload) {
		return payload.segments().stream().filter(segment -> GAP.equals(segment.type())).toList();
	}

	@Override
	public List<FieldErrorDetail> extraChecks(GapFillPayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		int gaps = 0;
		boolean previousIsText = false;
		for (int i = 0; i < payload.segments().size(); i++) {
			GapFillSegment segment = payload.segments().get(i);
			String path = "segments[" + i + "]";
			if (segment == null) {
				errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
				previousIsText = false;
				continue;
			}
			String type = segment.type();
			if (type == null || type.isBlank()) {
				errors.add(new FieldErrorDetail(path + ".type", FieldErrorCodes.REQUIRED));
			}
			else if (!TEXT.equals(type) && !GAP.equals(type)) {
				errors.add(new FieldErrorDetail(path + ".type", FieldErrorCodes.INVALID_FORMAT));
			}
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
		if (gaps == 0) {
			errors.add(new FieldErrorDetail("segments", FieldErrorCodes.REQUIRED));
		}
		else if (gaps > MAX_GAPS) {
			errors.add(new FieldErrorDetail("segments", FieldErrorCodes.TOO_LONG));
		}
		return errors;
	}

	private void checkText(GapFillSegment segment, String path, boolean previousIsText, List<FieldErrorDetail> errors) {
		if (segment.text() == null || segment.text().isEmpty()) {
			errors.add(new FieldErrorDetail(path + ".text", FieldErrorCodes.REQUIRED));
		}
		if (segment.answers() != null) {
			errors.add(new FieldErrorDetail(path + ".answers", FieldErrorCodes.UNKNOWN_FIELD));
		}
		if (previousIsText) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
		}
	}

	private void checkGap(GapFillSegment segment, String path, List<FieldErrorDetail> errors) {
		if (segment.text() != null) {
			errors.add(new FieldErrorDetail(path + ".text", FieldErrorCodes.UNKNOWN_FIELD));
		}
		List<String> answers = segment.answers();
		if (answers == null || answers.isEmpty()) {
			errors.add(new FieldErrorDetail(path + ".answers", FieldErrorCodes.REQUIRED));
			return;
		}
		Set<String> seen = new HashSet<>();
		for (int j = 0; j < answers.size(); j++) {
			String answer = answers.get(j);
			String answerPath = path + ".answers[" + j + "]";
			if (answer == null || answer.isBlank()) {
				errors.add(new FieldErrorDetail(answerPath, FieldErrorCodes.REQUIRED));
			}
			else if (answer.length() > MAX_ANSWER_LENGTH) {
				errors.add(new FieldErrorDetail(answerPath, FieldErrorCodes.TOO_LONG));
			}
			else if (!seen.add(answer)) {
				errors.add(new FieldErrorDetail(answerPath, FieldErrorCodes.INVALID_FORMAT));
			}
		}
	}
}
