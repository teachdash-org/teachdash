package com.teachdash.plans.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.postgresql.util.PSQLException;
import org.postgresql.util.ServerErrorMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.support.ApiTest;

/** plans R3: what the teacher plan table refuses. */
class TeacherPlanTableTest extends ApiTest {

	@Autowired
	private PlatformTransactionManager transactionManager;

	/**
	 * Runs one statement in its own transaction that is always rolled back. Returns "accepted", or what refused it: the
	 * constraint, or the SQL state and the column.
	 */
	private String probe(String sql, UUID teacher) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			status.setRollbackOnly();
			try {
				var statement = jdbc.sql(sql);
				if (sql.contains(":teacher")) {
					statement = statement.param("teacher", teacher);
				}
				return statement.update() == 1 ? "accepted" : "no row changed";
			}
			catch (DataAccessException e) {
				PSQLException cause = (PSQLException) NestedExceptionUtils.getMostSpecificCause(e);
				ServerErrorMessage error = cause.getServerErrorMessage();
				return error.getConstraint() != null ? error.getConstraint()
						: cause.getSQLState() + " " + error.getColumn();
			}
		});
	}

	@Test
	@DisplayName("[plans/R3-S12] The store keeps one plan per teacher and only existing tiers")
	void theStoreKeepsOnePlanPerTeacherAndOnlyExistingTiers() {
		// given a teacher with a stored plan on pro
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		UUID other = createTeacher("other@example.com", "teacher-pass-1");
		testPlans().set(other, "free");
		var otherPlan = testPlans().find(other);

		// when a second plan is inserted, the code is set to missing or to gold, the tier pro is deleted or renamed
		List<String> refusals = List.of(
				probe("insert into teacher_plans (teacher_id, plan_code, updated_at) values (:teacher, 'free', now())",
						teacher),
				probe("update teacher_plans set plan_code = null where teacher_id = :teacher", teacher),
				probe("update teacher_plans set plan_code = 'gold' where teacher_id = :teacher", teacher),
				probe("delete from plans where code = 'pro'", teacher),
				probe("update plans set code = 'pro2' where code = 'pro'", teacher));
		// and then the teacher's user row is deleted
		var planBefore = testPlans().find(teacher);
		int deleted = jdbc.sql("delete from users where id = :teacher").param("teacher", teacher).update();

		// then the database refuses each change before the last one, for the rule it breaks
		assertEquals(List.of(
				"teacher_plans_pkey",
				"23502 plan_code",
				"teacher_plans_plan_fk",
				"teacher_plans_plan_fk",
				"teacher_plans_plan_fk"), refusals);
		// and deleting the user removes the plan
		assertEquals("pro", planBefore.orElseThrow().planCode());
		assertEquals(1, deleted);
		assertEquals(java.util.Optional.empty(), testPlans().find(teacher));
		assertEquals(otherPlan, testPlans().find(other));
	}
}
