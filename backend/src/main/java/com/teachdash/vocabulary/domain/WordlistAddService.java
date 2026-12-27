package com.teachdash.vocabulary.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.RequestBodyText;
import com.teachdash.items.domain.wordlist.WordlistPayload;
import com.teachdash.items.domain.wordlist.WordlistWord;
import com.teachdash.vocabulary.persistence.VocabularyRepository;
import com.teachdash.vocabulary.persistence.VocabularyRepository.CourseSource;
import com.teachdash.vocabulary.persistence.WordlistRepository;
import com.teachdash.vocabulary.persistence.WordlistRepository.StoredItem;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Adds the words of a wordlist item to the student's dictionary in one transaction (item-wordlist R3), as terms in a
 * course with no target language (R4).
 */
@Service
public class WordlistAddService {

	private static final Logger log = LoggerFactory.getLogger(WordlistAddService.class);

	private static final String ITEM_TYPE = "wordlist";
	private static final int MAX_WORDS = 50;

	public record Result(
			List<VocabularyEntry> added,
			List<String> skipped) {

		@Override
		public String toString() {
			return "Result[added=" + added.size() + ", skipped=" + skipped.size() + "]";
		}
	}

	private final VocabularyRepository entries;
	private final WordlistRepository wordlists;
	private final UserRepository users;
	private final AnswerRepository access;
	private final ObjectMapper mapper;
	private final VocabularyBatch batch;

	WordlistAddService(
			VocabularyRepository entries,
			WordlistRepository wordlists,
			UserRepository users,
			AnswerRepository access,
			ObjectMapper mapper,
			VocabularyBatch batch) {
		this.entries = entries;
		this.wordlists = wordlists;
		this.users = users;
		this.access = access;
		this.mapper = mapper;
		this.batch = batch;
	}

	@Transactional
	public Result add(UUID studentId, UUID courseId, UUID lessonId, UUID itemId, RequestBodyText body) {
		CourseSource course = entries.findAssignedCourse(studentId, courseId).orElseThrow(ApiException::notFound);
		if (!entries.lockTeacherShared(course.teacherId())) {
			throw ApiException.notFound();
		}
		User student = users.findActiveByIdForUpdate(studentId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!access.lockAssignment(studentId, courseId) || !access.lockOpenLesson(studentId, courseId, lessonId)
				|| !entries.itemInLesson(itemId, lessonId)) {
			throw ApiException.notFound();
		}
		StoredItem item = wordlists.findItem(lessonId, itemId)
				.filter(stored -> ITEM_TYPE.equals(stored.type()))
				.orElseThrow(ApiException::notFound);
		boolean term = course.targetLanguage() == null;
		WordlistPayload payload = payload(item, term);
		List<WordlistWord> rows = chooseRows(parse(body.text()), payload.words());

		String source = term ? course.instructionLanguage() : course.targetLanguage();
		// a term has no translation language, whatever its item names
		String translation = term ? null : payload.translationLanguage();
		if (!term && (source.equals(student.getNativeLanguage()) || source.equals(translation))) {
			throw new ApiException(HttpStatus.CONFLICT, "TRANSLATION_NOT_APPLICABLE");
		}

		VocabularyBatch.Target target = new VocabularyBatch.Target(studentId, course.teacherId(), courseId, term,
				lessonId, itemId, source, translation, "STUDENT");
		Optional<VocabularyBatch.Outcome> outcome = batch.add(target,
				rows.stream().map(row -> new VocabularyBatch.Word(row.word(), row.translation())).toList());
		if (outcome.isEmpty()) {
			log.info("Wordlist add refused: student={} item={} outcome=VOCABULARY_LIMIT_REACHED", studentId, itemId);
			throw new ApiException(HttpStatus.CONFLICT, "VOCABULARY_LIMIT_REACHED");
		}
		List<VocabularyEntry> added = outcome.get().added();
		List<String> skipped = outcome.get().skipped().stream().map(position -> rows.get(position).word()).toList();
		log.info("Wordlist add: student={} item={} added={} skipped={} outcome=OK", studentId, itemId, added.size(),
				skipped.size());
		return new Result(added, skipped);
	}

	/** Only the list of a course with no target language may name no translation language. */
	private WordlistPayload payload(StoredItem item, boolean term) {
		try {
			WordlistPayload payload = mapper.readValue(item.payload(), WordlistPayload.class);
			if (payload == null || !term && payload.translationLanguage() == null || payload.words() == null
					|| payload.words().stream().anyMatch(row -> row == null || row.word() == null
							|| row.translation() == null)) {
				throw new IllegalStateException("Corrupt wordlist payload");
			}
			return payload;
		}
		catch (JacksonException e) {
			throw new IllegalStateException("Corrupt wordlist payload");
		}
	}

	private JsonNode parse(String body) {
		JsonNode node;
		try {
			node = body.isBlank() ? null
					: mapper.readerFor(JsonNode.class).with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
							.readTree(body);
		}
		catch (JacksonException e) {
			throw ApiException.malformed();
		}
		if (node == null || !node.isObject()) {
			throw ApiException.malformed();
		}
		return node;
	}

	/** The rows to add, in item order for {@code all} and in request order for {@code words}. */
	private static List<WordlistWord> chooseRows(JsonNode body, List<WordlistWord> stored) {
		JsonNode words = nullToAbsent(body.get("words"));
		JsonNode all = nullToAbsent(body.get("all"));
		if (words == null && all == null) {
			throw ApiException.required("words");
		}
		if (all != null && (words != null || !all.isBoolean() || !all.booleanValue())) {
			throw invalid(FieldErrorCodes.INVALID_FORMAT, "all");
		}
		if (all != null) {
			return stored;
		}
		if (!words.isArray()) {
			throw invalid(FieldErrorCodes.INVALID_FORMAT, "words");
		}
		if (words.isEmpty()) {
			throw ApiException.required("words");
		}
		if (words.size() > MAX_WORDS) {
			throw invalid(FieldErrorCodes.TOO_LONG, "words");
		}
		List<WordlistWord> chosen = new ArrayList<>();
		List<FieldErrorDetail> errors = new ArrayList<>();
		for (int i = 0; i < words.size(); i++) {
			JsonNode element = words.get(i);
			WordlistWord row = element.isString() ? firstRow(stored, element.asString()) : null;
			if (row == null) {
				errors.add(new FieldErrorDetail("words[" + i + "]", FieldErrorCodes.INVALID_FORMAT));
			}
			else {
				chosen.add(row);
			}
		}
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		return chosen;
	}

	private static ApiException invalid(String code, String field) {
		return ApiException.fields(List.of(new FieldErrorDetail(field, code)));
	}

	private static JsonNode nullToAbsent(JsonNode node) {
		return node == null || node.isNull() ? null : node;
	}

	private static WordlistWord firstRow(List<WordlistWord> stored, String word) {
		return stored.stream().filter(row -> row.word().equals(word)).findFirst().orElse(null);
	}
}
