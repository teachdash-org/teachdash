package com.teachdash.vocabulary.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.vocabulary.domain.VocabularyEntry;

@Repository
public class WordlistRepository {

	public record StoredItem(
			String type,
			String payload) {

		@Override
		public String toString() {
			return "StoredItem[type=" + type + "]";
		}
	}

	/** One candidate word: its position, the duplicate key and whether the student already holds that key. */
	public record Keyed(
			int ordinal,
			String key,
			boolean existing) {

		@Override
		public String toString() {
			return "Keyed[ordinal=" + ordinal + ", existing=" + existing + "]";
		}
	}

	private final JdbcClient jdbc;

	WordlistRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Read after the item row is locked by {@code VocabularyRepository.itemInLesson}. */
	public Optional<StoredItem> findItem(UUID lessonId, UUID itemId) {
		return jdbc.sql("""
				select i.type, i.payload::text as payload
				from items i
				join parts p on p.id = i.part_id and p.lesson_id = :lessonId
				where i.id = :itemId
				""")
				.param("lessonId", lessonId)
				.param("itemId", itemId)
				.query((rs, rowNum) -> new StoredItem(rs.getString("type"), rs.getString("payload")))
				.optional();
	}

	/** The key of each word is computed in SQL, the same expression as the unique index of the entries. */
	public List<Keyed> keys(UUID studentId, String sourceLanguage, String translationLanguage, List<String> words) {
		return jdbc.sql("""
				select v.ord::int as ordinal, translate(lower(v.w), 'ё', 'е') as key,
				    exists (
				        select 1 from vocabulary_entries e
				        where e.student_id = :studentId
				            and e.source_language = :source
				            and e.translation_language = :translation
				            and translate(lower(e.text), 'ё', 'е') = translate(lower(v.w), 'ё', 'е')
				    ) as existing
				from unnest(cast(:words as text[])) with ordinality as v(w, ord)
				order by v.ord
				""")
				.param("studentId", studentId)
				.param("source", sourceLanguage)
				.param("translation", translationLanguage)
				.param("words", words.toArray(String[]::new))
				.query((rs, rowNum) -> new Keyed(rs.getInt("ordinal"), rs.getString("key"), rs.getBoolean("existing")))
				.list();
	}

	/** As {@link #keys} for terms of a course: letter case counts, the expression of the unique index of terms. */
	public List<Keyed> termKeys(UUID studentId, UUID courseId, List<String> terms) {
		return jdbc.sql("""
				select v.ord::int as ordinal, translate(v.w, 'Ёё', 'Ее') as key,
				    exists (
				        select 1 from vocabulary_entries e
				        where e.student_id = :studentId
				            and e.kind = 'term'
				            and e.term_course_id = :courseId
				            and translate(e.text, 'Ёё', 'Ее') = translate(v.w, 'Ёё', 'Ее')
				    ) as existing
				from unnest(cast(:words as text[])) with ordinality as v(w, ord)
				order by v.ord
				""")
				.param("studentId", studentId)
				.param("courseId", courseId)
				.param("words", terms.toArray(String[]::new))
				.query((rs, rowNum) -> new Keyed(rs.getInt("ordinal"), rs.getString("key"), rs.getBoolean("existing")))
				.list();
	}

	/** Returns the ids that were inserted; a row that conflicts is left out without aborting the transaction. */
	public List<UUID> insertAll(
			UUID studentId,
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID itemId,
			List<UUID> ids,
			List<String> texts,
			List<String> translations,
			String sourceLanguage,
			String translationLanguage,
			String addedBy,
			Instant now) {
		boolean term = translationLanguage == null;
		return jdbc.sql("""
				insert into vocabulary_entries (id, student_id, teacher_id, course_id, lesson_id, item_id, text,
				    translation, context, source_language, translation_language, added_by, created_at, updated_at,
				    kind, term_course_id)
				select v.id, :studentId, :teacherId, :courseId, cast(:lessonId as uuid), cast(:itemId as uuid), v.text,
				    v.translation, null, :source, :translation, :addedBy, :now, :now, :kind, cast(:termCourseId as uuid)
				from unnest(cast(:ids as uuid[]), cast(:texts as text[]), cast(:translations as text[]))
				    as v(id, text, translation)
				on conflict do nothing
				returning id
				""")
				.param("kind", term ? "term" : "word")
				.param("termCourseId", term ? courseId : null)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.param("itemId", itemId)
				.param("ids", ids.toArray(UUID[]::new))
				.param("texts", texts.toArray(String[]::new))
				.param("translations", translations.toArray(String[]::new))
				.param("source", sourceLanguage)
				.param("translation", translationLanguage)
				.param("addedBy", addedBy)
				.param("now", Timestamp.from(now))
				.query(UUID.class)
				.list();
	}

	/** The entries in the order of the ids, with their course and lesson, in one query. */
	public List<VocabularyEntry> readBack(UUID studentId, List<UUID> ids) {
		return jdbc.sql("""
				select e.id, upper(e.kind) as kind, e.text, e.translation, e.context, e.source_language, e.translation_language,
				    c.id as course_id, c.title as course_title, l.id as lesson_id, l.title as lesson_title,
				    e.item_id, e.added_by, e.created_at, e.updated_at
				from unnest(cast(:ids as uuid[])) with ordinality as o(id, ord)
				join vocabulary_entries e on e.id = o.id and e.student_id = :studentId
				left join courses c on c.id = e.course_id
				left join lessons l on l.id = e.lesson_id
				order by o.ord
				""")
				.param("studentId", studentId)
				.param("ids", ids.toArray(UUID[]::new))
				.query((rs, rowNum) -> new VocabularyEntry(
						rs.getObject("id", UUID.class),
						rs.getString("kind"),
						rs.getString("text"),
						rs.getString("translation"),
						rs.getString("context"),
						rs.getString("source_language"),
						rs.getString("translation_language"),
						rs.getObject("course_id", UUID.class),
						rs.getString("course_title"),
						rs.getObject("lesson_id", UUID.class),
						rs.getString("lesson_title"),
						rs.getObject("item_id", UUID.class),
						rs.getString("added_by"),
						rs.getTimestamp("created_at").toInstant(),
						rs.getTimestamp("updated_at").toInstant()))
				.list();
	}
}
