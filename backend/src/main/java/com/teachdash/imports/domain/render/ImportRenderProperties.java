package com.teachdash.imports.domain.render;

import java.nio.file.Path;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;

/** The settings of the PDF import; a bad value stops the start with the name of the property. */
@ConfigurationProperties("teachdash.import")
public record ImportRenderProperties(
		@DefaultValue("31457280") long pdfMaxBytes,
		@DefaultValue("40") int maxPdfPages,
		@DefaultValue("150") int renderDpi,
		@DefaultValue("2500") int maxRenderSide,
		@DefaultValue Render render) {

	public ImportRenderProperties {
		atLeast("teachdash.import.pdf-max-bytes", pdfMaxBytes, 1);
		atLeast("teachdash.import.max-pdf-pages", maxPdfPages, 1);
		atLeast("teachdash.import.render-dpi", renderDpi, 1);
		atLeast("teachdash.import.max-render-side", maxRenderSide, 32);
	}

	private static void atLeast(String property, long value, long least) {
		if (value < least) {
			throw new IllegalArgumentException(property + " must be at least " + least + ", got " + value);
		}
	}

	/** The nested {@code teachdash.import.render} settings. */
	public record Render(
			@DefaultValue("768MB") DataSize maxHeap,
			@DefaultValue("2m") Duration pageTimeout,
			@DefaultValue("30m") Duration runTimeout,
			Path workDir) {

		public Render {
			positive("teachdash.import.render.max-heap", maxHeap.toBytes() > 0, maxHeap);
			positive("teachdash.import.render.page-timeout", pageTimeout.isPositive(), pageTimeout);
			positive("teachdash.import.render.run-timeout", runTimeout.isPositive(), runTimeout);
			if (workDir == null) {
				workDir = Path.of(System.getProperty("java.io.tmpdir"), "teachdash-render");
			}
		}

		private static void positive(String property, boolean positive, Object value) {
			if (!positive) {
				throw new IllegalArgumentException(property + " must be positive, got " + value);
			}
		}
	}
}
