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

import com.teachdash.sharelinks.support.ShareCopyCourseApiTest;
import com.teachdash.support.TestClient;

/** content-sharing R7: a share copy keeps the hints of the items. */
class ShareCopyHintTest extends ShareCopyCourseApiTest {

	@Test
	@DisplayName("[content-sharing/R7-S11] A share copy keeps the hints")
	void aShareCopyKeepsTheHints() {
		// given teacher A with a Russian lesson of hinted items and an item without a hint, a lesson and a course link
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID russian = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, russian, "Басни Крылова", 1);
		UUID part = createPart(teacherA, lesson, "Ворона и лисица", 1);
		UUID one = createItem(teacherA, part, "theory", "{\"text\":\"Сыр\"}", 1, "Сыр");
		UUID two = createItem(teacherA, part, "theory", "{\"text\":\"Лиса\"}", 2, "Лиса");
		UUID three = createItem(teacherA, part, "theory", "{\"text\":\"Ворона\"}", 3, "Ворона");
		setHint(one, "Вспомните падеж");
		setHint(three, "Найдите сказуемое");
		List<String> hints = Arrays.asList("Вспомните падеж", null, "Найдите сказуемое");
		String lessonToken = insertLessonLink(teacherA, lesson);
		String courseToken = insertCourseLink(teacherA, russian);
		UUID teacherB = namedTeacher("Борис Орлов", "b@example.com");
		UUID target = createCourse(teacherB, "Мой русский", "ru", null);
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher B copies the lesson and the whole course, and lists the items of the copies
		Response lessonCopied = copyShared(clientB, lessonToken, lesson, target);
		Response courseCopied = copyCourse(clientB, courseToken, "Копия курса");
		assertLessonCreated(lessonCopied);
		assertCourseCreated(courseCopied);
		List<LessonContent> copies = List.of(readLesson(copiedId(lessonCopied)),
				firstLessonOf(copiedCourseId(courseCopied)));
		List<Response> listings = new ArrayList<>();
		for (LessonContent copy : copies) {
			UUID course = jdbc.sql("select course_id from lessons where id = :id").param("id", copy.id())
					.query(UUID.class).single();
			listings.add(clientB.get(
					lessonPath(course, copy.id()) + "/parts/" + copy.firstPartIdOrRandom() + "/items"));
		}

		// then both copies have the same hints, null included, at the same positions as the original
		List<Executable> checks = new ArrayList<>();
		for (Response listed : listings) {
			checks.add(() -> {
				assertEquals(200, listed.statusCode(), listed.asString());
				assertEquals(List.of(1, 2, 3), listed.jsonPath().getList("position"));
				assertEquals(List.of("Сыр", "Лиса", "Ворона"), listed.jsonPath().getList("title"));
				List<Map<String, Object>> items = listed.jsonPath().getList("$");
				assertEquals(List.of(true, true, true),
						items.stream().map(item -> item.containsKey("hint")).toList(), listed.asString());
				assertEquals(hints, listed.jsonPath().getList("hint"));
			});
		}
		for (LessonContent copy : copies) {
			checks.add(() -> assertEquals(hints,
					copy.items().stream().map(item -> storedHint(item.id())).toList()));
		}
		checks.add(() -> assertEquals(hints, Arrays.asList(storedHint(one), storedHint(two), storedHint(three))));
		assertAll(checks);
	}
}
