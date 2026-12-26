package com.teachdash.homework.domain;

import java.util.UUID;

import org.springframework.stereotype.Component;

import com.teachdash.homework.persistence.HomeworkRepository;
import com.teachdash.parts.domain.PartHomeworkUse;

@Component
class HomeworkPartUse implements PartHomeworkUse {

	private final HomeworkRepository homework;

	HomeworkPartUse(HomeworkRepository homework) {
		this.homework = homework;
	}

	@Override
	public boolean isInOpenHomework(UUID partId) {
		return homework.isPartInAnyOpenHomework(partId);
	}
}
