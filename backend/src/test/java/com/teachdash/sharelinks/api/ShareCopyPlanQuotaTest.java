package com.teachdash.sharelinks.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.locks.LockSupport;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.sharelinks.support.BlockingPutStorage;
import com.teachdash.sharelinks.support.RecordingFailingStorage;
import com.teachdash.sharelinks.support.ShareCopyCourseApiTest;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * plans R8-S5, S7, S8 and R9-S3: a share copy is checked against the copier's tier, read under the copier's row lock.
 * Large library rows are written directly, each with a one-byte stored file.
 */
class ShareCopyPlanQuotaTest extends ShareCopyCourseApiTest {

	private static final int FREE = 1073741824;
	private static final long TWO_GB = 2147483648L;

	@Autowired
	private DataSource data;

	/** A teacher on the tier whose library holds the given number of bytes. */
	private UUID teacherOn(String tier, String email, long libraryBytes) {
		UUID teacher = createTeacher(email, TEACHER_PASSWORD);
		testPlans().set(teacher, tier);
		MediaRow file = storedFile(teacher, 1, Duration.ZERO);
		jdbc.sql("update media_files set size_bytes = :size where id = :id")
				.param("size", libraryBytes)
				.param("id", file.id())
				.update();
		return teacher;
	}

	/** A course of the owner with one lesson, with a link for the course and one for the lesson. */
	private record Shared(
			UUID lesson,
			String courseToken,
			String lessonToken) {
	}

	private Shared shared(UUID owner, boolean withFile) {
		UUID course = createCourse(owner, withFile ? "With files" : "Without files", "en", "en");
		UUID lesson = createLesson(owner, course, "Lesson", 1);
		UUID part = createPart(owner, lesson, "Part", 1);
		if (withFile) {
			imageItem(owner, part, image(owner, 100, 1).id(), 1);
		}
		else {
			theoryItem(owner, part, 1);
		}
		return new Shared(lesson, insertCourseLink(owner, course), insertLessonLink(owner, lesson));
	}

	private UUID targetCourse(UUID teacher) {
		return createCourse(teacher, "Mine", "en", "en");
	}

	private static Response setPlan(TestClient admin, UUID teacher, String tier) {
		return admin.put("/api/admin/teachers/" + teacher + "/plan",
				"{\"planCode\":\"" + tier + "\",\"validUntil\":null}");
	}

	private static void assertStatus(int status, Response response) {
		assertEquals(status, response.statusCode(), response.asString());
	}

	private static void assertQuotaRefusal(Response response) {
		assertStatus(409, response);
		assertEquals("MEDIA_QUOTA_EXCEEDED", response.jsonPath().getString("code"));
		assertEquals((Object) FREE, response.jsonPath().get("limitBytes"), response.asString());
	}

	@Test
	@DisplayName("[plans/R8-S5] A share copy uses the copier's tier, not the owner's")
	void shareCopyUsesTheCopiersTierNotTheOwners() {
		// given an owner on pro with a lesson link and a course link to content with an image, A on free and B on standard
		UUID owner = teacherOn("pro", "owner@example.com", 1);
		Shared source = shared(owner, true);
		UUID teacherA = teacherOn("free", "a@example.com", FREE);
		UUID teacherB = teacherOn("standard", "b@example.com", FREE);
		UUID courseA = targetCourse(teacherA);
		UUID courseB = targetCourse(teacherB);
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		CourseWritten before = courseWritten();

		// when A and B each copy the lesson and the course, the storage writes of each copy recorded separately
		RecordingFailingStorage lessonOfA = RecordingFailingStorage.recording(storage.disk());
		storage.use(lessonOfA);
		Response aLesson = copyShared(a, source.lessonToken(), source.lesson(), courseA);
		RecordingFailingStorage courseCopyOfA = RecordingFailingStorage.recording(storage.disk());
		storage.use(courseCopyOfA);
		Response aCourse = copyCourse(a, source.courseToken(), "Copy");
		storage.reset();
		CourseWritten afterA = courseWritten();
		Response bLesson = copyShared(b, source.lessonToken(), source.lesson(), courseB);
		Response bCourse = copyCourse(b, source.courseToken(), "Copy");

		// then A's copies are refused at A's free quota, with no storage write and no new row
		assertQuotaRefusal(aLesson);
		assertQuotaRefusal(aCourse);
		assertEquals(List.of(), lessonOfA.puts());
		assertEquals(List.of(), courseCopyOfA.puts());
		assertEquals(before, afterA);
		// and B's copies are 201
		assertStatus(201, bLesson);
		assertStatus(201, bCourse);
	}

	/** What one copy of A held in the storage gave. */
	private record Held(
			boolean held,
			boolean heldAfterPut,
			Response put,
			Response copy,
			int puts,
			CourseWritten before,
			CourseWritten after) {
	}

