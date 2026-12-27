package com.teachdash.imports.domain.extract;

import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

import com.teachdash.common.OptionalTitle;

import tools.jackson.databind.JsonNode;

/**
 * Reads the model's answer {@code {status, answerSource, instruction, item}}. The answer is untrusted text: a rejected
 * one gives an empty result, never an exception, and nothing of it is logged. {@code instruction} is read only of a type
 * that asks for it and never rejects an answer.
 */
@Component
public class ExtractionAnswerParser {

	private final OptionalTitle titles;

	ExtractionAnswerParser(OptionalTitle titles) {
		this.titles = titles;
	}

	/** The accepted answer, or empty when it is rejected. */
	public Optional<ExtractionAnswer> parse(String answer, ItemExtractor extractor) {
		try {
			return read(AnswerJson.read(answer), extractor);
		}
		catch (RuntimeException e) {
			// not kept: its message and trace may quote the answer
			return Optional.empty();
		}
	}

	private Optional<ExtractionAnswer> read(JsonNode root, ItemExtractor extractor) {
		if (!root.isObject()) {
			return Optional.empty();
		}
		return switch (root.path("status").asString("")) {
			case "empty" -> Optional.of(new ExtractionAnswer(ExtractionAnswer.Status.EMPTY, null, null));
			case "other_type" -> Optional.of(new ExtractionAnswer(ExtractionAnswer.Status.OTHER_TYPE, null, null));
			case "ok" -> ok(root, extractor);
			default -> Optional.empty();
		};
	}

	private Optional<ExtractionAnswer> ok(JsonNode root, ItemExtractor extractor) {
		JsonNode item = root.path("item");
		if (!item.isObject() || !clean(item)) {
			return Optional.empty();
		}
		String source = null;
		if (extractor.hasAnswers()) {
			source = root.path("answerSource").asString("");
			if (!source.equals("page") && !source.equals("suggested")) {
				return Optional.empty();
			}
		}
		String answerSource = source;
		return extractor.payload(item)
				.map(payload -> new ExtractionAnswer(ExtractionAnswer.Status.OK, answerSource, payload,
						extractor.valuesCut(item),
						extractor.asksInstruction() ? DraftTitle.of(root.path("instruction"), titles) : null));
	}

	/** Whether every string and key of the tree is free of control characters and unpaired surrogates. */
	static boolean clean(JsonNode node) {
		if (node.isString()) {
			return clean(node.asString());
		}
		if (node.isObject()) {
			for (Map.Entry<String, JsonNode> property : node.properties()) {
				if (!clean(property.getKey()) || !clean(property.getValue())) {
					return false;
				}
			}
			return true;
		}
		for (JsonNode element : node) {
			if (!clean(element)) {
				return false;
			}
		}
		return true;
	}

	/** LF and CR LF are the only control characters allowed. */
	private static boolean clean(String value) {
		for (int i = 0; i < value.length();) {
			int c = value.codePointAt(i);
			boolean lineBreak = c == '\n' || c == '\r' && i + 1 < value.length() && value.charAt(i + 1) == '\n';
			if (Character.getType(c) == Character.SURROGATE || Character.isISOControl(c) && !lineBreak) {
				return false;
			}
			i += Character.charCount(c);
		}
		return true;
	}
}
