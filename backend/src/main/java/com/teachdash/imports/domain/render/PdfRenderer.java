package com.teachdash.imports.domain.render;

import java.nio.file.Path;

/** Draws the pages of one PDF into JPEG files, one at a time and in order. */
public interface PdfRenderer {

	/**
	 * Reports the page count and then every page to the listener, on the calling thread. Returns after the last page,
	 * or early once the listener says the render is no longer wanted. An exception of the listener passes through
	 * unchanged.
	 *
	 * @param pdf the PDF to draw
	 * @param runDir the directory of this run, for the page files
	 * @throws RenderRefusedException when the file can never be rendered
	 */
	void render(Path pdf, Path runDir, RenderLimits limits, RenderListener listener);
}
