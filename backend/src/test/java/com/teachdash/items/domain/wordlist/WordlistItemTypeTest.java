package com.teachdash.items.domain.wordlist;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** item-wordlist R2, student view. */
@JsonTest
class WordlistItemTypeTest {

	@Autowired
	private JsonMapper mapper;

	private final WordlistItemType type = new WordlistItemType();

	private static List<String> names(Class<?> record) {
		return Arrays.stream(record.getRecordComponents()).map(c -> c.getName()).toList();
	}

	@Test
	@DisplayName("[item-wordlist/R2-S3] The view is an allowlist and the serialised keys are exactly the allowed ones")
	void theViewIsAnAllowlist() {
		// given the wordlist type and two payloads
		var english = new WordlistPayload("ru",
				List.of(new WordlistWord("apple", "яблоко"), new WordlistWord("pear", "груша")));
		var russian = new WordlistPayload("en", List.of(new WordlistWord("Ёлка", "fir tree")));

		// when studentView is called with each payload and each view is serialised to JSON
		Object englishView = type.studentView(english);
		Object russianView = type.studentView(russian);
		JsonNode englishTree = mapper.readTree(mapper.writeValueAsString(englishView));
		JsonNode russianTree = mapper.readTree(mapper.writeValueAsString(russianView));

		// then each view is an instance of the allowlist record whose components are exactly translationLanguage and words
		assertThat(englishView).isInstanceOf(WordlistStudentView.class);
		assertThat(russianView).isInstanceOf(WordlistStudentView.class);
		assertThat(names(WordlistStudentView.class)).containsExactly("translationLanguage", "words");
		// and its row record has exactly word and translation
		assertThat(names(WordlistStudentView.Row.class)).containsExactly("word", "translation");
		// and the JSON objects have exactly the keys translationLanguage and words, each row exactly word and translation
		assertThat(englishTree.propertyNames()).containsExactly("translationLanguage", "words");
		assertThat(russianTree.propertyNames()).containsExactly("translationLanguage", "words");
		for (JsonNode row : englishTree.get("words")) {
			assertThat(row.propertyNames()).containsExactly("word", "translation");
		}
		for (JsonNode row : russianTree.get("words")) {
			assertThat(row.propertyNames()).containsExactly("word", "translation");
		}
		// and the values and the order equal the stored ones
		assertThat(englishTree.get("translationLanguage").asString()).isEqualTo("ru");
		assertThat(englishTree.get("words").get(0).get("word").asString()).isEqualTo("apple");
		assertThat(englishTree.get("words").get(0).get("translation").asString()).isEqualTo("яблоко");
		assertThat(englishTree.get("words").get(1).get("word").asString()).isEqualTo("pear");
		assertThat(englishTree.get("words").get(1).get("translation").asString()).isEqualTo("груша");
		assertThat(russianTree.get("translationLanguage").asString()).isEqualTo("en");
		assertThat(russianTree.get("words").get(0).get("word").asString()).isEqualTo("Ёлка");
		assertThat(russianTree.get("words").get(0).get("translation").asString()).isEqualTo("fir tree");
	}

	@Test
	@DisplayName("[item-wordlist/R2-S4] The student view of corrupt data throws without echoing stored values")
	void corruptDataThrowsWithoutEchoingStoredValues() {
		// given payload records built directly: a null payload, and five payloads with a blank language, a null field or a null row
		WordlistPayload nullPayload = null;
		var blankLanguage = new WordlistPayload("  ", List.of(new WordlistWord("Secret-word-777", "Secret-tr-888")));
		var nullWords = new WordlistPayload("ru", null);
		var nullWord = new WordlistPayload("ru", List.of(new WordlistWord(null, "Secret-tr-999")));
		var nullRow = new WordlistPayload("ru", Arrays.asList((WordlistWord) null));
		var nullTranslation = new WordlistPayload("ru", List.of(new WordlistWord("Secret-word-777", null)));

		// when studentView is called with each payload, then each call throws IllegalStateException
		for (WordlistPayload payload : Arrays.asList(nullPayload, blankLanguage, nullWords, nullWord, nullRow,
				nullTranslation)) {
			assertThatThrownBy(() -> type.studentView(payload))
					.isExactlyInstanceOf(IllegalStateException.class)
					// and no message contains a stored value
					.message().doesNotContain("777").doesNotContain("888").doesNotContain("999");
		}
	}
}
