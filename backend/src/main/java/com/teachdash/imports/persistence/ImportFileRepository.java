package com.teachdash.imports.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.imports.domain.ImportFile;
import com.teachdash.imports.domain.ImportPage;

@Repository
public class ImportFileRepository {

	private static final RowMapper<ImportFile> IMPORT_FILE = (rs, row) -> new ImportFile(
			rs.getObject("id", UUID.class),
			rs.getObject("teacher_id", UUID.class),
			rs.getString("content_type"),
			rs.getLong("size_bytes"),
			rs.getString("sha256"),
			rs.getString("storage_key"),
			rs.getString("status"),
			rs.getString("failure_code"),
			rs.getTimestamp("created_at").toInstant(),
			rs.getString("file_name"));

	private static final RowMapper<ImportPage> IMPORT_PAGE = (rs, row) -> new ImportPage(
			rs.getObject("import_id", UUID.class),
			rs.getInt("n"),
			rs.getInt("width"),
			rs.getInt("height"),
			rs.getString("storage_key"),
			rs.getLong("size_bytes"));

	/** An import and the number of its pages, for the list. */
	public record Listed(
			ImportFile file,
			int pageCount) {
	}

	/** The bytes and the number of imports a teacher holds. */
	public record Usage(
			long bytes,
			long count) {
	}

	/** What a render run reads of its import; the job and the attempt are null once the import has ended. */
	public record RenderRow(
			UUID teacherId,
			String status,
			UUID renderJobId,
			Integer renderAttempt,
			long sizeBytes,
			String storageKey) {
	}

	/** The number of page rows of an import and their bytes. */
	public record PageTotals(
			int count,
			long bytes) {
	}

	private static final String RENDER_ROW = """
			select teacher_id, status, render_job_id, render_attempt, size_bytes, storage_key
			from import_files where id = :id
			""";

	private final JdbcClient jdbc;

	public ImportFileRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void insert(ImportFile file, ImportPage page) {
		jdbc.sql("""
				insert into import_files (id, teacher_id, content_type, size_bytes, sha256, storage_key, status, created_at,
				                          file_name)
				values (:id, :teacher, :contentType, :size, :sha256, :key, 'ready', :createdAt, :fileName)
				""")
				.param("id", file.id())
				.param("teacher", file.teacherId())
				.param("contentType", file.contentType())
				.param("size", file.sizeBytes())
				.param("sha256", file.sha256())
				.param("key", file.storageKey())
				.param("createdAt", Timestamp.from(file.createdAt()))
				.param("fileName", file.fileName())
				.update();
		insertPage(page);
	}

	public void insertPage(ImportPage page) {
		jdbc.sql("""
				insert into import_pages (import_id, n, width, height, storage_key, size_bytes)
				values (:importId, :n, :width, :height, :key, :size)
				""")
				.param("importId", page.importId())
				.param("n", page.n())
				.param("width", page.width())
				.param("height", page.height())
				.param("key", page.storageKey())
				.param("size", page.sizeBytes())
				.update();
	}

	/** The row of a new PDF import, {@code processing}, with no page. */
	public void insertProcessing(ImportFile file, UUID renderJobId) {
		jdbc.sql("""
				insert into import_files (id, teacher_id, content_type, size_bytes, sha256, storage_key, status,
				                          render_job_id, created_at, file_name)
				values (:id, :teacher, :contentType, :size, :sha256, :key, 'processing', :jobId, :createdAt, :fileName)
				""")
				.param("id", file.id())
				.param("teacher", file.teacherId())
				.param("contentType", file.contentType())
				.param("size", file.sizeBytes())
				.param("sha256", file.sha256())
				.param("key", file.storageKey())
				.param("jobId", renderJobId)
				.param("createdAt", Timestamp.from(file.createdAt()))
				.param("fileName", file.fileName())
				.update();
	}

	public Optional<RenderRow> findRender(UUID id) {
		return renderRow(RENDER_ROW, id);
	}

	/** As {@link #findRender}, and locks the row for the rest of the transaction. */
	public Optional<RenderRow> lockRender(UUID id) {
		return renderRow(RENDER_ROW + "for update", id);
	}

	private Optional<RenderRow> renderRow(String sql, UUID id) {
		return jdbc.sql(sql)
				.param("id", id)
				.query((rs, row) -> new RenderRow(
						rs.getObject("teacher_id", UUID.class),
						rs.getString("status"),
						rs.getObject("render_job_id", UUID.class),
						rs.getObject("render_attempt", Integer.class),
						rs.getLong("size_bytes"),
						rs.getString("storage_key")))
				.optional();
	}

	/**
	 * The processing imports whose render job is over: failed or gone. One statement, so an upload that has not committed
	 * is not seen at all.
	 */
	public List<UUID> processingWithoutLiveJob() {
		return jdbc.sql("""
				select f.id from import_files f
				where f.status = 'processing'
				  and not exists (select 1 from jobs j where j.id = f.render_job_id and j.status in ('queued', 'running'))
				""")
				.query(UUID.class)
				.list();
	}

	/** True while the job is queued or running, also when it waits for a retry. */
	public boolean isLiveJob(UUID jobId) {
		return jdbc.sql("select count(*) from jobs where id = :id and status in ('queued', 'running')")
				.param("id", jobId)
				.query(Long.class)
				.single() > 0;
	}

	/** Starts a run of a processing import: its number, and the size of the PDF as long as there is no page. */
	public void startRender(UUID id, int attempt, long sizeBytes) {
		jdbc.sql("update import_files set render_attempt = :attempt, size_bytes = :size where id = :id")
				.param("attempt", attempt)
				.param("size", sizeBytes)
				.param("id", id)
				.update();
	}

