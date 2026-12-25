package com.teachdash.media.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.support.ImagePayloads;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.MediaCleanupTestBase;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.sharelinks.support.BlockingPutStorage;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * plans R8 (R8-S1 to S3, S6, S9, S10) and R9 (R9-S1, S2): the library quota of uploads and of the limits endpoint comes
 * from the teacher's tier. Large library rows are written directly, each with a one-byte stored file.
 */
class PlanLibraryQuotaTest extends MediaCleanupTestBase {

	private static final String UPLOAD = "/api/teacher/media";
	private static final String LIMITS = "/api/teacher/media/limits";
	private static final String PASSWORD = "teacher-pass-1";

	private static final int FREE = 1073741824;
	private static final long STANDARD = 5368709120L;
	private static final long PRO = 21474836480L;
	private static final long TWO_GB = 2147483648L;

	/** A teacher on the tier whose library holds the given number of bytes (no row for 0). */
	private UUID teacherOn(String tier, String email, long libraryBytes) {
		UUID teacher = createTeacher(email, PASSWORD);
		testPlans().set(teacher, tier);
		if (libraryBytes > 0) {
			libraryFile(teacher, libraryBytes, Duration.ZERO);
		}
		return teacher;
	}

	/** A library row of the declared size with a one-byte stored file of the given age. */
	private MediaRow libraryFile(UUID teacher, long declaredBytes, Duration age) {
		MediaRow file = storedFile(teacher, 1, age);
		jdbc.sql("update media_files set size_bytes = :size where id = :id")
				.param("size", declaredBytes)
				.param("id", file.id())
				.update();
		return new MediaRow(file.id(), teacher, file.kind(), file.contentType(), declaredBytes, file.sha256(),
				file.storageKey(), file.createdAt());
	}

	private static Response upload(TestClient client) {
		return client.postMultipart(UPLOAD, "file", "a.png", "image/png",
				MediaFixtures.padded(MediaFixtures.png(), 100));
	}

	private static Response setPlan(TestClient admin, UUID teacher, String tier) {
		return admin.put("/api/admin/teachers/" + teacher + "/plan",
				"{\"planCode\":\"" + tier + "\",\"validUntil\":null}");
	}

	private static void assertStatus(int status, Response response) {
		assertEquals(status, response.statusCode(), response.asString());
	}

	/** A 409 MEDIA_QUOTA_EXCEEDED whose limitBytes is that JSON integer (an Integer below 2^31, else a Long). */
	private static void assertQuotaRefusal(Object limitBytes, Response response) {
		assertStatus(409, response);
		assertEquals("MEDIA_QUOTA_EXCEEDED", response.jsonPath().getString("code"));
		assertEquals(limitBytes, response.jsonPath().get("limitBytes"), response.asString());
	}

	private static void assertQuotaBytes(Object quotaBytes, Response limits) {
		assertStatus(200, limits);
		assertEquals(quotaBytes, limits.jsonPath().get("quotaBytes"), limits.asString());
	}

	private long libraryRows(UUID teacher) {
		return mediaRows().stream().filter(row -> row.teacherId().equals(teacher)).count();
	}

	@Test
	@DisplayName("[plans/R8-S1] Each tier has its own boundary")
	void eachTierHasItsOwnBoundary() {
		// given teacher A on free, B on standard and C on pro, each library 100 bytes below the tier's quota
		record Case(
				String tier,
				String email,
				long quota,
				Object limitBytes) {
		}
		List<Case> cases = List.of(
				new Case("free", "a@example.com", FREE, FREE),
				new Case("standard", "b@example.com", STANDARD, STANDARD),
				new Case("pro", "c@example.com", PRO, PRO));
		List<UUID> teachers = cases.stream()
				.map(c -> teacherOn(c.tier(), c.email(), c.quota() - 100))
				.toList();

		// when each of them uploads a 100-byte PNG twice
		List<Response> firsts = new ArrayList<>();
		List<Response> seconds = new ArrayList<>();
		List<Long> rowsAfterFirst = new ArrayList<>();
		List<Long> rowsAfterSecond = new ArrayList<>();
		List<List<String>> keysAfterFirst = new ArrayList<>();
		List<List<String>> keysAfterSecond = new ArrayList<>();
		for (Case c : cases) {
			TestClient client = loggedInAs(c.email());
			firsts.add(upload(client));
			rowsAfterFirst.add(countRows("media_files"));
			keysAfterFirst.add(storedKeys());
			seconds.add(upload(client));
			rowsAfterSecond.add(countRows("media_files"));
			keysAfterSecond.add(storedKeys());
		}

		// then each first upload is 201, and each second is 409 with the caller's own limit, no row and no stored file
		for (int i = 0; i < cases.size(); i++) {
			assertStatus(201, firsts.get(i));
			assertQuotaRefusal(cases.get(i).limitBytes(), seconds.get(i));
			assertEquals(rowsAfterFirst.get(i), rowsAfterSecond.get(i));
			assertEquals(keysAfterFirst.get(i), keysAfterSecond.get(i));
			assertEquals(2, libraryRows(teachers.get(i)));
			assertEquals(cases.get(i).quota(), usedBytes(teachers.get(i)));
		}
		assertEquals(List.of(), tempFiles());
	}

