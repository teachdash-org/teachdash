package com.teachdash.groups.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.groups.domain.GroupItemResult;
import com.teachdash.groups.domain.GroupMemberResult;
import com.teachdash.groups.domain.GroupResults;

/**
 * Results of a group for a lesson. Each method must stay one statement: it sees one snapshot, so the counts of a
 * response always add up. Both give empty when the group or the lesson's course is not the teacher's.
 */
@Repository
public class GroupResultsRepository {

	/** A row of the results statement; the item is null when the lesson has no counted item. */
	private record ResultRow(
			int total,
			int withLessonOpen,
			GroupItemResult item) {
	}

	private final JdbcClient jdbc;

	GroupResultsRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public Optional<GroupResults> findResults(UUID teacherId, UUID groupId, UUID lessonId,
			Collection<String> answerableCodes) {
		List<ResultRow> rows = jdbc.sql("""
				with g as (select id, teacher_id from student_groups
				           where id = :groupId and teacher_id = :teacherId),
				     l as (select l.id, l.course_id from lessons l
				           join courses c on c.id = l.course_id
				           where l.id = :lessonId and c.teacher_id = :teacherId),
				     m as (select gm.student_id, (la.student_id is not null) as open
				           from g
				           join student_group_members gm on gm.group_id = g.id and gm.teacher_id = g.teacher_id
				           cross join l
				           left join lesson_access la on la.course_id = l.course_id
				                and la.student_id = gm.student_id and la.lesson_id = l.id),
				     tot as (select count(*) as total, count(*) filter (where open) as with_open from m),
				     it as (select i.id, i.part_id, i.type, i.title,
				                   p.position as part_position, i.position as item_position
				            from l join parts p on p.lesson_id = l.id
				            join items i on i.part_id = p.id
				            where i.type in (:codes) and not i.teacher_only and not p.hidden)
				select tot.total, tot.with_open, it.id, it.part_id, it.type, it.title,
				       count(a.item_id) filter (where a.result = 'correct')   as correct,
				       count(a.item_id) filter (where a.result = 'wrong')     as wrong,
				       count(a.item_id) filter (where a.result = 'unchecked') as unchecked
				from g cross join l cross join tot
				left join it on true
				left join answers a on a.item_id = it.id and a.course_id = l.course_id and a.complete
				     and a.student_id in (select student_id from m where open)
				group by tot.total, tot.with_open, it.id, it.part_id, it.type, it.title,
				         it.part_position, it.item_position
				order by it.part_position, it.item_position
				""")
				.param("teacherId", teacherId)
				.param("groupId", groupId)
				.param("lessonId", lessonId)
				.param("codes", answerableCodes)
				.query(GroupResultsRepository::mapResult)
				.list();
		return rows.stream()
				.findFirst()
				.map(first -> new GroupResults(
						first.total(),
						first.withLessonOpen(),
						rows.stream().map(ResultRow::item).filter(Objects::nonNull).toList()));
	}

	public Optional<List<GroupMemberResult>> findMembers(UUID teacherId, UUID groupId, UUID lessonId,
			Collection<String> answerableCodes) {
		// A group without members gives one row without a student, so it differs from a miss.
		List<Optional<GroupMemberResult>> rows = jdbc.sql("""
				select m.student_id, u.name, (la.student_id is not null) as open,
				       count(a.item_id) filter (where a.result = 'correct')   as correct,
				       count(a.item_id) filter (where a.result = 'wrong')     as wrong,
				       count(a.item_id) filter (where a.result = 'unchecked') as unchecked
				from student_groups g
				join lessons l on l.id = :lessonId
				join courses c on c.id = l.course_id and c.teacher_id = g.teacher_id
				left join student_group_members m on m.group_id = g.id and m.teacher_id = g.teacher_id
				left join users u on u.id = m.student_id
				left join lesson_access la on la.course_id = l.course_id and la.lesson_id = l.id
				     and la.student_id = m.student_id
				left join (parts p join items i on i.part_id = p.id
				                  and i.type in (:codes) and not i.teacher_only and not p.hidden)
				     on p.lesson_id = l.id and la.student_id is not null
				left join answers a on a.student_id = m.student_id and a.item_id = i.id
				     and a.course_id = l.course_id and a.complete
				where g.id = :groupId and g.teacher_id = :teacherId
				group by m.student_id, u.name, la.student_id
				order by u.name collate "und-x-icu", m.student_id
				""")
				.param("teacherId", teacherId)
				.param("groupId", groupId)
				.param("lessonId", lessonId)
				.param("codes", answerableCodes)
				.query((rs, n) -> mapMember(rs))
				.list();
		if (rows.isEmpty()) {
			return Optional.empty();
		}
		return Optional.of(rows.stream().flatMap(Optional::stream).toList());
	}

	private static ResultRow mapResult(ResultSet rs, int rowNum) throws SQLException {
		int total = rs.getInt("total");
		int withLessonOpen = rs.getInt("with_open");
		UUID itemId = rs.getObject("id", UUID.class);
		if (itemId == null) {
			return new ResultRow(total, withLessonOpen, null);
		}
		int correct = rs.getInt("correct");
		int wrong = rs.getInt("wrong");
		int unchecked = rs.getInt("unchecked");
		return new ResultRow(total, withLessonOpen, new GroupItemResult(
				itemId,
				rs.getObject("part_id", UUID.class),
				rs.getString("type"),
				rs.getString("title"),
				correct,
				wrong,
				unchecked,
				withLessonOpen - correct - wrong - unchecked));
	}

	private static Optional<GroupMemberResult> mapMember(ResultSet rs) throws SQLException {
		UUID studentId = rs.getObject("student_id", UUID.class);
		if (studentId == null) {
			return Optional.empty();
		}
		return Optional.of(new GroupMemberResult(
				studentId,
				rs.getString("name"),
				rs.getBoolean("open"),
				rs.getInt("correct"),
				rs.getInt("wrong"),
				rs.getInt("unchecked")));
	}
}
