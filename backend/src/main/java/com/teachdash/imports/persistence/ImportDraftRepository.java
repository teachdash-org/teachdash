package com.teachdash.imports.persistence;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.imports.domain.draft.DraftList;
import com.teachdash.imports.domain.draft.DraftStatus;

/** Drafts and their pages (design D-3). Writers hold the user row lock of the teacher (D-5). */
@Repository
public class ImportDraftRepository {

	/** A draft whose job is over while the draft still waits for it. */
	public record Dead(
			UUID id,
			UUID importId,
			String status) {
	}

	/** Whose a draft is and where it saves; fixed when the draft is made. */
	public record Target(
			UUID teacherId,
			UUID importId,
			UUID courseId,
			UUID lessonId) {
	}

	/** What a run reads at its start: the draft and its lowest unfinished page, null when there is none. */
	public record State(
			String status,
			UUID jobId,
			Integer jobAttempt,
			Integer page) {
	}

	/** What the fence of a run lets through: whether the draft was cancelled and whether the teacher is active. */
	public record Fence(
			boolean cancelled,
			boolean active) {
	}

	/** The fence of a run (design D-5); no row means the run may not write or call the provider any more. */
	private static final String FENCE = """
			select d.status, u.active from import_drafts d
			join users u on u.id = d.teacher_id
			join import_draft_pages p on p.draft_id = d.id and p.n = :n
			where d.id = :draft and d.teacher_id = :teacher
			  and d.status not in ('done', 'failed')
			  and d.job_id = :job
			  and d.job_attempt = :attempt
			  and p.status = 'running'
			""";

	/**
	 * The dead drafts of the import and of the lesson: the current job is neither queued nor running, and the draft is
	 * queued or running, or cancelled with a running page.
	 */
	private static final String DEAD = """
			select d.id, d.import_id, d.status from import_drafts d
			where d.teacher_id = :teacher and (d.import_id = :import or d.lesson_id = :lesson)
			  and (d.status in ('queued', 'running')
			       or d.status = 'cancelled' and exists (
			           select 1 from import_draft_pages p where p.draft_id = d.id and p.status = 'running'))
			  and not exists (select 1 from jobs j where j.id = d.job_id and j.status in ('queued', 'running'))
			""";

	private final JdbcClient jdbc;

	ImportDraftRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** {@code lessonId} may be null: then only the drafts of the import. */
	public List<Dead> findDead(UUID teacherId, UUID importId, UUID lessonId) {
		return dead(DEAD, teacherId, importId, lessonId);
	}

	/** As {@link #findDead}, and locks the draft rows for the rest of the transaction. */
	public List<Dead> lockDead(UUID teacherId, UUID importId, UUID lessonId) {
		return dead(DEAD + "for update of d", teacherId, importId, lessonId);
	}

	private List<Dead> dead(String sql, UUID teacherId, UUID importId, UUID lessonId) {
		return jdbc.sql(sql)
				.param("teacher", teacherId)
				.param("import", importId)
				.param("lesson", lessonId, Types.OTHER)
				.query((rs, row) -> new Dead(
						rs.getObject("id", UUID.class),
						rs.getObject("import_id", UUID.class),
						rs.getString("status")))
				.list();
	}

