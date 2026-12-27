package com.teachdash.vocabulary.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.common.ApiException;
import com.teachdash.items.domain.normalise.AnswerNormaliser;
import com.teachdash.items.domain.normalise.CourseNormalisation;
import com.teachdash.vocabulary.persistence.VocabularyPracticeRepository;
import com.teachdash.vocabulary.persistence.VocabularyPracticeRepository.KeptResult;
import com.teachdash.vocabulary.persistence.VocabularyPracticeRepository.PracticeEntry;
import com.teachdash.vocabulary.persistence.VocabularyPracticeRepository.PractisedEntry;
import com.teachdash.vocabulary.persistence.VocabularyPracticeRepository.Progress;

@Service
public class VocabularyPracticeService {

	public record CheckedAnswer(
			boolean correct,
			String expected,
			int streak,
			boolean learned) {

		@Override
		public String toString() {
			return "CheckedAnswer[correct=" + correct + ", streak=" + streak + ", learned=" + learned + "]";
		}
	}

	/** The entries of one language pair; the languages are null only for a student with no entries. */
	public record Batch(
			String sourceLanguage,
			String translationLanguage,
			List<Pair> pairs,
			List<Task> tasks) {

		@Override
		public String toString() {
			return "Batch[pairs=" + pairs + ", tasks=" + tasks.size() + "]";
		}
	}

	public record Pair(
			String sourceLanguage,
			String translationLanguage,
			int total,
			int learned) {
	}

	/** The terms of a student by the course they were added for; {@code groupId} is null only with no group. */
	public record TermBatch(
			List<Group> groups,
			UUID groupId,
			List<Task> tasks) {

		@Override
		public String toString() {
			return "TermBatch[groups=" + groups.size() + ", tasks=" + tasks.size() + "]";
		}
	}

	/** {@code courseId} and {@code courseTitle} are null when the course is deleted or not assigned. */
	public record Group(
			UUID groupId,
			UUID courseId,
			String courseTitle,
			int total,
			int learned) {

		@Override
		public String toString() {
			return "Group[groupId=" + groupId + ", total=" + total + ", learned=" + learned + "]";
		}
	}

	/** One task; {@code options} is null when the answer is typed. */
	public record Task(
			UUID entryId,
			String prompt,
			List<String> options) {

		@Override
		public String toString() {
			return "Task[entryId=" + entryId + "]";
		}
	}

	private record Languages(
			String source,
			String translation) {

		static Languages of(PracticeEntry entry) {
			return new Languages(entry.sourceLanguage(), entry.translationLanguage());
		}
	}

	private record PairStats(
			Pair pair,
			Instant newest) {

		static PairStats of(Languages languages, List<PracticeEntry> entries) {
			return new PairStats(
					new Pair(
							languages.source(),
							languages.translation(),
							entries.size(),
							(int) entries.stream().filter(PracticeEntry::learned).count()),
					entries.stream().map(PracticeEntry::createdAt).max(Comparator.naturalOrder()).orElseThrow());
		}
	}

	/** Most entries first, then the newest entry, then the languages. */
	private static final Comparator<PairStats> PAIR_ORDER = Comparator
			.comparingInt((PairStats stats) -> stats.pair().total())
			.reversed()
			.thenComparing(PairStats::newest, Comparator.reverseOrder())
			.thenComparing(stats -> stats.pair().sourceLanguage())
			.thenComparing(stats -> stats.pair().translationLanguage());

	private record GroupStats(
			Group group,
			Instant newest,
			List<PracticeEntry> entries) {

		static GroupStats of(UUID studentId, UUID termCourseId, List<PracticeEntry> entries) {
			PairStats stats = PairStats.of(Languages.of(entries.get(0)), entries);
			return new GroupStats(
					new Group(
							groupId(studentId, termCourseId),
							entries.get(0).courseId(),
							entries.get(0).courseTitle(),
							stats.pair().total(),
							stats.pair().learned()),
					stats.newest(),
					entries);
		}

		/** Computed on each read and stored nowhere; it does not name the course. */
		private static UUID groupId(UUID studentId, UUID termCourseId) {
			return UUID.nameUUIDFromBytes((studentId + ":" + termCourseId).getBytes(StandardCharsets.UTF_8));
		}
	}

