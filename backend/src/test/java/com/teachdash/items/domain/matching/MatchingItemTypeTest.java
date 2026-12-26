package com.teachdash.items.domain.matching;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;

import com.teachdash.items.support.MatchingPayloads;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** item-matching R1 and R4, student view. */
@JsonTest
class MatchingItemTypeTest {

	@Autowired
	private JsonMapper mapper;

	private final MatchingItemType type = new MatchingItemType();

	private static MatchingPair pair(String left, String right) {
		return new MatchingPair(left, right);
	}

	private List<String> column(JsonNode view, String name) {
		assertThat(view.has(name)).as("the view has a " + name + " property").isTrue();
		List<String> values = new ArrayList<>();
		view.get(name).forEach(value -> values.add(value.asString()));
		return values;
	}

	@Test
	@DisplayName("[item-matching/R1-S8] The student view lists the lefts in order and the rights in the seeded shuffled order")
	void theStudentViewListsLeftsInOrderAndRightsShuffled() {
		// given the matching type and a payload with four pairs
		var payload = new MatchingPayload(List.of(
				pair("apple", "яблоко"),
				pair("dog", "собака"),
				pair("house", "дом"),
				pair("tree", "дерево")));

		// when studentView is called with the payload
		JsonNode view = mapper.valueToTree(type.studentView(payload));

		// then the result has exactly the properties left and right, in this order
		assertThat(view.propertyNames()).containsExactly("left", "right");
		// and left is in stored order and right is the seeded shuffle of the sorted rights
		assertThat(column(view, "left")).containsExactly("apple", "dog", "house", "tree");
		assertThat(column(view, "right")).containsExactly("собака", "яблоко", "дом", "дерево");
	}

	@Test
	@DisplayName("[item-matching/R1-S9] The shuffled order is the same on every call and does not depend on the pairing, in Russian too")
	void theShuffledOrderIsTheSameOnEveryCall() {
		// given a payload with four Russian lefts and English rights, and the same pairs in the reverse order
		var payload = new MatchingPayload(List.of(
				pair("Москва", "Russia"),
				pair("Париж", "France"),
				pair("Лондон", "England"),
				pair("Берлин", "Germany")));
		var reversed = new MatchingPayload(List.of(
				pair("Берлин", "Germany"),
				pair("Лондон", "England"),
				pair("Париж", "France"),
				pair("Москва", "Russia")));
		var reassigned = new MatchingPayload(List.of(
				pair("Москва", "Germany"),
				pair("Париж", "France"),
				pair("Лондон", "Russia"),
				pair("Берлин", "England")));

		// when studentView is called three times with the payload and once with each of the others
		JsonNode first = mapper.valueToTree(type.studentView(payload));
		JsonNode second = mapper.valueToTree(type.studentView(payload));
		JsonNode third = mapper.valueToTree(type.studentView(payload));
		JsonNode reversedView = mapper.valueToTree(type.studentView(reversed));
		JsonNode reassignedView = mapper.valueToTree(type.studentView(reassigned));

		// then the three results are equal
		assertThat(second).isEqualTo(first);
		assertThat(third).isEqualTo(first);
		// and each has the lefts in stored order and the rights in the seeded order
		assertThat(column(first, "left")).containsExactly("Москва", "Париж", "Лондон", "Берлин");
		assertThat(column(first, "right")).containsExactly("Germany", "France", "Russia", "England");
		// and the reversed payload gives the same right order, whatever the pairing
		assertThat(column(reversedView, "left")).containsExactly("Берлин", "Лондон", "Париж", "Москва");
		assertThat(column(reversedView, "right")).containsExactly("Germany", "France", "Russia", "England");
		// and the payload with the same lefts and the rights assigned differently gives a view equal to the first
		assertThat(reassignedView).isEqualTo(first);
	}

	@Test
	@DisplayName("[item-matching/R1-S10] The serialised student view has no pairing, in English and Russian")
	void theSerialisedStudentViewHasNoPairing() {
		// given an English payload and a Russian payload with two pairs each
		var english = new MatchingPayload(List.of(
				pair("cat", "кошка"),
				pair("dog", "собака")));
		var russian = new MatchingPayload(List.of(
				pair("Ёжик", "hedgehog"),
				pair("мышь", "mouse")));

		// when each payload's student view is serialised to JSON with the application's JSON mapper
		String englishJson = mapper.writeValueAsString(type.studentView(english));
		String russianJson = mapper.writeValueAsString(type.studentView(russian));

		// then each JSON is an object with exactly the properties left and right, each an array of two elements
		for (String json : List.of(englishJson, russianJson)) {
			JsonNode view = mapper.readTree(json);
			assertThat(view.propertyNames()).containsExactlyInAnyOrder("left", "right");
			assertThat(view.get("left").isArray()).isTrue();
			assertThat(view.get("right").isArray()).isTrue();
			assertThat(view.get("left")).hasSize(2);
			assertThat(view.get("right")).hasSize(2);
			// and it contains no property name pairs and no index
			assertThat(json).doesNotContain("pairs", "index");
		}
		// and every left and every right appears exactly once as an array element
		JsonNode englishView = mapper.readTree(englishJson);
		assertThat(column(englishView, "left")).containsExactlyInAnyOrder("cat", "dog");
		assertThat(column(englishView, "right")).containsExactlyInAnyOrder("кошка", "собака");
		JsonNode russianView = mapper.readTree(russianJson);
		assertThat(column(russianView, "left")).containsExactlyInAnyOrder("Ёжик", "мышь");
		assertThat(column(russianView, "right")).containsExactlyInAnyOrder("hedgehog", "mouse");
	}

