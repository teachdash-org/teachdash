package com.teachdash.media.domain;

import java.io.IOException;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.teachdash.common.ApiException;
import com.teachdash.items.domain.AnswerFileLookup;
import com.teachdash.media.persistence.MediaFileRepository;

/** The part of the media package that links answer files to answers; used inside the answers transaction. */
@Service
public class AnswerMediaService implements AnswerFileLookup {

	private static final Logger log = LoggerFactory.getLogger(AnswerMediaService.class);

	private final MediaFileRepository files;
	private final FileStorage storage;

	AnswerMediaService(MediaFileRepository files, FileStorage storage) {
		this.files = files;
		this.storage = storage;
	}

	/**
	 * Locks the user row of the student's current teacher FOR SHARE (the cleanup and the teacher paths take it FOR
	 * UPDATE), then the student's row FOR UPDATE, so a student's submits are serialised. A student with no teacher
	 * gets the uniform 404. Returns the teacher.
	 */
	public UUID lockTeacherAndStudent(UUID studentId) {
		UUID teacherId = lockTeacher(studentId);
		files.lockUserForUpdate(studentId);
		return teacherId;
	}

	/** The teacher's part of {@link #lockTeacherAndStudent}, for a write that needs no student row. */
	public UUID lockTeacher(UUID studentId) {
		UUID teacherId = files.teacherOfStudent(studentId).orElseThrow(ApiException::notFound);
		files.lockUserShared(teacherId);
		return teacherId;
	}

	@Override
	public boolean isFreeAnswerFile(UUID studentId, UUID itemId, UUID mediaId, String kind) {
		return files.isFreeAnswerFile(studentId, itemId, mediaId, kind);
	}

	/**
	 * Replaces the link rows of the answer and deletes the answer files that are no longer linked: the rows now, the
	 * bytes after the commit (a failed delete is left to the orphan sweep of the cleanup).
	 */
	public void replaceLinks(UUID studentId, UUID itemId, List<UUID> mediaIds) {
		List<UUID> before = files.linkedMediaIds(studentId, itemId);
		files.deleteLinks(studentId, itemId);
		for (UUID mediaId : mediaIds) {
			files.insertLink(studentId, itemId, mediaId);
		}
		Set<UUID> replaced = new HashSet<>(before);
		replaced.removeAll(mediaIds);
		if (replaced.isEmpty()) {
			return;
		}
		deleteFilesAfterCommit(studentId, replaced);
	}

	/**
	 * Deletes the student's link rows and answer files of every item of the lesson: the rows now, the bytes after the
	 * commit. Runs before the answer rows are deleted, because the files are ON DELETE RESTRICT.
	 */
	public void deleteLinksOfLesson(UUID studentId, UUID lessonId) {
		List<UUID> ids = files.answerMediaIdsOfLesson(studentId, lessonId);
		files.deleteLinksOfLesson(studentId, lessonId);
		if (!ids.isEmpty()) {
			deleteFilesAfterCommit(studentId, ids);
		}
	}

	private void deleteFilesAfterCommit(UUID studentId, Collection<UUID> ids) {
		List<String> keys = files.deleteAnswerFiles(studentId, ids);
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				for (String key : keys) {
					try {
						storage.delete(key);
					}
					catch (IOException e) {
						log.warn("Could not delete the bytes of a replaced answer file: {}",
								e.getClass().getSimpleName());
					}
				}
			}
		});
	}
}
