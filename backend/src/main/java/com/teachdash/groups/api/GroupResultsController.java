package com.teachdash.groups.api;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.groups.api.dto.GroupMemberResultResponse;
import com.teachdash.groups.api.dto.GroupResultsResponse;
import com.teachdash.groups.domain.GroupItemResult;
import com.teachdash.groups.domain.GroupMemberResult;
import com.teachdash.groups.domain.GroupResults;
import com.teachdash.groups.domain.GroupResultsService;

@RestController
class GroupResultsController {

	private final GroupResultsService results;

	GroupResultsController(GroupResultsService results) {
		this.results = results;
	}

	@GetMapping("/api/teacher/groups/{groupId}/lessons/{lessonId}/results")
	ResponseEntity<GroupResultsResponse> results(
			@PathVariable UUID groupId,
			@PathVariable UUID lessonId,
			Principal principal) {
		UUID teacherId = UUID.fromString(principal.getName());
		GroupResults result = results.results(teacherId, groupId, lessonId);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toResponse(result));
	}

	@GetMapping("/api/teacher/groups/{groupId}/lessons/{lessonId}/members")
	ResponseEntity<List<GroupMemberResultResponse>> members(
			@PathVariable UUID groupId,
			@PathVariable UUID lessonId,
			Principal principal) {
		UUID teacherId = UUID.fromString(principal.getName());
		List<GroupMemberResultResponse> body = results.members(teacherId, groupId, lessonId).stream()
				.map(GroupResultsController::toResponse)
				.toList();
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	private static GroupResultsResponse toResponse(GroupResults result) {
		return new GroupResultsResponse(
				new GroupResultsResponse.Members(result.total(), result.withLessonOpen()),
				result.items().stream().map(GroupResultsController::toResponse).toList());
	}

	private static GroupResultsResponse.Item toResponse(GroupItemResult item) {
		return new GroupResultsResponse.Item(
				item.itemId(),
				item.partId(),
				item.type(),
				item.title(),
				item.correct(),
				item.wrong(),
				item.unchecked(),
				item.notAnswered());
	}

	private static GroupMemberResultResponse toResponse(GroupMemberResult member) {
		return new GroupMemberResultResponse(
				member.studentId(),
				member.name(),
				member.open(),
				member.answered(),
				member.correct(),
				member.wrong(),
				member.unchecked());
	}
}
