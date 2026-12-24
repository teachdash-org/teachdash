package com.teachdash.sharelinks.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.sharelinks.support.ShareCopyCourseApiTest;
import com.teachdash.support.TestClient;

/** content-sharing R7: a share copy keeps the attempt limits of the items. */
class ShareCopyAttemptsTest extends ShareCopyCourseApiTest {

	@Test
	@DisplayName("[content-sharing/R7-S12] A share copy keeps the attempt limits")
	void aShareCopyKeepsTheAttemptLimits() {
		// given teacher A with a Russian lesson of a limited and an unlimited item, a lesson link and a course link
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID russian = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, russian, "Басни Крылова", 1);
		UUID part = createPart(teacherA, lesson, "Ворона и лисица", 1);
		UUID one = createItem(teacherA, part, "gap-fill",
				GapFillPayloads.json(GapFillPayloads.payload(GapFillPayloads.gap("сыр"))), 1, "Сыр");
		UUID two = createItem(teacherA, part, "gap-fill",
				GapFillPayloads.json(GapFillPayloads.payload(GapFillPayloads.gap("лиса"))), 2, "Лиса");
		setMaxAttempts(one, 3);
		List<Integer> limits = Arrays.asList(3, null);
		String lessonToken = insertLessonLink(teacherA, lesson);
		String courseToken = insertCourseLink(teacherA, russian);
		UUID teacherB = namedTeacher("Борис Орлов", "b@example.com");
		UUID target = createCourse(teacherB, "Мой русский", "ru", null);
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher B copies the lesson through each link and the course through the course link
		Response byLessonLink = copyShared(clientB, lessonToken, lesson, target);
		Response byCourseLink = copyShared(clientB, courseToken, lesson, target);
		Response courseCopied = copyCourse(clientB, courseToken, "Копия курса");
		assertLessonCreated(byLessonLink);
		assertLessonCreated(byCourseLink);
		assertCourseCreated(courseCopied);
		List<LessonContent> copies = List.of(readLesson(copiedId(byLessonLink)), readLesson(copiedId(byCourseLink)),
				firstLessonOf(copiedCourseId(courseCopied)));
		List<Response> listings = new ArrayList<>();
		for (LessonContent copy : copies) {
			UUID course = jdbc.sql("select course_id from lessons where id = :id").param("id", copy.id())
					.query(UUID.class).single();
			listings.add(clientB.get(
					lessonPath(course, copy.id()) + "/parts/" + copy.firstPartIdOrRandom() + "/items"));
		}

		// then every copy has the same limits, null included, at the same positions as the original
		List<Executable> checks = new ArrayList<>();
		for (Response listed : listings) {
			checks.add(() -> {
				assertEquals(200, listed.statusCode(), listed.asString());
				assertEquals(List.of(1, 2), listed.jsonPath().getList("position"));
				assertEquals(List.of("Сыр", "Лиса"), listed.jsonPath().getList("title"));
				List<Map<String, Object>> items = listed.jsonPath().getList("$");
				assertEquals(List.of(true, true),
						items.stream().map(item -> item.containsKey("maxAttempts")).toList(), listed.asString());
				assertEquals(limits, listed.jsonPath().getList("maxAttempts"));
			});
		}
		for (LessonContent copy : copies) {
			checks.add(() -> assertEquals(limits,
					copy.items().stream().map(item -> storedMaxAttempts(item.id())).toList()));
		}
		checks.add(() -> assertEquals(limits, Arrays.asList(storedMaxAttempts(one), storedMaxAttempts(two))));
		assertAll(checks);
	}
}
