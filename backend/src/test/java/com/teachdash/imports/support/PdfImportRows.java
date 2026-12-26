package com.teachdash.imports.support;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

import org.springframework.jdbc.core.simple.JdbcClient;

import com.teachdash.imports.support.ImportApiTest.PageRow;
import com.teachdash.jobs.support.JobRows;

/**
 * Direct writes and reads of PDF imports in every state, so a job test does not need the upload endpoint. Bytes are
 * written under the import root in the storage layout.
 */
public final class PdfImportRows {

	public static final String JOB_TYPE = "import.render";

	private static final String PDF = "application/pdf";

	/** An import_files row with the columns of V51. */
	public record Row(
			UUID id,
			UUID teacherId,
			String contentType,
			long sizeBytes,
			String sha256,
			String storageKey,
			String status,
			String failureCode,
			UUID renderJobId,
			Integer renderAttempt,
			Instant createdAt) {
	}

	private final JdbcClient jdbc;
	private final Clock clock;
	private final Path importRoot;
	private final JobRows jobs;

	public PdfImportRows(JdbcClient jdbc, Clock clock, Path importRoot) {
		this.jdbc = jdbc;
		this.clock = clock;
		this.importRoot = importRoot;
		this.jobs = new JobRows(jdbc, clock);
	}

	public JobRows jobs() {
		return jobs;
	}

	/** A processing import with its stored PDF and a queued job due now. */
	public Row processing(UUID teacherId, byte[] pdf) {
		return processing(teacherId, pdf, UnaryOperator.identity(), null);
	}

	/**
	 * A processing import whose job row is changed by {@code job} (status, attempts, lease, run time); a null
	 * {@code job} means the job row is gone.
	 */
	public Row processing(UUID teacherId, byte[] pdf, UnaryOperator<JobRows.Spec> job, Integer renderAttempt) {
		UUID id = UUID.randomUUID();
		UUID jobId = job == null
				? UUID.randomUUID()
				: jobs.insert(job.apply(JobRows.job(JOB_TYPE).payload("{\"importId\":\"" + id + "\"}")));
		insert(id, teacherId, pdf.length, ImportApiTest.sha256Hex(pdf), store(pdf), "processing", null, jobId,
				renderAttempt);
		return read(id);
	}

	/**
	 * A stored page of the import. The import's size becomes the larger of what it was and the sum of its pages,
	 * which is right for a processing import.
	 */
	public PageRow addPage(UUID importId, int n, byte[] jpeg, int width, int height) {
		String key = store(jpeg);
		jdbc.sql("""
				insert into import_pages (import_id, n, width, height, storage_key, size_bytes)
				values (:id, :n, :width, :height, :key, :size)
				""")
				.param("id", importId)
				.param("n", n)
				.param("width", width)
				.param("height", height)
				.param("key", key)
				.param("size", (long) jpeg.length)
				.update();
		jdbc.sql("""
				update import_files set size_bytes = greatest(size_bytes,
				    (select sum(size_bytes) from import_pages where import_id = :id))
				where id = :id
				""")
				.param("id", importId)
				.update();
		return new PageRow(importId, n, width, height, key, jpeg.length);
	}

	/** A ready PDF import of the pages, each 20 by 10 pixels; no PDF is stored for it. */
	public Row ready(UUID teacherId, byte[]... pages) {
		UUID id = UUID.randomUUID();
		long total = 0;
		for (byte[] page : pages) {
			total += page.length;
		}
		insert(id, teacherId, total, ImportApiTest.sha256Hex(PdfFixtures.ofSize(20)), null, "ready", null, null,
				null);
		for (int i = 0; i < pages.length; i++) {
			addPage(id, i + 1, pages[i], 20, 10);
		}
		return read(id);
	}

	/** A failed PDF import: no bytes, no page. */
	public Row failed(UUID teacherId, String failureCode) {
		UUID id = UUID.randomUUID();
		insert(id, teacherId, 0, ImportApiTest.sha256Hex(PdfFixtures.ofSize(20)), null, "failed", failureCode, null,
				null);
		return read(id);
	}

	/** Moves the creation time of a row, for retention tests; the age of its bytes is not changed. */
	public void setCreatedAt(UUID importId, Instant createdAt) {
		jdbc.sql("update import_files set created_at = :at where id = :id")
				.param("at", Timestamp.from(createdAt))
				.param("id", importId)
				.update();
	}

	public Row read(UUID importId) {
		return jdbc.sql("select * from import_files where id = :id")
				.param("id", importId)
				.query(PdfImportRows::map)
				.single();
	}

	public List<Row> readAll() {
		return jdbc.sql("select * from import_files order by created_at, id").query(PdfImportRows::map).list();
	}

	public List<PageRow> pagesOf(UUID importId) {
		return jdbc.sql("select * from import_pages where import_id = :id order by n")
				.param("id", importId)
				.query((rs, i) -> new PageRow(rs.getObject("import_id", UUID.class), rs.getInt("n"),
						rs.getInt("width"), rs.getInt("height"), rs.getString("storage_key"),
						rs.getLong("size_bytes")))
				.list();
	}

	/** Writes the bytes under a new key of the storage layout and returns the key. */
	public String store(byte[] content) {
		String name = UUID.randomUUID().toString();
		String key = name.substring(0, 2) + "/" + name.substring(2, 4) + "/" + name;
		try {
			Path target = importRoot.resolve(key);
			Files.createDirectories(target.getParent());
			Files.write(target, content);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return key;
	}

	private void insert(UUID id, UUID teacherId, long size, String sha256, String key, String status,
			String failureCode, UUID jobId, Integer renderAttempt) {
		jdbc.sql("""
				insert into import_files (id, teacher_id, content_type, size_bytes, sha256, storage_key, status,
				                          failure_code, render_job_id, render_attempt, created_at)
				values (:id, :teacher, :contentType, :size, :sha256, :key, :status, :failureCode, :jobId, :attempt,
				        :createdAt)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("contentType", PDF)
				.param("size", size)
				.param("sha256", sha256)
				.param("key", key)
				.param("status", status)
				.param("failureCode", failureCode)
				.param("jobId", jobId)
				.param("attempt", renderAttempt)
				.param("createdAt", Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MILLIS)))
				.update();
	}

	private static Row map(ResultSet rs, int i) throws SQLException {
		return new Row(
				rs.getObject("id", UUID.class),
				rs.getObject("teacher_id", UUID.class),
				rs.getString("content_type"),
				rs.getLong("size_bytes"),
				rs.getString("sha256"),
				rs.getString("storage_key"),
				rs.getString("status"),
				rs.getString("failure_code"),
				rs.getObject("render_job_id", UUID.class),
				rs.getObject("render_attempt", Integer.class),
				rs.getTimestamp("created_at").toInstant());
	}
}
