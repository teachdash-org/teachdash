package com.teachdash.answers.domain;

import java.util.List;
import java.util.Map;

import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.Unit;

/** One unit of a stored answer, as a response shows it. */
public record AnswerUnit(
		String key,
		String mark,
		int attempts,
		Integer attemptsMax,
		boolean finished,
		List<String> acceptedAnswers) {

	/**
	 * {@code state} is null on a row written before unit state: its marks are those of the rules of now. A student of a
	 * limited item gets the accepted answers of a finished unit only; {@code teacher} gets them all.
	 */
	static List<AnswerUnit> of(List<Unit> units, Map<String, UnitState> state, boolean correctRow,
			Integer maxAttempts, boolean redo, boolean teacher) {
		Map<String, UnitState> states = state != null ? state : UnitState.ofOldRow(units, correctRow);
		return units.stream()
				.map(unit -> {
					UnitState known = states.getOrDefault(unit.key(), UnitState.NONE);
					Integer max = attemptsMax(unit, maxAttempts);
					boolean finished = known.ok() || usedUp(known.n(), max, redo);
					String mark = null;
					if (unit.value() != null) {
						AnswerResult stored = known.ok() ? AnswerResult.CORRECT : AnswerResult.WRONG;
						mark = (state != null ? stored : unit.mark()).code();
					}
					List<String> accepted = teacher || maxAttempts == null || finished ? unit.accepted() : null;
					return new AnswerUnit(unit.key(), mark, known.n(), max, finished, accepted);
				})
				.toList();
	}

	/** A choice of n options has at most n-1 attempts; null without a limit on the item. */
	static Integer attemptsMax(Unit unit, Integer maxAttempts) {
		if (maxAttempts == null || unit.options() == 0) {
			return maxAttempts;
		}
		return Math.min(maxAttempts, Math.max(1, unit.options() - 1));
	}

	/** The limit does not apply to an item to redo. */
	static boolean usedUp(int attempts, Integer attemptsMax, boolean redo) {
		return !redo && attemptsMax != null && attempts >= attemptsMax;
	}
}
