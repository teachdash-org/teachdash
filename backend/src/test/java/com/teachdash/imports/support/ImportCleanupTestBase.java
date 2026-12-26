package com.teachdash.imports.support;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;

import com.teachdash.TeachdashApplication;
import com.teachdash.imports.domain.ImportCleanupService;
import com.teachdash.imports.support.SwitchableImportStorageConfig.SwitchableImportStorage;

/**
 * Base of the import-cleanup tests: the cleanup service, a switchable import storage, imports and stray files of a
 * given age relative to the test clock, and a second start of the application with other properties.
 */
@Import(SwitchableImportStorageConfig.class)
public abstract class ImportCleanupTestBase extends ImportApiTest {

	/** Default retention in force when no property is set. */
	protected static final Duration RETENTION = Duration.ofDays(14);

	/** The suffix of the logger name of the cleanup service. */
	protected static final String CLEANUP_SERVICE = "ImportCleanupService";

	@Autowired
	protected ImportCleanupService cleanup;

	@Autowired
	protected SwitchableImportStorage storage;

	@Autowired
	private Environment environment;

	@BeforeEach
	void resetStorage() {
		storage.reset();
	}

	protected void advance(Duration duration) {
		testClock().advance(duration);
	}

	/** A PNG import of the given size, created the given age before the clock; the bytes are as old. */
	protected ImportRow importAged(UUID teacherId, int sizeBytes, Duration age) {
		return importCreatedAt(teacherId, sizeBytes, Instant.now(clock).minus(age));
	}

	/** A PNG import of the given size created at the given time; its bytes were last modified then too. */
	protected ImportRow importCreatedAt(UUID teacherId, int sizeBytes, Instant createdAt) {
		ImportRow created = createImport(teacherId, ImportFixtures.png(10, 10, sizeBytes), "image/png", 10, 10,
				createdAt);
		setLastModified(created.storageKey(), createdAt);
		return created;
	}

	/** Bytes under a new key of the storage layout with no row, last modified the given age before the clock. */
	protected String bytesWithoutRow(int sizeBytes, Duration age) {
		UUID name = UUID.randomUUID();
		String hex = name.toString().replace("-", "");
		String key = hex.substring(0, 2) + "/" + hex.substring(2, 4) + "/" + name;
		fileAt(key, sizeBytes, age);
		return key;
	}

	/** A file at any key under the import root, last modified the given age before the clock. */
	protected void fileAt(String key, int sizeBytes, Duration age) {
		Path target = importRoot().resolve(key);
		try {
			Files.createDirectories(target.getParent());
			Files.write(target, new byte[sizeBytes]);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		setLastModified(key, Instant.now(clock).minus(age));
	}

	protected void setLastModified(String key, Instant at) {
		try {
			Files.setLastModifiedTime(importRoot().resolve(key), FileTime.from(at));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	protected boolean bytesExist(String key) {
		return Files.isRegularFile(importRoot().resolve(key));
	}

	protected boolean rowExists(UUID importId) {
		return jdbc.sql("select count(*) from import_files where id = :id")
				.param("id", importId)
				.query(Long.class)
				.single() == 1;
	}

	protected boolean pagesExist(UUID importId) {
		return jdbc.sql("select count(*) from import_pages where import_id = :id")
				.param("id", importId)
				.query(Long.class)
				.single() > 0;
	}

	/** Runs the cleanup and returns what it threw, or null. */
	protected Throwable runCatching() {
		try {
			cleanup.run();
			return null;
		}
		catch (RuntimeException | Error e) {
			return e;
		}
	}

	/** The integers of a log message, in order. */
	protected static List<Long> numbersIn(String message) {
		List<Long> numbers = new ArrayList<>();
		Matcher matcher = Pattern.compile("\\d+").matcher(message);
		while (matcher.find()) {
			numbers.add(Long.parseLong(matcher.group()));
		}
		return numbers;
	}

	protected long advisoryLocks() {
		return jdbc.sql("""
				select count(*) from pg_locks
				where locktype = 'advisory'
				  and database = (select oid from pg_database where datname = current_database())
				""").query(Long.class).single();
	}

	protected Path mediaRoot() {
		return Path.of(environment.getProperty("teachdash.media.dir"));
	}

	/**
	 * Starts the application again in this JVM with the same database and directories and the given properties (no
	 * test profile, a real clock); the caller closes it.
	 */
	protected ConfigurableApplicationContext startApplication(Map<String, String> properties) {
		List<String> all = new ArrayList<>(List.of(
				"server.port=0",
				"spring.main.banner-mode=off",
				"spring.datasource.url=" + environment.getProperty("spring.datasource.url"),
				"spring.datasource.username=" + environment.getProperty("spring.datasource.username"),
				"spring.datasource.password=" + environment.getProperty("spring.datasource.password"),
				"teachdash.media.dir=" + environment.getProperty("teachdash.media.dir"),
				"teachdash.import.dir=" + environment.getProperty("teachdash.import.dir"),
				"teachdash.import.render.work-dir=" + environment.getProperty("teachdash.import.render.work-dir"),
				"APP_BASE_URL=" + environment.getProperty("APP_BASE_URL")));
		properties.forEach((name, value) -> all.add(name + "=" + value));
		return new SpringApplicationBuilder(TeachdashApplication.class)
				.web(WebApplicationType.SERVLET)
				.properties(all.toArray(String[]::new))
				.run();
	}
}
