package com.teachdash.vocabulary.support;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import javax.sql.DataSource;

import org.springframework.jdbc.core.simple.JdbcClient;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldLock;

/**
 * Many requests of one student sent one after another while the test holds the student's row: each next one goes only
 * when the one before waits for the row (or has ended), and then the row is released. The row is held
 * {@code for no key update}: the lock an add takes on it conflicts with that, the foreign key check of an insert does
 * not, so an add without its own lock does not wait and is named in {@link Held#notWaiting()}.
 */
public final class HeldCalls {

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private HeldCalls() {
	}

	/** The responses in the order of the calls, and the calls not seen waiting behind the row. */
	public record Held(
			List<Response> responses,
			List<String> notWaiting) {
	}

	public static Held behindStudent(DataSource dataSource, JdbcClient jdbc, UUID studentId,
			List<Callable<Response>> calls)
			throws SQLException, InterruptedException, ExecutionException, TimeoutException {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, "select 1 from users where id = ? for no key update",
				studentId)) {
			ExecutorService pool = Executors.newFixedThreadPool(calls.size());
			try {
				Set<Integer> waiting = new HashSet<>();
				List<Future<Response>> sent = new ArrayList<>();
				for (Callable<Response> call : calls) {
					Future<Response> request = pool.submit(call);
					sent.add(request);
					try {
						lock.awaitNewWaiter(jdbc, waiting, "call " + sent.size(), request);
					}
					catch (AssertionError e) {
						notWaiting.add(e.getMessage());
					}
				}
				lock.release();
				List<Response> responses = new ArrayList<>();
				for (Future<Response> request : sent) {
					responses.add(request.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS));
				}
				return new Held(responses, notWaiting);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}
	}
}