	/** Lowers A to free while A's copy is held in its first storage write, then releases the write. */
	private Held copyWithTierLoweredDuringWrite(TestClient admin, UUID teacherA, Callable<Response> copy)
			throws Exception {
		CourseWritten before = courseWritten();
		BlockingPutStorage blocking = new BlockingPutStorage(storage.disk());
		storage.use(blocking);
		ExecutorService executor = Executors.newFixedThreadPool(2);
		try {
			Future<Response> copying = executor.submit(copy);
			boolean held = awaitHeldOrAnswered(blocking, copying);
			Response put = executor.submit(() -> setPlan(admin, teacherA, "free")).get(20, TimeUnit.SECONDS);
			boolean heldAfterPut = held && !copying.isDone();
			blocking.release();
			Response response = copying.get(30, TimeUnit.SECONDS);
			return new Held(held, heldAfterPut, put, response, blocking.putCount(), before, courseWritten());
		}
		finally {
			blocking.release();
			executor.shutdownNow();
			storage.reset();
		}
	}

	/** Waits until a write is held in the storage or the request has its answer; true if a write is held. */
	private static boolean awaitHeldOrAnswered(BlockingPutStorage blocking, Future<?> request) {
		long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
		while (System.nanoTime() < deadline) {
			if (blocking.putCount() > 0) {
				return true;
			}
			if (request.isDone()) {
				return blocking.putCount() > 0;
			}
			LockSupport.parkNanos(Duration.ofMillis(5).toNanos());
		}
		throw new AssertionError("The copy was neither held in the storage nor answered within 20 s");
	}

	private static void assertRefusedAfterHold(Held round) {
		assertTrue(round.held(), "A's copy was never held in the storage: " + round.copy().asString());
		assertStatus(200, round.put());
		assertTrue(round.heldAfterPut(), "the copy was no longer held when the admin got the answer");
		assertQuotaRefusal(round.copy());
		// no lesson, part, item, course or file row of A was created, and the pre-copied bytes are deleted
		assertTrue(round.puts() > 0);
		assertEquals(round.before(), round.after());
	}

	@Test
	@DisplayName("[plans/R8-S7] A tier lowered during a share copy refuses it")
	void tierLoweredDuringAShareCopyRefusesIt() throws Exception {
		// given copiers A and B on standard with 2147483648 bytes, and links to content with a 100-byte image
		UUID owner = teacherOn("pro", "owner@example.com", 1);
		Shared source = shared(owner, true);
		UUID teacherA = teacherOn("standard", "a@example.com", TWO_GB);
		UUID teacherB = teacherOn("standard", "b@example.com", TWO_GB);
		UUID courseA = targetCourse(teacherA);
		UUID courseB = targetCourse(teacherB);
		TestClient admin = loggedInAdmin();
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");

		// when A is set to free while the lesson copy is held and B makes the same copy, then the same for the course
		Held lesson = copyWithTierLoweredDuringWrite(admin, teacherA,
				() -> copyShared(a, source.lessonToken(), source.lesson(), courseA));
		Response bLesson = copyShared(b, source.lessonToken(), source.lesson(), courseB);
		testPlans().set(teacherA, "standard");
		Held course = copyWithTierLoweredDuringWrite(admin, teacherA,
				() -> copyCourse(a, source.courseToken(), "Copy"));
		Response bCourse = copyCourse(b, source.courseToken(), "Copy");

		// then A's copies are refused at the free quota with nothing kept, and B's copies are 201
		assertRefusedAfterHold(lesson);
		assertStatus(201, bLesson);
		assertRefusedAfterHold(course);
		assertStatus(201, bCourse);
	}

	/** What one request of A that met the held row lock gave. */
	private record Locked(
			boolean waited,
			Response put,
			Response response,
			CourseWritten before,
			CourseWritten after) {
	}

	/**
	 * Holds A's user row lock in another session, starts the request, waits until it is blocked behind that lock (or is
	 * answered), sets A to free and releases the lock.
	 */
	private Locked requestWhileRowIsLocked(TestClient admin, UUID teacherA, Callable<Response> request)
			throws SQLException, InterruptedException, ExecutionException, TimeoutException {
		CourseWritten before = courseWritten();
		ExecutorService executor = Executors.newFixedThreadPool(2);
		try (HeldLock lock = new HeldLock(data, "select id from users where id = ? for update", teacherA)) {
			Future<Response> running = executor.submit(request);
			boolean waited = awaitWaiterOrAnswer(lock, running);
			Response put = executor.submit(() -> setPlan(admin, teacherA, "free")).get(20, TimeUnit.SECONDS);
			lock.release();
			Response response = running.get(30, TimeUnit.SECONDS);
			return new Locked(waited, put, response, before, courseWritten());
		}
		finally {
			executor.shutdownNow();
		}
	}

