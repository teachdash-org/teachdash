package com.teachdash.answers.support;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;

/** The unfinished answers of the database, written and read by direct SQL, and the paths of their endpoints. */
public final class UnfinishedAnswers {

	/** A stored row; itemPayload and answer are the jsonb text, itemPayload null where the content is unknown. */
	public record Row(
			UUID studentId,
			UUID itemId,
			UUID courseId,
			long itemVersion,
			String itemPayload,
			String answer,
			Instant savedAt) {
	}

	private final JdbcClient jdbc;

	private final Clock clock;

	public UnfinishedAnswers(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	/** The path of the save and the delete. */
	public static String itemPath(Object courseId, Object lessonId, Object itemId) {
		return "/api/student/courses/" + courseId + "/lessons/" + lessonId + "/items/" + itemId + "/answer/unfinished";
	}

	public static String studentReadPath(Object courseId, Object lessonId) {
		return "/api/student/courses/" + courseId + "/lessons/" + lessonId + "/answers/unfinished";
	}

	public static String teacherReadPath(Object courseId, Object studentId, Object lessonId) {
		return "/api/teacher/courses/" + courseId + "/students/" + studentId + "/lessons/" + lessonId
				+ "/answers/unfinished";
	}

	/** Inserts a row with the item's course, version and payload as now stored, saved now. */
	public void insert(UUID student, UUID item, String answerJson) {
		int rows = jdbc.sql("""
				insert into unfinished_answers (student_id, item_id, course_id, item_version, item_payload, answer,
				                                saved_at)
				select :student, i.id, l.course_id, i.version, i.payload, cast(:answer as jsonb), :now
				from items i
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where i.id = :item
				""")
				.param("student", student)
				.param("item", item)
				.param("answer", answerJson)
				.param("now", Timestamp.from(Instant.now(clock).truncatedTo(ChronoUnit.MILLIS)))
				.update();
		if (rows != 1) {
			throw new IllegalStateException("no item to insert an unfinished answer of");
		}
	}

	public List<Row> all() {
		return jdbc.sql("""
				select student_id, item_id, course_id, item_version, item_payload::text as payload,
				       answer::text as answer, saved_at
				from unfinished_answers order by student_id, item_id
				""")
				.query((rs, i) -> new Row(
						rs.getObject("student_id", UUID.class),
						rs.getObject("item_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getLong("item_version"),
						rs.getString("payload"),
						rs.getString("answer"),
						rs.getTimestamp("saved_at").toInstant()))
				.list();
	}

	/** The row of the student for the item, or null. */
	public Row row(UUID student, UUID item) {
		return all().stream()
				.filter(row -> row.studentId().equals(student) && row.itemId().equals(item))
				.findFirst()
				.orElse(null);
	}
}
