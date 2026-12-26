package com.teachdash.sharelinks.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.sharelinks.support.ShareCopyCourseApiTest;
import com.teachdash.support.TestClient;

/** content-sharing R7: a share copy carries the hidden parts, still hidden. */
class ShareCopyHiddenPartTest extends ShareCopyCourseApiTest {

	@Test
	@DisplayName("[content-sharing/R7-S13] A share copy carries the hidden parts, still hidden")
	void aShareCopyCarriesTheHiddenPartsStillHidden() {
		// given teacher A with a Russian lesson of a visible part and a hidden part with an image item, a lesson link
		// and a course link, and teacher B with a student
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID russian = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, russian, "Басни Крылова", 1);
		UUID visiblePart = createPart(teacherA, lesson, "Ворона и лисица", 1);
		createItem(teacherA, visiblePart, "theory", "{\"text\":\"Сыр\"}", 1, "Сыр");
		UUID secretPart = createPart(teacherA, lesson, "Ответы для учителя", 2);
		MediaRow file = image(teacherA, 100, 1);
		captionedImage(teacherA, secretPart, file.id(), "Заметка", "Только учителю", 1);
		hidePart(secretPart);
		String lessonToken = insertLessonLink(teacherA, lesson);
		String courseToken = insertCourseLink(teacherA, russian);
		UUID teacherB = namedTeacher("Борис Орлов", "b@example.com");
		UUID target = createCourse(teacherB, "Мой русский", "ru", null);
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", STUDENT_PASSWORD, true);
		assignStudent(teacherB, anna);
		assignCourse(target, anna);
		TestClient clientB = loggedInAs("b@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when teacher B copies the lesson and the whole course, reads the copies, and opens one copied lesson for the
		// student, who reads it
		Response lessonCopied = copyShared(clientB, lessonToken, lesson, target);
		Response courseCopied = copyCourse(clientB, courseToken, "Копия курса");
		assertLessonCreated(lessonCopied);
		assertCourseCreated(courseCopied);
		LessonContent lessonCopy = readLesson(copiedId(lessonCopied));
		LessonContent courseCopy = firstLessonOf(copiedCourseId(courseCopied));
		openLesson(target, anna, lessonCopy.id());

		List<Executable> checks = new ArrayList<>();
		for (LessonContent copy : List.of(lessonCopy, courseCopy)) {
			String name = copy == lessonCopy ? "lesson copy" : "course copy";
			UUID course = jdbc.sql("select course_id from lessons where id = :id").param("id", copy.id())
					.query(UUID.class).single();
			PartContent hidden = copy.parts().get(1);
			UUID item = hidden.items().get(0).id();
			UUID copiedFile = itemMediaIds(item).iterator().next();
			Response listed = clientB.get(lessonPath(course, copy.id()) + "/parts");
			Response items = clientB.get(lessonPath(course, copy.id()) + "/parts/" + hidden.id() + "/items");
			Response read = clientB.get("/api/media/" + copiedFile);
			boolean stored = isPartHidden(hidden.id());

			// then both copies hold the hidden part at position 2 with hidden true and its item with its own file
			checks.add(() -> assertEquals(200, listed.statusCode(), listed.asString()));
			checks.add(() -> assertEquals(List.of(1, 2), listed.jsonPath().getList("position"), name));
			checks.add(() -> assertEquals(List.of(false, true), listed.jsonPath().getList("hidden"), name));
			checks.add(() -> assertEquals(true, stored, name + " stored"));
			checks.add(() -> assertEquals(200, items.statusCode(), items.asString()));
			checks.add(() -> assertEquals(List.of(item.toString()), items.jsonPath().getList("id"), name));
			checks.add(() -> assertNotEquals(file.id(), copiedFile, name));
			checks.add(() -> assertEquals(200, read.statusCode(), name));
			checks.add(() -> assertArrayEquals(storedBytes(file.storageKey()), read.asByteArray(), name));
		}
		// and the student reads neither the part nor the file
		PartContent hidden = lessonCopy.parts().get(1);
		UUID item = hidden.items().get(0).id();
		UUID copiedFile = itemMediaIds(item).iterator().next();
		Response studentRead = student.get("/api/student/courses/" + target + "/lessons/" + lessonCopy.id());
		Response studentFile = student.get("/api/media/" + copiedFile);
		checks.add(() -> assertEquals(200, studentRead.statusCode(), studentRead.asString()));
		checks.add(() -> assertEquals(List.of(lessonCopy.parts().get(0).id().toString()),
				studentRead.jsonPath().getList("parts.id")));
		for (String secret : List.of(hidden.id().toString(), item.toString(), copiedFile.toString(),
				"Ответы для учителя", "Заметка", "Только учителю")) {
			checks.add(() -> assertFalse(studentRead.asString().contains(secret), "the lesson has " + secret));
		}
		checks.add(() -> assertEquals(404, studentFile.statusCode(), "the student reads the file"));
		assertAll(checks);
	}
}
