package com.teachdash.items.persistence;

import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.items.domain.Item;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Repository
public class ItemRepository {

	public record Stored(
			String title,
			JsonNode payload,
			int position) {
	}

	public record Locked(
			String type,
			long version,
			String payload) {
	}

	private final JdbcClient jdbc;

	private final ObjectMapper mapper;

	ItemRepository(JdbcClient jdbc, ObjectMapper mapper) {
		this.jdbc = jdbc;
		this.mapper = mapper;
	}

	public boolean lockPart(UUID partId, UUID lessonId, UUID teacherId) {
		return jdbc.sql("""
				select id from parts
				where id = :partId and lesson_id = :lessonId and teacher_id = :teacherId
				for update
				""")
				.param("partId", partId)
				.param("lessonId", lessonId)
				.param("teacherId", teacherId)
				.query(UUID.class)
				.optional()
				.isPresent();
	}

	public int countInPart(UUID partId, UUID teacherId) {
		return jdbc.sql("select count(*) from items where part_id = :partId and teacher_id = :teacherId")
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query(Integer.class)
				.single();
	}

	public Stored insertAtEnd(
			UUID id,
			UUID teacherId,
			UUID partId,
			String type,
			String title,
			String payloadJson,
			Integer maxAttempts,
			boolean answersSuggested,
			Instant now) {
		return jdbc.sql("""
				insert into items (id, teacher_id, part_id, type, title, payload, max_attempts, answers_suggested,
				                   version, position, created_at, updated_at)
				select :id, :teacherId, :partId, :type, cast(:title as varchar), cast(:payload as jsonb),
				       cast(:maxAttempts as integer), :answersSuggested, 1,
				       coalesce(max(position), 0) + 1, :now, :now
				from items
				where part_id = :partId and teacher_id = :teacherId
				returning title, payload::text as payload, position
				""")
				.param("id", id)
				.param("teacherId", teacherId)
				.param("partId", partId)
				.param("type", type)
				.param("title", title)
				.param("payload", payloadJson)
				.param("maxAttempts", maxAttempts)
				.param("answersSuggested", answersSuggested)
				.param("now", Timestamp.from(now))
				.query((rs, rowNum) -> new Stored(
						rs.getString("title"),
						mapper.readTree(rs.getString("payload")),
						rs.getInt("position")))
				.single();
	}

	public Optional<Item> findInPart(UUID itemId, UUID partId, UUID teacherId) {
		return jdbc.sql("""
				select id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				from items
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				""")
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.optional();
	}

	public void shiftRange(UUID partId, UUID teacherId, int from, int to, int delta) {
		jdbc.sql("""
				update items set position = position + :delta
				where part_id = :partId and teacher_id = :teacherId
				  and position >= :from and position <= :to
				""")
				.param("delta", delta)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.param("from", from)
				.param("to", to)
				.update();
	}

	public Item setPosition(UUID itemId, UUID partId, UUID teacherId, int position, Instant now) {
		return jdbc.sql("""
				update items set position = :position, updated_at = :now
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				returning id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				""")
				.param("position", position)
				.param("now", Timestamp.from(now))
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.single();
	}

	public Item setPart(UUID itemId, UUID partId, UUID teacherId, int position, Instant now) {
		return jdbc.sql("""
				update items set part_id = :partId, position = :position, updated_at = :now
				where id = :itemId and teacher_id = :teacherId
				returning id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				""")
				.param("partId", partId)
				.param("position", position)
				.param("now", Timestamp.from(now))
				.param("itemId", itemId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.single();
	}

	// One query, so a part deleted mid-request gives 404, not an empty list.
	public Optional<List<Item>> findByPart(UUID partId, UUID lessonId, UUID courseId, UUID teacherId) {
		List<Optional<Item>> rows = jdbc.sql("""
				select i.id, i.type, i.title, i.payload::text as payload, i.teacher_only, i.hint, i.max_attempts, i.answers_suggested, i.position, i.version, i.created_at, i.updated_at
				from parts p
				join lessons l on l.id = p.lesson_id and l.teacher_id = p.teacher_id
				left join items i on i.part_id = p.id and i.teacher_id = p.teacher_id
				where p.id = :partId and p.lesson_id = :lessonId and l.course_id = :courseId
				  and p.teacher_id = :teacherId
				order by i.position
				""")
				.param("partId", partId)
				.param("lessonId", lessonId)
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> rs.getObject("id", UUID.class) == null
						? Optional.<Item>empty()
						: Optional.of(toItem(rs)))
				.list();
		if (rows.isEmpty()) {
			return Optional.empty();
		}
		return Optional.of(rows.stream().flatMap(Optional::stream).toList());
	}

