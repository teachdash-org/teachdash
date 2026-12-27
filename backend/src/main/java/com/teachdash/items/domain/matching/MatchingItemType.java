package com.teachdash.items.domain.matching;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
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
public class MatchingItemType implements ItemType<MatchingPayload> {

	private static final int MAX_LEFT_LENGTH = 100;

	private static final int MAX_RIGHT_LENGTH = 500;

	@Override
	public String code() {
		return "matching";
	}

	@Override
	public Class<MatchingPayload> payloadClass() {
		return MatchingPayload.class;
	}

	@Override
	public Object studentView(MatchingPayload payload) {
		if (payload == null) {
			throw new IllegalStateException("Cannot build a student view for a corrupt matching payload");
		}
		if (payload.pairs() == null) {
			throw new IllegalStateException("Cannot build a student view for a matching payload without pairs");
		}
		List<String> lefts = new ArrayList<>();
		List<String> rights = new ArrayList<>();
		for (MatchingPair pair : payload.pairs()) {
			requireComplete(pair);
			lefts.add(pair.left());
			rights.add(pair.right());
		}
		for (String extra : extraRights(payload)) {
			if (extra == null) {
				throw new IllegalStateException("Cannot build a student view for a null extra right");
			}
			rights.add(extra);
		}
		return new StudentView(lefts, shuffledRights(lefts, rights));
	}

	private void requireComplete(MatchingPair pair) {
		if (pair == null || pair.left() == null || pair.right() == null) {
			throw new IllegalStateException("Cannot build a student view for an incomplete matching pair");
		}
	}

	private List<String> extraRights(MatchingPayload payload) {
		return payload.extraRights() == null ? List.of() : payload.extraRights();
	}

	/**
	 * {@code rights} holds the rights of the pairs and the extra rights together. The seed depends only on the sorted
	 * values, not on which right belongs to which left or which is extra, so the view cannot tell them apart.
	 */
	private List<String> shuffledRights(List<String> lefts, List<String> rights) {
		List<String> shuffled = sorted(rights);
		Collections.shuffle(shuffled, new Random(seed(lefts, rights)));
		return shuffled;
	}

	private long seed(List<String> lefts, List<String> rights) {
		List<String> values = sorted(lefts);
		values.addAll(sorted(rights));
		return String.join("\u0000", values).hashCode();
	}

	private List<String> sorted(List<String> values) {
		List<String> copy = new ArrayList<>(values);
		Collections.sort(copy);
		return copy;
	}

	@Override
	public List<FieldErrorDetail> extraChecks(MatchingPayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		Set<String> seenLefts = new HashSet<>();
		Set<String> seenRights = new HashSet<>();
		for (int i = 0; i < payload.pairs().size(); i++) {
			MatchingPair pair = payload.pairs().get(i);
			String path = "pairs[" + i + "]";
			if (pair == null) {
				errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
				continue;
			}
			checkValue(pair.left(), path + ".left", MAX_LEFT_LENGTH, seenLefts, errors);
			checkValue(pair.right(), path + ".right", MAX_RIGHT_LENGTH, seenRights, errors);
		}
		// After the pairs, so that an extra repeating a right is the one reported.
		List<String> extras = extraRights(payload);
		for (int i = 0; i < extras.size(); i++) {
			checkValue(extras.get(i), "extraRights[" + i + "]", MAX_RIGHT_LENGTH, seenRights, errors);
		}
		return errors;
	}

	/** A value with its own error is not added to the seen set, so it is not compared. */
	private void checkValue(String value, String path, int maxLength, Set<String> seen,
			List<FieldErrorDetail> errors) {
		if (value == null || value.isBlank()) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
		}
		else if (value.length() > maxLength) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.TOO_LONG));
		}
		else if (!seen.add(value)) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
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
	public AnswerValidation validateAnswer(MatchingPayload payload, JsonNode body, AnswerContext context) {
		List<MatchingPair> pairs = storedPairs(payload);
		Set<String> rights = new HashSet<>();
		pairs.forEach(pair -> rights.add(pair.right()));
		rights.addAll(extraRights(payload));
		return ChoiceAnswerBody.validate(body, pairs.size(), (unit, element) -> {
			if (!element.isString()) {
				return FieldErrorCodes.INVALID_TYPE;
			}
			return rights.contains(element.asString()) ? null : FieldErrorCodes.INVALID_FORMAT;
		});
	}

	@Override
	public List<FieldErrorDetail> usedOnceErrors(Map<String, JsonNode> values, Collection<JsonNode> held) {
		Set<JsonNode> used = new HashSet<>(held);
		List<FieldErrorDetail> errors = new ArrayList<>();
		values.forEach((key, value) -> {
			if (!used.add(value)) {
				errors.add(new FieldErrorDetail("answer[" + key + "]", FieldErrorCodes.INVALID_FORMAT));
			}
		});
		return errors;
	}

	@Override
	public int unitOptions(MatchingPayload payload, int unit) {
		return storedPairs(payload).size() + extraRights(payload).size();
	}

	@Override
	public AnswerResult check(MatchingPayload payload, JsonNode answer, AnswerContext context) {
		return ChoiceAnswerBody.overall(marks(payload, answer, context));
	}

	@Override
	public List<AnswerResult> marks(MatchingPayload payload, JsonNode answer, AnswerContext context) {
		List<MatchingPair> pairs = storedPairs(payload);
		requireList(answer);
		List<AnswerResult> marks = new ArrayList<>();
		for (int i = 0; i < pairs.size(); i++) {
			JsonNode given = ChoiceAnswerBody.element(answer, i);
			boolean correct = given != null && given.isString() && given.asString().equals(pairs.get(i).right());
			marks.add(correct ? AnswerResult.CORRECT : AnswerResult.WRONG);
		}
		return marks;
	}

	@Override
	public List<List<String>> acceptedAnswers(MatchingPayload payload, JsonNode answer) {
		List<MatchingPair> pairs = storedPairs(payload);
		requireList(answer);
		return pairs.stream()
				.map(pair -> List.of(pair.right()))
				.toList();
	}

	/** The pairs of a stored payload; a payload that the validation would have refused is corrupt. */
	private List<MatchingPair> storedPairs(MatchingPayload payload) {
		if (payload == null || payload.pairs() == null
				|| payload.pairs().size() < MatchingPayload.MIN_PAIRS
				|| payload.pairs().size() > MatchingPayload.MAX_PAIRS) {
			throw corruptStored();
		}
		for (MatchingPair pair : payload.pairs()) {
			if (pair == null || pair.left() == null || pair.right() == null) {
				throw corruptStored();
			}
		}
		return payload.pairs();
	}

	private void requireList(JsonNode answer) {
		if (answer == null || !answer.isArray()) {
			throw corruptStored();
		}
	}

	private IllegalStateException corruptStored() {
		return new IllegalStateException("Corrupt stored matching payload or answer");
	}

	record StudentView(
			List<String> left,
			List<String> right) {
	}
}
