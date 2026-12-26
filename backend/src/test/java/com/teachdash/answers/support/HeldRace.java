package com.teachdash.answers.support;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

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

/**
 * Requests sent one after another behind a row held by the test: each next one goes only when the one before waits for
 * the row (or has ended), and then the row is released. Which request did not wait is told by the result, so a missing
 * lock fails at the assertion and not while the requests are sent.
 */
public final class HeldRace {

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private HeldRace() {
	}

	/**
	 * The responses of the two requests, whether each had answered while the row was still held, and those not seen
	 * waiting behind it.
	 */
	public record Held(
			String run,
			Response first,
			Response second,
			boolean firstDoneWhileHeld,
			boolean secondDoneWhileHeld,
			List<String> notWaiting) {

		/** Both requests were queued behind the held row, so this order was really held, and neither is a 500. */
		public void assertQueued() {
			assertAll(run,
					() -> assertTrue(notWaiting.isEmpty(), run + ": " + notWaiting),
					() -> assertFalse(firstDoneWhileHeld, run + ": the first request answered while the row was held"),
					() -> assertFalse(secondDoneWhileHeld,
							run + ": the second request answered while the row was held"),
					() -> assertTrue(first.statusCode() != 500, run + ": " + first.asString()),
					() -> assertTrue(second.statusCode() != 500, run + ": " + second.asString()));
		}
	}

	/** The response of one request the held transaction wrote behind. */
	public record Single(
			Response response,
			List<String> notWaiting) {
	}

	/** A write of the held transaction, run once the request waits. */
	@FunctionalInterface
	public interface Write {

		void run(HeldLock lock) throws SQLException;
	}

	public static Held behind(DataSource dataSource, JdbcClient jdbc, String run, String lockingSelect, UUID id,
			Callable<Response> first, Callable<Response> second)
			throws SQLException, InterruptedException, ExecutionException, TimeoutException {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, lockingSelect, id)) {
			ExecutorService pool = Executors.newFixedThreadPool(2);
			try {
				Set<Integer> waiting = new HashSet<>();
				Future<Response> firstRequest = pool.submit(first);
				await(lock, jdbc, waiting, run + ", the first request", firstRequest, notWaiting);
				Future<Response> secondRequest = pool.submit(second);
				await(lock, jdbc, waiting, run + ", the second request", secondRequest, notWaiting);
				boolean firstDone = firstRequest.isDone();
				boolean secondDone = secondRequest.isDone();
				lock.release();
				return new Held(run, firstRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
						secondRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS), firstDone, secondDone, notWaiting);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}
	}

	/** Sends the request, waits until it waits behind the held row, runs the write in that transaction and commits. */
	public static Single commitWhileWaiting(DataSource dataSource, JdbcClient jdbc, String run, String lockingSelect,
			UUID id, Callable<Response> request, Write write)
			throws SQLException, InterruptedException, ExecutionException, TimeoutException {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, lockingSelect, id)) {
			ExecutorService pool = Executors.newSingleThreadExecutor();
			try {
				Future<Response> sent = pool.submit(request);
				await(lock, jdbc, new HashSet<>(), run, sent, notWaiting);
				write.run(lock);
				lock.commit();
				return new Single(sent.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS), notWaiting);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}
	}

	private static void await(HeldLock lock, JdbcClient jdbc, Set<Integer> waiting, String name,
			Future<Response> request, List<String> notWaiting) {
		try {
			lock.awaitNewWaiter(jdbc, waiting, name, request);
		}
		catch (AssertionError e) {
			notWaiting.add(e.getMessage());
		}
	}
}
