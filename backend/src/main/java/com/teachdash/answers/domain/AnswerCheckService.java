package com.teachdash.answers.domain;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerCheckRepository;
import com.teachdash.answers.persistence.AnswerCheckRepository.CheckableItem;
import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.CourseLanguages;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.RequestBodyText;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.items.domain.Unit;
import com.teachdash.items.domain.normalise.AnswerNormaliser;
import com.teachdash.items.domain.normalise.CourseNormalisation;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * What a first submit of an answer would give, for the teacher of the item (answers R30). It takes no lock, stores and
 * announces nothing, and applies neither the homework lock nor the attempt limit.
 */
@Service
public class AnswerCheckService {

	public record Checked(
			// null when every unit is empty
			String result,
			// marks, acceptedAnswers and units are null on an item not checked automatically
			List<String> marks,
			List<List<String>> acceptedAnswers,
			List<AnswerUnit> units) {
	}

	private final AnswerCheckRepository items;

	private final AnswerRepository answers;

	private final AnswerService submits;

	private final ItemTypeRegistry registry;

	private final ObjectMapper mapper;

	private final AnswerNormaliser normaliser;

	AnswerCheckService(
			AnswerCheckRepository items,
			AnswerRepository answers,
			AnswerService submits,
			ItemTypeRegistry registry,
			ObjectMapper mapper,
			AnswerNormaliser normaliser) {
		this.items = items;
		this.answers = answers;
		this.submits = submits;
		this.registry = registry;
		this.mapper = mapper;
		this.normaliser = normaliser;
	}

	@Transactional(readOnly = true)
	public Checked check(UUID teacherId, UUID courseId, UUID lessonId, UUID itemId, RequestBodyText body) {
		CheckableItem item = items.findOwnItem(teacherId, courseId, lessonId, itemId)
				.orElseThrow(ApiException::notFound);
		ItemType<?> type = registry.find(item.type()).filter(ItemType::answerable).orElseThrow(ApiException::notFound);
		JsonNode sent = submits.parse(body.text());
		// An answer of these types is a file of a student, which the teacher cannot send.
		if (type.linksFiles()) {
			throw ApiException.conflict("ITEM_NOT_CHECKABLE");
		}
		return check(courseId, itemId, item, type, sent);
	}

	private <P> Checked check(UUID courseId, UUID itemId, CheckableItem item, ItemType<P> type, JsonNode body) {
		CourseNormalisation normalisation = null;
		if (type.comparesText()) {
			CourseLanguages languages = answers.findCourseLanguages(courseId);
			normalisation = normaliser.forLanguages(languages.instructionLanguage(), languages.targetLanguage());
		}
		P payload = mapper.convertValue(mapper.readTree(item.payload()), type.payloadClass());
		// No student and no answer files: only the types that link files use them.
		AnswerContext context = new AnswerContext(null, courseId, itemId, null, normalisation);
		AnswerValidation validation = type.validateAnswer(payload, body, context);
		if (!validation.errors().isEmpty()) {
			throw ApiException.fields(validation.errors());
		}
		JsonNode value = validation.value();
		if (!type.autoChecked(payload)) {
			return new Checked(type.check(payload, value, context).code(), null, null, null);
		}
		List<Unit> sent = type.units(payload, value, context);
		List<Unit> none = type.units(payload, null, context);
		UnitMerge merge = UnitMerge.of(type, sent, none, new LinkedHashMap<>(), item.maxAttempts(), false);
		List<FieldErrorDetail> usedTwice = merge.usedOnceErrors(type);
		if (!usedTwice.isEmpty()) {
			throw ApiException.fields(usedTwice);
		}
		String result = null;
		if (!merge.checked().isEmpty()) {
			result = (merge.allRight() ? AnswerResult.CORRECT : AnswerResult.WRONG).code();
		}
		List<String> marks = type.marks(payload, value, context).stream().map(AnswerResult::code).toList();
		List<AnswerUnit> units = AnswerUnit.of(sent, merge.state(), false, item.maxAttempts(), false, true);
		return new Checked(result, marks, type.acceptedAnswers(payload, value), units);
	}
}
