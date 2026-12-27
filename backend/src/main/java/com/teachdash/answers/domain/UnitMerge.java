package com.teachdash.answers.domain;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.Unit;

import tools.jackson.databind.JsonNode;

/** What a sent value does to the units of the stored one. */
record UnitMerge(
		// the sent values that are checked, by key
		Map<String, JsonNode> checked,
		// the stored values that stay in place of the sent ones, by key
		Map<String, JsonNode> kept,
		List<Unit> previous,
		Map<String, UnitState> state,
		boolean changed) {

	/** {@code sent} and {@code previous} are the units of one payload, so they have the same keys in one order. */
	static UnitMerge of(ItemType<?> type, List<Unit> sent, List<Unit> previous, Map<String, UnitState> state,
			Integer maxAttempts, boolean redo) {
		Map<String, JsonNode> checked = new LinkedHashMap<>();
		Map<String, JsonNode> kept = new LinkedHashMap<>();
		Map<String, UnitState> next = new LinkedHashMap<>(state);
		boolean changed = false;
		for (int i = 0; i < sent.size(); i++) {
			Unit unit = sent.get(i);
			Unit stored = previous.get(i);
			UnitState known = next.getOrDefault(unit.key(), UnitState.NONE);
			boolean finished = known.ok()
					|| AnswerUnit.usedUp(known.n(), AnswerUnit.attemptsMax(unit, maxAttempts), redo);
			boolean equal = unit.value() != null && stored.value() != null
					&& type.sameValue(unit.value(), stored.value());
			if (unit.value() != null && !finished && !equal) {
				checked.put(unit.key(), unit.value());
				int count = known.n() == Integer.MAX_VALUE ? known.n() : known.n() + 1;
				next.put(unit.key(), new UnitState(count, unit.mark() == AnswerResult.CORRECT));
				changed = true;
				continue;
			}
			if (stored.value() != null) {
				kept.put(unit.key(), stored.value());
			}
			// The stored value may have become right since its check: that counts no attempt.
			if (equal && stored.mark() == AnswerResult.CORRECT && !known.ok()) {
				next.put(unit.key(), new UnitState(known.n(), true));
				changed = true;
			}
		}
		return new UnitMerge(checked, kept, previous, next, changed);
	}

	/** The checked values that a type allows only once, against each other and against the right stored units. */
	List<FieldErrorDetail> usedOnceErrors(ItemType<?> type) {
		List<JsonNode> held = new ArrayList<>();
		for (Unit unit : previous) {
			if (!checked.containsKey(unit.key()) && unit.value() != null && right(unit.key())) {
				held.add(unit.value());
			}
		}
		return type.usedOnceErrors(checked, held);
	}

	boolean allRight() {
		return previous.stream().allMatch(unit -> right(unit.key()));
	}

	private boolean right(String key) {
		return state.getOrDefault(key, UnitState.NONE).ok();
	}

	/** The state to store for the units of the merged value: one entry per unit that has a value. */
	Map<String, UnitState> stateOf(List<Unit> merged) {
		Map<String, UnitState> stored = new LinkedHashMap<>();
		for (Unit unit : merged) {
			UnitState known = state.getOrDefault(unit.key(), UnitState.NONE);
			if (unit.value() != null || known.n() > 0) {
				stored.put(unit.key(), known);
			}
		}
		return stored;
	}
}
