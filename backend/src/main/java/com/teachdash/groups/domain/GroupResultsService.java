package com.teachdash.groups.domain;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.common.ApiException;
import com.teachdash.groups.persistence.GroupResultsRepository;
import com.teachdash.items.domain.ItemTypeRegistry;

/** Each read is one statement, so it shows one state without a lock. */
@Service
public class GroupResultsService {

	private final GroupResultsRepository results;

	private final ItemTypeRegistry registry;

	GroupResultsService(GroupResultsRepository results, ItemTypeRegistry registry) {
		this.results = results;
		this.registry = registry;
	}

	@Transactional(readOnly = true)
	public GroupResults results(UUID teacherId, UUID groupId, UUID lessonId) {
		return results.findResults(teacherId, groupId, lessonId, registry.answerableCodes())
				.orElseThrow(ApiException::notFound);
	}

	@Transactional(readOnly = true)
	public List<GroupMemberResult> members(UUID teacherId, UUID groupId, UUID lessonId) {
		return results.findMembers(teacherId, groupId, lessonId, registry.answerableCodes())
				.orElseThrow(ApiException::notFound);
	}
}
