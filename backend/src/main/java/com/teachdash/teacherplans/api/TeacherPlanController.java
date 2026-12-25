package com.teachdash.teacherplans.api;

import java.security.Principal;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.plans.domain.Plan;
import com.teachdash.teacherplans.api.dto.SetTeacherPlanRequest;
import com.teachdash.teacherplans.api.dto.TeacherPlanView;
import com.teachdash.teacherplans.domain.TeacherPlanOverview;
import com.teachdash.teacherplans.domain.TeacherPlanOverviewService;

/** The role rules of both paths are in SecurityConfig. */
@RestController
class TeacherPlanController {

	private final TeacherPlanOverviewService overviews;

	TeacherPlanController(TeacherPlanOverviewService overviews) {
		this.overviews = overviews;
	}

	@GetMapping("/api/admin/teachers/{id}/plan")
	ResponseEntity<TeacherPlanView> readAsAdmin(@PathVariable UUID id) {
		return view(overviews.of(id));
	}

	// the path variable stays before the body: a malformed id is 404 whatever the body
	@PutMapping("/api/admin/teachers/{id}/plan")
	ResponseEntity<TeacherPlanView> set(@PathVariable UUID id, @RequestBody SetTeacherPlanRequest request) {
		return view(overviews.set(id, request.planCode(), request.validUntil()));
	}

	@GetMapping("/api/teacher/plan")
	ResponseEntity<TeacherPlanView> readOwn(Principal principal) {
		return view(overviews.own(UUID.fromString(principal.getName())));
	}

	private static ResponseEntity<TeacherPlanView> view(TeacherPlanOverview overview) {
		Plan plan = overview.plan().plan();
		LocalDate validUntil = overview.plan().validUntil();
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(new TeacherPlanView(
						new TeacherPlanView.Limits(plan.code(), plan.maxStudents(), plan.mediaQuotaBytes(),
								plan.llmDailyTokens()),
						Objects.toString(validUntil, null),
						new TeacherPlanView.Usage(overview.students(), overview.mediaBytes(),
								overview.llmTokensToday())));
	}
}