	@Test
	@DisplayName("[plans/R8-S2] The limits endpoint shows only the caller's own tier and usage")
	void limitsShowOnlyTheCallersOwnTierAndUsage() {
		// given teacher A on standard with 3000 library bytes and teacher B on free with 500
		UUID teacherA = teacherOn("standard", "a@example.com", 3000);
		teacherOn("free", "b@example.com", 500);
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");

		// when A reads the limits, and B reads them with ?teacherId=<A's id>
		Response ofA = a.get(LIMITS);
		Response ofB = b.getWithQuery(LIMITS, "teacherId", teacherA.toString());

		// then each sees the own quota, as a JSON integer, and the own usage
		assertQuotaBytes(STANDARD, ofA);
		assertEquals((Object) 3000, ofA.jsonPath().get("usedBytes"));
		assertQuotaBytes(FREE, ofB);
		assertEquals((Object) 500, ofB.jsonPath().get("usedBytes"));
	}

	@Test
	@DisplayName("[plans/R8-S3] An upgrade applies to the next request")
	void upgradeAppliesToTheNextRequest() {
		// given teachers A and B on free, each library holding 1073741824 bytes, both refused an upload
		UUID teacherA = teacherOn("free", "a@example.com", FREE);
		teacherOn("free", "b@example.com", FREE);
		TestClient admin = loggedInAdmin();
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		for (Response refused : List.of(upload(a), upload(b))) {
			assertStatus(409, refused);
			assertEquals("MEDIA_QUOTA_EXCEEDED", refused.jsonPath().getString("code"));
		}

		// when the admin sets A to standard, then A reads the limits and A and B each upload a 100-byte PNG
		Response put = setPlan(admin, teacherA, "standard");
		Response limits = a.get(LIMITS);
		Response ofA = upload(a);
		Response ofB = upload(b);

		// then A's limits show the standard quota and A's upload is 201, and B is still refused at the free quota
		assertStatus(200, put);
		assertQuotaBytes(STANDARD, limits);
		assertStatus(201, ofA);
		assertQuotaRefusal(FREE, ofB);
	}

	@Test
	@DisplayName("[plans/R8-S6] A tier lowered while an upload is written refuses it")
	void tierLoweredWhileAnUploadIsWrittenRefusesIt() throws Exception {
		// given teachers A and B on standard, each library holding 2147483648 bytes, and A's upload held while written
		UUID teacherA = teacherOn("standard", "a@example.com", TWO_GB);
		teacherOn("standard", "b@example.com", TWO_GB);
		TestClient admin = loggedInAdmin();
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		long rowsOfA = libraryRows(teacherA);
		List<String> keysBefore = storedKeys();
		BlockingPutStorage blocking = new BlockingPutStorage(storage.disk());
		storage.use(blocking);

		// when the admin sets A to free while the write is held, the write is released, and B then uploads the same file
		boolean held;
		boolean heldAfterPut;
		Response put;
		Response ofA;
		ExecutorService executor = Executors.newFixedThreadPool(2);
		try {
			Future<Response> uploading = executor.submit(() -> upload(a));
			held = awaitHeldOrAnswered(blocking, uploading);
			put = executor.submit(() -> setPlan(admin, teacherA, "free")).get(20, TimeUnit.SECONDS);
			heldAfterPut = held && !uploading.isDone();
			blocking.release();
			ofA = uploading.get(30, TimeUnit.SECONDS);
		}
		finally {
			blocking.release();
			executor.shutdownNow();
		}
		storage.reset();
		long rowsOfAAfter = libraryRows(teacherA);
		List<String> keysAfterA = storedKeys();
		Response ofB = upload(b);

		// then the admin gets 200 while the write is still held
		assertTrue(held, "A's upload never reached the write: " + ofA.asString());
		assertStatus(200, put);
		assertTrue(heldAfterPut, "the write was no longer held when the admin got the answer");
		// and A's upload is refused at the free quota, with no row, and its bytes are deleted
		assertQuotaRefusal(FREE, ofA);
		assertEquals(rowsOfA, rowsOfAAfter);
		assertEquals(keysBefore, keysAfterA);
		assertEquals(List.of(), tempFiles());
		// and B's upload is 201
		assertStatus(201, ofB);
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
		throw new AssertionError("The upload was neither held in the storage nor answered within 20 s");
	}

