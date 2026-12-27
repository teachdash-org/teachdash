package com.teachdash.answers.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
import com.teachdash.answers.persistence.AnswerRepository.CourseLanguages;
import com.teachdash.answers.persistence.AnswerRepository.StoredRow;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.RequestBodyText;
import com.teachdash.homework.domain.HomeworkLockReader;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.items.domain.Unit;
import com.teachdash.items.domain.normalise.AnswerNormaliser;
import com.teachdash.items.domain.normalise.CourseNormalisation;
import com.teachdash.media.domain.AnswerMediaService;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Service
public class AnswerService {

	public record Submitted(
			UUID itemId,
			String result,
			Instant submittedAt,
			boolean complete,
			// null where nothing is stored and on an item not checked automatically
			List<AnswerUnit> units) {
	}

	/** What a successful submit did. */
	record Outcome(
			// the row of an automatically checked item after the submit; null when nothing is stored or on another item
			StoredRow row,
			// the keys of the units that this submit checked
			Set<String> checked,
			// whether the answer was written
			boolean wrote,
			AnswerContext context,
			// reads the stored data and may fail, so it is built only for a caller that returns it
			Supplier<Submitted> response) {
	}

	private final AnswerRepository answers;

	private final ItemTypeRegistry registry;

	private final ObjectMapper mapper;

	private final Clock clock;

	private final AnswerMediaService answerMedia;

	private final AnswerNormaliser normaliser;

	private final HomeworkLockReader locks;

	private final ApplicationEventPublisher events;

	private final UnfinishedCut unfinishedCut;

	AnswerService(
			AnswerRepository answers,
			ItemTypeRegistry registry,
			ObjectMapper mapper,
			Clock clock,
			AnswerMediaService answerMedia,
			AnswerNormaliser normaliser,
			HomeworkLockReader locks,
			ApplicationEventPublisher events,
			UnfinishedCut unfinishedCut) {
		this.answers = answers;
		this.registry = registry;
		this.mapper = mapper;
		this.clock = clock;
		this.answerMedia = answerMedia;
		this.normaliser = normaliser;
		this.locks = locks;
		this.events = events;
		this.unfinishedCut = unfinishedCut;
	}

	@Transactional
	public Submitted submit(UUID studentId, UUID courseId, UUID lessonId, UUID itemId, RequestBodyText body) {
		// Before the assignment: a hide of the item's part waits, or is seen by the select below.
		answerMedia.lockTeacherAndStudent(studentId);
		// The endings delete the assignment first, then the access by cascade; take the rows in that order.
		if (!answers.lockAssignment(studentId, courseId)) {
			throw ApiException.notFound();
		}
		if (!answers.lockOpenLesson(studentId, courseId, lessonId)) {
			throw ApiException.notFound();
		}
		AnswerableItem item = answers.findVisibleItemInLesson(lessonId, itemId).orElseThrow(ApiException::notFound);
		ItemType<?> type = registry.find(item.type()).filter(ItemType::answerable).orElseThrow(ApiException::notFound);
		JsonNode sent = parse(body.text());
		Outcome outcome = store(studentId, courseId, lessonId, item, type, sent);
		boolean cut = unfinishedCut.apply(studentId, courseId, item, type, outcome, sent.path("answer"));
		// Where the answer was written, its own event already has both read again.
		if (cut && !outcome.wrote()) {
			events.publishEvent(new UnfinishedChanged(studentId, lessonId, itemId, false));
		}
		return outcome.response().get();
	}

	/** What the item type reads an answer with. */
	AnswerContext context(UUID studentId, UUID courseId, UUID itemId, ItemType<?> type) {
		CourseNormalisation normalisation = null;
		if (type.comparesText()) {
			CourseLanguages languages = answers.findCourseLanguages(courseId);
			normalisation = normaliser.forLanguages(languages.instructionLanguage(), languages.targetLanguage());
		}
		return new AnswerContext(studentId, courseId, itemId, answerMedia, normalisation);
	}

	/** Whether no submit checks any unit of a stored answer that has the content the item has now. */
	<P> boolean finished(UUID studentId, UUID courseId, AnswerableItem item, ItemType<P> type, P payload,
			StoredRow answer) {
		AnswerContext context = context(studentId, courseId, item.id(), type);
		return StoredUnits.of(mapper, type, payload, context, answer)
				.views(answer, item.maxAttempts(), locks.isRedo(studentId, item.id()))
				.stream()
				.allMatch(AnswerUnit::finished);
	}

