package com.teachdash.media.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.media.domain.MediaFile;

@Repository
public class MediaFileRepository {

	private static final RowMapper<MediaFile> MEDIA_FILE = (rs, row) -> new MediaFile(
			rs.getObject("id", UUID.class),
			rs.getObject("teacher_id", UUID.class),
			rs.getObject("student_id", UUID.class),
			rs.getString("kind"),
			rs.getString("content_type"),
			rs.getLong("size_bytes"),
			rs.getString("sha256"),
			rs.getString("storage_key"),
			rs.getTimestamp("created_at").toInstant());

	private final JdbcClient jdbc;

	public MediaFileRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void insert(MediaFile file) {
		jdbc.sql("""
				insert into media_files (id, teacher_id, student_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, :student, :kind, :contentType, :size, :sha256, :key, :createdAt)
				""")
				.param("id", file.id())
				.param("teacher", file.teacherId())
				.param("student", file.studentId())
				.param("kind", file.kind())
				.param("contentType", file.contentType())
				.param("size", file.sizeBytes())
				.param("sha256", file.sha256())
				.param("key", file.storageKey())
				.param("createdAt", Timestamp.from(file.createdAt()))
				.update();
	}

	public long usedBytes(UUID teacherId) {
		return jdbc.sql(
				"select coalesce(sum(size_bytes), 0) from media_files where teacher_id = :teacher and student_id is null")
				.param("teacher", teacherId)
				.query(Long.class)
				.single();
	}

	/** The sum of the sizes of the student's answer files. */
	public long usedBytesOfStudent(UUID studentId) {
		return jdbc.sql("select coalesce(sum(size_bytes), 0) from media_files where student_id = :student")
				.param("student", studentId)
				.query(Long.class)
				.single();
	}

	/** The sum of the sizes of the answer files of all the students of the teacher, removed students included. */
	public long usedBytesOfTeacherAnswers(UUID teacherId) {
		return jdbc.sql(
				"select coalesce(sum(size_bytes), 0) from media_files where teacher_id = :teacher and student_id is not null")
				.param("teacher", teacherId)
				.query(Long.class)
				.single();
	}

	/** A library file for its owner teacher or a student of an open lesson with a visible item that uses it; an answer file for its student and the teacher who owns it. */
	public Optional<MediaFile> findReadable(UUID id, UUID userId) {
		return jdbc.sql("""
				select m.id, m.teacher_id, m.student_id, m.kind, m.content_type, m.size_bytes, m.sha256, m.storage_key,
				       m.created_at
				from media_files m
				where m.id = :id
				  and (
				    -- a library file: its teacher, or a student of an open lesson with an item that uses it
				    (m.student_id is null
				      and (m.teacher_id = :user
				        or exists (
				          select 1
				          from item_media im
				          join items i on i.id = im.item_id and not i.teacher_only
				          join parts p on p.id = i.part_id and not p.hidden
				          join lessons l on l.id = p.lesson_id
				          join courses c on c.id = l.course_id
				          join lesson_access la on la.lesson_id = l.id and la.course_id = l.course_id
				          where im.media_id = m.id
				            and la.student_id = :user
				            and c.teacher_id = m.teacher_id)))
				    -- an answer file: its student, or the teacher who owns the file while the student is theirs
				    or (m.student_id is not null
				      and (m.student_id = :user
				        or (m.teacher_id = :user and exists (
				          select 1 from teacher_students ts
				          where ts.teacher_id = :user and ts.student_id = m.student_id))))
				  )
				""")
				.param("id", id)
				.param("user", userId)
				.query(MEDIA_FILE)
				.optional();
	}

	/** A library file used by an item of a lesson of its owner teacher, whether or not the owner is active; never an answer file. */
	public Optional<MediaFile> findForAdmin(UUID id) {
		return jdbc.sql("""
				select m.id, m.teacher_id, m.student_id, m.kind, m.content_type, m.size_bytes, m.sha256, m.storage_key,
				       m.created_at
				from media_files m
				where m.id = :id
				  and m.student_id is null
				  and exists (
				    select 1
				    from item_media im
				    join items i on i.id = im.item_id
				    join parts p on p.id = i.part_id
				    join lessons l on l.id = p.lesson_id
				    where im.media_id = m.id
				      and l.teacher_id = m.teacher_id)
				""")
				.param("id", id)
				.query(MEDIA_FILE)
				.optional();
	}

