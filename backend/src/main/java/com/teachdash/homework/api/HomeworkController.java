package com.teachdash.homework.api;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.answers.api.dto.TeacherAnswerResponse;
import com.teachdash.common.RequestBodyText;
import com.teachdash.homework.api.dto.HomeworkItemResponse;
import com.teachdash.homework.api.dto.HomeworkListEntry;
import com.teachdash.homework.api.dto.HomeworkResponse;
import com.teachdash.homework.api.dto.HomeworkWriteItemResponse;
import com.teachdash.homework.api.dto.HomeworkWriteResponse;
import com.teachdash.homework.domain.HomeworkService;
import com.teachdash.homework.domain.HomeworkView;

import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping("/api/teacher/courses/{courseId}/students/{studentId}/homework")
class HomeworkController {

	private final HomeworkService homework;

	HomeworkController(HomeworkService homework) {
		this.homework = homework;
	}

	@PostMapping
	ResponseEntity<HomeworkWriteResponse> create(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			HttpServletRequest request,
			Principal principal) {
		HomeworkView created = homework.create(UUID.fromString(principal.getName()), courseId, studentId,
				RequestBodyText.read(request));
		return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
				.body(toWriteResponse(created));
	}

	@GetMapping
	ResponseEntity<List<HomeworkListEntry>> list(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			Principal principal) {
		List<HomeworkListEntry> entries = homework.list(UUID.fromString(principal.getName()), courseId, studentId)
				.stream()
				.map(h -> new HomeworkListEntry(
						h.id(),
						h.title(),
						h.dueDate(),
						h.status(),
						h.itemCount(),
						h.createdAt()))
				.toList();
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(entries);
	}

	@GetMapping("/{homeworkId}")
	ResponseEntity<HomeworkResponse> read(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			Principal principal) {
		HomeworkView found = homework.read(UUID.fromString(principal.getName()), courseId, studentId, homeworkId);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toResponse(found));
	}

	private static HomeworkResponse toResponse(HomeworkView h) {
		return new HomeworkResponse(
				h.id(),
				h.title(),
				h.instruction(),
				h.dueDate(),
				h.status(),
				h.createdAt(),
				h.sentAt(),
				h.completedAt(),
				h.reviewComment(),
				h.reviewCommentAt(),
				h.items().stream()
						.map(i -> new HomeworkItemResponse(
								i.itemId(),
								i.lessonId(),
								i.lessonTitle(),
								i.type(),
								i.title(),
								i.state(),
								i.answer() == null ? null : TeacherAnswerResponse.from(i.answer()),
								i.unfinished()))
						.toList());
	}

	private static HomeworkWriteResponse toWriteResponse(HomeworkView h) {
		return new HomeworkWriteResponse(
				h.id(),
				h.title(),
				h.instruction(),
				h.dueDate(),
				h.status(),
				h.createdAt(),
				h.sentAt(),
				h.completedAt(),
				h.reviewComment(),
				h.reviewCommentAt(),
				h.items().stream()
						.map(i -> new HomeworkWriteItemResponse(
								i.itemId(),
								i.lessonId(),
								i.lessonTitle(),
								i.type(),
								i.title(),
								i.state()))
						.toList());
	}

	@PatchMapping("/{homeworkId}")
	ResponseEntity<HomeworkWriteResponse> patch(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			HttpServletRequest request,
			Principal principal) {
		HomeworkView patched = homework.patch(UUID.fromString(principal.getName()), courseId, studentId, homeworkId,
				RequestBodyText.read(request));
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toWriteResponse(patched));
	}

	@DeleteMapping("/{homeworkId}")
	ResponseEntity<Void> delete(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			Principal principal) {
		homework.delete(UUID.fromString(principal.getName()), courseId, studentId, homeworkId);
		return ResponseEntity.noContent().build();
	}

	@PutMapping("/{homeworkId}/items/{itemId}")
	ResponseEntity<HomeworkWriteResponse> addItem(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			@PathVariable UUID itemId,
			Principal principal) {
		HomeworkView updated = homework.addItem(UUID.fromString(principal.getName()), courseId, studentId, homeworkId,
				itemId);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toWriteResponse(updated));
	}

	@DeleteMapping("/{homeworkId}/items/{itemId}")
	ResponseEntity<HomeworkWriteResponse> removeItem(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			@PathVariable UUID itemId,
			Principal principal) {
		return homework.removeItem(UUID.fromString(principal.getName()), courseId, studentId, homeworkId, itemId)
				.map(h -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toWriteResponse(h)))
				.orElseGet(() -> ResponseEntity.noContent().build());
	}

	@PutMapping("/{homeworkId}/items/{itemId}/state")
	ResponseEntity<Void> setItemState(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			@PathVariable UUID itemId,
			HttpServletRequest request,
			Principal principal) {
		homework.setItemState(UUID.fromString(principal.getName()), courseId, studentId, homeworkId, itemId,
				RequestBodyText.read(request));
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/{homeworkId}/return")
	ResponseEntity<Void> returnHomework(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			HttpServletRequest request,
			Principal principal) {
		homework.returnHomework(UUID.fromString(principal.getName()), courseId, studentId, homeworkId,
				RequestBodyText.read(request));
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/{homeworkId}/complete")
	ResponseEntity<Void> completeHomework(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID homeworkId,
			HttpServletRequest request,
			Principal principal) {
		homework.completeHomework(UUID.fromString(principal.getName()), courseId, studentId, homeworkId,
				RequestBodyText.read(request));
		return ResponseEntity.noContent().build();
	}
}
