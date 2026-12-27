package com.teachdash.vocabulary.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.vocabulary.domain.ListedVocabularyEntry;
import com.teachdash.vocabulary.domain.ListedVocabularyEntry.Practice;
import com.teachdash.vocabulary.domain.TeacherCourse;
import com.teachdash.vocabulary.domain.VocabularyEntry;

@Repository
public class VocabularyRepository {

	public record CourseSource(
			UUID teacherId,
			String instructionLanguage,
			String targetLanguage) {
	}

	public record StudentLock(
			boolean active,
			String nativeLanguage) {
	}

	public record StoredTexts(
			String text,
			String translation,
			String context,
			boolean term) {

		@Override
		public String toString() {
			return "StoredTexts[]";
		}
	}

	private static final String VIEW_COLUMNS = """
			e.id, upper(e.kind) as kind, e.text, e.translation, e.context, e.source_language, e.translation_language,
			    c.id as course_id, c.title as course_title, l.id as lesson_id, l.title as lesson_title,
			    case when l.id is not null and (:teacherId::uuid is not null
			        or not exists (select 1 from items h join parts hp on hp.id = h.part_id
			            where h.id = e.item_id and (h.teacher_only or hp.hidden)))
			        then e.item_id end as item_id, e.added_by, e.created_at, e.updated_at
			""";

	private static final String VIEW_TABLES = """
			from vocabulary_entries e
			left join course_assignments ca on ca.course_id = e.course_id and ca.student_id = e.student_id
			left join courses c on c.id = ca.course_id
			left join lessons l on l.id = e.lesson_id and l.course_id = ca.course_id
			""";

	private static final String SELECT_VIEW = "select " + VIEW_COLUMNS + VIEW_TABLES;

	/** The view with the learning state; one state per entry at most, so the join adds no rows. */
	private static final String SELECT_LISTED = "select " + VIEW_COLUMNS
			+ ", p.streak, p.learned, p.last_practised_at " + VIEW_TABLES
			+ "left join vocabulary_practice p on p.entry_id = e.id\n";

	private static final String FILTER = """
			where e.student_id = :studentId
			    and (:teacherId::uuid is null or e.teacher_id = :teacherId::uuid)
			    and (:kind::text is null or e.kind = :kind)
			    and (:courseId::uuid is null or e.course_id = :courseId::uuid)
			    and (:lessonId::uuid is null or e.lesson_id = :lessonId::uuid)
			    and (:pattern::text is null
			        or translate(lower(e.text), 'ё', 'е') like translate(lower(:pattern), 'ё', 'е') escape '\\'
			        or translate(lower(e.translation), 'ё', 'е') like translate(lower(:pattern), 'ё', 'е') escape '\\'
			        or translate(lower(e.context), 'ё', 'е') like translate(lower(:pattern), 'ё', 'е') escape '\\')
			""";

	private static final RowMapper<VocabularyEntry> VIEW = (rs, rowNum) -> new VocabularyEntry(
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
			rs.getTimestamp("updated_at").toInstant());

	private static final RowMapper<ListedVocabularyEntry> LISTED = (rs, rowNum) -> {
		Timestamp practisedAt = rs.getTimestamp("last_practised_at");
		Practice practice = practisedAt == null
				? null
				: new Practice(rs.getInt("streak"), rs.getBoolean("learned"), practisedAt.toInstant());
		return new ListedVocabularyEntry(VIEW.mapRow(rs, rowNum), practice);
	};

	private final JdbcClient jdbc;

	VocabularyRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public Optional<CourseSource> findAssignedCourse(UUID studentId, UUID courseId) {
		return jdbc.sql("""
				select c.teacher_id, c.instruction_language, c.target_language
				from courses c
				join course_assignments ca on ca.course_id = c.id and ca.student_id = :studentId
				where c.id = :courseId
				""")
				.param("studentId", studentId)
				.param("courseId", courseId)
				.query((rs, rowNum) -> new CourseSource(
						rs.getObject("teacher_id", UUID.class),
						rs.getString("instruction_language"),
						rs.getString("target_language")))
				.optional();
	}

