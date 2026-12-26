package com.teachdash.imports.support;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import com.teachdash.imports.domain.render.RenderListener;

/** Keeps what a renderer reports; each page file is read at once, as the renderer may remove it later. */
public final class RecordingRenderListener implements RenderListener {

	public record Page(
			int n,
			int width,
			int height,
			byte[] bytes) {

		public BufferedImage image() {
			return Pixels.decode(bytes);
		}
	}

	private final List<Integer> counts = new ArrayList<>();
	private final List<Page> pages = new ArrayList<>();
	private volatile boolean wanted = true;

	@Override
	public synchronized void pageCount(int count) {
		counts.add(count);
	}

	@Override
	public synchronized void page(int n, Path file, int width, int height) {
		try {
			pages.add(new Page(n, width, height, Files.readAllBytes(file)));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	@Override
	public boolean stillWanted() {
		return wanted;
	}

	public void stopWanting() {
		wanted = false;
	}

	/** Every reported page count; one for a render that opened the file. */
	public synchronized List<Integer> pageCounts() {
		return List.copyOf(counts);
	}

	public synchronized List<Page> pages() {
		return List.copyOf(pages);
	}
}
