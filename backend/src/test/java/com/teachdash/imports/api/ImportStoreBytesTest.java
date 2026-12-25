package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.imports.support.Attempt;
import com.teachdash.imports.support.ImportCropApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.media.domain.MediaFile;
import com.teachdash.media.domain.MediaService;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.TestPlans;

/** content-import R18-S7 and S8: MediaService.storeBytes, with the image limit of the test profile and the quota of the test tier. */
class ImportStoreBytesTest extends ImportCropApiTest {

	@Autowired
	private MediaService media;

	@Override
	protected String newTeacherTier() {
		return TestPlans.QUOTA_5000;
	}

	@Test
	@DisplayName("[content-import/R18-S7] Bytes that an upload would refuse are not stored")
	void bytesAnUploadWouldRefuseAreNotStored() {
		// given the image limit of 1000 bytes, teacher A, and a deactivated teacher C
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherC = createUser("TEACHER", "Teacher", "c@example.com", "teacher-pass-1", false);

		// when storeBytes is called for A with no bytes, a text, an MP3 and a PNG of 1001 bytes, and for C with a PNG
		Attempt<MediaFile> empty = stored(teacherA, new byte[0]);
		Attempt<MediaFile> text = stored(teacherA, "not an image".getBytes(StandardCharsets.UTF_8));
		Attempt<MediaFile> audio = stored(teacherA, MediaFixtures.mp3WithId3());
		Attempt<MediaFile> large = stored(teacherA, ImportFixtures.png(10, 10, 1001));
		Attempt<MediaFile> deactivated = stored(teacherC, ImportFixtures.png(10, 10, 100));

		// then the first three fail as an unsupported type
		empty.refusedWith("UNSUPPORTED_FILE_TYPE");
		text.refusedWith("UNSUPPORTED_FILE_TYPE");
		audio.refusedWith("UNSUPPORTED_FILE_TYPE");
		// and the fourth as too large, and the last as unauthenticated
		assertEquals(1000L, large.refusedWith("FILE_TOO_LARGE").limitBytes());
		deactivated.refusedWith("UNAUTHENTICATED");
		// and no media_files row or stored media file exists
		assertNothingStored();
	}

	@Test
	@DisplayName("[content-import/R18-S8] Parallel stores of bytes cannot pass the library quota")
	void parallelStoresCannotPassTheQuota() throws Exception {
		// given teacher A whose library holds 4750 bytes of the quota of 5000, and 6 valid PNG arrays of 100 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		MediaRow held = createLibraryFile(teacherA, 4750);
		List<byte[]> pages = new ArrayList<>();
		for (int i = 1; i <= 6; i++) {
			pages.add(ImportFixtures.png(i, 1, 100));
		}

		// when storeBytes is called for teacher A with all 6 in parallel
		List<Attempt<MediaFile>> calls = new ArrayList<>();
		CountDownLatch ready = new CountDownLatch(pages.size());
		ExecutorService executor = Executors.newFixedThreadPool(pages.size(),
				Thread.ofPlatform().daemon().factory());
		try {
			List<Future<Attempt<MediaFile>>> running = new ArrayList<>();
			for (byte[] page : pages) {
				running.add(executor.submit(() -> {
					ready.countDown();
					ready.await(10, TimeUnit.SECONDS);
					return stored(teacherA, page);
				}));
			}
			for (Future<Attempt<MediaFile>> call : running) {
				calls.add(call.get(30, TimeUnit.SECONDS));
			}
		}
		finally {
			executor.shutdownNow();
		}

		// then exactly 2 give a library image of those bytes
		List<String> keys = new ArrayList<>(List.of(held.storageKey()));
		int refused = 0;
		for (int i = 0; i < calls.size(); i++) {
			Attempt<MediaFile> call = calls.get(i);
			if (call.value() != null) {
				MediaFile file = call.value();
				assertEquals("image", file.kind());
				assertEquals("image/png", file.contentType());
				assertEquals(teacherA, file.teacherId());
				assertArrayEquals(pages.get(i), mediaBytes(file.storageKey()));
				keys.add(file.storageKey());
			}
			else {
				// and the others fail with the quota error
				assertEquals(5000L, call.refusedWith("MEDIA_QUOTA_EXCEEDED").limitBytes());
				refused++;
			}
		}
		assertEquals(3, keys.size(), "the calls that stored a file, and the file held before");
		assertEquals(4, refused);
		// and the library holds 4950 bytes and no bytes of a refused call remain
		assertEquals(4950, mediaRows().stream().mapToLong(MediaRow::sizeBytes).sum());
		assertEquals(keys.stream().sorted().toList(), mediaRows().stream().map(MediaRow::storageKey).sorted().toList());
		assertEquals(keys.stream().sorted().toList(), mediaFiles());
	}

	private Attempt<MediaFile> stored(UUID teacherId, byte[] bytes) {
		return Attempt.of(() -> media.storeBytes(teacherId, bytes));
	}
}
