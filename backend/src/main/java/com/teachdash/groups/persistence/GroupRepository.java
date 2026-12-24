package com.teachdash.groups.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.groups.domain.Group;
import com.teachdash.groups.domain.GroupMember;

@Repository
public class GroupRepository {

	private final JdbcClient jdbc;

	GroupRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public int countByTeacher(UUID teacherId) {
		return jdbc.sql("select count(*) from student_groups where teacher_id = :teacherId")
				.param("teacherId", teacherId)
				.query(Integer.class)
				.single();
	}

	public void insert(UUID teacherId, Group group) {
		jdbc.sql("""
				insert into student_groups (id, teacher_id, name, created_at)
				values (:id, :teacherId, :name, :createdAt)
				""")
				.param("id", group.id())
				.param("teacherId", teacherId)
				.param("name", group.name())
				.param("createdAt", Timestamp.from(group.createdAt()))
				.update();
	}

	public List<Group> findByTeacher(UUID teacherId) {
		return jdbc.sql("""
				select g.id, g.name, g.created_at, count(m.student_id) as member_count
				from student_groups g
				left join student_group_members m on m.group_id = g.id and m.teacher_id = g.teacher_id
				where g.teacher_id = :teacherId
				group by g.id
				order by g.name collate "und-x-icu", g.id
				""")
				.param("teacherId", teacherId)
				.query(GroupRepository::mapGroup)
				.list();
	}

	public Optional<Group> findByIdAndTeacher(UUID id, UUID teacherId) {
		return jdbc.sql("""
				select g.id, g.name, g.created_at, count(m.student_id) as member_count
				from student_groups g
				left join student_group_members m on m.group_id = g.id and m.teacher_id = g.teacher_id
				where g.id = :id and g.teacher_id = :teacherId
				group by g.id
				""")
				.param("id", id)
				.param("teacherId", teacherId)
				.query(GroupRepository::mapGroup)
				.optional();
	}

	public List<GroupMember> findMembers(UUID groupId, UUID teacherId) {
		return jdbc.sql("""
				select u.id, u.name
				from student_group_members m
				join users u on u.id = m.student_id
				where m.group_id = :groupId and m.teacher_id = :teacherId
				order by u.name collate "und-x-icu", u.id
				""")
				.param("groupId", groupId)
				.param("teacherId", teacherId)
				.query((rs, i) -> new GroupMember(rs.getObject("id", UUID.class), rs.getString("name")))
				.list();
	}

	/** In the order of SQL, which differs from that of {@link UUID#compareTo}. */
	public List<UUID> findMemberIds(UUID groupId, UUID teacherId) {
		return jdbc.sql("""
				select student_id from student_group_members
				where group_id = :groupId and teacher_id = :teacherId
				order by student_id
				""")
				.param("groupId", groupId)
				.param("teacherId", teacherId)
				.query(UUID.class)
				.list();
	}

	public int updateName(UUID id, UUID teacherId, String name) {
		return jdbc.sql("update student_groups set name = :name where id = :id and teacher_id = :teacherId")
				.param("name", name)
				.param("id", id)
				.param("teacherId", teacherId)
				.update();
	}

	public int delete(UUID id, UUID teacherId) {
		return jdbc.sql("delete from student_groups where id = :id and teacher_id = :teacherId")
				.param("id", id)
				.param("teacherId", teacherId)
				.update();
	}

	public void deleteByTeacher(UUID teacherId) {
		jdbc.sql("delete from student_groups where teacher_id = :teacherId")
				.param("teacherId", teacherId)
				.update();
	}

	public boolean isMember(UUID groupId, UUID teacherId, UUID studentId) {
		return jdbc.sql("""
				select count(*) from student_group_members
				where group_id = :groupId and teacher_id = :teacherId and student_id = :studentId
				""")
				.param("groupId", groupId)
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.query(Long.class)
				.single() > 0;
	}

	public void insertMember(UUID groupId, UUID teacherId, UUID studentId, Instant createdAt) {
		jdbc.sql("""
				insert into student_group_members (group_id, student_id, teacher_id, created_at)
				values (:groupId, :studentId, :teacherId, :createdAt)
				""")
				.param("groupId", groupId)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.param("createdAt", Timestamp.from(createdAt))
				.update();
	}

	public int deleteMember(UUID groupId, UUID teacherId, UUID studentId) {
		return jdbc.sql("""
				delete from student_group_members
				where group_id = :groupId and teacher_id = :teacherId and student_id = :studentId
				""")
				.param("groupId", groupId)
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.update();
	}

	private static Group mapGroup(ResultSet rs, int rowNum) throws SQLException {
		return new Group(
				rs.getObject("id", UUID.class),
				rs.getString("name"),
				rs.getTimestamp("created_at").toInstant(),
				rs.getInt("member_count"));
	}
}
