package com.teachdash.teacherplans.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.support.TestClient;
import com.teachdash.teacherplans.support.TeacherPlanApiTestBase;

import io.restassured.response.Response;

/** plans R3: parallel first writes of one teacher's plan. */
class TeacherPlanParallelTest extends TeacherPlanApiTestBase {

	/** How long the test waits for the requests to queue, and for their answers. */
	private static final Duration TIMEOUT = Duration.ofSeconds(20);

	@Autowired
	private PlatformTransactionManager transactionManager;

	/** A pair of plan code and date, as sent; a null date is sent as null. */
	private record Pair(
			String code,
			String validUntil) {

		String body() {
			String date = validUntil == null ? "null" : "\"" + validUntil + "\"";
			return "{\"planCode\":\"" + code + "\",\"validUntil\":" + date + "}";
		}
	}

	@Test
	@DisplayName("[plans/R3-S11] Parallel first writes all succeed")
	void parallelFirstWritesAllSucceed() throws Exception {
		// given a teacher without a stored plan
		TestClient admin = loggedInAdmin();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		testPlans().remove(teacher);
		UUID other = createTeacher("other@example.com", "teacher-pass-1");
		var otherPlan = testPlans().find(other);
		List<Pair> pairs = List.of(
				new Pair("free", null),
				new Pair("standard", "2030-01-31"),
				new Pair("pro", "2031-02-28"),
				new Pair("free", "2032-12-31"));

		// when the admin sends four PUTs that all reach the store before any of them has written
		List<Response> answers = new ArrayList<>();
		ExecutorService executor = Executors.newFixedThreadPool(pairs.size());
		try {
			// the lock lets plain reads pass and makes writes wait; it ends with the transaction, on a failure too
			List<Future<Response>> sent = new TransactionTemplate(transactionManager).execute(status -> {
				jdbc.sql("lock table teacher_plans in exclusive mode").update();
				List<Future<Response>> futures = new ArrayList<>();
				for (Pair pair : pairs) {
					TestClient client = admin.snapshot();
					futures.add(executor.submit(() -> client.put(planPath(teacher), pair.body())));
				}
				awaitAllQueuedOrAnswered(futures);
				return futures;
			});
			for (Future<Response> future : sent) {
				answers.add(future.get(TIMEOUT.toSeconds(), TimeUnit.SECONDS));
			}
		}
		finally {
			executor.shutdownNow();
		}

		// then each answers 200 and shows the pair it sent
		List<Pair> shown = answers.stream()
				.map(answer -> answer.statusCode() == 200
						? new Pair(answer.jsonPath().getString("plan.code"), answer.jsonPath().getString("validUntil"))
						: new Pair("status " + answer.statusCode(), null))
				.toList();
		assertEquals(pairs, shown);
		// and one plan is stored for the teacher, equal to one of the four pairs
		List<Pair> stored = testPlans().all().stream()
				.filter(row -> row.teacherId().equals(teacher))
				.map(row -> new Pair(row.planCode(), row.validUntil() == null ? null : row.validUntil().toString()))
				.toList();
		assertEquals(1, stored.size());
		assertTrue(pairs.containsAll(stored), stored.toString());
		assertEquals(otherPlan, testPlans().find(other));
	}

	private void awaitAllQueuedOrAnswered(List<Future<Response>> futures) {
		long deadline = System.nanoTime() + TIMEOUT.toNanos();
		while (System.nanoTime() < deadline) {
			long waiting = jdbc.sql(
					"select count(*) from pg_locks where relation = 'teacher_plans'::regclass and not granted")
					.query(Long.class)
					.single();
			if (waiting == futures.size() || futures.stream().allMatch(Future::isDone)) {
				return;
			}
			try {
				Thread.sleep(20);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new IllegalStateException(e);
			}
		}
		fail("the requests neither queued on the table nor answered");
	}
}
