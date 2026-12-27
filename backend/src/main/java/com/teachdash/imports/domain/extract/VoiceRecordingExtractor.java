package com.teachdash.imports.domain.extract;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A voice-recording item: a task the student answers by speaking, with the passage to read aloud if it has one. */
@Component
class VoiceRecordingExtractor implements ItemExtractor {

	/** The model is not asked for it: no page prints it. */
	private static final int TIME_LIMIT_SECONDS = 120;

	@Override
	public String type() {
		return "voice-recording";
	}

	@Override
	public boolean hasAnswers() {
		return false;
	}

	@Override
	public String answerSchema() {
		return "{\"prompt\": \"<the task as Markdown>\", \"text\": \"<the passage to read aloud>\"}";
	}

	@Override
	public String layoutHint() {
		return "a task to speak, discuss, describe aloud or read aloud";
	}

	@Override
	public String promptText() {
		return promptText("");
	}

	@Override
	public String promptText(String places) {
		return OpenTaskPrompts.of(
				"This type is a task the student answers by speaking: to speak, discuss or describe aloud, alone or "
						+ "with a partner, or to read aloud. \"text\" is only the passage the student has to read aloud, "
						+ "copied whole as Markdown; leave \"text\" out when the task has none. Put everything else "
						+ "printed for the task into \"prompt\" as Markdown: the task line, its questions and points, "
						+ "notes, tables, a box of words or phrases, an example answer or model text and a passage that "
						+ "is only to be read or talked about. Only what is named below is left out. Do not repeat the "
						+ "passage of \"text\" in \"prompt\".",
				"Answer \"other_type\" when the task asks to write, also when it asks to speak too.",
				places);
	}

	/** A blank {@code text} is left out, blank as the item validator means it: most tasks have no passage. */
	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		Optional<String> prompt = ExerciseAnswers.string(item.path("prompt"));
		JsonNode text = item.path("text");
		if (prompt.isEmpty() || !(text.isString() || text.isNull() || text.isMissingNode())) {
			return Optional.empty();
		}
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("prompt", prompt.get());
		if (text.isString() && !text.asString().isBlank()) {
			payload.put("text", text.asString());
		}
		payload.put("timeLimitSeconds", TIME_LIMIT_SECONDS);
		return Optional.of(payload);
	}
}
