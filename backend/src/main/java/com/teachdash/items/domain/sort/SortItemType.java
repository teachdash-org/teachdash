package com.teachdash.items.domain.sort;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ChoiceAnswerBody;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.Unit;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;

@Component
public class SortItemType implements ItemType<SortPayload> {

	private static final int MAX_VALUE_LENGTH = 100;

	private static final int MAX_TOTAL_WORDS = 50;

	@Override
	public String code() {
		return "sort";
	}

	@Override
	public Class<SortPayload> payloadClass() {
		return SortPayload.class;
	}

	@Override
	public Object studentView(SortPayload payload) {
		if (payload == null) {
			throw new IllegalStateException("Cannot build a student view for a corrupt sort payload");
		}
		if (payload.columns() == null) {
			throw new IllegalStateException("Cannot build a student view for a sort payload without columns");
		}
		List<String> titles = new ArrayList<>();
		List<String> words = new ArrayList<>();
		for (SortColumn column : payload.columns()) {
			requireComplete(column);
			titles.add(column.title());
			words.addAll(column.words());
		}
		return new StudentView(titles, shuffledWords(words));
	}

	private void requireComplete(SortColumn column) {
		if (column == null || column.title() == null || column.words() == null || hasNullWord(column)) {
			throw new IllegalStateException("Cannot build a student view for an incomplete sort column");
		}
	}

	private boolean hasNullWord(SortColumn column) {
		return column.words().stream().anyMatch(Objects::isNull);
	}

	/** Sorting makes the shuffle input and the seed independent of which column holds which word. */
	private List<String> shuffledWords(List<String> storedWords) {
		List<String> shuffled = new ArrayList<>(storedWords);
		Collections.sort(shuffled);
		long seed = String.join("\u0000", shuffled).hashCode();
		Collections.shuffle(shuffled, new Random(seed));
		return shuffled;
	}

	@Override
	public List<FieldErrorDetail> extraChecks(SortPayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		Set<String> seenTitles = new HashSet<>();
		Set<String> seenWords = new HashSet<>();
		int totalWords = 0;
		for (int i = 0; i < payload.columns().size(); i++) {
			SortColumn column = payload.columns().get(i);
			String path = "columns[" + i + "]";
			if (column == null) {
				errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
				continue;
			}
			checkValue(column.title(), path + ".title", seenTitles, errors);
			for (int j = 0; j < column.words().size(); j++) {
				checkValue(column.words().get(j), path + ".words[" + j + "]", seenWords, errors);
			}
			totalWords += column.words().size();
		}
		if (totalWords > MAX_TOTAL_WORDS) {
			errors.add(new FieldErrorDetail("columns", FieldErrorCodes.TOO_LONG));
		}
		return errors;
	}