	/** A library file used by a visible item of the course or lesson of a live link, with an active owner, whose token hash is given. */
	public Optional<MediaFile> findShared(UUID id, Collection<String> tokenHashes) {
		return jdbc.sql("""
				select m.id, m.teacher_id, m.student_id, m.kind, m.content_type, m.size_bytes, m.sha256, m.storage_key,
				       m.created_at
				from media_files m
				where m.id = :id
				  and m.student_id is null
				  and exists (
				    select 1
				    from share_links s
				    join users u on u.id = s.teacher_id and u.active
				    join item_media im on im.media_id = m.id
				    join items i on i.id = im.item_id and not i.teacher_only
				    join parts p on p.id = i.part_id and not p.hidden
				    join lessons l on l.id = p.lesson_id
				    where s.token_hash = any(:hashes)
				      and s.teacher_id = m.teacher_id
				      and l.teacher_id = s.teacher_id
				      and (l.id = s.lesson_id or l.course_id = s.course_id))
				""")
				.param("id", id)
				.param("hashes", tokenHashes.toArray(String[]::new))
				.query(MEDIA_FILE)
				.optional();
	}

	/** The teacher's files of the given kind among the given ids. */
	public List<MediaFile> findOwnOfKind(Collection<UUID> ids, UUID teacherId, String kind) {
		return jdbc.sql("""
				select id, teacher_id, student_id, kind, content_type, size_bytes, sha256, storage_key, created_at
				from media_files where id = any(:ids) and teacher_id = :teacher and kind = :kind and student_id is null
				""")
				.param("ids", ids.toArray(UUID[]::new))
				.param("teacher", teacherId)
				.param("kind", kind)
				.query(MEDIA_FILE)
				.list();
	}

	/** The distinct library files of the owner that the items of the lesson link through item_media. */
	public List<MediaFile> findLibraryFilesOfLesson(UUID lessonId, UUID ownerId) {
		return jdbc.sql("""
				select distinct m.id, m.teacher_id, m.student_id, m.kind, m.content_type, m.size_bytes, m.sha256,
				       m.storage_key, m.created_at
				from item_media im
				join items i on i.id = im.item_id
				join parts p on p.id = i.part_id
				join media_files m on m.id = im.media_id
				where p.lesson_id = :lesson and p.teacher_id = :owner and i.teacher_id = p.teacher_id
				  and m.teacher_id = :owner and m.student_id is null
				""")
				.param("lesson", lessonId)
				.param("owner", ownerId)
				.query(MEDIA_FILE)
				.list();
	}

	/** The distinct library files of the owner that the items of any lesson of the course link through item_media. */
	public List<MediaFile> findLibraryFilesOfCourse(UUID courseId, UUID ownerId) {
		return jdbc.sql("""
				select distinct m.id, m.teacher_id, m.student_id, m.kind, m.content_type, m.size_bytes, m.sha256,
				       m.storage_key, m.created_at
				from item_media im
				join items i on i.id = im.item_id
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				join media_files m on m.id = im.media_id
				where l.course_id = :course and l.teacher_id = :owner and p.teacher_id = :owner
				  and i.teacher_id = :owner and m.teacher_id = :owner and m.student_id is null
				""")
				.param("course", courseId)
				.param("owner", ownerId)
				.query(MEDIA_FILE)
				.list();
	}

	/** The distinct ids linked through item_media by the items of any lesson of the course, whoever owns the files. */
	public List<UUID> linkedMediaIdsOfCourse(UUID courseId, UUID ownerId) {
		return jdbc.sql("""
				select distinct im.media_id
				from item_media im
				join items i on i.id = im.item_id
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where l.course_id = :course and l.teacher_id = :owner and p.teacher_id = :owner
				  and i.teacher_id = :owner
				""")
				.param("course", courseId)
				.param("owner", ownerId)
				.query(UUID.class)
				.list();
	}

	/** The distinct ids linked through item_media by the items of the lesson, whoever owns the files. */
	public List<UUID> linkedMediaIdsOfLesson(UUID lessonId, UUID ownerId) {
		return jdbc.sql("""
				select distinct im.media_id
				from item_media im
				join items i on i.id = im.item_id
				join parts p on p.id = i.part_id
				where p.lesson_id = :lesson and p.teacher_id = :owner and i.teacher_id = p.teacher_id
				""")
				.param("lesson", lessonId)
				.param("owner", ownerId)
				.query(UUID.class)
				.list();
	}

	/** The teachers with at least one unreferenced file created before the cutoff. */
	public List<UUID> teachersWithCandidates(Instant cutoff) {
		return jdbc.sql("""
				select distinct m.teacher_id from media_files m
				where m.created_at < :cutoff
				  and not exists (select 1 from item_media im where im.media_id = m.id)
				  and not exists (select 1 from answer_media am where am.media_id = m.id)
				""")
				.param("cutoff", Timestamp.from(cutoff))
				.query(UUID.class)
				.list();
	}