	/** True once a backend waits behind the held lock; false if the request is answered without having waited. */
	private boolean awaitWaiterOrAnswer(HeldLock lock, Future<?> request) {
		long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
		while (System.nanoTime() < deadline) {
			if (!lock.waiters(jdbc).isEmpty()) {
				return true;
			}
			if (request.isDone()) {
				return false;
			}
			LockSupport.parkNanos(Duration.ofMillis(5).toNanos());
		}
		throw new AssertionError("The request neither waited for the row lock nor was answered within 20 s");
	}

	private static void assertRefusedAfterWait(Locked round) {
		assertTrue(round.waited(), "A's request never waited for the row lock: " + round.response().asString());
		assertStatus(200, round.put());
		assertQuotaRefusal(round.response());
		assertEquals(round.before(), round.after());
	}

	@Test
	@DisplayName("[plans/R8-S8] A tier lowered while a write waits for the teacher's row lock refuses it")
	void tierLoweredWhileAWriteWaitsForTheRowLockRefusesIt() throws Exception {
		// given teachers A and B on standard with 2147483648 bytes, and another session that will hold A's row lock
		UUID owner = teacherOn("pro", "owner@example.com", 1);
		Shared source = shared(owner, true);
		UUID teacherA = teacherOn("standard", "a@example.com", TWO_GB);
		UUID teacherB = teacherOn("standard", "b@example.com", TWO_GB);
		UUID courseA = targetCourse(teacherA);
		UUID courseB = targetCourse(teacherB);
		TestClient admin = loggedInAdmin();
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");

		// when A's upload, lesson copy and course copy each wait for the lock while A is set to free
		Locked upload = requestWhileRowIsLocked(admin, teacherA, () -> upload(a));
		testPlans().set(teacherA, "standard");
		Locked lesson = requestWhileRowIsLocked(admin, teacherA,
				() -> copyShared(a, source.lessonToken(), source.lesson(), courseA));
		testPlans().set(teacherA, "standard");
		Locked course = requestWhileRowIsLocked(admin, teacherA,
				() -> copyCourse(a, source.courseToken(), "Copy"));
		Response bUpload = upload(b);
		Response bLesson = copyShared(b, source.lessonToken(), source.lesson(), courseB);
		Response bCourse = copyCourse(b, source.courseToken(), "Copy");

		// then each of A's answers is refused at the free quota, with no row and no stored bytes kept
		assertAll(
				() -> assertRefusedAfterWait(upload),
				() -> assertRefusedAfterWait(lesson),
				() -> assertRefusedAfterWait(course));
		// and B's upload, lesson copy and course copy are 201
		assertStatus(201, bUpload);
		assertStatus(201, bLesson);
		assertStatus(201, bCourse);
	}

	private static Response upload(TestClient client) {
		return client.postMultipart("/api/teacher/media", "file", "a.png", "image/png",
				MediaFixtures.padded(MediaFixtures.png(), 100));
	}

	@Test
	@DisplayName("[plans/R9-S3] Above the quota only a share copy with files is refused")
	void aboveTheQuotaOnlyAShareCopyWithFilesIsRefused() {
		// given A set to free and B on standard with 1073741924 bytes, and links to content with and without files
		UUID owner = teacherOn("pro", "owner@example.com", 1);
		Shared withFiles = shared(owner, true);
		Shared without = shared(owner, false);
		UUID teacherA = teacherOn("free", "a@example.com", FREE + 100L);
		UUID teacherB = teacherOn("standard", "b@example.com", FREE + 100L);
		UUID courseA = targetCourse(teacherA);
		UUID courseB = targetCourse(teacherB);
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		CourseWritten before = courseWritten();

		// when A makes each of the four copies, and B copies the lesson and the course with files
		RecordingFailingStorage recording = RecordingFailingStorage.recording(storage.disk());
		storage.use(recording);
		Response aLesson = copyShared(a, withFiles.lessonToken(), withFiles.lesson(), courseA);
		Response aCourse = copyCourse(a, withFiles.courseToken(), "Copy");
		CourseWritten afterRefusals = courseWritten();
		Response aPlainLesson = copyShared(a, without.lessonToken(), without.lesson(), courseA);
		Response aPlainCourse = copyCourse(a, without.courseToken(), "Plain copy");
		long usedByA = usedBytes(teacherA);
		List<String> putsOfA = recording.puts();
		storage.reset();
		Response bLesson = copyShared(b, withFiles.lessonToken(), withFiles.lesson(), courseB);
		Response bCourse = copyCourse(b, withFiles.courseToken(), "Copy");

		// then A's copies with files are refused at the free quota with nothing written
		assertQuotaRefusal(aLesson);
		assertQuotaRefusal(aCourse);
		assertEquals(before, afterRefusals);
		assertEquals(List.of(), putsOfA);
		// and A's copies without files are 201 and A's usage is unchanged
		assertStatus(201, aPlainLesson);
		assertStatus(201, aPlainCourse);
		assertEquals(FREE + 100L, usedByA);
		// and B's copies are 201
		assertStatus(201, bLesson);
		assertStatus(201, bCourse);
	}
}
