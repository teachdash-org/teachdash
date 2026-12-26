package com.teachdash.llm.check;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * {@code scripts/llm-bridge} for the time of one check, with a random key in a temporary env file. Closing stops it and
 * deletes the file; so does the shutdown hook, when the run is stopped in the middle.
 */
final class LlmCheckBridge implements AutoCloseable {

	private final String key;
	private final int port;
	private final Path envFile;
	private final Process process;

	/** The console of the bridge, one line per call and no content, goes to {@code log}. */
	LlmCheckBridge(Path log) throws IOException {
		byte[] random = new byte[32];
		new SecureRandom().nextBytes(random);
		key = HexFormat.of().formatHex(random);
		try (ServerSocket socket = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
			port = socket.getLocalPort();
		}
		envFile = Files.createTempFile("llm-check-", ".env");
		Process started = null;
		try {
			Files.writeString(envFile, "LLM_API_KEY=" + key + "\n");
			started = new ProcessBuilder(Path.of("../scripts/llm-bridge").toAbsolutePath().toString(),
					"--port", String.valueOf(port), "--env-file", envFile.toString())
					.redirectErrorStream(true)
					.start();
		}
		finally {
			if (started == null) {
				Files.delete(envFile);
			}
		}
		process = started;
		Runtime.getRuntime().addShutdownHook(new Thread(this::close));
		awaitListening(log);
	}

	private void awaitListening(Path log) throws IOException {
		CompletableFuture<String> first = new CompletableFuture<>();
		PrintWriter out = new PrintWriter(Files.newBufferedWriter(log), true);
		Thread reader = new Thread(() -> {
			try (out;
					BufferedReader lines = new BufferedReader(
							new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
				for (String line = lines.readLine(); line != null; line = lines.readLine()) {
					out.println(line);
					first.complete(line);
				}
			}
			catch (IOException e) {
				// the bridge is gone
			}
			first.complete("it ended without a message");
		});
		reader.setDaemon(true);
		reader.start();
		String line;
		try {
			line = first.get(30, TimeUnit.SECONDS);
		}
		catch (InterruptedException | ExecutionException | TimeoutException e) {
			line = "no message in 30 s";
		}
		if (!line.startsWith("llm-bridge listens on")) {
			close();
			throw new IllegalStateException("llmCheck cannot run: the bridge did not start: " + line);
		}
	}

	String baseUrl() {
		return "http://127.0.0.1:" + port + "/v1";
	}

	String key() {
		return key;
	}

	@Override
	public synchronized void close() {
		process.destroy();
		try {
			// the bridge stops its claude children itself on SIGTERM
			if (!process.waitFor(15, TimeUnit.SECONDS)) {
				process.destroyForcibly();
			}
		}
		catch (InterruptedException e) {
			process.destroyForcibly();
			Thread.currentThread().interrupt();
		}
		try {
			Files.deleteIfExists(envFile);
		}
		catch (IOException e) {
			throw new IllegalStateException("cannot delete " + envFile, e);
		}
	}
}
