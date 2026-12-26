package com.teachdash.imports.domain;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import javax.sql.DataSource;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.imports.persistence.ImportFileRepository;
import com.teachdash.media.domain.FileStorage;

/** Deletes imports past the retention with their bytes, and bytes with no row (design D-6). */
@Service
public class ImportCleanupService {

	private static final Logger log = LoggerFactory.getLogger(ImportCleanupService.class);

	private static final long ADVISORY_LOCK_KEY = 7_203_411_562_002L;

	private static final int KEY_BATCH = 500;

	private static final String UUID_PART = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

	private static final Pattern STORED_KEY = Pattern.compile("[0-9a-f]{2}/[0-9a-f]{2}/" + UUID_PART);

	private static final Pattern TEMP_KEY = Pattern.compile("[0-9a-f]{2}/[0-9a-f]{2}/upload-[^/]*\\.tmp");

	private final DataSource dataSource;
	private final TransactionTemplate transaction;
	private final UserRepository users;
	private final ImportFileRepository files;
	private final ImportStorage storage;
	private final ImportCleanupProperties properties;
	private final Clock clock;

	public ImportCleanupService(
			DataSource dataSource,
			PlatformTransactionManager transactionManager,
			UserRepository users,
			ImportFileRepository files,
			ImportStorage storage,
			ImportCleanupProperties properties,
			Clock clock) {
		this.dataSource = dataSource;
		this.transaction = new TransactionTemplate(transactionManager);
		this.users = users;
		this.files = files;
		this.storage = storage;
		this.properties = properties;
		this.clock = clock;
	}

	/** The imports of one teacher removed in one transaction and the sizes of their distinct keys. */
	private record Doomed(
			int imports,
			Map<String, Long> sizes) {
	}

	/** Counts of one run. */
	private static final class Counts {

		long rowsDeleted;
		long orphansDeleted;
		long failedDeletes;
		long freedBytes;
	}

	public void run() {
		try (Connection lockConnection = dataSource.getConnection()) {
			if (!tryLock(lockConnection)) {
				log.debug("Import cleanup skipped, another run holds the lock");
				return;
			}
			try {
				sweep();
			}
			finally {
				releaseLock(lockConnection);
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException("Import cleanup could not use the database", e);
		}
	}

	private void sweep() {
		Instant now = clock.instant();
		Instant retentionCutoff = now.minus(properties.retention());
		Instant graceCutoff = now.minus(properties.grace());
		Counts counts = new Counts();
		Set<String> attempted = new HashSet<>();

		for (UUID teacherId : files.teachersWithExpired(retentionCutoff)) {
			List<Doomed> deleted = transaction.execute(status -> {
				if (users.findByIdForUpdate(teacherId).isEmpty()) {
					return List.<Doomed>of();
				}
				List<ImportFile> expired = files.findExpired(teacherId, retentionCutoff);
				if (expired.isEmpty()) {
					return List.<Doomed>of();
				}
				List<UUID> ids = expired.stream().map(ImportFile::id).toList();
				Map<String, Long> sizes = new LinkedHashMap<>();
				for (ImportFile file : expired) {
					// Null once a PDF import has ended.
					if (file.storageKey() != null) {
						sizes.put(file.storageKey(), file.sizeBytes());
					}
				}
				for (ImportPage page : files.pagesOf(ids)) {
					sizes.putIfAbsent(page.storageKey(), page.sizeBytes());
				}
				files.deleteByIds(ids);
				return List.of(new Doomed(expired.size(), sizes));
			});
			for (Doomed doomed : deleted) {
				counts.rowsDeleted += doomed.imports();
				for (Map.Entry<String, Long> entry : doomed.sizes().entrySet()) {
					attempted.add(entry.getKey());
					deleteBytes(entry.getKey(), entry.getValue(), counts, false);
				}
			}
		}

		sweepOrphans(graceCutoff, attempted, counts);

		log.info(
				"Import cleanup finished: {} imports deleted, {} orphan files deleted, {} byte deletes failed, {} bytes freed",
				counts.rowsDeleted, counts.orphansDeleted, counts.failedDeletes, counts.freedBytes);
	}

	private void sweepOrphans(Instant cutoff, Set<String> attempted, Counts counts) {
		try (Stream<FileStorage.StoredObject> listed = storage.list()) {
			List<FileStorage.StoredObject> batch = new ArrayList<>(KEY_BATCH);
			var iterator = listed
					.filter(object -> object.lastModified().isBefore(cutoff))
					.filter(object -> isManagedKey(object.key()))
					.filter(object -> !attempted.contains(object.key()))
					.iterator();
			while (iterator.hasNext()) {
				batch.add(iterator.next());
				if (batch.size() == KEY_BATCH) {
					deleteOrphans(batch, counts);
					batch.clear();
				}
			}
			deleteOrphans(batch, counts);
		}
		catch (IOException | UncheckedIOException e) {
			throw new IllegalStateException("Import cleanup could not list the storage", e);
		}
	}

	private void deleteOrphans(List<FileStorage.StoredObject> batch, Counts counts) {
		if (batch.isEmpty()) {
			return;
		}
		Set<String> withRow = files.referencedKeys(batch.stream().map(FileStorage.StoredObject::key).toList());
		for (FileStorage.StoredObject object : batch) {
			if (!withRow.contains(object.key())) {
				deleteBytes(object.key(), object.sizeBytes(), counts, true);
			}
		}
	}

	private void deleteBytes(String key, long sizeBytes, Counts counts, boolean orphan) {
		try {
			storage.delete(key);
			counts.freedBytes += sizeBytes;
			if (orphan) {
				counts.orphansDeleted++;
			}
		}
		catch (IOException e) {
			log.warn("Import cleanup could not delete a file: {}", e.getClass().getSimpleName());
			counts.failedDeletes++;
		}
	}

	/** A stored file of the layout {@code xx/yy/uuid} or a temp upload file. */
	private static boolean isManagedKey(String key) {
		if (STORED_KEY.matcher(key).matches()) {
			return true;
		}
		return TEMP_KEY.matcher(key).matches();
	}

	private static boolean tryLock(Connection connection) throws SQLException {
		try (PreparedStatement statement = connection.prepareStatement("select pg_try_advisory_lock(?)")) {
			statement.setLong(1, ADVISORY_LOCK_KEY);
			try (ResultSet result = statement.executeQuery()) {
				return result.next() && result.getBoolean(1);
			}
		}
	}

	/** A lock that cannot be released ends with its session, or the pooled connection would keep it. */
	private static void releaseLock(Connection connection) {
		try {
			if (unlock(connection)) {
				return;
			}
			log.warn("Import cleanup found its lock already released, closing the connection");
		}
		catch (SQLException e) {
			log.warn("Import cleanup could not release its lock, closing the connection: {}",
					e.getClass().getSimpleName());
		}
		try {
			connection.abort(Runnable::run);
		}
		catch (SQLException e) {
			log.warn("Import cleanup could not close the connection that holds its lock: {}",
					e.getClass().getSimpleName());
		}
	}

	private static boolean unlock(Connection connection) throws SQLException {
		try (PreparedStatement statement = connection.prepareStatement("select pg_advisory_unlock(?)")) {
			statement.setLong(1, ADVISORY_LOCK_KEY);
			try (ResultSet result = statement.executeQuery()) {
				return result.next() && result.getBoolean(1);
			}
		}
	}
}
