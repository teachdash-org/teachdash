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
			rs.getTimestamp("created_at").toInstant());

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

	private final JdbcClient jdbc;

	public ImportFileRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void insert(ImportFile file, ImportPage page) {
		jdbc.sql("""
				insert into import_files (id, teacher_id, content_type, size_bytes, sha256, storage_key, status, created_at)
				values (:id, :teacher, :contentType, :size, :sha256, :key, 'ready', :createdAt)
				""")
				.param("id", file.id())
				.param("teacher", file.teacherId())
				.param("contentType", file.contentType())
				.param("size", file.sizeBytes())
				.param("sha256", file.sha256())
				.param("key", file.storageKey())
				.param("createdAt", Timestamp.from(file.createdAt()))
				.update();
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
				                          render_job_id, created_at)
				values (:id, :teacher, :contentType, :size, :sha256, :key, 'processing', :jobId, :createdAt)
				""")
				.param("id", file.id())
				.param("teacher", file.teacherId())
				.param("contentType", file.contentType())
				.param("size", file.sizeBytes())
				.param("sha256", file.sha256())
				.param("key", file.storageKey())
				.param("jobId", renderJobId)
				.param("createdAt", Timestamp.from(file.createdAt()))
				.update();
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

	public List<ImportFile> findExpired(UUID teacherId, Instant cutoff) {
		return jdbc.sql("select * from import_files where teacher_id = :teacher and created_at < :cutoff")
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