	public boolean lockTeacherShared(UUID teacherId) {
		return jdbc.sql("select 1 from users where id = :teacherId for share")
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** As {@link #lockTeacherShared}, for the teacher's own write: a deactivated teacher is not found. */
	public boolean lockActiveTeacherShared(UUID teacherId) {
		return jdbc.sql("select 1 from users where id = :teacherId and active for share")
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** The teacher's own course, assigned to the student. */
	public Optional<CourseSource> findOwnAssignedCourse(UUID teacherId, UUID studentId, UUID courseId) {
		return jdbc.sql("""
				select c.teacher_id, c.instruction_language, c.target_language
				from courses c
				join course_assignments ca on ca.course_id = c.id and ca.student_id = :studentId
				where c.id = :courseId and c.teacher_id = :teacherId
				""")
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.param("courseId", courseId)
				.query((rs, rowNum) -> new CourseSource(
						rs.getObject("teacher_id", UUID.class),
						rs.getString("instruction_language"),
						rs.getString("target_language")))
				.optional();
	}

	/** Locks the student's row; empty when there is no such user. Unlike the caller's own lock, an inactive user is returned. */
	public Optional<StudentLock> lockStudent(UUID studentId) {
		return jdbc.sql("select active, native_language from users where id = :studentId for update")
				.param("studentId", studentId)
				.query((rs, rowNum) -> new StudentLock(rs.getBoolean("active"), rs.getString("native_language")))
				.optional();
	}

	public boolean teacherHasStudent(UUID teacherId, UUID studentId) {
		return jdbc.sql("select 1 from teacher_students where teacher_id = :teacherId and student_id = :studentId")
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** {@code words}: the courses with a target language other than the native one; {@code terms}: those with none. */
	public List<TeacherCourse> findCoursesForEntries(
			UUID teacherId,
			UUID studentId,
			String nativeLanguage,
			boolean words,
			boolean terms) {
		return jdbc.sql("""
				select c.id, c.title, c.target_language
				from courses c
				join course_assignments ca on ca.course_id = c.id and ca.student_id = :studentId
				where c.teacher_id = :teacherId
				    and ((:words and c.target_language is not null and c.target_language <> :nativeLanguage)
				        or (:terms and c.target_language is null))
				order by c.title collate "und-x-icu", c.id
				""")
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.param("nativeLanguage", nativeLanguage)
				.param("words", words)
				.param("terms", terms)
				.query((rs, rowNum) -> new TeacherCourse(
						rs.getObject("id", UUID.class),
						rs.getString("title"),
						rs.getString("target_language")))
				.list();
	}

	/**
	 * A teacher-only item or one of a hidden part is not found. The item flag is tested by the locking select; for the
	 * part flag the caller holds the teacher's row, which a part hide waits for.
	 */
	public boolean itemInLesson(UUID itemId, UUID lessonId) {
		return jdbc.sql("""
				select 1
				from items i
				join parts p on p.id = i.part_id
				where i.id = :itemId and p.lesson_id = :lessonId and not i.teacher_only and not p.hidden
				for key share of i
				""")
				.param("itemId", itemId)
				.param("lessonId", lessonId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	public long count(UUID studentId) {
		return jdbc.sql("select count(*) from vocabulary_entries where student_id = :studentId")
				.param("studentId", studentId)
				.query(Long.class)
				.single();
	}

	/**
	 * The course decides the kind; a term has no translation language and a word has one. A write that disagrees stops
	 * here, with no value in the message: the database would log the failing row.
	 */
	public static void requireKind(boolean term, String translationLanguage) {
		if (term != (translationLanguage == null)) {
			throw new IllegalStateException("Entry kind does not match its translation language");
		}
	}

	public void insert(
			UUID id,
			UUID studentId,
			UUID teacherId,
			UUID courseId,
			boolean term,
			UUID lessonId,
			UUID itemId,
			String text,
			String translation,
			String context,
			String sourceLanguage,
			String translationLanguage,
			String addedBy,
			Instant now) {
		requireKind(term, translationLanguage);
		jdbc.sql("""
				insert into vocabulary_entries (id, student_id, teacher_id, course_id, lesson_id, item_id, text,
				    translation, context, source_language, translation_language, added_by, created_at, updated_at,
				    kind, term_course_id)
				values (:id, :studentId, :teacherId, :courseId, :lessonId, :itemId, :text, :translation, :context,
				    :sourceLanguage, :translationLanguage, :addedBy, :now, :now, :kind, :termCourseId)
				""")
				.param("kind", term ? "term" : "word")
				.param("termCourseId", term ? courseId : null)
				.param("id", id)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.param("itemId", itemId)
				.param("text", text)
				.param("translation", translation)
				.param("context", context)
				.param("sourceLanguage", sourceLanguage)
				.param("translationLanguage", translationLanguage)
				.param("addedBy", addedBy)
				.param("now", Timestamp.from(now))
				.update();
	}

	/** {@code teacherId} null: the student's own view of every entry; set: only the entries of that teacher. */
	public Optional<VocabularyEntry> findView(UUID id, UUID studentId, UUID teacherId) {
		return jdbc.sql(SELECT_VIEW
				+ " where e.id = :id and e.student_id = :studentId"
				+ " and (:teacherId::uuid is null or e.teacher_id = :teacherId::uuid)")
				.param("id", id)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.query(VIEW)
				.optional();
	}

	/** The stored texts of the student's entry; the row stays locked until the commit. */
	public Optional<StoredTexts> findForUpdate(UUID id, UUID studentId, UUID teacherId) {
		return jdbc.sql("""
				select text, translation, context, kind
				from vocabulary_entries
				where id = :id and student_id = :studentId
				    and (:teacherId::uuid is null or teacher_id = :teacherId::uuid)
				for update
				""")
				.param("id", id)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new StoredTexts(
						rs.getString("text"),
						rs.getString("translation"),
						rs.getString("context"),
						"term".equals(rs.getString("kind"))))
				.optional();
	}

	public void update(UUID id, String text, String translation, String context, Instant now) {
		jdbc.sql("""
				update vocabulary_entries
				set text = :text, translation = :translation, context = :context, updated_at = greatest(:now, updated_at + interval '1 millisecond')
				where id = :id
				""")
				.param("id", id)
				.param("text", text)
				.param("translation", translation)
				.param("context", context)
				.param("now", Timestamp.from(now))
				.update();
	}

	public int delete(UUID id, UUID studentId, UUID teacherId) {
		return jdbc.sql("""
				delete from vocabulary_entries
				where id = :id and student_id = :studentId
				    and (:teacherId::uuid is null or teacher_id = :teacherId::uuid)
				""")
				.param("id", id)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.update();
	}

	/** {@code kind}: the stored value; null for both kinds. */
	public List<ListedVocabularyEntry> findPage(
			UUID studentId,
			UUID teacherId,
			String pattern,
			UUID courseId,
			UUID lessonId,
			String kind,
			int size,
			long offset) {
		return jdbc.sql(SELECT_LISTED + FILTER + """
				order by (l.id is null),
				    case when l.id is not null then max(e.created_at) over (partition by l.id) end desc nulls last,
				    l.id, e.created_at desc, e.id
				limit :size offset :offset
				""")
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.param("pattern", pattern)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.param("kind", kind)
				.param("size", size)
				.param("offset", offset)
				.query(LISTED)
				.list();
	}

	public long countFiltered(
			UUID studentId,
			UUID teacherId,
			String pattern,
			UUID courseId,
			UUID lessonId,
			String kind) {
		return jdbc.sql("select count(*) from vocabulary_entries e " + FILTER)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.param("pattern", pattern)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.param("kind", kind)
				.query(Long.class)
				.single();
	}
}
