package com.teachdash.items.domain;

import java.util.List;

import jakarta.validation.Validation;
import tools.jackson.databind.json.JsonMapper;

/** The real item types and payload validator for {@code llmCheck}. */
public final class LlmCheckItems {

	private LlmCheckItems() {
	}

	public static ItemPayloadValidator validator() {
		return new ItemPayloadValidator(
				JsonMapper.builder().build(), Validation.buildDefaultValidatorFactory().getValidator());
	}

	public static ItemTypeRegistry types(List<ItemType<?>> types) {
		return new ItemTypeRegistry(types);
	}
}
