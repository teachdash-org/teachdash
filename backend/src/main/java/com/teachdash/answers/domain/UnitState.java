package com.teachdash.answers.domain;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.Unit;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

/** The stored state of one unit: how often it was checked, and whether it is right. */
record UnitState(
		int n,
		boolean ok) {

	static final UnitState NONE = new UnitState(0, false);

	/**
	 * The state of a row written before unit state: in a correct row every unit is right, one without a value
	 * included; in another row a unit is right if its value is right by the rules of now.
	 */
	static Map<String, UnitState> ofOldRow(List<Unit> units, boolean correctRow) {
		Map<String, UnitState> states = new LinkedHashMap<>();
		for (Unit unit : units) {
			boolean right = unit.value() != null && unit.mark() == AnswerResult.CORRECT;
			states.put(unit.key(), new UnitState(0, correctRow || right));
		}
		return states;
	}

	/** Null for the null state of a row written before unit state. */
	static Map<String, UnitState> read(ObjectMapper mapper, String json) {
		if (json == null) {
			return null;
		}
		return mapper.readValue(json, new TypeReference<LinkedHashMap<String, UnitState>>() {
		});
	}

	static String json(Map<String, UnitState> states) {
		ObjectNode json = JsonNodeFactory.instance.objectNode();
		states.forEach((key, state) -> json.putObject(key)
				.put("n", state.n())
				.put("ok", state.ok()));
		return json.toString();
	}
}