	/** Most terms first, then the newest term, then the id as text ({@code UUID.compareTo} orders differently). */
	private static final Comparator<GroupStats> GROUP_ORDER = Comparator
			.comparingInt((GroupStats stats) -> stats.group().total())
			.reversed()
			.thenComparing(GroupStats::newest, Comparator.reverseOrder())
			.thenComparing(stats -> stats.group().groupId().toString());

	private final Random random = new Random();

	private final VocabularyPracticeRepository practice;
	private final AnswerNormaliser normaliser;
	private final Clock clock;

	VocabularyPracticeService(VocabularyPracticeRepository practice, AnswerNormaliser normaliser, Clock clock) {
		this.practice = practice;
		this.normaliser = normaliser;
		this.clock = clock;
	}

	/**
	 * The next trainer batch of the student's words: up to {@code size} entries of one language pair that are not learned. With
	 * no languages given it is the pair with most entries. Nothing is stored.
	 */
	public Batch batch(UUID studentId, boolean choose, int size, String sourceLanguage, String translationLanguage) {
		List<PracticeEntry> entries = practice.entriesInServingOrder(studentId, "word");
		List<Pair> pairs = entries.stream()
				.collect(Collectors.groupingBy(Languages::of))
				.entrySet()
				.stream()
				.map(group -> PairStats.of(group.getKey(), group.getValue()))
				.sorted(PAIR_ORDER)
				.map(PairStats::pair)
				.toList();
		Languages languages = sourceLanguage != null ? new Languages(sourceLanguage, translationLanguage)
				: pairs.stream()
						.findFirst()
						.map(pair -> new Languages(pair.sourceLanguage(), pair.translationLanguage()))
						.orElse(null);
		if (languages == null) {
			return new Batch(null, null, pairs, List.of());
		}
		List<PracticeEntry> ofPair = entries.stream()
				.filter(entry -> Languages.of(entry).equals(languages))
				.toList();
		List<PracticeEntry> served = ofPair.stream().filter(entry -> !entry.learned()).limit(size).toList();
		return new Batch(languages.source(), languages.translation(), pairs,
				choose ? choiceTasks(languages, ofPair, served) : typingTasks(served));
	}

	/**
	 * The next trainer batch of the student's terms: up to {@code size} terms of one group that are not learned. With
	 * no {@code groupId} it is the group with most terms; one that is no group of the student has no tasks. Nothing is
	 * stored.
	 */
	public TermBatch termBatch(UUID studentId, boolean choose, int size, UUID groupId) {
		List<GroupStats> stats = practice.entriesInServingOrder(studentId, "term")
				.stream()
				.collect(Collectors.groupingBy(PracticeEntry::termCourseId))
				.entrySet()
				.stream()
				.map(group -> GroupStats.of(studentId, group.getKey(), group.getValue()))
				.sorted(GROUP_ORDER)
				.toList();
		List<Group> groups = stats.stream().map(GroupStats::group).toList();
		UUID chosen = groupId != null ? groupId : groups.stream().findFirst().map(Group::groupId).orElse(null);
		List<PracticeEntry> ofGroup = stats.stream()
				.filter(group -> group.group().groupId().equals(chosen))
				.flatMap(group -> group.entries().stream())
				.toList();
		List<PracticeEntry> served = ofGroup.stream().filter(entry -> !entry.learned()).limit(size).toList();
		if (!choose) {
			return new TermBatch(groups, chosen, typingTasks(served));
		}
		return new TermBatch(groups, chosen,
				served.isEmpty() ? List.of() : choiceTasks(Languages.of(served.get(0)), ofGroup, served));
	}

