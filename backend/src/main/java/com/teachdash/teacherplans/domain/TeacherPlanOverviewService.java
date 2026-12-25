package com.teachdash.teacherplans.domain;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

import com.teachdash.accounts.domain.TeacherAdminService;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.enrolment.domain.EnrolmentQueryService;
import com.teachdash.llm.domain.LlmUsageService;
import com.teachdash.media.domain.MediaService;
import com.teachdash.plans.domain.PlanService;
import com.teachdash.plans.domain.TeacherPlan;

@Service
public class TeacherPlanOverviewService {

	private static final Pattern DATE = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");

	private final PlanService plans;
	private final TeacherAdminService teachers;
	private final EnrolmentQueryService enrolments;
	private final MediaService media;
	private final LlmUsageService llmUsage;

	TeacherPlanOverviewService(
			PlanService plans,
			TeacherAdminService teachers,
			EnrolmentQueryService enrolments,
			MediaService media,
			LlmUsageService llmUsage) {
		this.plans = plans;
		this.teachers = teachers;
		this.enrolments = enrolments;
		this.media = media;
		this.llmUsage = llmUsage;
	}

	/** The plan and usage of the caller, who is a teacher. */
	public TeacherPlanOverview own(UUID teacherId) {
		return overview(teacherId, plans.read(teacherId));
	}

	/** The plan and usage of any teacher, for the admin. */
	public TeacherPlanOverview of(UUID teacherId) {
		requireTeacher(teacherId);
		return own(teacherId);
	}

	/** Replaces the teacher's plan; the values are checked before the id, and the errors of both come together. */
	public TeacherPlanOverview set(UUID teacherId, String planCode, String validUntil) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		if (planCode == null || planCode.isBlank()) {
			errors.add(new FieldErrorDetail("planCode", FieldErrorCodes.REQUIRED));
		}
		else if (plans.all().stream().noneMatch(plan -> plan.code().equals(planCode))) {
			errors.add(new FieldErrorDetail("planCode", FieldErrorCodes.INVALID_FORMAT));
		}
		LocalDate until = null;
		if (validUntil != null) {
			until = parseDate(validUntil);
			if (until == null) {
				errors.add(new FieldErrorDetail("validUntil", FieldErrorCodes.INVALID_FORMAT));
			}
		}
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		requireTeacher(teacherId);
		return overview(teacherId, plans.set(teacherId, planCode, until));
	}

	/** Exactly YYYY-MM-DD, a real date in the years 0001-9999; null for anything else. */
	private static LocalDate parseDate(String value) {
		if (!DATE.matcher(value).matches()) {
			return null;
		}
		try {
			LocalDate date = LocalDate.parse(value);
			return date.getYear() < 1 ? null : date;
		}
		catch (DateTimeParseException e) {
			return null;
		}
	}

	private void requireTeacher(UUID id) {
		if (!teachers.isTeacher(id)) {
			throw ApiException.notFound();
		}
	}

	private TeacherPlanOverview overview(UUID teacherId, TeacherPlan plan) {
		return new TeacherPlanOverview(plan, enrolments.countStudents(teacherId), media.usedBytes(teacherId),
				llmUsage.tokensToday(teacherId));
	}
}