	/**
	 * A submit of a locked and visible item. It has no transaction of its own: a refusal, thrown before any write,
	 * leaves the transaction of the caller usable.
	 */
	public <P> Outcome store(UUID studentId, UUID courseId, UUID lessonId, AnswerableItem item, ItemType<P> type,
			JsonNode body) {
		AnswerContext context = context(studentId, courseId, item.id(), type);
		JsonNode storedPayload = mapper.readTree(item.payload());
		P payload = mapper.convertValue(storedPayload, type.payloadClass());
		AnswerValidation validation = type.validateAnswer(payload, body, context);
		if (!validation.errors().isEmpty()) {
			throw ApiException.fields(validation.errors());
		}
		if (locks.isLocked(studentId, item.id())) {
			throw ApiException.homeworkLocked();
		}
		ObjectNode snapshot = mapper.createObjectNode();
		snapshot.put("type", item.type());
		snapshot.put("title", item.title());
		snapshot.set("payload", storedPayload);
		if (!type.autoChecked(payload)) {
			return storeWhole(studentId, courseId, lessonId, item, type, payload, validation.value(), snapshot,
					context);
		}
		CheckedSubmit<P> submit = new CheckedSubmit<>(studentId, courseId, lessonId, item, type, payload,
				storedPayload, snapshot.toString(), validation.value(), context,
				locks.isRedo(studentId, item.id()));
		return storeByUnit(submit);
	}

	private <P> Outcome storeWhole(UUID studentId, UUID courseId, UUID lessonId, AnswerableItem item,
			ItemType<P> type, P payload, JsonNode value, ObjectNode snapshot, AnswerContext context) {
		AnswerResult result = type.check(payload, value, context);
		Instant submittedAt = now();
		answers.upsert(studentId, courseId, item, result.code(), value.toString(), snapshot.toString(), submittedAt);
		List<UUID> linked = type.answerMediaIds(value);
		if (!linked.isEmpty()) {
			answerMedia.replaceLinks(studentId, item.id(), linked);
		}
		announce(studentId, lessonId, item.id());
		return new Outcome(null, Set.of(), true, context,
				() -> new Submitted(item.id(), result.code(), submittedAt, true, null));
	}

	/**
	 * Checks and stores the units of the sent value. The first statement on the row locks it, and it is read only after
	 * that, so two submits of one item merge one after the other.
	 */
	private <P> Outcome storeByUnit(CheckedSubmit<P> submit) {
		List<Unit> sent = submit.units(submit.value());
		List<Unit> none = submit.units(null);
		UnitMerge first = submit.merge(sent, none, new LinkedHashMap<>());
		List<FieldErrorDetail> usedTwice = first.usedOnceErrors(submit.type());
		if (!first.checked().isEmpty() && usedTwice.isEmpty()) {
			StoredRow row = submit.row(first, submit.value(), false, 1, now());
			if (answers.insertOrLock(submit.studentId(), submit.courseId(), submit.item(), row)) {
				announce(submit.studentId(), submit.lessonId(), submit.item().id());
				return written(submit, row, first.checked().keySet(), () -> response(submit, row));
			}
		}
		Optional<StoredRow> stored = answers.lockRow(submit.studentId(), submit.item().id());
		if (stored.isEmpty()) {
			if (!usedTwice.isEmpty()) {
				throw ApiException.fields(usedTwice);
			}
			return new Outcome(null, Set.of(), false, submit.context(),
					() -> new Submitted(submit.item().id(), null, null, false, null));
		}
		return overwrite(submit, sent, none, stored.get());
	}