	private List<Task> choiceTasks(Languages languages, List<PracticeEntry> ofPair, List<PracticeEntry> served) {
		if (served.isEmpty()) {
			return List.of();
		}
		TranslationGroups groups = new TranslationGroups(
				ofPair.stream().map(PracticeEntry::translation).toList(),
				normalisation(languages.source(), languages.translation()));
		requireEnoughForChoice(groups);
		return served.stream()
				.map(entry -> new Task(entry.id(), entry.text(), groups.options(entry.translation(), random)))
				.toList();
	}

	private static List<Task> typingTasks(List<PracticeEntry> served) {
		return served.stream().map(entry -> new Task(entry.id(), entry.translation(), null)).toList();
	}

	/**
	 * Checks one trainer answer to the student's entry and counts it: with {@code choose} against the translation,
	 * else against the text. With a {@code requestId} the result is kept, and the same answer sent again with it gets
	 * that result and counts nothing; another answer with it is refused.
	 */
	@Transactional
	public CheckedAnswer answer(UUID studentId, UUID entryId, boolean choose, String answer, UUID requestId) {
		PractisedEntry entry = practice.lockEntry(entryId, studentId).orElseThrow(ApiException::notFound);
		byte[] fingerprint = null;
		if (requestId != null) {
			// Read after the lock, so that it sees what a call that held the lock has kept.
			fingerprint = fingerprint(choose, answer);
			Optional<KeptResult> kept = practice.keptResult(entryId, requestId);
			if (kept.isPresent()) {
				return repeated(kept.get(), fingerprint);
			}
		}
		CourseNormalisation normalisation = normalisation(entry.sourceLanguage(), entry.translationLanguage());
		if (choose) {
			List<String> translations = entry.termCourseId() == null
					? practice.pairTranslations(studentId, entry.sourceLanguage(), entry.translationLanguage())
					: practice.termDefinitions(studentId, entry.termCourseId());
			requireEnoughForChoice(new TranslationGroups(translations, normalisation));
		}
		String expected = choose ? entry.translation() : entry.text();
		boolean correct = normalisation.normalise(answer).equals(normalisation.normalise(expected));
		Progress progress = practice.recordAnswer(entryId, correct,
				clock.instant().truncatedTo(ChronoUnit.MILLIS));
		if (requestId != null) {
			practice.keepResult(entryId, requestId,
					new KeptResult(fingerprint, correct, expected, progress.streak(), progress.learned()));
		}
		return new CheckedAnswer(correct, expected, progress.streak(), progress.learned());
	}

	private static CheckedAnswer repeated(KeptResult kept, byte[] fingerprint) {
		if (!Arrays.equals(kept.fingerprint(), fingerprint)) {
			throw ApiException.conflict("REQUEST_ID_REUSED");
		}
		return new CheckedAnswer(kept.correct(), kept.expected(), kept.streak(), kept.learned());
	}

	/** SHA-256 over the mode, a newline and the answer as sent; no mode holds a newline. */
	private static byte[] fingerprint(boolean choose, String answer) {
		String marked = (choose ? "CHOOSE" : "TYPE") + "\n" + answer;
		try {
			return MessageDigest.getInstance("SHA-256").digest(marked.getBytes(StandardCharsets.UTF_8));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/**
	 * The gap-fill comparison of both languages of the pair, with the locale of the source language. A term has no
	 * translation language: its source language is the instruction language of its course, and the only one.
	 */
	private CourseNormalisation normalisation(String sourceLanguage, String translationLanguage) {
		if (translationLanguage == null) {
			return normaliser.forLanguages(sourceLanguage, null);
		}
		return normaliser.forLanguages(translationLanguage, sourceLanguage);
	}

	private static void requireEnoughForChoice(TranslationGroups groups) {
		if (!groups.enoughForChoice()) {
			throw ApiException.conflict("NOT_ENOUGH_ENTRIES");
		}
	}
}
