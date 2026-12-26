package com.teachdash.imports.support;

import java.time.Duration;

import org.springframework.util.unit.DataSize;

import com.teachdash.imports.domain.render.RenderLimits;

/** The default limits of design D-10, and the same with one group changed. */
public final class TestRenderLimits {

	private TestRenderLimits() {
	}

	public static RenderLimits defaults() {
		return new RenderLimits(40, 150, 2500, 40_000_000, DataSize.ofMegabytes(768), Duration.ofMinutes(2),
				Duration.ofMinutes(30));
	}

	public static RenderLimits pages(int maxPages) {
		RenderLimits d = defaults();
		return new RenderLimits(maxPages, d.dpi(), d.maxSide(), d.maxPixels(), d.maxHeap(), d.pageTimeout(),
				d.runTimeout());
	}

	public static RenderLimits sizes(int dpi, int maxSide, long maxPixels) {
		RenderLimits d = defaults();
		return new RenderLimits(d.maxPages(), dpi, maxSide, maxPixels, d.maxHeap(), d.pageTimeout(), d.runTimeout());
	}

	public static RenderLimits timeouts(Duration page, Duration run) {
		RenderLimits d = defaults();
		return new RenderLimits(d.maxPages(), d.dpi(), d.maxSide(), d.maxPixels(), d.maxHeap(), page, run);
	}

	public static RenderLimits heap(DataSize maxHeap) {
		RenderLimits d = defaults();
		return new RenderLimits(d.maxPages(), d.dpi(), d.maxSide(), d.maxPixels(), maxHeap, d.pageTimeout(),
				d.runTimeout());
	}
}
