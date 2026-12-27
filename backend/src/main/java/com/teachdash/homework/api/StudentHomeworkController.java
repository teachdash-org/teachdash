package com.teachdash.homework.api;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.answers.api.dto.StudentAnswerResponse;
import com.teachdash.common.ApiException;
import com.teachdash.homework.api.dto.StudentHomeworkItemResponse;
import com.teachdash.homework.api.dto.StudentHomeworkListEntry;
import com.teachdash.homework.api.dto.StudentHomeworkResponse;
import com.teachdash.homework.domain.StudentHomeworkHead;
import com.teachdash.homework.domain.StudentHomeworkItem;
import com.teachdash.homework.domain.StudentHomeworkService;
import com.teachdash.homework.domain.StudentHomeworkView;

@RestController
class StudentHomeworkController {

	private final StudentHomeworkService homework;

	StudentHomeworkController(StudentHomeworkService homework) {
		this.homework = homework;
	}

	@GetMapping("/api/student/homework")
	ResponseEntity<List<StudentHomeworkListEntry>> list(Principal principal) {
		List<StudentHomeworkListEntry> entries = homework.list(UUID.fromString(principal.getName())).stream()
				.map(h -> new StudentHomeworkListEntry(
						h.id(),
						h.courseId(),
						h.courseTitle(),
						h.title(),
						h.dueDate(),
						h.status(),
						h.createdAt(),
						h.itemCount(),
						h.answeredCount()))
				.toList();
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(entries);
	}

	@GetMapping("/api/student/homework/{homeworkId}")
	ResponseEntity<StudentHomeworkResponse> read(@PathVariable String homeworkId, Principal principal) {
		UUID id = parse(homeworkId);
		StudentHomeworkView view = homework.read(UUID.fromString(principal.getName()), id);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toResponse(view));
	}

	@PostMapping("/api/student/homework/{homeworkId}/send")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void send(@PathVariable String homeworkId, Principal principal) {
		homework.send(UUID.fromString(principal.getName()), parse(homeworkId));
	}

	private static UUID parse(String homeworkId) {
		try {
			return UUID.fromString(homeworkId);
		}
		catch (IllegalArgumentException e) {
			throw ApiException.notFound();
		}
	}

	private static StudentHomeworkResponse toResponse(StudentHomeworkView view) {
		StudentHomeworkHead head = view.head();
		return new StudentHomeworkResponse(
				head.id(),
				head.courseId(),
				head.courseTitle(),
				head.teacherName(),
				head.title(),
				head.instruction(),
				head.dueDate(),
				head.status(),
				head.createdAt(),
				head.sentAt(),
				head.completedAt(),
				head.reviewComment(),
				head.reviewCommentAt(),
				view.items().stream().map(StudentHomeworkController::toItemResponse).toList());
	}

	private static StudentHomeworkItemResponse toItemResponse(StudentHomeworkItem item) {
		StudentAnswerResponse answer = item.answer() == null ? null : StudentAnswerResponse.from(item.answer());
		return new StudentHomeworkItemResponse(
				item.id(),
				item.type(),
				item.title(),
				item.content(),
				item.hint(),
				item.maxAttempts(),
				item.lessonId(),
				item.lessonTitle(),
				item.available(),
				item.state(),
				item.locked(),
				answer,
				item.unfinished());
	}
}
