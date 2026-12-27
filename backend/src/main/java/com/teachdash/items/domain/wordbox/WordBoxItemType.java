package com.teachdash.items.domain.wordbox;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerText;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ChoiceAnswerBody;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.normalise.CourseNormalisation;

import tools.jackson.databind.JsonNode;

@Component
public class WordBoxItemType implements ItemType<WordBoxPayload> {

	private static final String TEXT = "text";

	private static final String GAP = "gap";

	private static final int MAX_GAPS = 25;

	private static final int MAX_WORD_LENGTH = 100;

	@Override
	public String code() {
		return "gap-fill-word-box";
	}

	@Override
	public Class<WordBoxPayload> payloadClass() {
		return WordBoxPayload.class;
	}

	@Override
	public Object studentView(WordBoxPayload payload) {
		if (payload == null) {
			throw new IllegalStateException("Cannot build a student view for a corrupt word-box payload");
		}
		if (payload.segments() == null || payload.segments().isEmpty()) {
			throw new IllegalStateException("Cannot build a student view for a word-box item without segments");
		}
		List<StudentSegment> segments = payload.segments().stream()
				.map(this::studentSegment)
				.toList();
		return new StudentView(segments, wordBox(payload));
	}

	private StudentSegment studentSegment(WordBoxSegment segment) {
		if (segment == null) {
			throw new IllegalStateException("Cannot build a student view for a null word-box segment");
		}
		String type = segment.type();
		if (TEXT.equals(type) && segment.text() != null) {
			return new TextView(segment.text());
		}
		if (GAP.equals(type) && segment.answer() != null) {
			return new GapView();
		}
		throw new IllegalStateException("Cannot build a student view for a word-box segment of an unknown type");
	}

	private List<String> wordBox(WordBoxPayload payload) {
		List<String> words = new ArrayList<>();
		for (WordBoxSegment segment : payload.segments()) {
			if (GAP.equals(segment.type())) {
				words.add(segment.answer());
			}
		}
		if (payload.extraWords() != null) {
			payload.extraWords().forEach(word -> words.add(requireWord(word)));
		}
		Collections.sort(words);
		long seed = String.join("\u0000", words).hashCode();
		Collections.shuffle(words, new Random(seed));
		return words;
	}

