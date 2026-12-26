package com.teachdash.imports.support;

import java.awt.Rectangle;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageTypeSpecifier;
import javax.imageio.event.IIOReadProgressListener;
import javax.imageio.event.IIOReadUpdateListener;
import javax.imageio.event.IIOReadWarningListener;
import javax.imageio.metadata.IIOMetadata;
import javax.imageio.spi.IIORegistry;
import javax.imageio.spi.ImageReaderSpi;
import javax.imageio.stream.ImageInputStream;

/**
 * Wraps the JDK JPEG and PNG readers with readers that record their calls, so a test can prove that
 * only the header was asked for, or what part of an image was decoded; a decode can also be made to
 * fail. Registered ahead of the JDK providers; {@link #close()} removes it.
 */
public final class RecordingImageReaders implements AutoCloseable {

	private final AtomicInteger sizeCalls = new AtomicInteger();
	private final AtomicInteger decodeCalls = new AtomicInteger();
	private final List<ImageReaderSpi> registered = new ArrayList<>();
	private final List<Decode> decodes = new CopyOnWriteArrayList<>();
	private final List<String> events = new CopyOnWriteArrayList<>();
	private final AtomicReference<IOException> nextDecodeFailure = new AtomicReference<>();

	/**
	 * One decode that returned: the source region asked for (null for none), the subsampling and the size of the
	 * returned raster.
	 */
	public record Decode(
			Rectangle region,
			int subsamplingX,
			int subsamplingY,
			int rasterWidth,
			int rasterHeight) {
	}

	public static RecordingImageReaders install() {
		RecordingImageReaders recording = new RecordingImageReaders();
		IIORegistry registry = IIORegistry.getDefaultInstance();
		for (String format : new String[] { "jpeg", "png" }) {
			Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName(format);
			while (readers.hasNext()) {
				ImageReaderSpi real = readers.next().getOriginatingProvider();
				if (real == null || real instanceof RecordingSpi) {
					continue;
				}
				// The registry holds one provider per class, so each format needs a class of its own.
				RecordingSpi spy = format.equals("jpeg")
						? recording.new RecordingJpegSpi(real)
						: recording.new RecordingPngSpi(real);
				registry.registerServiceProvider(spy);
				registry.setOrdering(ImageReaderSpi.class, spy, real);
				recording.registered.add(spy);
			}
		}
		return recording;
	}

	/** Calls of getWidth or getHeight: proof that the spy was in the path of the upload. */
	public int sizeCalls() {
		return sizeCalls.get();
	}

	/** Calls that decode pixels, tiles or the whole image. */
	public int decodeCalls() {
		return decodeCalls.get();
	}

	/** The decodes that returned, in order. */
	public List<Decode> decodes() {
		return List.copyOf(decodes);
	}

	/** The begin and the end of each decode, in the order they happened, as "begin x,y wxh" and "end x,y wxh". */
	public List<String> events() {
		return List.copyOf(events);
	}

	private static String text(Rectangle region) {
		return region == null ? "all" : region.x + "," + region.y + " " + region.width + "x" + region.height;
	}

	/** The next decode, of any reader, throws this instead of reading. */
	public void failNextDecode(IOException failure) {
		nextDecodeFailure.set(failure);
	}

	@Override
	public void close() {
		IIORegistry registry = IIORegistry.getDefaultInstance();
		registered.forEach(spi -> registry.deregisterServiceProvider(spi, ImageReaderSpi.class));
		registered.clear();
	}

	private final class RecordingJpegSpi extends RecordingSpi {

		RecordingJpegSpi(ImageReaderSpi real) {
			super(real);
		}
	}

	private final class RecordingPngSpi extends RecordingSpi {

		RecordingPngSpi(ImageReaderSpi real) {
			super(real);
		}
	}

	private abstract class RecordingSpi extends ImageReaderSpi {

		private final ImageReaderSpi real;

		RecordingSpi(ImageReaderSpi real) {
			this.real = real;
			this.vendorName = real.getVendorName();
			this.version = real.getVersion();
			this.names = real.getFormatNames();
			this.suffixes = real.getFileSuffixes();
			this.MIMETypes = real.getMIMETypes();
			this.pluginClassName = real.getPluginClassName();
			this.inputTypes = real.getInputTypes();
		}

