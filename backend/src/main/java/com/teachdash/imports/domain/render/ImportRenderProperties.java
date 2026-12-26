package com.teachdash.imports.domain.render;

import java.nio.file.Path;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;

/** STUB (#548): the settings of the PDF import with their defaults; no value is checked at the start yet. */
@ConfigurationProperties("teachdash.import")
public record ImportRenderProperties(
		@DefaultValue("31457280") long pdfMaxBytes,
		@DefaultValue("40") int maxPdfPages,
		@DefaultValue("150") int renderDpi,
		@DefaultValue("2500") int maxRenderSide,
		@DefaultValue Render render) {

	/** The nested {@code teachdash.import.render} settings. */
	public record Render(
			@DefaultValue("768MB") DataSize maxHeap,
			@DefaultValue("2m") Duration pageTimeout,
			@DefaultValue("30m") Duration runTimeout,
			Path workDir) {

		public Render {
			if (workDir == null) {
				workDir = Path.of(System.getProperty("java.io.tmpdir"), "teachdash-render");
			}
		}
	}
}
