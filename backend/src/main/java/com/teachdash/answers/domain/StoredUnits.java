package com.teachdash.answers.domain;

import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import com.teachdash.answers.persistence.AnswerRepository.StoredRow;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.Unit;

import tools.jackson.databind.ObjectMapper;

/** The units of a stored answer and their state, for a row stored with the content that the item has now. */
record StoredUnits(
		List<Unit> units,
		Map<String, UnitState> state) {

	static <P> StoredUnits of(ObjectMapper mapper, ItemType<P> type, P payload, AnswerContext context,
			StoredRow row) {
		List<Unit> units = fromStored(context,
				() -> type.units(payload, mapper.readTree(row.answer()), context));
		Map<String, UnitState> state = row.unitAttempts() == null
				? UnitState.ofOldRow(units, AnswerResult.CORRECT.code().equals(row.result()))
				: fromStored(context, () -> UnitState.read(mapper, row.unitAttempts()));
		return new StoredUnits(units, state);
	}

	/** The units of the row as its student has them: which of them no submit checks any more. */
	List<AnswerUnit> views(StoredRow row, Integer maxAttempts, boolean redo) {
		return AnswerUnit.of(units, state, AnswerResult.CORRECT.code().equals(row.result()), maxAttempts, redo, false);
	}

	/**
	 * Reads stored data of the row. A failure is rethrown with ids only, no cause: the stored values may be corrupt
	 * and must not reach the response or the log.
	 */
	static <T> T fromStored(AnswerContext context, Supplier<T> read) {
		try {
			return read.get();
		}
		catch (RuntimeException e) {
			throw new IllegalStateException(
					"Corrupt answer of item " + context.itemId() + " of student " + context.studentId());
		}
	}
}
