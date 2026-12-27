package com.teachdash.answers.domain;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.teachdash.answers.persistence.AnswerReadRepository;
import com.teachdash.answers.persistence.AnswerReadRepository.AnswerRow;
import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.CourseLanguages;
import com.teachdash.common.ApiException;
import com.teachdash.homework.domain.HomeworkLockReader;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.items.domain.Unit;
import com.teachdash.items.domain.normalise.AnswerNormaliser;
import com.teachdash.items.domain.normalise.CourseNormalisation;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class AnswerReadService {

	private final AnswerReadRepository answers;

	private final AnswerRepository submitted;

	private final ItemTypeRegistry registry;

	private final ObjectMapper mapper;

	private final AnswerNormaliser normaliser;

	private final HomeworkLockReader locks;

	AnswerReadService(AnswerReadRepository answers, AnswerRepository submitted, ItemTypeRegistry registry,
			ObjectMapper mapper,
			AnswerNormaliser normaliser, HomeworkLockReader locks) {
		this.answers = answers;
		this.submitted = submitted;
		this.registry = registry;
		this.mapper = mapper;
		this.normaliser = normaliser;
		this.locks = locks;
	}

	public List<StudentAnswer> readForStudent(UUID studentId, UUID courseId, UUID lessonId) {
		List<AnswerRow> rows = answers.findForStudent(studentId, courseId, lessonId);
		ReadContext context = readContext(rows, studentId, courseId);
		Set<UUID> locked = locks.lockedItems(studentId, rows.stream()
				.map(AnswerRow::itemId)
				.filter(Objects::nonNull)
				.toList());
		return project(rows, studentId, row -> studentEntry(row, context, locked));
	}

	public Map<UUID, StudentAnswer> entriesForItems(UUID studentId, UUID courseId, Collection<UUID> itemIds,
			Set<UUID> locked) {
		return entriesByItem(studentId, courseId, itemIds, StudentAnswer::itemId,
				(row, context) -> studentEntry(row, context, locked));
	}

	public Map<UUID, TeacherAnswer> teacherEntriesForItems(UUID studentId, UUID courseId, Collection<UUID> itemIds) {
		return entriesByItem(studentId, courseId, itemIds, TeacherAnswer::itemId, this::teacherEntry);
	}

	private <T> Map<UUID, T> entriesByItem(UUID studentId, UUID courseId, Collection<UUID> itemIds,
			Function<T, UUID> itemId, BiFunction<AnswerRow, ReadContext, T> entry) {
		List<AnswerRow> rows = answers.findForItems(studentId, courseId, itemIds);
		if (rows.isEmpty()) {
			return Map.of();
		}
		ReadContext context = readContext(rows, studentId, courseId);
		Map<UUID, T> entries = new HashMap<>();
		for (T e : project(rows, studentId, row -> entry.apply(row, context))) {
			entries.put(itemId.apply(e), e);
		}
		return entries;
	}

	public List<TeacherAnswer> readForTeacher(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
		List<AnswerRow> rows = answers.findForTeacher(teacherId, courseId, studentId, lessonId);
		ReadContext context = readContext(rows, studentId, courseId);
		return project(rows, studentId, row -> teacherEntry(row, context));
	}

	public List<UncheckedAnswer> readUnchecked(UUID teacherId, UUID courseId, UUID studentId) {
		if (!answers.teacherSeesStudent(teacherId, courseId, studentId)) {
			throw ApiException.notFound();
		}
		return answers.findUnchecked(courseId, studentId).stream()
				.map(row -> {
					try {
						JsonNode snapshot = snapshot(row.snapshot());
						JsonNode type = snapshot.get("type");
						JsonNode title = snapshot.get("title");
						if (type == null || !type.isString() || title == null) {
							throw new IllegalStateException();
						}
						return new UncheckedAnswer(
								row.lessonId(),
								row.lessonTitle(),
								row.itemId(),
								type.asString(),
								title.isNull() ? null : title.asString(),
								row.submittedAt());
					}
					catch (RuntimeException e) {
						throw new IllegalStateException(
								"Corrupt answer of item " + row.itemId() + " of student " + studentId);
					}
				})
				.toList();
	}

	/**
	 * Projects the answered rows. Any failure on a snapshot is rethrown with ids only, no cause and no type code:
	 * the stored values may be corrupt and must not reach the response or the log.
	 */
	private <T> List<T> project(List<AnswerRow> rows, UUID studentId, Function<AnswerRow, T> projection) {
		if (rows.isEmpty()) {
			throw ApiException.notFound();
		}
		return rows.stream()
				.filter(row -> row.itemId() != null)
				.map(row -> {
					try {
						return projection.apply(row);
					}
					catch (RuntimeException e) {
						throw new IllegalStateException(
								"Corrupt answer of item " + row.itemId() + " of student " + studentId);
					}
				})
				.toList();
	}

	private StudentAnswer studentEntry(AnswerRow row, ReadContext context, Set<UUID> locked) {
		JsonNode payload = snapshot(row).get("payload");
		if (payload == null || payload.isNull()) {
			throw new IllegalStateException();
		}
		JsonNode answer = mapper.readTree(row.answer());
		Projection projection = projection(row, payload, answer, context, false);
		boolean hidden = hidden(row, projection, context.redo().contains(row.itemId()));
		return new StudentAnswer(
				row.itemId(),
				row.result(),
				answer,
				row.submittedAt(),
				row.itemChanged(),
				hidden ? null : projection.acceptedAnswers(),
				hidden ? null : projection.marks(),
				row.checkedAt(),
				row.comment(),
				row.commentedAt(),
				previous(row),
				locked.contains(row.itemId()),
				row.attempts(),
				row.maxAttempts(),
				row.complete(),
				projection.units());
	}

	/** Whether the student gets no entry-level accepted answer and no mark: a unit can still be answered. */
	private boolean hidden(AnswerRow row, Projection projection, boolean redo) {
		if (row.maxAttempts() == null) {
			return false;
		}
		if (row.unitAttempts() != null && projection.units() != null) {
			return !projection.units().stream().allMatch(AnswerUnit::finished);
		}
		// A row without unit state keeps the rule of the whole answer; an item to redo can be submitted at any count.
		return !AnswerResult.CORRECT.code().equals(row.result()) && (redo || row.attempts() < row.maxAttempts());
	}

	private PreviousReview previous(AnswerRow row) {
		if (row.previousSubmittedAt() == null) {
			return null;
		}
		return new PreviousReview(
				row.previousResult(),
				row.previousCheckedAt(),
				row.previousComment(),
				row.previousCommentedAt(),
				row.previousSubmittedAt());
	}

	private <P> Projection projection(AnswerRow row, JsonNode payload, JsonNode answer, ReadContext context,
			boolean teacher) {
		@SuppressWarnings("unchecked")
		ItemType<P> type = (ItemType<P>) registry.find(row.itemType()).orElseThrow();
		P typed = mapper.convertValue(payload, type.payloadClass());
		AnswerContext answerContext = new AnswerContext(
				context.studentId(), context.courseId(), row.itemId(), null, context.normalisation());
		List<AnswerResult> marks = type.marks(typed, answer, answerContext);
		List<String> codes = marks == null ? null : marks.stream().map(AnswerResult::code).toList();
		List<Unit> units = type.units(typed, answer, answerContext);
		Map<String, UnitState> state = UnitState.read(mapper, row.unitAttempts());
		List<AnswerUnit> views = null;
		if (units != null) {
			views = AnswerUnit.of(units, state, AnswerResult.CORRECT.code().equals(row.result()), row.maxAttempts(),
					context.redo().contains(row.itemId()), teacher);
		}
		if (codes != null && state != null && views != null) {
			codes = marksOfState(type.markedKeys(typed, answer, codes.size()), views);
		}
		return new Projection(type.acceptedAnswers(typed, answer), codes, views);
	}

	/** A unit with unit state stays right when the check rules change; an empty one is wrong here. */
	private List<String> marksOfState(List<String> keys, List<AnswerUnit> units) {
		String correct = AnswerResult.CORRECT.code();
		Set<String> right = units.stream()
				.filter(unit -> correct.equals(unit.mark()))
				.map(AnswerUnit::key)
				.collect(Collectors.toSet());
		return keys.stream()
				.map(key -> right.contains(key) ? correct : AnswerResult.WRONG.code())
				.toList();
	}

	/**
	 * What the entries of the rows need besides them. The course normalisation is loaded only when an answered item
	 * compares text.
	 */
	private ReadContext readContext(List<AnswerRow> rows, UUID studentId, UUID courseId) {
		boolean comparesText = rows.stream()
				.filter(row -> row.itemId() != null && row.itemType() != null)
				.anyMatch(row -> registry.find(row.itemType()).filter(ItemType::comparesText).isPresent());
		CourseNormalisation normalisation = null;
		if (comparesText) {
			CourseLanguages languages = submitted.findCourseLanguages(courseId);
			normalisation = normaliser.forLanguages(languages.instructionLanguage(), languages.targetLanguage());
		}
		Set<UUID> redo = locks.redoItems(studentId, rows.stream()
				.map(AnswerRow::itemId)
				.filter(Objects::nonNull)
				.toList());
		return new ReadContext(studentId, courseId, normalisation, redo);
	}

	private TeacherAnswer teacherEntry(AnswerRow row, ReadContext context) {
		JsonNode snapshot = snapshot(row);
		JsonNode type = snapshot.get("type");
		JsonNode title = snapshot.get("title");
		JsonNode payload = snapshot.get("payload");
		boolean valid = type != null && type.isString()
				&& title != null && (title.isString() || title.isNull())
				&& payload != null && payload.isObject();
		if (!valid) {
			throw new IllegalStateException();
		}
		JsonNode answer = mapper.readTree(row.answer());
		Projection projection = projection(row, payload, answer, context, true);
		return new TeacherAnswer(
				row.itemId(),
				row.result(),
				answer,
				row.submittedAt(),
				row.itemChanged(),
				row.teacherOnly(),
				projection.acceptedAnswers(),
				projection.marks(),
				row.checkedAt(),
				row.comment(),
				row.commentedAt(),
				previous(row),
				new TeacherAnswer.Item(type.asString(), title.isNull() ? null : title.asString(), payload),
				row.attempts(),
				row.maxAttempts(),
				row.complete(),
				projection.units());
	}

	private JsonNode snapshot(AnswerRow row) {
		return snapshot(row.snapshot());
	}

	private JsonNode snapshot(String json) {
		return mapper.readTree(json);
	}

	private record ReadContext(
			UUID studentId,
			UUID courseId,
			CourseNormalisation normalisation,
			Set<UUID> redo) {
	}

	private record Projection(
			List<List<String>> acceptedAnswers,
			List<String> marks,
			List<AnswerUnit> units) {
	}

	public record StudentAnswer(
			UUID itemId,
			String result,
			JsonNode answer,
			Instant submittedAt,
			boolean itemChanged,
			List<List<String>> acceptedAnswers,
			List<String> marks,
			Instant checkedAt,
			String comment,
			Instant commentedAt,
			PreviousReview previous,
			boolean locked,
			int attempts,
			Integer maxAttempts,
			boolean complete,
			List<AnswerUnit> units) {
	}

	public record UncheckedAnswer(
			UUID lessonId,
			String lessonTitle,
			UUID itemId,
			String itemType,
			String itemTitle,
			Instant submittedAt) {
	}

	public record TeacherAnswer(
			UUID itemId,
			String result,
			JsonNode answer,
			Instant submittedAt,
			boolean itemChanged,
			boolean teacherOnly,
			List<List<String>> acceptedAnswers,
			List<String> marks,
			Instant checkedAt,
			String comment,
			Instant commentedAt,
			PreviousReview previous,
			Item item,
			int attempts,
			Integer maxAttempts,
			boolean complete,
			List<AnswerUnit> units) {

		/** The item as it was when the answer was submitted. */
		public record Item(
				String type,
				String title,
				JsonNode payload) {
		}
	}
}
