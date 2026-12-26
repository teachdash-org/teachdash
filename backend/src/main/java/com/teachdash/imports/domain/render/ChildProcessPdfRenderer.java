package com.teachdash.imports.domain.render;

import java.nio.file.Path;
import java.util.List;

import jakarta.annotation.PreDestroy;

/** STUB (#548): the renderer that runs PDFBox in a child JVM. It starts no process yet. */
public class ChildProcessPdfRenderer implements PdfRenderer {

	private final String classpath;

	/** @param classpath the classpath of the child: the value of {@code java.class.path} of the backend */
	public ChildProcessPdfRenderer(String classpath) {
		this.classpath = classpath;
	}

	/** STUB (#548): returns at once, so no page is reported. */
	@Override
	public void render(Path pdf, Path runDir, RenderLimits limits, RenderListener listener) {
	}

	/** STUB (#548): the command line of the child; for now a JVM that only prints its version and ends. */
	public List<String> command(Path runDir, RenderLimits limits) {
		return List.of(Path.of(System.getProperty("java.home"), "bin", "java").toString(), "-version");
	}

	/** STUB (#548): destroys the live children. */
	@PreDestroy
	public void shutdown() {
	}
}
