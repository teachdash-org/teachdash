package com.teachdash.imports.support;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

import com.teachdash.llm.LlmRequest;
import com.teachdash.support.FakeLlmClient;

import io.restassured.response.Response;

/**
 * Over a spy of the fake provider: keeps chosen calls open until released, fails a call with an unexpected exception
 * and records every request. A held call takes its scripted outcome only when it is released. Close releases the held
 * calls and waits for the requests sent from here.
 */
public final class HeldProvider implements AutoCloseable {

	private static final int TIMEOUT_SECONDS = 10;

	private final ExecutorService executor = Executors.newCachedThreadPool();
	private final AtomicInteger toHold = new AtomicInteger();
	private final Semaphore held = new Semaphore(0);
	private final AtomicReference<CountDownLatch> gate = new AtomicReference<>(new CountDownLatch(0));
	private final AtomicReference<RuntimeException> nextFailure = new AtomicReference<>();
	private final List<LlmRequest> requests = new CopyOnWriteArrayList<>();
	private final List<CountDownLatch> gates = new CopyOnWriteArrayList<>();

	public HeldProvider(FakeLlmClient spy) {
		doAnswer(invocation -> {
			requests.add(invocation.getArgument(0));
			RuntimeException failure = nextFailure.getAndSet(null);
			if (failure != null) {
				throw failure;
			}
			if (toHold.getAndDecrement() > 0) {
				CountDownLatch open = gate.get();
				held.release();
				open.await(TIMEOUT_SECONDS * 2L, TimeUnit.SECONDS);
			}
			return invocation.callRealMethod();
		}).when(spy).complete(any());
	}

	/** The next calls, this many, stay open until {@link #release()}. */
	public void hold(int calls) {
		CountDownLatch next = new CountDownLatch(1);
		gates.add(next);
		gate.set(next);
		held.drainPermits();
		toHold.set(calls);
	}

	/** As {@link #hold(int)}, behind the same release as the calls that are already open. */
	public void holdMore(int calls) {
		toHold.set(calls);
	}

	/** True when this many calls are open in the provider; false after the timeout. No later call is held. */
	public boolean awaitHeld(int calls) {
		try {
			return held.tryAcquire(calls, TIMEOUT_SECONDS, TimeUnit.SECONDS);
		}
		catch (InterruptedException e) {
			throw new IllegalStateException(e);
		}
		finally {
			toHold.set(0);
		}
	}

	/** Ends the call held since the last {@link #hold(int)} and keeps the next call open. */
	public void releaseAndHoldNext() {
		CountDownLatch open = gate.get();
		hold(1);
		open.countDown();
	}

	/** Ends every held call. */
	public void release() {
		gates.forEach(CountDownLatch::countDown);
	}

	/** Ends only the calls held since the last {@link #hold(int)}. */
	public void releaseLatest() {
		gate.get().countDown();
	}

	public void failNext(RuntimeException failure) {
		nextFailure.set(failure);
	}

	/** Every request that reached the provider. */
	public List<LlmRequest> requests() {
		return List.copyOf(requests);
	}

	public Future<Response> send(Supplier<Response> request) {
		return executor.submit(request::get);
	}

	public static Response answerOf(Future<Response> response) {
		try {
			return response.get(TIMEOUT_SECONDS * 3L, TimeUnit.SECONDS);
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	@Override
	public void close() {
		release();
		executor.shutdown();
		try {
			if (!executor.awaitTermination(TIMEOUT_SECONDS * 3L, TimeUnit.SECONDS)) {
				executor.shutdownNow();
			}
		}
		catch (InterruptedException e) {
			executor.shutdownNow();
			Thread.currentThread().interrupt();
		}
	}
}