	@Test
	@DisplayName("[plans/R8-S9] No stored plan is the default tier, and a past date changes nothing")
	void noStoredPlanIsTheDefaultTierAndAPastDateChangesNothing() {
		// given teacher A without a stored plan, and teacher B on pro with validUntil 2020-06-15, each with 1073741824 bytes
		UUID teacherA = teacherOn("free", "a@example.com", FREE);
		testPlans().remove(teacherA);
		UUID teacherB = teacherOn("pro", "b@example.com", FREE);
		testPlans().set(teacherB, "pro", LocalDate.of(2020, 6, 15));
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");

		// when each of them reads the limits and uploads a 100-byte PNG
		Response limitsOfA = a.get(LIMITS);
		Response ofA = upload(a);
		Response limitsOfB = b.get(LIMITS);
		Response ofB = upload(b);

		// then A has the default tier's quota and is refused at it
		assertQuotaBytes(FREE, limitsOfA);
		assertQuotaRefusal(FREE, ofA);
		assertEquals(1, libraryRows(teacherA));
		// and B has the pro quota and uploads
		assertQuotaBytes(PRO, limitsOfB);
		assertStatus(201, ofB);
	}

	/** A student of the teacher with answer files of 2900 bytes. */
	private UUID studentWithAnswerFiles(UUID teacher, String email) {
		UUID student = createStudent(email, "student-pass-1");
		assignStudent(teacher, student);
		AnswerFiles files = new AnswerFiles(jdbc, clock, storageRoot());
		for (int size : new int[] { 1000, 1000, 900 }) {
			files.create(student, teacher, RecordingFixtures.webm(size));
		}
		return student;
	}

	private static Response uploadPhoto(TestClient student) {
		return AnswerFiles.uploadImage(student, PhotoFixtures.jpeg(100), "p.jpg", "image/jpeg");
	}

	@Test
	@DisplayName("[plans/R8-S10] Answer file quotas come from no tier")
	void answerFileQuotasComeFromNoTier() {
		// given teacher A on free with 1073741824 library bytes and B on pro with none, each with a student at 2900 bytes
		UUID teacherA = teacherOn("free", "a@example.com", FREE);
		UUID teacherB = teacherOn("pro", "b@example.com", 0);
		studentWithAnswerFiles(teacherA, "sa@example.com");
		studentWithAnswerFiles(teacherB, "sb@example.com");
		TestClient admin = loggedInAdmin();
		TestClient studentA = loggedInAs("sa@example.com");
		TestClient studentB = loggedInAs("sb@example.com");

		// when each student uploads a 100-byte photo and then another one, and A's student one more after A is set to pro
		Response firstA = uploadPhoto(studentA);
		Response firstB = uploadPhoto(studentB);
		Response secondA = uploadPhoto(studentA);
		Response secondB = uploadPhoto(studentB);
		Response put = setPlan(admin, teacherA, "pro");
		Response afterChange = uploadPhoto(studentA);

		// then each first photo is 201 and each second is refused at the student quota, also after the change
		assertStatus(201, firstA);
		assertStatus(201, firstB);
		assertQuotaRefusal(3000, secondA);
		assertQuotaRefusal(3000, secondB);
		assertStatus(200, put);
		assertQuotaRefusal(3000, afterChange);
	}

