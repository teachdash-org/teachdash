package com.teachdash.homework.domain;

import java.util.Collection;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.teachdash.homework.persistence.HomeworkRepository;

@Component
public class HomeworkLockReader {

	private final HomeworkRepository homework;

	HomeworkLockReader(HomeworkRepository homework) {
		this.homework = homework;
	}

	public Set<UUID> lockedItems(UUID studentId, Collection<UUID> itemIds) {
		return homework.findLockedItems(studentId, itemIds);
	}

	public boolean isLocked(UUID studentId, UUID itemId) {
		return !lockedItems(studentId, Set.of(itemId)).isEmpty();
	}

	/** The items the student has to redo: in that state in their current homework, which is returned. */
	public Set<UUID> redoItems(UUID studentId, Collection<UUID> itemIds) {
		return homework.findRedoItems(studentId, itemIds);
	}

	public boolean isRedo(UUID studentId, UUID itemId) {
		return !redoItems(studentId, Set.of(itemId)).isEmpty();
	}
}
