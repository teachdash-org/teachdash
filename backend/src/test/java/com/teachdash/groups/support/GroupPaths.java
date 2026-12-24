package com.teachdash.groups.support;

import static org.hamcrest.Matchers.equalTo;

import java.util.UUID;

import io.restassured.response.Response;

/**
 * Paths of the group endpoints and of the single-student assignment, the empty 204 check and two student ids
 * with a known SQL order.
 */
public final class GroupPaths {

	/** Comes before {@link #SECOND_STUDENT} in {@code order by student_id}. */
	public static final UUID FIRST_STUDENT = UUID.fromString("00000000-0000-4000-8000-000000000001");

	public static final UUID SECOND_STUDENT = UUID.fromString("00000000-0000-4000-8000-000000000002");

	private GroupPaths() {
	}

	public static String studentAssignmentPath(Object course, Object student) {
		return "/api/teacher/courses/" + course + "/students/" + student;
	}

	public static String memberPath(Object group, Object student) {
		return "/api/teacher/groups/" + group + "/students/" + student;
	}

	public static String coursesPath(Object group) {
		return "/api/teacher/groups/" + group + "/courses";
	}

	public static String coursePath(Object group, Object course) {
		return coursesPath(group) + "/" + course;
	}

	public static String groupLessonsPath(Object group, Object course) {
		return coursePath(group, course) + "/lessons";
	}

	public static String groupLessonAccessPath(Object group, Object course, Object lesson) {
		return groupLessonsPath(group, course) + "/" + lesson + "/access";
	}

	public static void assertDone(Response response) {
		response.then().statusCode(204).body(equalTo(""));
	}
}
