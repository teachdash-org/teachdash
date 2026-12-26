package com.teachdash.imports.render;

import java.io.IOException;
import java.util.Iterator;
import java.util.List;

import org.apache.pdfbox.contentstream.operator.MissingOperandException;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.apache.pdfbox.contentstream.operator.state.EmptyGraphicsStackException;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.rendering.PageDrawer;
import org.apache.pdfbox.rendering.PageDrawerParameters;

/**
 * A renderer that fails a page where PDFBox would log and draw on: a missing image decoder, a missing or unreadable
 * image, a missing resource, or content of which nothing was understood.
 */
final class StrictPdfRenderer extends PDFRenderer {

	/** Encoded content up to this size may hold no operator. */
	private static final long SMALL_CONTENT = 64;

	private boolean understood;

	StrictPdfRenderer(PDDocument document) {
		super(document);
	}

	/** Fails for the page just drawn when it has content and none of it is an operator that exists. */
	void checkContentWasUnderstood(PDPage page) throws IOException {
		long length = 0;
		for (Iterator<PDStream> streams = page.getContentStreams(); streams.hasNext();) {
			length += streams.next().getCOSObject().getLength();
		}
		if (length > SMALL_CONTENT && !understood) {
			throw new IOException("Broken content stream");
		}
	}

	@Override
	protected PageDrawer createPageDrawer(PageDrawerParameters parameters) throws IOException {
		return new StrictPageDrawer(parameters);
	}

	private final class StrictPageDrawer extends PageDrawer {

		private long operators;

		private long unknown;

		private StrictPageDrawer(PageDrawerParameters parameters) throws IOException {
			super(parameters);
		}

		/** The page's own content; annotations are drawn after it and do not count. */
		@Override
		public void processPage(PDPage page) throws IOException {
			super.processPage(page);
			understood = operators > unknown;
		}

		@Override
		protected void processOperator(Operator operator, List<COSBase> operands) throws IOException {
			operators++;
			super.processOperator(operator, operands);
		}

		@Override
		protected void unsupportedOperator(Operator operator, List<COSBase> operands) throws IOException {
			unknown++;
		}

		/** PDFBox only logs a shading that the resources do not hold, and the figure would be missing. */
		@Override
		public void shadingFill(COSName shadingName) throws IOException {
			if (getResources().getShading(shadingName) == null) {
				throw new IOException("Missing shading resource");
			}
			super.shadingFill(shadingName);
		}

		@Override
		protected void operatorException(Operator operator, List<COSBase> operands, IOException exception)
				throws IOException {
			// harmless files have a restore too many or an operator short of operands: PDFBox's default keeps them
			if (exception instanceof EmptyGraphicsStackException || exception instanceof MissingOperandException) {
				super.operatorException(operator, operands, exception);
				return;
			}
			throw exception;
		}
	}
}