	@Test
	@DisplayName("[plans/R9-S1] A downgrade keeps every file")
	void downgradeKeepsEveryFile() {
		// given teachers A and B on standard with 2147483648 bytes; A has F used, U unused and young, the rest used and old
		Duration old = GRACE.plusDays(1);
		UUID teacherA = teacherOn("standard", "a@example.com", 0);
		UUID teacherB = teacherOn("standard", "b@example.com", 0);
		MediaRow f = storedFile(teacherA, 100, old);
		MediaRow u = storedFile(teacherA, 100, Duration.ofDays(1));
		MediaRow restOne = libraryFile(teacherA, FREE, old);
		MediaRow restTwo = libraryFile(teacherA, TWO_GB - FREE - 200, old);
		Place placeA = place(teacherA);
		imageItem(teacherA, placeA.part(), f.id(), 1);
		imageItem(teacherA, placeA.part(), restOne.id(), 2);
		imageItem(teacherA, placeA.part(), restTwo.id(), 3);
		Place placeB = place(teacherB);
		imageItem(teacherB, placeB.part(), libraryFile(teacherB, TWO_GB, old).id(), 1);
		TestClient admin = loggedInAdmin();
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		List<MediaRow> rowsBefore = mediaRows();
		List<String> keysBefore = storedKeys();

		// when the admin sets A to free, A reads the limits, a cleanup runs, and A reads F and U and attaches U
		Response put = setPlan(admin, teacherA, "free");
		Response limits = a.get(LIMITS);
		cleanup.run();
		Response readF = a.get("/api/media/" + f.id());
		Response readU = a.get("/api/media/" + u.id());
		Response attach = a.post(
				"/api/teacher/courses/" + placeA.course() + "/lessons/" + placeA.lesson() + "/parts/" + placeA.part()
						+ "/items",
				java.util.Map.of("type", "image", "payload", ImagePayloads.payload(u.id(), null, null)));
		Response limitsOfB = b.get(LIMITS);

		// then the PUT and the limits show the usage above the free quota
		assertStatus(200, put);
		assertEquals((Object) TWO_GB, put.jsonPath().get("usage.mediaBytes"));
		assertEquals((Object) FREE, put.jsonPath().get("plan.mediaQuotaBytes"));
		assertEquals((Object) TWO_GB, limits.jsonPath().get("usedBytes"));
		assertQuotaBytes(FREE, limits);
		// and F and U are read, U is attached, and every row and stored file remains
		assertStatus(200, readF);
		assertStatus(200, readU);
		assertStatus(201, attach);
		assertEquals(1, links(u.id()));
		assertEquals(rowsBefore, mediaRows());
		assertEquals(keysBefore, storedKeys());
		// and B's quota is the standard one (B's rows are in the comparison above)
		assertQuotaBytes(STANDARD, limitsOfB);
	}

	@Test
	@DisplayName("[plans/R9-S2] An upload is refused until it fits")
	void uploadIsRefusedUntilItFits() {
		// given A set from standard to free with 1073741924 bytes (a 200-byte file and the rest, both used) and B on standard with the same
		UUID teacherA = teacherOn("standard", "a@example.com", 0);
		UUID teacherB = teacherOn("standard", "b@example.com", 0);
		Place placeA = place(teacherA);
		MediaRow small = storedFile(teacherA, 200, Duration.ZERO);
		UUID smallItem = imageItem(teacherA, placeA.part(), small.id(), 1);
		imageItem(teacherA, placeA.part(), libraryFile(teacherA, FREE - 100, Duration.ZERO).id(), 2);
		testPlans().set(teacherA, "free");
		Place placeB = place(teacherB);
		imageItem(teacherB, placeB.part(), storedFile(teacherB, 200, Duration.ZERO).id(), 1);
		imageItem(teacherB, placeB.part(), libraryFile(teacherB, FREE - 100, Duration.ZERO).id(), 2);
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");

		// when A and B upload, A deletes the item of the 200-byte file and uploads again, and uploads after a cleanup run
		Response ofB = upload(b);
		Response first = upload(a);
		Response delete = a.delete("/api/teacher/courses/" + placeA.course() + "/lessons/" + placeA.lesson()
				+ "/parts/" + placeA.part() + "/items/" + smallItem);
		long usedAfterDelete = usedBytes(teacherA);
		Response second = upload(a);
		advance(GRACE.plusDays(1));
		cleanup.run();
		TestClient again = loggedInAs("a@example.com");
		Response limits = again.get(LIMITS);
		Response third = upload(again);

		// then B's upload is 201 and A's first is refused at the free quota
		assertStatus(201, ofB);
		assertQuotaRefusal(FREE, first);
		// and the delete frees nothing, so A is still refused
		assertStatus(204, delete);
		assertEquals(FREE + 100L, usedAfterDelete);
		assertQuotaRefusal(FREE, second);
		// and after the run A's usage is 1073741724 and the upload is 201
		assertAll(
				() -> assertStatus(200, limits),
				() -> assertEquals((Object) (FREE - 100), limits.jsonPath().get("usedBytes")),
				() -> assertStatus(201, third));
		assertFalse(rowExists(small.id()));
		assertEquals(FREE, usedBytes(teacherA));
	}
}