		@Override
		public boolean canDecodeInput(Object source) throws IOException {
			return real.canDecodeInput(source);
		}

		@Override
		public ImageReader createReaderInstance(Object extension) throws IOException {
			return new RecordingReader(this, real.createReaderInstance(extension));
		}

		@Override
		public String getDescription(Locale locale) {
			return real.getDescription(locale);
		}
	}

	private final class RecordingReader extends ImageReader {

		private final ImageReader delegate;

		RecordingReader(ImageReaderSpi spi, ImageReader delegate) {
			super(spi);
			this.delegate = delegate;
		}

		@Override
		public void setInput(Object input, boolean seekForwardOnly, boolean ignoreMetadata) {
			super.setInput(input, seekForwardOnly, ignoreMetadata);
			delegate.setInput(input, seekForwardOnly, ignoreMetadata);
		}

		@Override
		public int getNumImages(boolean allowSearch) throws IOException {
			return delegate.getNumImages(allowSearch);
		}

		@Override
		public int getWidth(int imageIndex) throws IOException {
			sizeCalls.incrementAndGet();
			return delegate.getWidth(imageIndex);
		}

		@Override
		public int getHeight(int imageIndex) throws IOException {
			sizeCalls.incrementAndGet();
			return delegate.getHeight(imageIndex);
		}

		@Override
		public Iterator<ImageTypeSpecifier> getImageTypes(int imageIndex) throws IOException {
			return delegate.getImageTypes(imageIndex);
		}

		@Override
		public IIOMetadata getStreamMetadata() throws IOException {
			return delegate.getStreamMetadata();
		}

		@Override
		public IIOMetadata getImageMetadata(int imageIndex) throws IOException {
			return delegate.getImageMetadata(imageIndex);
		}

		@Override
		public BufferedImage read(int imageIndex, ImageReadParam param) throws IOException {
			decodeCalls.incrementAndGet();
			IOException failure = nextDecodeFailure.getAndSet(null);
			if (failure != null) {
				throw failure;
			}
			Rectangle region = param == null ? null : param.getSourceRegion();
			int subsamplingX = param == null ? 1 : param.getSourceXSubsampling();
			int subsamplingY = param == null ? 1 : param.getSourceYSubsampling();
			events.add("begin " + text(region));
			BufferedImage image = delegate.read(imageIndex, param);
			events.add("end " + text(region));
			decodes.add(new Decode(region, subsamplingX, subsamplingY, image.getWidth(), image.getHeight()));
			return image;
		}

		@Override
		public ImageReadParam getDefaultReadParam() {
			return delegate.getDefaultReadParam();
		}

		@Override
		public ImageTypeSpecifier getRawImageType(int imageIndex) throws IOException {
			return delegate.getRawImageType(imageIndex);
		}

		// The base class keeps listeners to itself; only the wrapped reader reports to them.

		@Override
		public void addIIOReadWarningListener(IIOReadWarningListener listener) {
			delegate.addIIOReadWarningListener(listener);
		}

		@Override
		public void removeIIOReadWarningListener(IIOReadWarningListener listener) {
			delegate.removeIIOReadWarningListener(listener);
		}

		@Override
		public void removeAllIIOReadWarningListeners() {
			delegate.removeAllIIOReadWarningListeners();
		}

		@Override
		public void addIIOReadProgressListener(IIOReadProgressListener listener) {
			delegate.addIIOReadProgressListener(listener);
		}

		@Override
		public void removeIIOReadProgressListener(IIOReadProgressListener listener) {
			delegate.removeIIOReadProgressListener(listener);
		}

		@Override
		public void removeAllIIOReadProgressListeners() {
			delegate.removeAllIIOReadProgressListeners();
		}

		@Override
		public void addIIOReadUpdateListener(IIOReadUpdateListener listener) {
			delegate.addIIOReadUpdateListener(listener);
		}

		@Override
		public void removeIIOReadUpdateListener(IIOReadUpdateListener listener) {
			delegate.removeIIOReadUpdateListener(listener);
		}

		@Override
		public void removeAllIIOReadUpdateListeners() {
			delegate.removeAllIIOReadUpdateListeners();
		}

		@Override
		public void abort() {
			delegate.abort();
		}

		@Override
		public void reset() {
			super.reset();
			delegate.reset();
		}

		@Override
		public void dispose() {
			delegate.dispose();
		}
	}
}
