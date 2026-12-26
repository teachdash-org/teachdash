package com.teachdash.answers.support;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.locks.LockSupport;

import javax.sql.DataSource;

import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * A row lock held by the test in its own open transaction, and the query that shows who waits behind it. The only
 * ordering tool of the race tests: no sleep, no hook in production code.
 */
public final class HeldLock implements AutoCloseable {

	private static final Duration WAIT_LIMIT = Duration.ofSeconds(20);

	private final Connection connection;

	private final int pid;

	private boolean open = true;

	/** Opens a transaction and runs the locking select, whose parameters are the given ids. */
	public HeldLock(DataSource dataSource, String lockingSelect, UUID... ids) throws SQLException {
		connection = dataSource.getConnection();
		try {
			connection.setAutoCommit(false);
			try (PreparedStatement statement = connection.prepareStatement(lockingSelect)) {
				for (int i = 0; i < ids.length; i++) {
					statement.setObject(i + 1, ids[i]);
				}
				statement.executeQuery();
			}
			try (PreparedStatement statement = connection.prepareStatement("select pg_backend_pid()");
					ResultSet pidRow = statement.executeQuery()) {
				pidRow.next();
				pid = pidRow.getInt(1);
			}
		}
		catch (SQLException | RuntimeException e) {
			try {
				connection.rollback();
				connection.close();
			}
			catch (SQLException closing) {
				e.addSuppressed(closing);
			}
			throw e;
		}
	}

	/** Holds the answers table so that no row of it can be written, while it can still be read. */
	public static HeldLock answersTable(DataSource dataSource) throws SQLException {
		HeldLock lock = new HeldLock(dataSource, "select 1");
		lock.execute("lock table answers in share row exclusive mode");
		return lock;
	}

	/** The backends waiting for this lock, directly or through another waiter. */
	public Set<Integer> waiters(JdbcClient jdbc) {
		return new HashSet<>(jdbc.sql("""
				with recursive waiting(pid) as (
				    select a.pid from pg_stat_activity a
				    where cast(pg_blocking_pids(a.pid) as int[]) @> cast(array[:holder] as int[])
				  union
				    select a.pid from pg_stat_activity a join waiting w
				      on cast(pg_blocking_pids(a.pid) as int[]) @> cast(array[w.pid] as int[])
				)
				select pid from waiting
				""")
				.param("holder", pid)
				.query(Integer.class)
				.list());
	}

	/**
	 * Waits until one backend that is not in {@code known} waits behind the lock, and adds it to {@code known}. Fails with
	 * the given description when the request ends first or the limit passes.
	 */
	public void awaitNewWaiter(JdbcClient jdbc, Set<Integer> known, String description, Future<?> request) {
		long deadline = System.nanoTime() + WAIT_LIMIT.toNanos();
		while (System.nanoTime() < deadline) {
			Set<Integer> now = waiters(jdbc);
			now.removeAll(known);
			if (now.size() > 1) {
				throw new AssertionError(
						description + ": more than one new backend waits behind the held lock: " + now);
			}
			if (!now.isEmpty()) {
				known.addAll(now);
				return;
			}
			if (request.isDone()) {
				throw new AssertionError(description + " ended before it was seen waiting for the held lock");
			}
			LockSupport.parkNanos(Duration.ofMillis(5).toNanos());
		}
		throw new AssertionError(description + " was not seen waiting for the held lock within " + WAIT_LIMIT);
	}

	/** Runs a write in the held transaction; it stays uncommitted until {@link #commit()}. */
	public void execute(String sql, Object... params) throws SQLException {
		try (PreparedStatement statement = connection.prepareStatement(sql)) {
			for (int i = 0; i < params.length; i++) {
				statement.setObject(i + 1, params[i]);
			}
			statement.executeUpdate();
		}
	}

	/** Commits the held transaction, so the waiters go on and see what it wrote. */
	public void commit() throws SQLException {
		if (open) {
			open = false;
			connection.commit();
		}
	}

	/** Ends the transaction without changing anything, so the waiters go on. */
	public void release() throws SQLException {
		if (open) {
			open = false;
			connection.rollback();
		}
	}

	@Override
	public void close() throws SQLException {
		try {
			release();
		}
		finally {
			connection.close();
		}
	}
}
