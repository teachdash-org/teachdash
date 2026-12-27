package com.teachdash.answers.domain;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.teachdash.items.domain.AnswerText;
import com.teachdash.items.domain.ItemType;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;

/**
 * Reads an unfinished answer on its raw JSON. The value is not validated, so the item type cannot read its units.
 * {@code type} is the code of the item type.
 */
final class UnfinishedValue {

	/** One unit of a value; {@code key} is null for an element of a sort column that is no word. */
	record Part(
			String key,
			boolean empty,
			boolean equalsStored) {
	}

	// Postgres writes a number out in full, and a much longer one than this is not read back.
	private static final int MAX_NUMBER_DIGITS = 990;

	// A number is short in a body and long in a read, so the limit per number does not limit a value.
	private static final long MAX_TOTAL_DIGITS = 65_536;

	// A valid answer has 2 levels; the writer of a response has a limit of its own, and a read adds to the depth.
	private static final int MAX_LEVELS = 32;

	private UnfinishedValue() {
	}

	/**
	 * Whether the value can be stored and read back: no NUL, no lone surrogate, no number out of range, not nested too
	 * deep, not too long with its numbers written out.
	 */
	static boolean storable(JsonNode value) {
		return digitsLeft(value, 1, MAX_TOTAL_DIGITS) >= 0;
	}

	/** What the numbers of the value leave of {@code left}; negative when the value cannot be stored. */
	private static long digitsLeft(JsonNode value, int level, long left) {
		if (value.isString()) {
			return AnswerText.hasForbiddenCharacter(value.asString()) ? -1 : left;
		}
		if (value.isFloatingPointNumber()) {
			boolean readable = Double.isFinite(value.asDouble(Double.NaN))
					&& digits(value.decimalValue()) <= MAX_NUMBER_DIGITS;
			return readable ? left - digits(value.decimalValue()) : -1;
		}
		if (value.isNumber()) {
			return left - digits(value.decimalValue());
		}
		if (value.isContainer() && level > MAX_LEVELS) {
			return -1;
		}
		if (value.isObject() && value.propertyNames().stream().anyMatch(AnswerText::hasForbiddenCharacter)) {
			return -1;
		}
		long rest = left;
		for (JsonNode element : value.values()) {
			rest = digitsLeft(element, level + 1, rest);
			if (rest < 0) {
				break;
			}
		}
		return rest;
	}

	/** The digits of the number written without an exponent. */
	private static long digits(BigDecimal number) {
		return Math.max((long) number.precision() - number.scale(), 1) + Math.max(number.scale(), 0);
	}

	static boolean nothingFilled(String type, JsonNode value) {
		if (value.isArray() && !value.isEmpty()) {
			return value.valueStream().allMatch(unit -> emptyUnit(type, unit));
		}
		return empty(value);
	}

	/**
	 * The value with each empty unit in the form that its type accepts; a value that is no list of units is returned
	 * as it is.
	 */
	static JsonNode normalised(ItemType<?> type, JsonNode value) {
		if (!value.isArray()) {
			return value;
		}
		if ("sort".equals(type.code())) {
			ArrayNode columns = JsonNodeFactory.instance.arrayNode();
			value.forEach(column -> columns.add(withoutEmptyWords(column)));
			return columns;
		}
		Set<String> empty = IntStream.range(0, value.size())
				.filter(i -> emptyUnit(type.code(), value.get(i)))
				.mapToObj(Integer::toString)
				.collect(Collectors.toSet());
		return type.emptied(value, empty);
	}

	/** A column of sort stays a list or becomes null. */
	private static JsonNode withoutEmptyWords(JsonNode column) {
		if (!column.isArray()) {
			return empty(column) ? JsonNodeFactory.instance.nullNode() : column;
		}
		ArrayNode words = JsonNodeFactory.instance.arrayNode();
		column.values().stream().filter(word -> !empty(word)).forEach(words::add);
		return words;
	}

	/** Null, blank text, an empty array, or an array of only such. */
	static boolean empty(JsonNode value) {
		if (value.isString()) {
			return AnswerText.isBlank(value.asString());
		}
		if (value.isArray()) {
			return value.valueStream().allMatch(UnfinishedValue::empty);
		}
		return value.isNull();
	}

	/**
	 * A test question with nothing chosen is a value. That holds for every question, so that a save says nothing
	 * about the answer key.
	 */
	private static boolean emptyUnit(String type, JsonNode unit) {
		boolean nothingChosen = "test".equals(type) && unit.isArray() && unit.isEmpty();
		return !nothingChosen && empty(unit);
	}

	/** Whether the units of the value can be told apart: {@code elements} is the length of a valid answer. */
	static boolean hasShape(String type, JsonNode value, int elements) {
		if (!value.isArray() || value.size() != elements) {
			return false;
		}
		return !"sort".equals(type) || value.valueStream().allMatch(column -> column.isArray() || empty(column));
	}

	/**
	 * The units of a value of the right shape, against the stored value of the same content, or null. A unit of sort
	 * is a word, any other one is an element.
	 */
	static List<Part> parts(String type, JsonNode value, JsonNode stored) {
		if (!"sort".equals(type)) {
			return IntStream.range(0, value.size())
					.mapToObj(i -> new Part(Integer.toString(i), emptyUnit(type, value.get(i)),
							stored != null && value.get(i).equals(stored.get(i))))
					.toList();
		}
		List<Part> words = new ArrayList<>();
		for (int i = 0; i < value.size(); i++) {
			JsonNode storedColumn = stored == null ? null : stored.get(i);
			for (JsonNode word : value.get(i).values()) {
				if (empty(word)) {
					continue;
				}
				boolean placed = word.isString() && storedColumn != null
						&& storedColumn.valueStream().anyMatch(word::equals);
				words.add(new Part(word.isString() ? word.asString() : null, false, placed));
			}
		}
		return words;
	}
}
