package com.teachdash.vocabulary.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class VocabularyPracticeRepository {

	public record PractisedEntry(
			String text,
			String translation,
			String sourceLanguage,
			String translationLanguage,
			UUID termCourseId) {

		@Override
		public String toString() {
			return "PractisedEntry[]";
		}
	}

	public record Progress(
			int streak,
			boolean learned) {
	}

	/** What a counted answer with a request id leaves: its result and the hash of its mode and answer. */
	public record KeptResult(
			byte[] fingerprint,
			boolean correct,
			String expected,
			int streak,
			boolean learned) {

		@Override
		public String toString() {
			return "KeptResult[]";
		}
	}

	/**
	 * One entry to practise. A term has {@code termCourseId}, the course it was added for, and {@code courseId} with
	 * {@code courseTitle} only while that course is assigned to the student; a word has none of the three read for it.
	 */
	public record PracticeEntry(
			UUID id,
			String text,
			String translation,
			String sourceLanguage,
			String translationLanguage,
			Instant createdAt,
			boolean learned,
			UUID termCourseId,
			UUID courseId,
			String courseTitle) {

		@Override
		public String toString() {
			return "PracticeEntry[id=" + id + "]";
		}
	}

	private final JdbcClient jdbc;

	VocabularyPracticeRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * The student's entry, locked until the commit. The practice state is deliberately not joined: after waiting for
	 * the lock PostgreSQL rechecks the locked row only, so a joined state could be the old one.
	 */
	public Optional<PractisedEntry> lockEntry(UUID id, UUID studentId) {
		return jdbc.sql("""
				select text, translation, source_language, translation_language, term_course_id
				from vocabulary_entries
				where id = :id and student_id = :studentId
				for update
				""")
				.param("id", id)
				.param("studentId", studentId)
				.query((rs, rowNum) -> new PractisedEntry(
						rs.getString("text"),
						rs.getString("translation"),
						rs.getString("source_language"),
						rs.getString("translation_language"),
						rs.getObject("term_course_id", UUID.class)))
				.optional();
	}

	/**
	 * The student's entries of one kind ({@code word} or {@code term}) in serving order: never practised (newest
	 * first), then last answered wrong, then the rest, both by the oldest practice; ties by id, in the order of the
	 * database.
	 */
	public List<PracticeEntry> entriesInServingOrder(UUID studentId, String kind) {
		return jdbc.sql("""
				select e.id, e.text, e.translation, e.source_language, e.translation_language, e.created_at,
				    coalesce(p.learned, false) as learned, e.term_course_id, c.id as course_id, c.title as course_title
				from vocabulary_entries e
				left join vocabulary_practice p on p.entry_id = e.id
				left join course_assignments ca on ca.course_id = e.course_id and ca.student_id = e.student_id
				    and e.kind = 'term'
				left join courses c on c.id = ca.course_id
				where e.student_id = :studentId and e.kind = :kind
				order by case when p.entry_id is null then 0
				              when not p.learned and not p.last_answer_correct then 1
				              else 2 end,
				    case when p.entry_id is null then e.created_at end desc,
				    p.last_practised_at,
				    e.id
				""")
				.param("studentId", studentId)
				.param("kind", kind)
				.query((rs, rowNum) -> new PracticeEntry(
						rs.getObject("id", UUID.class),
						rs.getString("text"),
						rs.getString("translation"),
						rs.getString("source_language"),
						rs.getString("translation_language"),
						rs.getTimestamp("created_at").toInstant(),
						rs.getBoolean("learned"),
						rs.getObject("term_course_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getString("course_title")))
				.list();
	}

	/** The translations of all the student's entries of one language pair. */
	public List<String> pairTranslations(UUID studentId, String sourceLanguage, String translationLanguage) {
		return jdbc.sql("""
				select translation
				from vocabulary_entries
				where student_id = :studentId and source_language = :sourceLanguage
				    and translation_language = :translationLanguage
				""")
				.param("studentId", studentId)
				.param("sourceLanguage", sourceLanguage)
				.param("translationLanguage", translationLanguage)
				.query(String.class)
				.list();
	}

	/** The definitions of all the student's terms added for one course, also after its deletion. */
	public List<String> termDefinitions(UUID studentId, UUID termCourseId) {
		return jdbc.sql("""
				select translation
				from vocabulary_entries
				where student_id = :studentId and term_course_id = :termCourseId
				""")
				.param("studentId", studentId)
				.param("termCourseId", termCourseId)
				.query(String.class)
				.list();
	}

	public Optional<KeptResult> keptResult(UUID entryId, UUID requestId) {
		return jdbc.sql("""
				select fingerprint, correct, expected, streak, learned
				from vocabulary_practice_results
				where entry_id = :entryId and request_id = :requestId
				""")
				.param("entryId", entryId)
				.param("requestId", requestId)
				.query((rs, rowNum) -> new KeptResult(
						rs.getBytes("fingerprint"),
						rs.getBoolean("correct"),
						rs.getString("expected"),
						rs.getInt("streak"),
						rs.getBoolean("learned")))
				.optional();
	}

	/** Keeps the result and forgets all but the 10 newest of the entry. The caller holds the lock of the entry. */
	public void keepResult(UUID entryId, UUID requestId, KeptResult result) {
		jdbc.sql("""
				insert into vocabulary_practice_results (entry_id, request_id, fingerprint, correct, expected,
				    streak, learned)
				values (:entryId, :requestId, :fingerprint, :correct, :expected, :streak, :learned)
				""")
				.param("entryId", entryId)
				.param("requestId", requestId)
				.param("fingerprint", result.fingerprint())
				.param("correct", result.correct())
				.param("expected", result.expected())
				.param("streak", result.streak())
				.param("learned", result.learned())
				.update();
		jdbc.sql("""
				delete from vocabulary_practice_results
				where entry_id = :entryId and seq not in (
				    select seq
				    from vocabulary_practice_results
				    where entry_id = :entryId
				    order by seq desc
				    limit 10)
				""")
				.param("entryId", entryId)
				.update();
	}

	/** Counts one answer; the new state is computed from the stored one in this statement. */
	public Progress recordAnswer(UUID entryId, boolean correct, Instant now) {
		return jdbc.sql("""
				insert into vocabulary_practice as p (entry_id, streak, learned, last_answer_correct,
				    last_practised_at)
				values (:id, case when :correct then 1 else 0 end, false, :correct, :now)
				on conflict (entry_id) do update set
				    streak = case when :correct then least(p.streak + 1, 3) else 0 end,
				    learned = :correct and p.streak >= 2,
				    last_answer_correct = :correct,
				    last_practised_at = :now
				returning streak, learned
				""")
				.param("id", entryId)
				.param("correct", correct)
				.param("now", Timestamp.from(now))
				.query((rs, rowNum) -> new Progress(rs.getInt("streak"), rs.getBoolean("learned")))
				.single();
	}
}
