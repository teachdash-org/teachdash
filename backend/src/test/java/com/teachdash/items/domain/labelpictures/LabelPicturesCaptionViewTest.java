package com.teachdash.items.domain.labelpictures;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;

import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.normalise.AnswerNormalisationProperties;
import com.teachdash.items.domain.normalise.AnswerNormalisationProperties.LanguageSettings;
import com.teachdash.items.domain.normalise.AnswerNormaliser;
import com.teachdash.items.domain.normalise.NormalisationRules;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** item-label-pictures R5 and R6: the student view with captions, and corrupt further answers. */
@JsonTest
class LabelPicturesCaptionViewTest {

	private static final UUID M1 = UUID.fromString("3f2b8c1e-5d4a-4e7b-9c0d-1a2b3c4d5e6f");

	private static final UUID M2 = UUID.fromString("0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d");

	private static final AnswerContext CONTEXT = new AnswerContext(null, null, null, null,
			new AnswerNormaliser(new AnswerNormalisationProperties(Map.of("en", new LanguageSettings("en", List.of()))),
					NormalisationRules.standard()).forLanguages("en", null));

	@Autowired
	private JsonMapper mapper;

	private final LabelPicturesItemType type = new LabelPicturesItemType();

	private static LabelPicture picture(UUID id, String label, String alt, String caption, List<String> otherAnswers) {
		return new LabelPicture(id.toString(), label, alt, caption, otherAnswers);
	}

	@Test
	@DisplayName("[item-label-pictures/R5-S2] The student view of a picture has the caption as sent and never a further answer")
	void theStudentViewHasTheCaptionAsSentAndNeverAFurtherAnswer() {
		// given a type, a pick and a drag payload with captions and further answers
		var typePayload = new LabelPicturesPayload("type", List.of(
				picture(M1, "cat", null, "It is a cat", List.of("sprinted", "мчался")),
				picture(M2, "dog", "A dog", null, null)), null);
		var pickPayload = new LabelPicturesPayload("pick", List.of(
				picture(M1, "cat", "Cat", "Это кот", null),
				picture(M2, "Ёж", null, null, List.of())), null);
		var dragPayload = new LabelPicturesPayload("drag", List.of(
				picture(M1, "cat", null, "Look:\ncat", null),
				picture(M2, "dog", null, null, null)), null);

		// when each payload's student view is serialised to JSON with the application's JSON mapper
		JsonNode typeJson = mapper.valueToTree(type.studentView(typePayload));
		JsonNode pickJson = mapper.valueToTree(type.studentView(pickPayload));
		JsonNode dragJson = mapper.valueToTree(type.studentView(dragPayload));

		// then each picture has exactly url, plus alt and caption when stored, the caption as stored
		String first = "/api/media/" + M1;
		String second = "/api/media/" + M2;
		assertThat(typeJson.get("pictures")).as("type").isEqualTo(tree(List.of(
				Map.of("url", first, "caption", "It is a cat"),
				Map.of("url", second, "alt", "A dog"))));
		assertThat(pickJson.get("pictures")).as("pick").isEqualTo(tree(List.of(
				Map.of("url", first, "alt", "Cat", "caption", "Это кот"),
				Map.of("url", second))));
		assertThat(dragJson.get("pictures")).as("drag").isEqualTo(tree(List.of(
				Map.of("url", first, "caption", "Look:\ncat"),
				Map.of("url", second))));
		// and no JSON has an otherAnswers key or a further answer anywhere
		for (JsonNode node : List.of(typeJson, pickJson, dragJson)) {
			assertThat(node.toString()).doesNotContain("otherAnswers", "sprinted", "мчался");
		}
	}

	private JsonNode tree(Object value) {
		return mapper.valueToTree(value);
	}

	@Test
	@DisplayName("[item-label-pictures/R6-S7] A corrupt further answer list throws without echoing the stored values")
	void aCorruptFurtherAnswerListThrowsWithoutEchoingTheStoredValues() {
		// given a type payload built directly whose first picture has a null further answer
		var payload = new LabelPicturesPayload("type", List.of(
				picture(M1, "secret-label", null, null, Arrays.asList(null, "secret-other")),
				picture(M2, "dog", null, null, null)), null);
		JsonNode answer = mapper.readTree("[\"x\", \"dog\"]");

		// when studentView, marks and acceptedAnswers are called
		// then each throws IllegalStateException with a fixed message, no cause and no stored value
		assertCorrupt("studentView", () -> type.studentView(payload));
		assertCorrupt("marks", () -> type.marks(payload, answer, CONTEXT));
		assertCorrupt("acceptedAnswers", () -> type.acceptedAnswers(payload, answer));
	}

	private static void assertCorrupt(String call, ThrowingCallable action) {
		assertThatThrownBy(action)
				.as(call)
				.isExactlyInstanceOf(IllegalStateException.class)
				.hasNoCause()
				.message().isNotNull()
				.satisfies(message -> assertThat(message).doesNotContain("secret-label", "secret-other"));
	}
}