	public Optional<Locked> lockItem(UUID itemId, UUID partId, UUID teacherId) {
		return jdbc.sql("""
				select type, version, payload::text as payload from items
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				for update
				""")
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new Locked(rs.getString("type"), rs.getLong("version"),
						rs.getString("payload")))
				.optional();
	}

	/** The attempt limit is cleared in the same statement when asked, so no state has both it and the new payload. */
	public Item updatePayload(UUID itemId, UUID partId, UUID teacherId, String title, String payloadJson,
			boolean clearMaxAttempts, Instant now) {
		return jdbc.sql("""
				update items
				set payload = case when payload is distinct from cast(:payload as jsonb)
				                   then cast(:payload as jsonb) else payload end,
				    title = case when title is distinct from cast(:title as varchar)
				                 then cast(:title as varchar) else title end,
				    max_attempts = case when :clearMaxAttempts then null else max_attempts end,
				    answers_suggested = false,
				    version = version + 1, updated_at = :now
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				returning id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				""")
				.param("payload", payloadJson)
				.param("title", title)
				.param("clearMaxAttempts", clearMaxAttempts)
				.param("now", Timestamp.from(now))
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.single();
	}

	public Item setTeacherOnly(UUID itemId, UUID partId, UUID teacherId, boolean teacherOnly, Instant now) {
		return jdbc.sql("""
				update items set teacher_only = :teacherOnly, updated_at = :now
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				returning id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				""")
				.param("teacherOnly", teacherOnly)
				.param("now", Timestamp.from(now))
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.single();
	}

	/** A null hint clears it. Empty when the part has no such item. */
	public Optional<Item> setHint(UUID itemId, UUID partId, UUID teacherId, String hint, Instant now) {
		return jdbc.sql("""
				update items set hint = :hint, updated_at = :now
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				returning id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				""")
				.param("hint", hint)
				.param("now", Timestamp.from(now))
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.optional();
	}

	/** A null limit clears it. The caller holds the item lock. */
	public Item setMaxAttempts(UUID itemId, UUID partId, UUID teacherId, Integer maxAttempts, Instant now) {
		return jdbc.sql("""
				update items set max_attempts = :maxAttempts, updated_at = :now
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				returning id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				""")
				.param("maxAttempts", maxAttempts, Types.SMALLINT)
				.param("now", Timestamp.from(now))
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.single();
	}

	/** Empty when the part has no such item. The version stays, so an editor opened before can still save. */
	public Optional<Item> clearAnswersSuggested(UUID itemId, UUID partId, UUID teacherId, Instant now) {
		return jdbc.sql("""
				update items set answers_suggested = false, updated_at = :now
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				returning id, type, title, payload::text as payload, teacher_only, hint, max_attempts, answers_suggested, position, version, created_at, updated_at
				""")
				.param("now", Timestamp.from(now))
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.optional();
	}

	public Optional<Integer> deleteReturningPosition(UUID itemId, UUID partId, UUID teacherId) {
		return jdbc.sql("""
				delete from items
				where id = :itemId and part_id = :partId and teacher_id = :teacherId
				returning position
				""")
				.param("itemId", itemId)
				.param("partId", partId)
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional();
	}

	public void closeGap(UUID partId, UUID teacherId, int deletedPosition) {
		jdbc.sql("""
				update items set position = position - 1
				where part_id = :partId and teacher_id = :teacherId and position > :position
				""")
				.param("partId", partId)
				.param("teacherId", teacherId)
				.param("position", deletedPosition)
				.update();
	}

	private Item toItem(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new Item(
				rs.getObject("id", UUID.class),
				rs.getString("type"),
				rs.getString("title"),
				mapper.readTree(rs.getString("payload")),
				rs.getBoolean("teacher_only"),
				rs.getString("hint"),
				rs.getObject("max_attempts", Integer.class),
				rs.getBoolean("answers_suggested"),
				rs.getInt("position"),
				rs.getLong("version"),
				rs.getTimestamp("created_at").toInstant(),
				rs.getTimestamp("updated_at").toInstant());
	}

	public void replaceMedia(UUID itemId, List<UUID> mediaIds) {
		jdbc.sql("delete from item_media where item_id = :itemId")
				.param("itemId", itemId)
				.update();
		for (UUID mediaId : mediaIds.stream().distinct().toList()) {
			jdbc.sql("insert into item_media (item_id, media_id) values (:itemId, :mediaId)")
					.param("itemId", itemId)
					.param("mediaId", mediaId)
					.update();
		}
	}

	/** Copies the items of the source lesson into the parts of the new lesson; parts are paired by position. */
	public int copyForLesson(UUID sourceLessonId, UUID sourceTeacherId, UUID newLessonId, UUID targetTeacherId,
			Instant now) {
		return jdbc.sql("""
				insert into items (id, teacher_id, part_id, type, title, payload, teacher_only, hint, max_attempts,
				                   answers_suggested, version, position, created_at, updated_at)
				select gen_random_uuid(), :targetTeacherId, np.id, i.type, i.title, i.payload, i.teacher_only, i.hint,
				       i.max_attempts, i.answers_suggested, 1, i.position, :now, :now
				from items i
				join parts op on op.id = i.part_id and op.teacher_id = i.teacher_id
				join parts np on np.lesson_id = :newLessonId and np.teacher_id = :targetTeacherId and np.position = op.position
				where op.lesson_id = :sourceLessonId and op.teacher_id = :sourceTeacherId
				""")
				.param("targetTeacherId", targetTeacherId)
				.param("newLessonId", newLessonId)
				.param("now", Timestamp.from(now))
				.param("sourceLessonId", sourceLessonId)
				.param("sourceTeacherId", sourceTeacherId)
				.update();
	}

	/** Copies the item_media rows of the source lesson's items to the matching new items; pairing as in copyForLesson. */
	public int copyMediaForLesson(UUID sourceLessonId, UUID sourceTeacherId, UUID newLessonId, UUID targetTeacherId) {
		return jdbc.sql("""
				insert into item_media (item_id, media_id)
				select ni.id, im.media_id
				from item_media im
				join items oi on oi.id = im.item_id
				join parts op on op.id = oi.part_id and op.teacher_id = oi.teacher_id
				join parts np on np.lesson_id = :newLessonId and np.teacher_id = :targetTeacherId and np.position = op.position
				join items ni on ni.part_id = np.id and ni.teacher_id = :targetTeacherId and ni.position = oi.position
				where op.lesson_id = :sourceLessonId and op.teacher_id = :sourceTeacherId
				""")
				.param("targetTeacherId", targetTeacherId)
				.param("newLessonId", newLessonId)
				.param("sourceLessonId", sourceLessonId)
				.param("sourceTeacherId", sourceTeacherId)
				.update();
	}

	/** The items of a lesson with their stored payloads. */
	public List<Item> findByLesson(UUID lessonId, UUID teacherId) {
		return jdbc.sql("""
				select i.id, i.type, i.title, i.payload::text as payload, i.teacher_only, i.hint, i.max_attempts, i.answers_suggested, i.position, i.version, i.created_at, i.updated_at
				from items i
				join parts p on p.id = i.part_id and p.teacher_id = i.teacher_id
				where p.lesson_id = :lessonId and p.teacher_id = :teacherId
				""")
				.param("lessonId", lessonId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> toItem(rs))
				.list();
	}

	/** Replaces the payload of a just-copied item; the version stays as the copy made it. */
	public void setPayload(UUID itemId, UUID teacherId, String payloadJson) {
		jdbc.sql("update items set payload = cast(:payload as jsonb) where id = :itemId and teacher_id = :teacherId")
				.param("payload", payloadJson)
				.param("itemId", itemId)
				.param("teacherId", teacherId)
				.update();
	}

	/**
	 * Like {@link #copyMediaForLesson(UUID, UUID, UUID, UUID)}, with the media id of every row replaced through the
	 * map from the source id to the new id. A row whose media id has no map entry would get a null id and fails on the
	 * not null constraint, so the source id is never kept.
	 */
	public int copyMediaForLesson(UUID sourceLessonId, UUID sourceTeacherId, UUID newLessonId, UUID targetTeacherId,
			Map<UUID, UUID> mediaIds) {
		Map<String, String> idsByText = new HashMap<>();
		mediaIds.forEach((from, to) -> idsByText.put(from.toString(), to.toString()));
		return jdbc.sql("""
				insert into item_media (item_id, media_id)
				select ni.id, cast(m.value as uuid)
				from item_media im
				join items oi on oi.id = im.item_id
				join parts op on op.id = oi.part_id and op.teacher_id = oi.teacher_id
				join parts np on np.lesson_id = :newLessonId and np.teacher_id = :targetTeacherId and np.position = op.position
				join items ni on ni.part_id = np.id and ni.teacher_id = :targetTeacherId and ni.position = oi.position
				left join jsonb_each_text(cast(:mediaIds as jsonb)) m on m.key = cast(im.media_id as text)
				where op.lesson_id = :sourceLessonId and op.teacher_id = :sourceTeacherId
				""")
				.param("targetTeacherId", targetTeacherId)
				.param("newLessonId", newLessonId)
				.param("sourceLessonId", sourceLessonId)
				.param("sourceTeacherId", sourceTeacherId)
				.param("mediaIds", mapper.writeValueAsString(idsByText))
				.update();
	}
}
