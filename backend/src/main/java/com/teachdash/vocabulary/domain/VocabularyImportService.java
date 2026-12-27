package com.teachdash.vocabulary.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.common.ApiException;

/** Adds the entries of pasted lines to a student's dictionary in one transaction (vocabulary R10, R11). */
@Service
public class VocabularyImportService {

	private static final Logger log = LoggerFactory.getLogger(VocabularyImportService.class);

	public record RejectedLine(
			int line,
			String field,
			String code) {
	}

	/** {@code skipped} holds the numbers of the duplicate lines; both line lists are in line order. */
	public record Result(
			List<VocabularyEntry> added,
			List<Integer> skipped,
			List<RejectedLine> rejected) {

		@Override
		public String toString() {
			return "Result[added=" + added.size() + ", skipped=" + skipped.size() + ", rejected=" + rejected.size()
					+ "]";
		}
	}

	private final VocabularyAccess checks;
	private final VocabularyBatch batch;

	VocabularyImportService(VocabularyAccess checks, VocabularyBatch batch) {
		this.checks = checks;
		this.batch = batch;
	}

	@Transactional
	public Result importByStudent(UUID studentId, UUID courseId, String text) {
		return add(studentId, courseId, checks.student(studentId, courseId), "STUDENT", text);
	}

	@Transactional
	public Result importByTeacher(UUID teacherId, UUID studentId, UUID courseId, String text) {
		return add(studentId, courseId, checks.teacher(teacherId, studentId, courseId), "TEACHER", text);
	}

	private Result add(UUID studentId, UUID courseId, VocabularyAccess.Granted granted, String addedBy, String text) {
		boolean term = granted.course().targetLanguage() == null;
		String source = term ? granted.course().instructionLanguage() : granted.course().targetLanguage();
		String translation = term ? null : granted.nativeLanguage();
		if (!term && source.equals(translation)) {
			throw new ApiException(HttpStatus.CONFLICT, "TRANSLATION_NOT_APPLICABLE");
		}

		ImportLines.Parsed parsed = ImportLines.parse(text);
		VocabularyBatch.Target target = new VocabularyBatch.Target(studentId, granted.course().teacherId(), courseId,
				term, null, null, source, translation, addedBy);
		Optional<VocabularyBatch.Outcome> outcome = insert(target, parsed.candidates());
		if (outcome.isEmpty()) {
			log.info("Vocabulary import refused: student={} addedBy={} added=0 rejected={} "
					+ "outcome=VOCABULARY_LIMIT_REACHED", studentId, addedBy, parsed.rejected().size());
			throw new ApiException(HttpStatus.CONFLICT, "VOCABULARY_LIMIT_REACHED");
		}

		List<VocabularyEntry> added = outcome.get().added();
		List<Integer> skipped = outcome.get().skipped().stream()
				.map(position -> parsed.candidates().get(position).line())
				.sorted()
				.toList();
		log.info("Vocabulary import: student={} addedBy={} added={} skipped={} rejected={} outcome=OK", studentId,
				addedBy, added.size(), skipped.size(), parsed.rejected().size());
		return new Result(added, skipped, parsed.rejected());
	}

	/** A parent deleted meanwhile is 404; the cause is dropped, as it could quote a row. */
	private Optional<VocabularyBatch.Outcome> insert(
			VocabularyBatch.Target target,
			List<ImportLines.Candidate> candidates) {
		try {
			return batch.add(target,
					candidates.stream().map(c -> new VocabularyBatch.Word(c.word(), c.translation())).toList());
		}
		catch (DataIntegrityViolationException e) {
			if (!VocabularyService.isForeignKeyViolation(e)) {
				throw e;
			}
			throw ApiException.notFound();
		}
	}
}