	private String requireWord(String word) {
		if (word == null) {
			throw new IllegalStateException("Cannot build a word box with a null word");
		}
		return word;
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
	public boolean comparesText() {
		return true;
	}

	@Override
	public AnswerValidation validateAnswer(WordBoxPayload payload, JsonNode body, AnswerContext context) {
		return ChoiceAnswerBody.validate(body, gaps(payload).size(), (unit, element) -> elementError(element));
	}

	private static String elementError(JsonNode element) {
		if (!element.isString()) {
			return FieldErrorCodes.INVALID_TYPE;
		}
		String text = element.asString();
		if (text.length() > MAX_WORD_LENGTH) {
			return FieldErrorCodes.TOO_LONG;
		}
		return AnswerText.hasForbiddenCharacter(text) ? FieldErrorCodes.INVALID_FORMAT : null;
	}

	@Override
	public AnswerResult check(WordBoxPayload payload, JsonNode answer, AnswerContext context) {
		return ChoiceAnswerBody.overall(marks(payload, answer, context));
	}

	@Override
	public List<AnswerResult> marks(WordBoxPayload payload, JsonNode answer, AnswerContext context) {
		List<String> gaps = gaps(payload);
		CourseNormalisation normalisation = context.normalisation();
		if (normalisation == null) {
			throw new IllegalStateException(
					"Item type gap-fill-word-box compares text but the answer context has no normalisation");
		}
		List<AnswerResult> marks = new ArrayList<>();
		for (int i = 0; i < gaps.size(); i++) {
			marks.add(mark(gaps.get(i), ChoiceAnswerBody.element(answer, i), normalisation));
		}
		return marks;
	}

	private static AnswerResult mark(String gap, JsonNode given, CourseNormalisation normalisation) {
		if (given == null || !given.isString() || AnswerText.isBlank(given.asString())) {
			return AnswerResult.WRONG;
		}
		boolean same = AnswerText.sameNormalised(normalisation, gap, given.asString());
		return same ? AnswerResult.CORRECT : AnswerResult.WRONG;
	}

	@Override
	public List<List<String>> acceptedAnswers(WordBoxPayload payload, JsonNode answer) {
		return gaps(payload).stream()
				.map(List::of)
				.toList();
	}

	@Override
	public int unitOptions(WordBoxPayload payload, int unit) {
		Set<String> words = new HashSet<>(gaps(payload));
		if (payload.extraWords() != null) {
			words.addAll(payload.extraWords());
		}
		return words.size();
	}

	/** The gap words of a stored payload in order; a payload without gaps is corrupt. */
	private static List<String> gaps(WordBoxPayload payload) {
		if (payload == null || payload.segments() == null) {
			throw new IllegalStateException("Corrupt word-box payload");
		}
		List<String> gaps = new ArrayList<>();
		for (WordBoxSegment segment : payload.segments()) {
			if (segment == null) {
				throw new IllegalStateException("Corrupt word-box payload");
			}
			if (GAP.equals(segment.type())) {
				if (segment.answer() == null) {
					throw new IllegalStateException("Corrupt word-box payload");
				}
				gaps.add(segment.answer());
			}
		}
		if (gaps.isEmpty()) {
			throw new IllegalStateException("Corrupt word-box payload");
		}
		return gaps;
	}

	@Override
	public List<FieldErrorDetail> extraChecks(WordBoxPayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		int gaps = 0;
		boolean previousIsText = false;
		for (int i = 0; i < payload.segments().size(); i++) {
			WordBoxSegment segment = payload.segments().get(i);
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
		checkExtraWords(payload, errors);
		return errors;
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
		else if (gaps > MAX_GAPS) {
			errors.add(new FieldErrorDetail("segments", FieldErrorCodes.TOO_LONG));
		}
	}

	private void checkText(WordBoxSegment segment, String path, boolean previousIsText, List<FieldErrorDetail> errors) {
		if (segment.text() == null || segment.text().isEmpty()) {
			errors.add(new FieldErrorDetail(path + ".text", FieldErrorCodes.REQUIRED));
		}
		if (segment.answer() != null) {
			errors.add(new FieldErrorDetail(path + ".answer", FieldErrorCodes.UNKNOWN_FIELD));
		}
		if (previousIsText) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
		}
	}

	private void checkGap(WordBoxSegment segment, String path, List<FieldErrorDetail> errors) {
		if (segment.text() != null) {
			errors.add(new FieldErrorDetail(path + ".text", FieldErrorCodes.UNKNOWN_FIELD));
		}
		checkWord(segment.answer(), path + ".answer", errors);
	}

	private boolean checkWord(String word, String path, List<FieldErrorDetail> errors) {
		if (word == null || word.isBlank()) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
			return false;
		}
		if (word.length() > MAX_WORD_LENGTH) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.TOO_LONG));
			return false;
		}
		return true;
	}

	private void checkExtraWords(WordBoxPayload payload, List<FieldErrorDetail> errors) {
		if (payload.extraWords() == null) {
			return;
		}
		Set<String> taken = answers(payload);
		for (int i = 0; i < payload.extraWords().size(); i++) {
			String word = payload.extraWords().get(i);
			String path = "extraWords[" + i + "]";
			if (checkWord(word, path, errors) && !taken.add(word)) {
				errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
			}
		}
	}

	private Set<String> answers(WordBoxPayload payload) {
		Set<String> answers = new HashSet<>();
		for (WordBoxSegment segment : payload.segments()) {
			if (segment != null && GAP.equals(segment.type()) && segment.answer() != null) {
				answers.add(segment.answer());
			}
		}
		return answers;
	}

	record StudentView(
			List<StudentSegment> segments,
			List<String> wordBox) {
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
}