	/** The teacher's unreferenced files created before the cutoff; called under the teacher row lock. */
	public List<MediaFile> findCandidates(UUID teacherId, Instant cutoff) {
		return jdbc.sql("""
				select m.id, m.teacher_id, m.student_id, m.kind, m.content_type, m.size_bytes, m.sha256, m.storage_key, m.created_at
				from media_files m
				where m.teacher_id = :teacher
				  and m.created_at < :cutoff
				  and not exists (select 1 from item_media im where im.media_id = m.id)
				  and not exists (select 1 from answer_media am where am.media_id = m.id)
				""")
				.param("teacher", teacherId)
				.param("cutoff", Timestamp.from(cutoff))
				.query(MEDIA_FILE)
				.list();
	}

	public void deleteByIds(Collection<UUID> ids) {
		jdbc.sql("delete from media_files where id = any(:ids)")
				.param("ids", ids.toArray(UUID[]::new))
				.update();
	}

	public Optional<UUID> teacherOfStudent(UUID studentId) {
		return jdbc.sql("select teacher_id from teacher_students where student_id = :student")
				.param("student", studentId)
				.query(UUID.class)
				.optional();
	}

	/**
	 * An answer file of the student, uploaded for the student's current teacher, that no answer other than the
	 * student's answer to the item links.
	 */
	public boolean isFreeAnswerFile(UUID studentId, UUID itemId, UUID mediaId, String kind) {
		return jdbc.sql("""
				select count(*) from media_files m
				where m.id = :media and m.student_id = :student and m.kind = :kind
				  and m.teacher_id = (select ts.teacher_id from teacher_students ts where ts.student_id = :student)
				  and not exists (
				      select 1 from answer_media am
				      where am.media_id = m.id and not (am.student_id = :student and am.item_id = :item))
				""")
				.param("media", mediaId)
				.param("student", studentId)
				.param("item", itemId)
				.param("kind", kind)
				.query(Long.class)
				.single() == 1;
	}

	public void lockUserShared(UUID userId) {
		jdbc.sql("select id from users where id = :id for share").param("id", userId).query(UUID.class).optional();
	}

	public void lockUserForUpdate(UUID userId) {
		jdbc.sql("select id from users where id = :id for update").param("id", userId).query(UUID.class).optional();
	}

	public List<UUID> linkedMediaIds(UUID studentId, UUID itemId) {
		return jdbc.sql("select media_id from answer_media where student_id = :student and item_id = :item")
				.param("student", studentId)
				.param("item", itemId)
				.query(UUID.class)
				.list();
	}

	/** The distinct files the student has linked from the items of the lesson. */
	public List<UUID> answerMediaIdsOfLesson(UUID studentId, UUID lessonId) {
		return jdbc.sql("""
				select distinct am.media_id
				from answer_media am
				join items i on i.id = am.item_id
				join parts p on p.id = i.part_id
				where am.student_id = :student and p.lesson_id = :lesson
				""")
				.param("student", studentId)
				.param("lesson", lessonId)
				.query(UUID.class)
				.list();
	}

	public void deleteLinksOfLesson(UUID studentId, UUID lessonId) {
		jdbc.sql("""
				delete from answer_media am
				using items i, parts p
				where am.student_id = :student and am.item_id = i.id and p.id = i.part_id and p.lesson_id = :lesson
				""")
				.param("student", studentId)
				.param("lesson", lessonId)
				.update();
	}

	public void deleteLinks(UUID studentId, UUID itemId) {
		jdbc.sql("delete from answer_media where student_id = :student and item_id = :item")
				.param("student", studentId)
				.param("item", itemId)
				.update();
	}

	public void insertLink(UUID studentId, UUID itemId, UUID mediaId) {
		jdbc.sql("insert into answer_media (student_id, item_id, media_id) values (:student, :item, :media)")
				.param("student", studentId)
				.param("item", itemId)
				.param("media", mediaId)
				.update();
	}

	/** Deletes the student's own answer files with the ids and returns their storage keys. */
	public List<String> deleteAnswerFiles(UUID studentId, Collection<UUID> ids) {
		return jdbc.sql("delete from media_files where student_id = :student and id = any(:ids) returning storage_key")
				.param("student", studentId)
				.param("ids", ids.toArray(UUID[]::new))
				.query(String.class)
				.list();
	}

	/** The keys among the given ones that have a row. */
	public Set<String> existingKeys(Collection<String> keys) {
		return new HashSet<>(jdbc.sql("select storage_key from media_files where storage_key in (:keys)")
				.param("keys", keys)
				.query(String.class)
				.list());
	}
}