	public void setSize(UUID id, long sizeBytes) {
		jdbc.sql("update import_files set size_bytes = :size where id = :id")
				.param("size", sizeBytes)
				.param("id", id)
				.update();
	}

	public void finishRender(UUID id, long sizeBytes) {
		jdbc.sql("""
				update import_files
				set status = 'ready', size_bytes = :size, storage_key = null, render_job_id = null, render_attempt = null
				where id = :id
				""")
				.param("size", sizeBytes)
				.param("id", id)
				.update();
	}

	public void failRender(UUID id, String failureCode) {
		jdbc.sql("""
				update import_files
				set status = 'failed', failure_code = :code, size_bytes = 0, storage_key = null, render_job_id = null,
				    render_attempt = null
				where id = :id
				""")
				.param("code", failureCode)
				.param("id", id)
				.update();
	}

	public PageTotals pageTotals(UUID importId) {
		return jdbc.sql("""
				select count(*) as count, coalesce(sum(size_bytes), 0) as bytes
				from import_pages where import_id = :id
				""")
				.param("id", importId)
				.query((rs, row) -> new PageTotals(rs.getInt("count"), rs.getLong("bytes")))
				.single();
	}

	/** Deletes the page rows of an import and returns the keys of their bytes. */
	public List<String> deletePages(UUID importId) {
		return jdbc.sql("delete from import_pages where import_id = :id returning storage_key")
				.param("id", importId)
				.query(String.class)
				.list();
	}

	public Usage usage(UUID teacherId) {
		return jdbc.sql("""
				select coalesce(sum(size_bytes), 0) as bytes, count(*) as count
				from import_files where teacher_id = :teacher
				""")
				.param("teacher", teacherId)
				.query((rs, row) -> new Usage(rs.getLong("bytes"), rs.getLong("count")))
				.single();
	}

	public List<Listed> list(UUID teacherId, int size, long offset) {
		return jdbc.sql("""
				select f.*, (select count(*) from import_pages p where p.import_id = f.id) as page_count
				from import_files f where f.teacher_id = :teacher
				order by f.created_at desc, f.id
				limit :size offset :offset
				""")
				.param("teacher", teacherId)
				.param("size", size)
				.param("offset", offset)
				.query((rs, row) -> new Listed(IMPORT_FILE.mapRow(rs, row), rs.getInt("page_count")))
				.list();
	}

	public long count(UUID teacherId) {
		return usage(teacherId).count();
	}

	public Optional<ImportFile> find(UUID teacherId, UUID id) {
		return jdbc.sql("select * from import_files where id = :id and teacher_id = :teacher")
				.param("id", id)
				.param("teacher", teacherId)
				.query(IMPORT_FILE)
				.optional();
	}

	public List<ImportPage> pages(UUID importId) {
		return jdbc.sql("select * from import_pages where import_id = :id order by n")
				.param("id", importId)
				.query(IMPORT_PAGE)
				.list();
	}

	/** As {@link #find}, and locks the row for the rest of the transaction. */
	public Optional<ImportFile> lock(UUID teacherId, UUID id) {
		return jdbc.sql("select * from import_files where id = :id and teacher_id = :teacher for update")
				.param("id", id)
				.param("teacher", teacherId)
				.query(IMPORT_FILE)
				.optional();
	}

	/**
	 * The imports of the teacher among these, locked {@code for share} in id order for the rest of the transaction, so
	 * they are not deleted meanwhile.
	 */
	public List<ImportFile> lockShared(UUID teacherId, List<UUID> ids) {
		return jdbc.sql("select * from import_files where teacher_id = :teacher and id in (:ids) order by id for share")
				.param("teacher", teacherId)
				.param("ids", ids)
				.query(IMPORT_FILE)
				.list();
	}

	/** Deletes the import of the teacher (its pages go by cascade); false when there is none. */
	public boolean delete(UUID teacherId, UUID id) {
		return jdbc.sql("delete from import_files where id = :id and teacher_id = :teacher")
				.param("id", id)
				.param("teacher", teacherId)
				.update() > 0;
	}

	/** The teachers that hold an import created before the cutoff. */
	public List<UUID> teachersWithExpired(Instant cutoff) {
		return jdbc.sql("select distinct teacher_id from import_files where created_at < :cutoff")
				.param("cutoff", Timestamp.from(cutoff))
				.query(UUID.class)
				.list();
	}

	/** The imports of the teacher created before the cutoff, locked for the rest of the transaction. */
	public List<ImportFile> lockExpired(UUID teacherId, Instant cutoff) {
		return jdbc.sql("select * from import_files where teacher_id = :teacher and created_at < :cutoff for update")
				.param("teacher", teacherId)
				.param("cutoff", Timestamp.from(cutoff))
				.query(IMPORT_FILE)
				.list();
	}

	public List<ImportPage> pagesOf(List<UUID> importIds) {
		return jdbc.sql("select * from import_pages where import_id in (:ids)")
				.param("ids", importIds)
				.query(IMPORT_PAGE)
				.list();
	}

	public void deleteByIds(List<UUID> ids) {
		jdbc.sql("delete from import_files where id in (:ids)")
				.param("ids", ids)
				.update();
	}

	/** The keys of the list that an import file or an import page references. */
	public Set<String> referencedKeys(List<String> keys) {
		return new HashSet<>(jdbc.sql("""
				select storage_key from import_files where storage_key in (:keys)
				union
				select storage_key from import_pages where storage_key in (:keys)
				""")
				.param("keys", keys)
				.query(String.class)
				.list());
	}
}
