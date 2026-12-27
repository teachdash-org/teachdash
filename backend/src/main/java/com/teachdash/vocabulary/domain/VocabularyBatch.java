package com.teachdash.vocabulary.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.teachdash.vocabulary.persistence.VocabularyRepository;
import com.teachdash.vocabulary.persistence.WordlistRepository;
import com.teachdash.vocabulary.persistence.WordlistRepository.Keyed;

/**
 * Adds many words to a dictionary inside the caller's transaction: duplicates are skipped and the cap holds
 * for the whole batch. The caller must hold the lock of the student row, which serialises the cap. A term target takes
 * terms of its course: their definitions are stored in one line.
 */
@Component
class VocabularyBatch {

	record Word(
			String text,
			String translation) {

		@Override
		public String toString() {
			return "Word[]";
		}
	}

	record Target(
			UUID studentId,
			UUID teacherId,
			UUID courseId,
			boolean term,
			UUID lessonId,
			UUID itemId,
			String sourceLanguage,
			String translationLanguage,
			String addedBy) {
	}

	/** {@code skipped} holds positions in the words: first the duplicates, then the rows the insert left out. */
	record Outcome(
			List<VocabularyEntry> added,
			List<Integer> skipped) {

		@Override
		public String toString() {
			return "Outcome[added=" + added.size() + ", skipped=" + skipped.size() + "]";
		}
	}

	private final VocabularyRepository entries;
	private final WordlistRepository wordlists;
	private final Clock clock;
	private final int maxPerStudent;

	VocabularyBatch(
			VocabularyRepository entries,
			WordlistRepository wordlists,
			Clock clock,
			@Value("${teachdash.vocabulary.max-per-student}") int maxPerStudent) {
		this.entries = entries;
		this.wordlists = wordlists;
		this.clock = clock;
		this.maxPerStudent = maxPerStudent;
	}

	/** Empty when the batch would exceed the cap; nothing is written then. */
	Optional<Outcome> add(Target target, List<Word> words) {
		boolean term = target.term();
		VocabularyRepository.requireKind(term, target.translationLanguage());
		List<String> texts = words.stream().map(Word::text).toList();
		List<Keyed> keyed = term
				? wordlists.termKeys(target.studentId(), target.courseId(), texts)
				: wordlists.keys(target.studentId(), target.sourceLanguage(), target.translationLanguage(), texts);
		List<Integer> fresh = new ArrayList<>();
		List<Integer> skipped = new ArrayList<>();
		Set<String> seen = new HashSet<>();
		for (int i = 0; i < words.size(); i++) {
			Keyed k = keyed.get(i);
			if (k.existing() || !seen.add(k.key())) {
				skipped.add(i);
			}
			else {
				fresh.add(i);
			}
		}
		if (entries.count(target.studentId()) + fresh.size() > maxPerStudent) {
			return Optional.empty();
		}

		if (fresh.isEmpty()) {
			return Optional.of(new Outcome(List.of(), skipped));
		}

		List<UUID> ids = fresh.stream().map(position -> UUID.randomUUID()).toList();
		Set<UUID> inserted = new HashSet<>(wordlists.insertAll(target.studentId(), target.teacherId(),
				target.courseId(), term, target.lessonId(), target.itemId(), ids,
				fresh.stream().map(position -> words.get(position).text()).toList(),
				fresh.stream()
						.map(position -> words.get(position).translation())
						.map(translation -> term ? VocabularyService.oneLine(translation) : translation)
						.toList(),
				target.sourceLanguage(),
				target.translationLanguage(), target.addedBy(), now()));
		List<UUID> keptIds = new ArrayList<>();
		for (int i = 0; i < ids.size(); i++) {
			if (inserted.contains(ids.get(i))) {
				keptIds.add(ids.get(i));
			}
			else {
				skipped.add(fresh.get(i));
			}
		}
		List<VocabularyEntry> added = keptIds.isEmpty() ? List.of() : wordlists.readBack(target.studentId(), keptIds);
		return Optional.of(new Outcome(added, skipped));
	}

	private Instant now() {
		return clock.instant().truncatedTo(ChronoUnit.MILLIS);
	}
}
