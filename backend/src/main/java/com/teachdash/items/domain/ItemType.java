package com.teachdash.items.domain;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;

import com.teachdash.common.FieldErrorDetail;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;

public interface ItemType<P> {

	String code();

	Class<P> payloadClass();

	Object studentView(P payload);

	default List<FieldErrorDetail> extraChecks(P payload) {
		return List.of();
	}

	/**
	 * Checks that depend on the course of the item; {@code targetCourse} says that it has a target language. Unlike
	 * {@link #extraChecks} they are reported together with the bean violations, so {@code payload} may break those.
	 */
	default List<FieldErrorDetail> courseChecks(P payload, boolean targetCourse) {
		return List.of();
	}

	default List<MediaRef> mediaRefs(P payload) {
		return List.of();
	}

	/** The kind of media file the item references; used only when mediaRefs is not empty. */
	default String mediaKind() {
		return null;
	}

	/** Whether a student can answer an item of this type. */
	default boolean answerable() {
		return false;
	}

	/** Whether an answer of this type links answer files. */
	default boolean linksFiles() {
		return false;
	}

	/** Whether the check compares text, so the submit loads the course languages for the answer normalisation. */
	default boolean comparesText() {
		return false;
	}

	/**
	 * Validates the raw JSON body of a submit against the stored payload and returns the answer value to store
	 * together with the errors, in any order: the service sorts them. A missing or null body is a null or missing
	 * node. The value is used only when there are no errors.
	 */
	default AnswerValidation validateAnswer(P payload, JsonNode body, AnswerContext context) {
		throw new UnsupportedOperationException("Not answerable: " + code());
	}

	/** The result for a value returned by {@link #validateAnswer} without errors. */
	default AnswerResult check(P payload, JsonNode answer, AnswerContext context) {
		throw new UnsupportedOperationException("Not answerable: " + code());
	}

	/** The media ids a stored answer value references; used to link answer files to the answer. */
	default List<UUID> answerMediaIds(JsonNode answer) {
		return List.of();
	}

	/**
	 * The accepted answers of an answered item as one list of strings per gap, or null for a type without a
	 * projection and for a payload that is not checked automatically.
	 */
	default List<List<String>> acceptedAnswers(P payload, JsonNode answer) {
		return null;
	}

	/** The default of the type; for an item or an answer ask {@link #autoChecked(Object) autoChecked(payload)}. */
	default boolean autoChecked() {
		return false;
	}

	/** Whether the answers of an item with this payload are checked automatically. */
	default boolean autoChecked(P payload) {
		return autoChecked();
	}

	/**
	 * The result of each unit of the answer, or null for a type without units and for a payload that is not checked
	 * automatically.
	 */
	default List<AnswerResult> marks(P payload, JsonNode answer, AnswerContext context) {
		return null;
	}

	/** The unit key of each of the {@code count} elements of {@link #marks} of this answer. */
	default List<String> markedKeys(P payload, JsonNode answer, int count) {
		return IntStream.range(0, count).mapToObj(Integer::toString).toList();
	}

	/**
	 * All units of an answer, a null answer being one with every unit empty, or null where
	 * {@link #acceptedAnswers} is null. The default serves the types whose answer is one element per unit.
	 */
	default List<Unit> units(P payload, JsonNode answer, AnswerContext context) {
		List<List<String>> accepted = acceptedAnswers(payload,
				answer != null ? answer : JsonNodeFactory.instance.arrayNode());
		if (accepted == null) {
			return null;
		}
		JsonNode values = answer;
		if (values == null) {
			ArrayNode empty = JsonNodeFactory.instance.arrayNode();
			accepted.forEach(unit -> empty.addNull());
			values = empty;
		}
		List<AnswerResult> marks = marks(payload, values, context);
		List<Unit> units = new ArrayList<>();
		for (int i = 0; i < accepted.size(); i++) {
			JsonNode value = ChoiceAnswerBody.element(values, i);
			if (value != null && emptyUnit(payload, i, value, marks.get(i))) {
				value = null;
			}
			units.add(new Unit(Integer.toString(i), value, marks.get(i), accepted.get(i), unitOptions(payload, i)));
		}
		return units;
	}

	/** {@link Unit#options} of the unit at this index. */
	default int unitOptions(P payload, int unit) {
		return 0;
	}

	/** Whether an element that is not null leaves the unit empty: blank text, unless the check accepts it. */
	default boolean emptyUnit(P payload, int unit, JsonNode value, AnswerResult mark) {
		return value.isString() && AnswerText.isBlank(value.asString()) && mark != AnswerResult.CORRECT;
	}

	/** Whether two values of one unit, both not empty, are the same answer. */
	default boolean sameValue(JsonNode sent, JsonNode stored) {
		return sent.equals(stored);
	}

	/** The sent value of an answer with the value of each unit named in {@code instead} replaced. */
	default JsonNode merge(P payload, JsonNode sent, Map<String, JsonNode> instead) {
		ArrayNode merged = (ArrayNode) sent.deepCopy();
		instead.forEach((key, value) -> merged.set(Integer.parseInt(key), value));
		return merged;
	}

	/** A copy of the value of an answer, well formed or not, with the units of these keys left empty. */
	default JsonNode emptied(JsonNode value, Set<String> units) {
		ArrayNode result = (ArrayNode) value.deepCopy();
		units.forEach(key -> result.setNull(Integer.parseInt(key)));
		return result;
	}

	/**
	 * The errors of values that may be used only once: {@code values} by unit key, {@code held} the values that
	 * other units keep.
	 */
	default List<FieldErrorDetail> usedOnceErrors(Map<String, JsonNode> values, Collection<JsonNode> held) {
		return List.of();
	}
}
