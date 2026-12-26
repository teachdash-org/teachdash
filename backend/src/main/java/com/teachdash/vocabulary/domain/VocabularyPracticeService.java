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
	 * The next trainer batch of the student: up to {@code size} entries of one language pair that are not learned. With
	 * no languages given it is the pair with most entries. Nothing is stored.
	 */
	public Batch batch(UUID studentId, boolean choose, int size, String sourceLanguage, String translationLanguage) {
		List<PracticeEntry> entries = practice.entriesInServingOrder(studentId);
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
			requireEnoughForChoice(new TranslationGroups(
					practice.pairTranslations(studentId, entry.sourceLanguage(), entry.translationLanguage()),
					normalisation));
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

	/** The gap-fill comparison of both languages of the pair, with the locale of the source language. */
	private CourseNormalisation normalisation(String sourceLanguage, String translationLanguage) {
		return normaliser.forLanguages(translationLanguage, sourceLanguage);
	}

	private static void requireEnoughForChoice(TranslationGroups groups) {
		if (!groups.enoughForChoice()) {
			throw ApiException.conflict("NOT_ENOUGH_ENTRIES");
		}
	}
}
