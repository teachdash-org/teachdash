package com.teachdash.imports.domain.render;

import java.time.Duration;

import org.springframework.util.unit.DataSize;

/** The bounds of one render. */
public record RenderLimits(
		int maxPages,
		int dpi,
		int maxSide,
		long maxPixels,
		DataSize maxHeap,
		Duration pageTimeout,
		Duration runTimeout) {
}
