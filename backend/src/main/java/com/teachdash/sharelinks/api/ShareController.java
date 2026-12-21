package com.teachdash.sharelinks.api;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.sharelinks.api.dto.SharePreviewLessonRequest;
import com.teachdash.sharelinks.api.dto.SharePreviewRequest;
import com.teachdash.sharelinks.api.dto.SharePreviewResponse;
import com.teachdash.sharelinks.domain.SharePreviewService;
import com.teachdash.sharelinks.domain.SharePreviewService.CoursePreview;
import com.teachdash.sharelinks.domain.SharePreviewService.LessonPreview;
import com.teachdash.sharelinks.domain.SharePreviewService.Preview;
import com.teachdash.studentcontent.api.StudentLessonMapper;

import com.teachdash.common.TokenHash;
import com.teachdash.sharelinks.domain.ShareGrants;

import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;

/** POST keeps the token out of URLs and logs; the paths are fixed for the exact-path rate limiter. */
@RestController
@RequestMapping("/api/teacher/share")
class ShareController {

	private final SharePreviewService previews;

	ShareController(SharePreviewService previews) {
		this.previews = previews;
	}

	@PostMapping("/preview")
	ResponseEntity<SharePreviewResponse> preview(
			@Valid @RequestBody SharePreviewRequest request,
			HttpSession session) {
		SharePreviewResponse body = toResponse(previews.preview(request.token()));
		ShareGrants.add(session, TokenHash.sha256Hex(request.token()));
		return noStore(body);
	}

	@PostMapping("/preview/lesson")
	ResponseEntity<SharePreviewResponse> previewLesson(
			@Valid @RequestBody SharePreviewLessonRequest request,
			HttpSession session) {
		SharePreviewResponse body = toResponse(previews.previewLesson(request.token(), request.lessonId()));
		ShareGrants.add(session, TokenHash.sha256Hex(request.token()));
		return noStore(body);
	}

	private static ResponseEntity<SharePreviewResponse> noStore(SharePreviewResponse body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	private static SharePreviewResponse toResponse(Preview preview) {
		return switch (preview) {
			case CoursePreview course -> new SharePreviewResponse.Course(
					"course",
					course.title(),
					course.instructionLanguage(),
					course.targetLanguage(),
					course.teacherName(),
					course.lessons().stream()
							.map(l -> new SharePreviewResponse.LessonSummary(l.id(), l.title(), l.position()))
							.toList());
			case LessonPreview lesson -> toResponse(lesson);
		};
	}

	private static SharePreviewResponse.Lesson toResponse(LessonPreview preview) {
		return new SharePreviewResponse.Lesson(
				"lesson",
				preview.teacherName(),
				preview.instructionLanguage(),
				preview.targetLanguage(),
				StudentLessonMapper.toResponse(preview.lesson()));
	}
}