	/** A value with its own error is not added to the seen set, so it is not compared. */
	private void checkValue(String value, String path, Set<String> seen, List<FieldErrorDetail> errors) {
		if (value == null || value.isBlank()) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.REQUIRED));
		}
		else if (value.length() > MAX_VALUE_LENGTH) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.TOO_LONG));
		}
		else if (!seen.add(value)) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
		}
	}

	@Override
	public boolean answerable() {
		return true;
	}

	@Override
	public boolean autoChecked() {
		return true;
	}

	@Override
	public AnswerValidation validateAnswer(SortPayload payload, JsonNode body, AnswerContext context) {
		List<SortColumn> columns = storedColumns(payload);
		Set<String> itemWords = new HashSet<>();
		columns.forEach(column -> itemWords.addAll(column.words()));
		Set<String> placed = new HashSet<>();
		return ChoiceAnswerBody.validate(body, columns.size(), (unit, element) -> {
			if (!element.isArray()) {
				return FieldErrorCodes.INVALID_TYPE;
			}
			boolean wrongType = false;
			boolean wrongValue = false;
			for (JsonNode word : element) {
				if (!word.isString()) {
					wrongType = true;
				}
				else if (!itemWords.contains(word.asString()) || !placed.add(word.asString())) {
					wrongValue = true;
				}
			}
			if (wrongType) {
				return FieldErrorCodes.INVALID_TYPE;
			}
			return wrongValue ? FieldErrorCodes.INVALID_FORMAT : null;
		});
	}

	@Override
	public AnswerResult check(SortPayload payload, JsonNode answer, AnswerContext context) {
		List<SortColumn> columns = storedColumns(payload);
		requireList(answer);
		int itemWords = columns.stream().mapToInt(column -> column.words().size()).sum();
		boolean allPlaced = placedWords(columns, answer).size() == itemWords;
		boolean allCorrect = marks(payload, answer, context).stream().allMatch(mark -> mark == AnswerResult.CORRECT);
		return allPlaced && allCorrect ? AnswerResult.CORRECT : AnswerResult.WRONG;
	}

	@Override
	public List<AnswerResult> marks(SortPayload payload, JsonNode answer, AnswerContext context) {
		List<SortColumn> columns = storedColumns(payload);
		requireList(answer);
		return placedWords(columns, answer).stream()
				.map(placed -> columns.get(placed.column()).words().contains(placed.word())
						? AnswerResult.CORRECT
						: AnswerResult.WRONG)
				.toList();
	}

	@Override
	public List<String> markedKeys(SortPayload payload, JsonNode answer, int count) {
		return placedWords(storedColumns(payload), answer).stream()
				.map(Placed::word)
				.toList();
	}

	@Override
	public List<List<String>> acceptedAnswers(SortPayload payload, JsonNode answer) {
		List<SortColumn> columns = storedColumns(payload);
		requireList(answer);
		return placedWords(columns, answer).stream()
				.map(placed -> List.of(owningColumn(columns, placed.word()).title()))
				.toList();
	}

	/**
	 * One unit per word, keyed by the word, its value the index of the column it stands in. The order is that of the
	 * student view, because the stored order would group the words that have no value by their column.
	 */
	@Override
	public List<Unit> units(SortPayload payload, JsonNode answer, AnswerContext context) {
		List<SortColumn> columns = storedColumns(payload);
		Map<String, Integer> placed = new HashMap<>();
		placedWords(columns, answer).forEach(word -> placed.put(word.word(), word.column()));
		List<String> words = columns.stream().flatMap(column -> column.words().stream()).toList();
		return shuffledWords(words).stream()
				.map(word -> unit(columns, word, placed.get(word)))
				.toList();
	}

	private Unit unit(List<SortColumn> columns, String word, Integer column) {
		SortColumn owner = owningColumn(columns, word);
		boolean correct = column != null && columns.get(column) == owner;
		return new Unit(
				word,
				column == null ? null : JsonNodeFactory.instance.numberNode(column.intValue()),
				correct ? AnswerResult.CORRECT : AnswerResult.WRONG,
				List.of(owner.title()),
				columns.size());
	}

	/** A word that goes to another column than sent is added at the end of it. */
	@Override
	public JsonNode merge(SortPayload payload, JsonNode sent, Map<String, JsonNode> instead) {
		ArrayNode merged = JsonNodeFactory.instance.arrayNode();
		Set<String> inPlace = new HashSet<>();
		for (int i = 0; i < sent.size(); i++) {
			JsonNode column = ChoiceAnswerBody.element(sent, i);
			if (column == null) {
				merged.addNull();
				continue;
			}
			ArrayNode words = merged.addArray();
			for (JsonNode word : column) {
				JsonNode target = instead.get(word.asString());
				if (target == null) {
					words.add(word);
				}
				else if (target.asInt() == i) {
					words.add(word);
					inPlace.add(word.asString());
				}
			}
		}
		instead.forEach((word, target) -> {
			if (!inPlace.contains(word)) {
				int column = target.asInt();
				if (merged.get(column).isNull()) {
					merged.set(column, JsonNodeFactory.instance.arrayNode());
				}
				((ArrayNode) merged.get(column)).add(word);
			}
		});
		return merged;
	}

	/** A unit is a word: it leaves its column, and the column stays. */
	@Override
	public JsonNode emptied(JsonNode value, Set<String> units) {
		JsonNode result = value.deepCopy();
		for (JsonNode column : result) {
			if (column instanceof ArrayNode words) {
				for (int i = words.size() - 1; i >= 0; i--) {
					if (words.get(i).isString() && units.contains(words.get(i).asString())) {
						words.remove(i);
					}
				}
			}
		}
		return result;
	}

	private SortColumn owningColumn(List<SortColumn> columns, String word) {
		return columns.stream()
				.filter(column -> column.words().contains(word))
				.findFirst()
				.orElseThrow(this::corruptStored);
	}

	/** The words of the answer in sent order, each with the column it was placed in. */
	private List<Placed> placedWords(List<SortColumn> columns, JsonNode answer) {
		List<Placed> placed = new ArrayList<>();
		for (int i = 0; i < columns.size(); i++) {
			JsonNode column = ChoiceAnswerBody.element(answer, i);
			if (column == null || !column.isArray()) {
				continue;
			}
			for (JsonNode word : column) {
				if (word.isString()) {
					placed.add(new Placed(i, word.asString()));
				}
			}
		}
		return placed;
	}

	/** The columns of a stored payload; a payload that the validation would have refused is corrupt. */
	private List<SortColumn> storedColumns(SortPayload payload) {
		if (payload == null || payload.columns() == null
				|| payload.columns().size() < SortPayload.MIN_COLUMNS
				|| payload.columns().size() > SortPayload.MAX_COLUMNS) {
			throw corruptStored();
		}
		for (SortColumn column : payload.columns()) {
			if (column == null || column.title() == null || column.words() == null || hasNullWord(column)) {
				throw corruptStored();
			}
		}
		return payload.columns();
	}

	private void requireList(JsonNode answer) {
		if (answer == null || !answer.isArray()) {
			throw corruptStored();
		}
	}

	private IllegalStateException corruptStored() {
		return new IllegalStateException("Corrupt stored sort payload or answer");
	}

	private record Placed(
			int column,
			String word) {
	}

	record StudentView(
			List<String> titles,
			List<String> words) {
	}
}