	/** A new queued draft with its pages pending. */
	public void insert(
			UUID id,
			UUID teacherId,
			UUID importId,
			UUID courseId,
			UUID lessonId,
			UUID jobId,
			List<Integer> pages,
			Instant now) {
		jdbc.sql("""
				insert into import_drafts (id, teacher_id, import_id, course_id, lesson_id, status, job_id, created_at)
				values (:id, :teacher, :import, :course, :lesson, 'queued', :job, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("import", importId)
				.param("course", courseId)
				.param("lesson", lessonId)
				.param("job", jobId)
				.param("now", Timestamp.from(now))
				.update();
		for (int n : pages) {
			jdbc.sql("""
					insert into import_draft_pages (draft_id, import_id, n, status, claims)
					values (:draft, :import, :n, 'pending', true)
					""")
					.param("draft", id)
					.param("import", importId)
					.param("n", n)
					.update();
		}
	}

	/** Whether the lesson has a queued or running draft. */
	public boolean hasActive(UUID teacherId, UUID lessonId) {
		return jdbc.sql("""
				select exists (select 1 from import_drafts
				    where teacher_id = :teacher and lesson_id = :lesson and status in ('queued', 'running'))
				""")
				.param("teacher", teacherId)
				.param("lesson", lessonId)
				.query(Boolean.class)
				.single();
	}

	/** Whether a draft of the teacher claims one of these pages of the import. */
	public boolean hasClaim(UUID teacherId, UUID importId, List<Integer> pages) {
		return jdbc.sql("""
				select exists (select 1 from import_draft_pages p join import_drafts d on d.id = p.draft_id
				    where d.teacher_id = :teacher and p.import_id = :import and p.n in (:pages) and p.claims)
				""")
				.param("teacher", teacherId)
				.param("import", importId)
				.param("pages", pages)
				.query(Boolean.class)
				.single();
	}

	/** The pages a draft of the import claims, ascending. */
	public List<Integer> claimedPages(UUID teacherId, UUID importId) {
		return jdbc.sql("""
				select p.n from import_draft_pages p join import_drafts d on d.id = p.draft_id
				where d.teacher_id = :teacher and d.import_id = :import and p.claims
				order by p.n
				""")
				.param("teacher", teacherId)
				.param("import", importId)
				.query(Integer.class)
				.list();
	}

	public List<DraftList.Entry> list(UUID teacherId, UUID importId) {
		return jdbc.sql("""
				select id, course_id, lesson_id, status, created_at from import_drafts
				where teacher_id = :teacher and import_id = :import
				order by created_at desc, id
				""")
				.param("teacher", teacherId)
				.param("import", importId)
				.query((rs, row) -> new DraftList.Entry(
						rs.getObject("id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getObject("lesson_id", UUID.class),
						rs.getString("status"),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	/** One statement, so the status of the draft and its pages fit together. */
	public Optional<DraftStatus> find(UUID teacherId, UUID importId, UUID draftId) {
		record Row(
				String draftStatus,
				DraftStatus.Page page) {
		}
		List<Row> rows = jdbc.sql("""
				select d.status as draft_status, p.* from import_drafts d join import_draft_pages p on p.draft_id = d.id
				where d.teacher_id = :teacher and d.import_id = :import and d.id = :draft
				order by p.n
				""")
				.param("teacher", teacherId)
				.param("import", importId)
				.param("draft", draftId)
				.query((rs, row) -> new Row(rs.getString("draft_status"), new DraftStatus.Page(
						rs.getInt("n"),
						rs.getString("status"),
						rs.getObject("part_id", UUID.class),
						rs.getInt("saved"),
						rs.getInt("as_image"),
						rs.getInt("failed"),
						uuids(rs, "image_item_ids"),
						rs.getString("failure_code"))))
				.list();
		return rows.stream()
				.findFirst()
				.map(first -> new DraftStatus(first.draftStatus(), rows.stream().map(Row::page).toList()));
	}

	/** The status of the draft, its row locked for the rest of the transaction. */
	public Optional<String> lockStatus(UUID teacherId, UUID importId, UUID draftId) {
		return jdbc.sql("""
				select status from import_drafts
				where teacher_id = :teacher and import_id = :import and id = :draft
				for update
				""")
				.param("teacher", teacherId)
				.param("import", importId)
				.param("draft", draftId)
				.query(String.class)
				.optional();
	}

	/** Cancels the draft and releases its pending pages; a running page goes on. */
	public void cancel(UUID teacherId, UUID draftId) {
		jdbc.sql("update import_drafts set status = 'cancelled' where id = :draft and teacher_id = :teacher")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
		jdbc.sql("""
				update import_draft_pages p set claims = false from import_drafts d
				where d.id = p.draft_id and d.teacher_id = :teacher and p.draft_id = :draft and p.status = 'pending'
				""")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
	}

	/** Not scoped: a job knows its draft only, and takes the teacher for every later query from here. */
	public Optional<Target> findTarget(UUID draftId) {
		return jdbc.sql("select teacher_id, import_id, course_id, lesson_id from import_drafts where id = :draft")
				.param("draft", draftId)
				.query((rs, row) -> new Target(
						rs.getObject("teacher_id", UUID.class),
						rs.getObject("import_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getObject("lesson_id", UUID.class)))
				.optional();
	}

	/** The state of the draft, its row locked for the rest of the transaction. */
	public Optional<State> lockState(UUID teacherId, UUID draftId) {
		return jdbc.sql("""
				select d.status, d.job_id, d.job_attempt,
				       (select min(p.n) from import_draft_pages p
				        where p.draft_id = d.id and p.status in ('pending', 'running')) as n
				from import_drafts d
				where d.id = :draft and d.teacher_id = :teacher
				for update of d
				""")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.query((rs, row) -> new State(
						rs.getString("status"),
						rs.getObject("job_id", UUID.class),
						rs.getObject("job_attempt", Integer.class),
						rs.getObject("n", Integer.class)))
				.optional();
	}

	/** The fence of the run that has page n. */
	public Optional<Fence> findFence(UUID teacherId, UUID draftId, int n, UUID jobId, int attempt) {
		return fence(FENCE, teacherId, draftId, n, jobId, attempt);
	}

	/** As {@link #findFence}, and locks the draft row for the rest of the transaction. */
	public Optional<Fence> lockFence(UUID teacherId, UUID draftId, int n, UUID jobId, int attempt) {
		return fence(FENCE + "for update of d", teacherId, draftId, n, jobId, attempt);
	}

	private Optional<Fence> fence(String sql, UUID teacherId, UUID draftId, int n, UUID jobId, int attempt) {
		return jdbc.sql(sql)
				.param("teacher", teacherId)
				.param("draft", draftId)
				.param("n", n)
				.param("job", jobId)
				.param("attempt", attempt)
				.query((rs, row) -> new Fence("cancelled".equals(rs.getString("status")), rs.getBoolean("active")))
				.optional();
	}

	/** The draft and page n are running, in the run with this attempt. */
	public void startPage(UUID teacherId, UUID draftId, int n, int attempt) {
		jdbc.sql("""
				update import_drafts set status = 'running', job_attempt = :attempt
				where id = :draft and teacher_id = :teacher
				""")
				.param("attempt", attempt)
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
		jdbc.sql("""
				update import_draft_pages p set status = 'running' from import_drafts d
				where d.id = p.draft_id and d.teacher_id = :teacher and p.draft_id = :draft and p.n = :n
				""")
				.param("teacher", teacherId)
				.param("draft", draftId)
				.param("n", n)
				.update();
	}

	/**
	 * Ends page n: done without a failure code, else failed. It stays claimed only when a part was made of it.
	 */
	public void endPage(UUID teacherId, UUID draftId, DraftStatus.Page page) {
		jdbc.sql("""
				update import_draft_pages p
				set status = :status, claims = :claims, part_id = :part, saved = :saved, as_image = :asImage,
				    failed = :failed, image_item_ids = cast(:images as uuid[]), failure_code = :code
				from import_drafts d
				where d.id = p.draft_id and d.teacher_id = :teacher and p.draft_id = :draft and p.n = :n
				""")
				.param("status", page.status())
				.param("claims", page.partId() != null)
				.param("part", page.partId(), Types.OTHER)
				.param("saved", page.saved())
				.param("asImage", page.asImage())
				.param("failed", page.failed())
				.param("images", page.imageItemIds().stream().map(UUID::toString)
						.collect(Collectors.joining(",", "{", "}")))
				.param("code", page.failureCode(), Types.VARCHAR)
				.param("teacher", teacherId)
				.param("draft", draftId)
				.param("n", page.n())
				.update();
	}

	/** The lowest page of the draft that is not ended. */
	public Optional<Integer> nextPage(UUID teacherId, UUID draftId) {
		return jdbc.sql("""
				select p.n from import_draft_pages p join import_drafts d on d.id = p.draft_id
				where d.teacher_id = :teacher and p.draft_id = :draft and p.status in ('pending', 'running')
				order by p.n limit 1
				""")
				.param("teacher", teacherId)
				.param("draft", draftId)
				.query(Integer.class)
				.optional();
	}

	/** The job of the next page; no run of it has started. */
	public void setJob(UUID teacherId, UUID draftId, UUID jobId) {
		jdbc.sql(
				"update import_drafts set job_id = :job, job_attempt = null where id = :draft and teacher_id = :teacher")
				.param("job", jobId)
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
	}

	/** Every page ended, saved or failed alone. */
	public void finish(UUID teacherId, UUID draftId) {
		jdbc.sql("update import_drafts set status = 'done' where id = :draft and teacher_id = :teacher")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
	}

	/**
	 * Fails the draft; every unfinished page fails with the code and is released. Gives those pages, ascending.
	 */
	public List<Integer> fail(UUID teacherId, UUID draftId, String code) {
		jdbc.sql("update import_drafts set status = 'failed' where id = :draft and teacher_id = :teacher")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
		return jdbc.sql("""
				update import_draft_pages p set status = 'failed', claims = false, failure_code = :code
				from import_drafts d
				where d.id = p.draft_id and d.teacher_id = :teacher and p.draft_id = :draft
				  and p.status in ('pending', 'running')
				returning p.n
				""")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.param("code", code)
				.query(Integer.class)
				.list()
				.stream()
				.sorted()
				.toList();
	}

	/**
	 * In a cancelled draft, gives the running page back: pending and released. The attempt is cleared, so the run that
	 * had the page is stale.
	 */
	public void releaseRunningPage(UUID teacherId, UUID draftId) {
		jdbc.sql("update import_drafts set job_attempt = null where id = :draft and teacher_id = :teacher")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
		jdbc.sql("""
				update import_draft_pages p set status = 'pending', claims = false from import_drafts d
				where d.id = p.draft_id and d.teacher_id = :teacher and p.draft_id = :draft and p.status = 'running'
				""")
				.param("draft", draftId)
				.param("teacher", teacherId)
				.update();
	}

	private static List<UUID> uuids(ResultSet rs, String column) throws SQLException {
		Array array = rs.getArray(column);
		return Arrays.asList((UUID[]) array.getArray());
	}
}
