package com.teachdash.imports.domain;

import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;
import java.util.stream.Stream;

import com.teachdash.media.domain.FileStorage;

/** Where import bytes live: a root of their own, apart from the media storage; not a FileStorage bean. */
public class ImportStorage {

	private final FileStorage delegate;

	public ImportStorage(FileStorage delegate) {
		this.delegate = delegate;
	}

	/** A new key of the storage layout {@code xx/yy/uuid}. */
	public static String newKey() {
		String text = UUID.randomUUID().toString();
		return text.substring(0, 2) + "/" + text.substring(2, 4) + "/" + text;
	}

	public FileStorage.Stored put(String key, InputStream content) throws IOException {
		return delegate.put(key, content);
	}

	public InputStream open(String key, long offset, long length) throws IOException {
		return delegate.open(key, offset, length);
	}

	public void delete(String key) throws IOException {
		delegate.delete(key);
	}

	public boolean exists(String key) {
		return delegate.exists(key);
	}

	public Stream<FileStorage.StoredObject> list() throws IOException {
		return delegate.list();
	}
}
