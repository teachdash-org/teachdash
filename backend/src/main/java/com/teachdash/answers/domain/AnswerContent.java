package com.teachdash.answers.domain;

import com.teachdash.answers.persistence.AnswerRepository.StoredRow;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

/** Whether two payloads of an item have the same content: a count or a value belongs to a unit only then. */
final class AnswerContent {

	private AnswerContent() {
	}

	static boolean same(JsonNode payload, JsonNode other) {
		return content(payload).equals(content(other));
	}

	/** Whether the stored answer has the content that the item has in {@code payload}. */
	static boolean sameAsStored(ObjectMapper mapper, JsonNode payload, StoredRow answer) {
		return same(payload, mapper.readTree(answer.snapshot()).path("payload"));
	}

	/**
	 * The payload without the members that say the same as no member. A save writes out defaults, such as
	 * {@code "unchecked": false}, and that must not restart the counts. List elements stay, so no unit moves.
	 */
	private static JsonNode content(JsonNode node) {
		if (node instanceof ObjectNode object) {
			ObjectNode kept = JsonNodeFactory.instance.objectNode();
			object.properties().forEach(member -> {
				JsonNode value = member.getValue();
				boolean absent = value.isNull()
						|| value.isBoolean() && !value.booleanValue()
						|| value.isArray() && value.isEmpty();
				if (!absent) {
					kept.set(member.getKey(), content(value));
				}
			});
			return kept;
		}
		if (node instanceof ArrayNode array) {
			ArrayNode elements = JsonNodeFactory.instance.arrayNode();
			array.forEach(element -> elements.add(content(element)));
			return elements;
		}
		return node;
	}
}