	private <P> Outcome overwrite(CheckedSubmit<P> submit, List<Unit> sent, List<Unit> none, StoredRow row) {
		// A count and a value belong to a unit of the stored payload only while the item still has that payload.
		boolean same = AnswerContent.same(submit.storedPayload(), mapper.readTree(row.snapshot()).path("payload"));
		StoredUnits known = same
				? StoredUnits.of(mapper, submit.type(), submit.payload(), submit.context(), row)
				: new StoredUnits(none, new LinkedHashMap<>());
		List<Unit> previous = known.units();
		Map<String, UnitState> state = known.state();
		boolean correctRow = AnswerResult.CORRECT.code().equals(row.result());
		UnitMerge merge = submit.merge(sent, previous, state);
		List<FieldErrorDetail> usedTwice = merge.usedOnceErrors(submit.type());
		if (!usedTwice.isEmpty()) {
			throw ApiException.fields(usedTwice);
		}
		boolean upgrade = same && !correctRow && merge.allRight();
		if (merge.changed() || upgrade) {
			JsonNode merged = submit.type().merge(submit.payload(), submit.value(), merge.kept());
			StoredRow next = submit.row(merge, merged, same && row.complete(), row.attempts(), now());
			answers.update(submit.studentId(), submit.courseId(), submit.item(), next);
			announce(submit.studentId(), submit.lessonId(), submit.item().id());
			return written(submit, next, merge.checked().keySet(), () -> response(submit, next));
		}
		if (!submit.redo()) {
			return new Outcome(row, Set.of(), false, submit.context(), () -> submitted(submit, row));
		}
		Instant submittedAt = now();
		answers.markSubmitted(submit.studentId(), submit.item().id(), submittedAt);
		announce(submit.studentId(), submit.lessonId(), submit.item().id());
		StoredRow again = new StoredRow(row.result(), row.answer(), row.snapshot(), row.unitAttempts(),
				row.complete(), row.attempts(), submittedAt);
		return written(submit, again, Set.of(), () -> submitted(submit, again));
	}

	private static Outcome written(CheckedSubmit<?> submit, StoredRow row, Set<String> checked,
			Supplier<Submitted> response) {
		return new Outcome(row, checked, true, submit.context(), response);
	}

	/** The response for a stored row, its units being those of the payload it was stored with. */
	private <P> Submitted submitted(CheckedSubmit<P> submit, StoredRow row) {
		return StoredUnits.fromStored(submit.context(), () -> response(submit, row));
	}

	private <P> Submitted response(CheckedSubmit<P> submit, StoredRow row) {
		P payload = mapper.convertValue(mapper.readTree(row.snapshot()).get("payload"), submit.type().payloadClass());
		List<Unit> units = submit.type().units(payload, mapper.readTree(row.answer()), submit.context());
		List<AnswerUnit> views = null;
		if (units != null) {
			views = AnswerUnit.of(units, UnitState.read(mapper, row.unitAttempts()),
					AnswerResult.CORRECT.code().equals(row.result()), submit.item().maxAttempts(), submit.redo(),
					false);
		}
		return new Submitted(submit.item().id(), row.result(), row.submittedAt(), row.complete(), views);
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
	}

	private void announce(UUID studentId, UUID lessonId, UUID itemId) {
		events.publishEvent(new AnswerSaved(studentId, lessonId, itemId));
	}

	JsonNode parse(String body) {
		if (body.isBlank()) {
			return mapper.nullNode();
		}
		try {
			return mapper.readerFor(JsonNode.class)
					.with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
					.readTree(body);
		}
		catch (JacksonException e) {
			throw ApiException.malformed();
		}
	}

	/** One submit of an automatically checked item. */
	private record CheckedSubmit<P>(
			UUID studentId,
			UUID courseId,
			UUID lessonId,
			AnswerableItem item,
			ItemType<P> type,
			P payload,
			JsonNode storedPayload,
			String snapshot,
			JsonNode value,
			AnswerContext context,
			boolean redo) {

		List<Unit> units(JsonNode answer) {
			return type.units(payload, answer, context);
		}

		UnitMerge merge(List<Unit> sent, List<Unit> previous, Map<String, UnitState> state) {
			return UnitMerge.of(type, sent, previous, state, item.maxAttempts(), redo);
		}

		/** The row to write; {@code attempts} is kept when no unit has a count. */
		StoredRow row(UnitMerge merge, JsonNode answer, boolean wasComplete, int attempts, Instant submittedAt) {
			List<Unit> units = units(answer);
			Map<String, UnitState> state = merge.stateOf(units);
			int highest = state.values().stream().mapToInt(UnitState::n).max().orElse(0);
			AnswerResult result = merge.allRight() ? AnswerResult.CORRECT : AnswerResult.WRONG;
			boolean complete = wasComplete || units.stream().allMatch(unit -> unit.value() != null);
			return new StoredRow(result.code(), answer.toString(), snapshot, UnitState.json(state), complete,
					highest > 0 ? highest : attempts, submittedAt);
		}
	}
}