	@Test
	@DisplayName("[item-matching/R1-S11] The student view of corrupt data fails without echoing the stored values")
	void theStudentViewOfCorruptDataFailsWithoutEchoingValues() {
		// given corrupt payloads: null pairs, a null pair, a null left and a null right, each next to a valid pair with "secret-pair", and the null side next to "secret-right" or "secret-left"
		var secret = pair("secret-pair", "secret-pair");
		var nullPairs = new MatchingPayload(null);
		var nullPair = new MatchingPayload(Arrays.asList(secret, null));
		var nullLeft = new MatchingPayload(List.of(secret, pair(null, "secret-right")));
		var nullRight = new MatchingPayload(List.of(secret, pair("secret-left", null)));

		// when studentView is called with each payload
		// then each call throws IllegalStateException and no message contains "secret-pair", "secret-right" or "secret-left"
		for (MatchingPayload payload : Arrays.asList(nullPairs, nullPair, nullLeft, nullRight, null)) {
			assertThatThrownBy(() -> type.studentView(payload))
					.isInstanceOf(IllegalStateException.class)
					.message().isNotNull().doesNotContain("secret-pair", "secret-right", "secret-left");
		}
	}

	/** Reads the payload from JSON, as a stored one is read. */
	private MatchingPayload read(Map<String, Object> payload) {
		return mapper.readValue(mapper.writeValueAsString(payload), MatchingPayload.class);
	}

	private JsonNode viewOf(Map<String, Object> payload) {
		return mapper.readTree(mapper.writeValueAsString(type.studentView(read(payload))));
	}

	private static Map<String, Object> pairs(String... leftsAndRights) {
		Object[] pairs = new Object[leftsAndRights.length / 2];
		for (int i = 0; i < pairs.length; i++) {
			pairs[i] = MatchingPayloads.pair(leftsAndRights[2 * i], leftsAndRights[2 * i + 1]);
		}
		return MatchingPayloads.payload(pairs);
	}

	@Test
	@DisplayName("[item-matching/R4-S7] The student view mixes rights and extras so that nothing tells an extra")
	void theStudentViewMixesRightsAndExtras() {
		// given the English and Russian pairs with two extras each, a reversed and a swapped copy, and the pairs alone
		var english = pairs("Anna", "chess", "Ben", "swimming", "Clara", "drawing");
		var russian = pairs("Анна", "шахматы", "Борис", "плавание", "Вера", "рисование");
		List<Map<String, Object>> englishCopies = List.of(
				MatchingPayloads.withExtraRights(english, "cycling", "cooking"),
				MatchingPayloads.withExtraRights(english, "cooking", "cycling"),
				MatchingPayloads.withExtraRights(
						pairs("Anna", "cycling", "Ben", "swimming", "Clara", "drawing"), "chess", "cooking"));
		List<Map<String, Object>> russianCopies = List.of(
				MatchingPayloads.withExtraRights(russian, "бег", "пение"),
				MatchingPayloads.withExtraRights(russian, "пение", "бег"),
				MatchingPayloads.withExtraRights(
						pairs("Анна", "бег", "Борис", "плавание", "Вера", "рисование"), "шахматы", "пение"));
		var englishNull = new LinkedHashMap<>(english);
		englishNull.put("extraRights", null);
		var russianNull = new LinkedHashMap<>(russian);
		russianNull.put("extraRights", null);

		// when studentView is called with each payload and the views are serialised
		List<JsonNode> englishViews = englishCopies.stream().map(this::viewOf).toList();
		List<JsonNode> russianViews = russianCopies.stream().map(this::viewOf).toList();
		List<JsonNode> englishAlone = List.of(english, englishNull, MatchingPayloads.withExtraRights(english))
				.stream().map(this::viewOf).toList();
		List<JsonNode> russianAlone = List.of(russian, russianNull, MatchingPayloads.withExtraRights(russian))
				.stream().map(this::viewOf).toList();

		// then each view has exactly left and right
		for (List<JsonNode> views : List.of(englishViews, russianViews, englishAlone, russianAlone)) {
			for (JsonNode view : views) {
				assertThat(view.propertyNames()).containsExactlyInAnyOrder("left", "right");
			}
		}
		// and with extras right is the listed order, also for the reversed and the swapped copies
		for (JsonNode view : englishViews) {
			assertThat(column(view, "left")).containsExactly("Anna", "Ben", "Clara");
			assertThat(column(view, "right"))
					.containsExactly("drawing", "cooking", "chess", "cycling", "swimming");
		}
		for (JsonNode view : russianViews) {
			assertThat(column(view, "left")).containsExactly("Анна", "Борис", "Вера");
			assertThat(column(view, "right"))
					.containsExactly("шахматы", "бег", "рисование", "пение", "плавание");
		}
		// and without extras right is the order of R1's rule over the rights alone
		for (JsonNode view : englishAlone) {
			assertThat(column(view, "right")).containsExactly("drawing", "swimming", "chess");
		}
		for (JsonNode view : russianAlone) {
			assertThat(column(view, "right")).containsExactly("плавание", "шахматы", "рисование");
		}
	}

	@Test
	@DisplayName("[item-matching/R4-S8] A null stored extra right fails the student view without echoing values")
	void aNullStoredExtraRightFailsTheStudentView() {
		// given a stored payload with two complete pairs and a null extra right
		var payload = read(MatchingPayloads.withExtraRights(
				pairs("secret-left", "secret-right", "secret-left-2", "secret-right-2"), "secret-extra", null));

		// when studentView is called with it
		// then it throws IllegalStateException and the message holds no stored value
		assertThatThrownBy(() -> type.studentView(payload))
				.isInstanceOf(IllegalStateException.class)
				.message().isNotNull().doesNotContain("secret-left", "secret-right", "secret-extra");
	}
}
