package com.teachdash.answers.domain;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
import com.teachdash.answers.persistence.AnswerRepository.StoredRow;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository.Saved;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository.UnfinishedRow;
import com.teachdash.common.ApiException;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Submits unfinished answers in the transaction of a homework send, which holds the rows of the teacher and the
 * student. An item that cannot be submitted is skipped and keeps its row; only a database error fails the send.
 */
@Component
public class UnfinishedSend {

	public record Item(
			UUID itemId,
			UUID lessonId) {
	}

	private static final Logger log = LoggerFactory.getLogger(UnfinishedSend.class);

	private final UnfinishedAnswerRepository unfinished;

	private final AnswerRepository answers;

	private final AnswerService answerService;

	private final UnfinishedCut unfinishedCut;

	private final ItemTypeRegistry registry;

	private final ObjectMapper mapper;

	private final ApplicationEventPublisher events;

	UnfinishedSend(
			UnfinishedAnswerRepository unfinished,
			AnswerRepository answers,
			AnswerService answerService,
			UnfinishedCut unfinishedCut,
			ItemTypeRegistry registry,
			ObjectMapper mapper,
			ApplicationEventPublisher events) {
		this.unfinished = unfinished;
		this.answers = answers;
		this.answerService = answerService;
		this.unfinishedCut = unfinishedCut;
		this.registry = registry;
		this.mapper = mapper;
		this.events = events;
	}

	/** The items are the ones that the student may submit, in the order to submit them. */
	public void submit(UUID studentId, UUID courseId, List<Item> items) {
		Set<UUID> saved = unfinished.findForItems(studentId, courseId, items.stream().map(Item::itemId).toList())
				.stream()
				.map(UnfinishedRow::itemId)
				.collect(Collectors.toSet());
		items.stream()
				.filter(item -> saved.contains(item.itemId()))
				.forEach(item -> submit(studentId, courseId, item));
	}

	private void submit(UUID studentId, UUID courseId, Item target) {
		if (!answers.lockOpenLesson(studentId, courseId, target.lessonId())) {
			return;
		}
		answers.findVisibleItemInLesson(target.lessonId(), target.itemId())
				.ifPresent(item -> submit(studentId, courseId, target.lessonId(), item));
	}

	private void submit(UUID studentId, UUID courseId, UUID lessonId, AnswerableItem item) {
		StoredRow answer = answers.lockRow(studentId, item.id()).orElse(null);
		Saved saved = unfinished.lock(studentId, item.id()).orElseThrow();
		ItemType<?> type;
		JsonNode value;
		AnswerService.Outcome outcome;
		try {
			type = registry.find(item.type()).orElseThrow();
			value = toSubmit(studentId, courseId, item, type, saved, answer);
			if (value == null) {
				return;
			}
			outcome = answerService.store(studentId, courseId, lessonId, item, type,
					mapper.createObjectNode().set("answer", value));
		}
		catch (DataAccessException e) {
			throw e;
		}
		// A refusal of the submit, thrown before any write.
		catch (ApiException e) {
			return;
		}
		// Corrupt stored data. The message and the cause may hold answer text.
		catch (RuntimeException e) {
			log.warn("Unfinished answer of item {} of student {} was not submitted", item.id(), studentId);
			return;
		}
		boolean cut = unfinishedCut.apply(studentId, courseId, item, type, outcome, value);
		if (cut && !outcome.wrote()) {
			events.publishEvent(new UnfinishedChanged(studentId, lessonId, item.id(), false));
		}
	}

	/** The value to submit, or null where there is nothing to check. */
	private <P> JsonNode toSubmit(UUID studentId, UUID courseId, AnswerableItem item, ItemType<P> type, Saved saved,
			StoredRow answer) {
		JsonNode storedPayload = mapper.readTree(item.payload());
		if (saved.itemPayload() == null
				|| !AnswerContent.same(storedPayload, mapper.readTree(saved.itemPayload()))) {
			return null;
		}
		P payload = mapper.convertValue(storedPayload, type.payloadClass());
		boolean autoChecked = type.autoChecked(payload);
		JsonNode value = mapper.readTree(saved.answer());
		// A test question with nothing chosen is left to the check of its key, and without a check it says nothing.
		if (UnfinishedValue.nothingFilled(type.code(), value) || !autoChecked && UnfinishedValue.empty(value)) {
			return null;
		}
		// The check accepts such a value of a finished answer and would take the row away.
		if (autoChecked && answer != null
				&& AnswerContent.same(storedPayload, mapper.readTree(answer.snapshot()).path("payload"))
				&& answerService.finished(studentId, courseId, item, type, payload, answer)) {
			return null;
		}
		return UnfinishedValue.normalised(type, value);
	}
}
