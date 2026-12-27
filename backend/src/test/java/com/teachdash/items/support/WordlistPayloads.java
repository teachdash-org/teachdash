package com.teachdash.items.support;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import tools.jackson.databind.json.JsonMapper;

/** Builders of wordlist payloads for the tests. */
public final class WordlistPayloads {

	public static final String EMOJI = "😀";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private WordlistPayloads() {
	}

	public static String json(Object value) {
		return JSON.writeValueAsString(value);
	}

	/** A row with the word and the translation. */
	public static Map<String, Object> row(String word, String translation) {
		Map<String, Object> row = new LinkedHashMap<>();
		row.put("word", word);
		row.put("translation", translation);
		return row;
	}

	/** A payload with the translation language and the rows. */
	@SafeVarargs
	public static Map<String, Object> payload(String translationLanguage, Map<String, Object>... rows) {
		return payload(translationLanguage, new ArrayList<>(Arrays.asList(rows)));
	}

	public static Map<String, Object> payload(String translationLanguage, List<?> words) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("translationLanguage", translationLanguage);
		payload.put("words", words);
		return payload;
	}

	/** A payload with the rows only, without the property {@code translationLanguage}. */
	@SafeVarargs
	public static Map<String, Object> words(Map<String, Object>... rows) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("words", new ArrayList<>(Arrays.asList(rows)));
		return payload;
	}

	/** A list that may hold null elements. */
	public static List<Object> list(Object... elements) {
		return new ArrayList<>(Arrays.asList(elements));
	}

	/** The rows "word 1" to "word n" with a Russian translation, or the Russian "слово i" with an English one. */
	public static List<Object> rows(int count, boolean russian) {
		List<Object> rows = new ArrayList<>();
		for (int i = 1; i <= count; i++) {
			rows.add(russian ? row("слово " + i, "word " + i) : row("word " + i, "слово " + i));
		}
		return rows;
	}
}
