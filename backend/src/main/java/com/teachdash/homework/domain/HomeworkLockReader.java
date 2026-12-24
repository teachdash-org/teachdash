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

	/** True when the student has the item to redo in its current homework, which is returned. */
	public boolean isRedo(UUID studentId, UUID itemId) {
		return homework.isRedoItem(studentId, itemId);
	}
}
