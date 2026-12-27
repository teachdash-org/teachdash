package com.teachdash.answers.domain;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
import com.teachdash.answers.persistence.AnswerRepository.StoredRow;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository.Saved;
import com.teachdash.homework.domain.HomeworkLockReader;
import com.teachdash.items.domain.ItemType;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Takes out of the unfinished answer what a successful submit has dealt with. */
@Component
class UnfinishedCut {

	private final UnfinishedAnswerRepository unfinished;

	private final AnswerRepository answers;

	private final ObjectMapper mapper;

	private final HomeworkLockReader locks;

	UnfinishedCut(UnfinishedAnswerRepository unfinished, AnswerRepository answers, ObjectMapper mapper,
			HomeworkLockReader locks) {
		this.unfinished = unfinished;
		this.answers = answers;
		this.mapper = mapper;
		this.locks = locks;
	}

	/**
	 * {@code sent} is the value that was submitted and accepted. True when the row was removed or its value changed,
	 * so that a read returns something else.
	 */
	<P> boolean apply(UUID studentId, UUID courseId, AnswerableItem item, ItemType<P> type,
			AnswerService.Outcome outcome, JsonNode sent) {
		JsonNode storedPayload = mapper.readTree(item.payload());
		P payload = mapper.convertValue(storedPayload, type.payloadClass());
		// The value of an item that is not checked automatically is submitted whole.
		if (!type.autoChecked(payload)) {
			return answers.deleteUnfinishedByStudentAndItem(studentId, item.id());
		}
		Saved saved = unfinished.lock(studentId, item.id()).orElse(null);
		if (saved == null) {
			return false;
		}
		JsonNode value = mapper.readTree(saved.answer());
		boolean sameContent = saved.itemPayload() != null
				&& AnswerContent.same(storedPayload, mapper.readTree(saved.itemPayload()));
		// A submitted value of an automatically checked item has one element per element of a valid answer.
		if (!sameContent || !UnfinishedValue.hasShape(type.code(), value, sent.size())) {
			if (value.equals(sent)) {
				return answers.deleteUnfinishedByStudentAndItem(studentId, item.id());
			}
			// The newer answer must never be replaced by this value, also not after the edit is taken back.
			if (!sameContent && outcome.wrote()) {
				unfinished.forgetPayload(studentId, item.id());
			}
			return false;
		}
		// A stored answer counts only with the content that the item has now.
		StoredRow answer = outcome.row();
		if (answer != null && !AnswerContent.same(storedPayload, mapper.readTree(answer.snapshot()).path("payload"))) {
			answer = null;
		}
		Set<String> done = new HashSet<>(outcome.checked());
		JsonNode stored = null;
		if (answer != null) {
			stored = mapper.readTree(answer.answer());
			StoredUnits.of(mapper, type, payload, outcome.context(), answer)
					.views(answer, item.maxAttempts(), locks.isRedo(studentId, item.id()))
					.stream()
					.filter(AnswerUnit::finished)
					.forEach(unit -> done.add(unit.key()));
		}
		for (UnfinishedValue.Part part : UnfinishedValue.parts(type.code(), value, stored)) {
			if (part.key() != null && (part.empty() || part.equalsStored())) {
				done.add(part.key());
			}
		}
		JsonNode rest = type.emptied(value, done);
		if (UnfinishedValue.parts(type.code(), rest, null).stream().allMatch(UnfinishedValue.Part::empty)) {
			return answers.deleteUnfinishedByStudentAndItem(studentId, item.id());
		}
		if (rest.equals(value)) {
			return false;
		}
		unfinished.updateAnswer(studentId, item.id(), rest.toString());
		return true;
	}
}
