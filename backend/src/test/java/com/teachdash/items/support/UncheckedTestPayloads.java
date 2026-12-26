package com.teachdash.items.support;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.questionWith;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Builders of unchecked test-item payloads (item-test R5). They are JSON maps, not {@code TestPayload}, so a test
 * can insert an unchecked item directly into the database.
 */
public final class UncheckedTestPayloads {

	private UncheckedTestPayloads() {
	}

	/** The free-day question in English: five options, none correct, several may be selected; no {@code unchecked}. */
	public static Map<String, Object> freeDayEnglish() {
		return freeDay("What do you like to do on a free day?", "read", "cook", "walk", "paint", "sleep");
	}

	/** The free-day question in Russian, as {@link #freeDayEnglish}. */
	public static Map<String, Object> freeDayRussian() {
		return freeDay("Как вы проводите свободный день?", "читаю", "готовлю", "гуляю", "рисую", "сплю");
	}

	/** A copy of the payload with {@code "unchecked"} set to the value (null is sent as a JSON null). */
	public static Map<String, Object> withUnchecked(Map<String, Object> payload, Boolean unchecked) {
		Map<String, Object> copy = new LinkedHashMap<>(payload);
		copy.put("unchecked", unchecked);
		return copy;
	}

	/** A copy of the payload with {@code "unchecked": true}. */
	public static Map<String, Object> unchecked(Map<String, Object> payload) {
		return withUnchecked(payload, true);
	}

	private static Map<String, Object> freeDay(String text, String... options) {
		return ChoicePayloads.payload(questionWith(text, true,
				Arrays.stream(options).map(name -> option(name, false)).toArray()));
	}
}
