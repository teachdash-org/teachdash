package com.teachdash.homework.domain;

import java.util.UUID;

import org.springframework.stereotype.Component;

import com.teachdash.homework.persistence.HomeworkRepository;
import com.teachdash.items.domain.ItemHomeworkUse;

@Component
class HomeworkItemUse implements ItemHomeworkUse {

	private final HomeworkRepository homework;

	HomeworkItemUse(HomeworkRepository homework) {
		this.homework = homework;
	}

	@Override
	public boolean isInOpenHomework(UUID itemId) {
		return homework.isItemInAnyOpenHomework(itemId);
	}
}
