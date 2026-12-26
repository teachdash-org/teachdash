package com.teachdash.items.domain;

import java.util.List;
import java.util.UUID;

import com.teachdash.common.FieldErrorDetail;

import tools.jackson.databind.JsonNode;

public interface ItemType<P> {

	String code();

	Class<P> payloadClass();

	Object studentView(P payload);

	default List<FieldErrorDetail> extraChecks(P payload) {
		return List.of();
	}

	default List<MediaRef> mediaRefs(P payload) {
		return List.of();
	}

	/** The kind of media file the item references; used only when mediaRefs is not empty. */
	default String mediaKind() {
		return null;
	}

	/** Whether a student can answer an item of this type. */
	default boolean answerable() {
		return false;
	}

	/**
	 * Whether an answer of this type links answer files, so the submit takes the student row lock besides the teacher
	 * row lock of every submit.
	 */
	default boolean linksFiles() {
		return false;
	}

	/** Whether the check compares text, so the submit loads the course languages for the answer normalisation. */
	default boolean comparesText() {
		return false;
	}

	/**
	 * Validates the raw JSON body of a submit against the stored payload and returns the answer value to store
	 * together with the errors, in any order: the service sorts them. A missing or null body is a null or missing
	 * node. The value is used only when there are no errors.
	 */
	default AnswerValidation validateAnswer(P payload, JsonNode body, AnswerContext context) {
		throw new UnsupportedOperationException("Not answerable: " + code());
	}

	/** The result for a value returned by {@link #validateAnswer} without errors. */
	default AnswerResult check(P payload, JsonNode answer, AnswerContext context) {
		throw new UnsupportedOperationException("Not answerable: " + code());
	}

	/** The media ids a stored answer value references; used to link answer files to the answer. */
	default List<UUID> answerMediaIds(JsonNode answer) {
		return List.of();
	}

	/**
	 * The accepted answers of an answered item as one list of strings per gap, or null for a type without a
	 * projection and for a payload that is not checked automatically.
	 */
	default List<List<String>> acceptedAnswers(P payload, JsonNode answer) {
		return null;
	}

	/** The default of the type; for an item or an answer ask {@link #autoChecked(Object) autoChecked(payload)}. */
	default boolean autoChecked() {
		return false;
	}

	/** Whether the answers of an item with this payload are checked automatically. */
	default boolean autoChecked(P payload) {
		return autoChecked();
	}

	/**
	 * The result of each unit of the answer, or null for a type without units and for a payload that is not checked
	 * automatically.
	 */
	default List<AnswerResult> marks(P payload, JsonNode answer, AnswerContext context) {
		return null;
	}
}
