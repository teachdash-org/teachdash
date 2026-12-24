package com.teachdash.sharelinks.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.sharelinks.support.ShareCopyCourseApiTest;
import com.teachdash.support.TestClient;

/** content-sharing R7: a share copy carries the teacher-only items, still teacher-only. */
class ShareCopyTeacherOnlyTest extends ShareCopyCourseApiTest {

	@Test
	@DisplayName("[content-sharing/R7-S10] A share copy carries the hidden items, still hidden")
	void aShareCopyCarriesTheHiddenItemsStillHidden() {
		// given teacher A with a Russian lesson of a visible item and a hidden image item, a lesson and a course link
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID russian = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, russian, "Басни Крылова", 1);
		UUID part = createPart(teacherA, lesson, "Ворона и лисица", 1);
		createItem(teacherA, part, "theory", "{\"text\":\"Сыр\"}", 1, "Сыр");
		MediaRow file = image(teacherA, 100, 1);
		UUID hidden = captionedImage(teacherA, part, file.id(), "Заметка", "Для учителя", 2);
		hideItem(hidden);
		String lessonToken = insertLessonLink(teacherA, lesson);
		String courseToken = insertCourseLink(teacherA, russian);
		UUID teacherB = namedTeacher("Борис Орлов", "b@example.com");
		UUID target = createCourse(teacherB, "Мой русский", "ru", null);
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher B copies the lesson and the whole course, and reads the copies
		Response lessonCopied = copyShared(clientB, lessonToken, lesson, target);
		Response courseCopied = copyCourse(clientB, courseToken, "Копия курса");
		assertLessonCreated(lessonCopied);
		assertCourseCreated(courseCopied);
		UUID copiedCourse = copiedCourseId(courseCopied);

		// then both copies hold the hidden item at position 2 with teacherOnly true and its own file, readable by B
		List<Executable> checks = new ArrayList<>();
		for (LessonContent copy : List.of(readLesson(copiedId(lessonCopied)), firstLessonOf(copiedCourse))) {
			UUID course = jdbc.sql("select course_id from lessons where id = :id").param("id", copy.id())
					.query(UUID.class).single();
			Response listed = clientB.get(
					lessonPath(course, copy.id()) + "/parts/" + copy.firstPartIdOrRandom() + "/items");
			Set<UUID> media = itemMediaIds(copy.items().get(1).id());
			UUID copiedFile = media.iterator().next();
			Response read = clientB.get("/api/media/" + copiedFile);
			checks.add(() -> assertEquals(200, listed.statusCode(), listed.asString()));
			checks.add(() -> assertEquals(List.of(1, 2), listed.jsonPath().getList("position")));
			checks.add(() -> assertEquals(List.of(false, true), listed.jsonPath().getList("teacherOnly")));
			checks.add(() -> assertNotEquals(file.id(), copiedFile));
			checks.add(() -> assertEquals(200, read.statusCode()));
			checks.add(() -> assertArrayEquals(storedBytes(file.storageKey()), read.asByteArray()));
		}
		assertAll(checks);
	}
}
