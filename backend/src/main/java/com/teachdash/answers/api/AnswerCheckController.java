package com.teachdash.answers.api;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.answers.api.dto.AnswerCheckResponse;
import com.teachdash.answers.domain.AnswerCheckService;
import com.teachdash.common.RequestBodyText;

import jakarta.servlet.http.HttpServletRequest;

@RestController
class AnswerCheckController {

	private final AnswerCheckService checks;

	AnswerCheckController(AnswerCheckService checks) {
		this.checks = checks;
	}

	/** The body is read as text whatever its content type, at most 64 KiB; the service refuses or parses it after the lookup. */
	@PostMapping("/api/teacher/courses/{courseId}/lessons/{lessonId}/items/{itemId}/check")
	ResponseEntity<AnswerCheckResponse> check(
			@PathVariable UUID courseId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			HttpServletRequest request,
			Principal principal) {
		UUID teacherId = UUID.fromString(principal.getName());
		AnswerCheckService.Checked checked = checks.check(teacherId, courseId, lessonId, itemId,
				RequestBodyText.read(request));
		List<AnswerCheckResponse.CheckedUnit> units = null;
		if (checked.units() != null) {
			units = checked.units().stream()
					.map(unit -> new AnswerCheckResponse.CheckedUnit(unit.key(), unit.mark(), unit.attemptsMax(),
							unit.acceptedAnswers()))
					.toList();
		}
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(new AnswerCheckResponse(checked.result(), checked.marks(), checked.acceptedAnswers(), units));
	}
}
