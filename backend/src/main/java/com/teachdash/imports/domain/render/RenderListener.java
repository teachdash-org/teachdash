package com.teachdash.imports.domain.render;

import java.nio.file.Path;

/** What the caller of a render does with its progress. */
public interface RenderListener {

	/** The number of pages of the file, before the first page. */
	void pageCount(int count);

	/** A finished page: its number from 1, its closed JPEG file and its size in pixels. */
	void page(int n, Path file, int width, int height);

	/** False once the render should stop. */
	boolean stillWanted();
}
