package com.teachdash.imports.support;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Stream;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import com.teachdash.imports.domain.ImportStorage;
import com.teachdash.media.domain.DiskFileStorage;
import com.teachdash.media.domain.FileStorage;

/**
 * Swaps the ImportStorage for one over the same directory whose delete and list can be made to fail, and whose list
 * can be held, so a cleanup test can fail a byte delete or keep a run inside its advisory lock.
 */
@TestConfiguration(proxyBeanMethods = false)
public class SwitchableImportStorageConfig {

	@Bean
	@Primary
	SwitchableImportStorage switchableImportStorage(@Value("${teachdash.import.dir}") String dir) {
		return new SwitchableImportStorage(new DiskFileStorage(dir));
	}

	public static class SwitchableImportStorage extends ImportStorage {

		private final FileStorage disk;
		private volatile boolean failAllDeletes;
		private volatile String failingDeleteKey;
		private volatile boolean failList;
		private volatile CountDownLatch listEntered;
		private volatile CountDownLatch listRelease;
		private final AtomicReference<StreamGate> nextOpen = new AtomicReference<>();
		private volatile StreamGate heldOpen;

		SwitchableImportStorage(FileStorage disk) {
			super(disk);
			this.disk = disk;
		}

		/** Every delete fails with an IOException until reset. */
		public void failAllDeletes() {
			failAllDeletes = true;
		}

		/** The delete of this key fails with an IOException until reset. */
		public void failDeleteOf(String key) {
			failingDeleteKey = key;
		}

		/** The listing fails with an IOException until reset. */
		public void failList() {
			failList = true;
		}

		/** The next listings wait inside list() until release(). */
		public void holdList() {
			listEntered = new CountDownLatch(1);
			listRelease = new CountDownLatch(1);
		}

		/** True when a list() is waiting, false after the timeout (the code under test never listed). */
		public boolean awaitListEntered() throws InterruptedException {
			CountDownLatch entered = listEntered;
			return entered != null && entered.await(5, TimeUnit.SECONDS);
		}

		/**
		 * The stream of the next open(), and only that one, waits at its first read until the returned gate is
		 * released.
		 */
		public StreamGate holdNextOpen() {
			StreamGate gate = new StreamGate();
			heldOpen = gate;
			nextOpen.set(gate);
			return gate;
		}

		public void release() {
			CountDownLatch release = listRelease;
			if (release != null) {
				release.countDown();
			}
		}

		public void reset() {
			release();
			nextOpen.set(null);
			if (heldOpen != null) {
				heldOpen.release();
				heldOpen = null;
			}
			failAllDeletes = false;
			failingDeleteKey = null;
			failList = false;
			listEntered = null;
			listRelease = null;
		}

		@Override
		public void delete(String key) throws IOException {
			if (failAllDeletes || key.equals(failingDeleteKey)) {
				throw new IOException("Simulated delete failure");
			}
			disk.delete(key);
		}

		@Override
		public Stream<FileStorage.StoredObject> list() throws IOException {
			if (failList) {
				throw new IOException("Simulated list failure");
			}
			CountDownLatch entered = listEntered;
			CountDownLatch release = listRelease;
			if (entered != null && release != null) {
				entered.countDown();
				try {
					release.await(30, TimeUnit.SECONDS);
				}
				catch (InterruptedException e) {
					Thread.currentThread().interrupt();
					throw new IOException(e);
				}
			}
			return disk.list();
		}

		@Override
		public FileStorage.Stored put(String key, InputStream content) throws IOException {
			return disk.put(key, content);
		}

		@Override
		public InputStream open(String key, long offset, long length) throws IOException {
			InputStream in = disk.open(key, offset, length);
			StreamGate gate = nextOpen.getAndSet(null);
			return gate == null ? in : gate.wrap(in);
		}

		@Override
		public boolean exists(String key) {
			return disk.exists(key);
		}
	}
}
