package com.teachdash.sharelinks.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.sharelinks.support.ShareCopyCourseApiTest;
import com.teachdash.support.TestClient;

/** items R15: a share copy of a lesson and of a course keeps the flag of proposed answers. */
class ShareCopyAnswersSuggestedTest extends ShareCopyCourseApiTest {

	private static final String GAPS = GapFillPayloads.json(GapFillPayloads.payload(GapFillPayloads.gap("сыр")));

	private List<Boolean> flags(List<ItemContent> items) {
		return items.stream().map(item -> storedAnswersSuggested(item.id())).toList();
	}

	/** A gap fill with the flag stored as given. */
	private UUID gapFill(UUID teacher, UUID part, int position, boolean suggested) {
		UUID item = createItem(teacher, part, "gap-fill", GAPS, position);
		setAnswersSuggested(item, suggested);
		return item;
	}

	@Test
	@DisplayName("[items/R15-S11] A share copy of a lesson keeps each value")
	void aShareCopyOfALessonKeepsEachValue() {
		// given a lesson link to a Russian lesson of teacher A with a flagged and an unflagged gap fill and a flagged image
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, course, "Басни Крылова", 1);
		UUID part = createPart(teacherA, lesson, "Ворона и лисица", 1);
		gapFill(teacherA, part, 1, true);
		gapFill(teacherA, part, 2, false);
		MediaRow file = image(teacherA, 300, 1);
		UUID picture = imageItem(teacherA, part, file.id(), 3);
		setAnswersSuggested(picture, true);
		String token = insertLessonLink(teacherA, lesson);
		UUID teacherB = namedTeacher("Борис Орлов", "b@example.com");
		UUID target = createCourse(teacherB, "Мой русский", "ru", null);
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher B copies the shared lesson
		Response response = copyShared(clientB, token, lesson, target);
		LessonContent copied = readLesson(copiedId(response));

		// then the response is 201, the copies have true, false and true with B's own file, A's are unchanged
		assertEquals(201, response.statusCode(), response.asString());
		assertAll(
				() -> assertEquals(List.of("gap-fill", "gap-fill", "image"),
						copied.items().stream().map(ItemContent::type).toList()),
				() -> assertEquals(List.of(true, false, true), flags(copied.items()), "copy"),
				() -> {
					UUID copyFile = UUID.fromString(copied.items().get(2).payload().get("mediaId").asString());
					assertNotEquals(file.id(), copyFile);
					assertEquals(List.of(copyFile), rowsOf(teacherB).stream().map(MediaRow::id).toList());
				},
				() -> assertEquals(List.of(true, false, true), flags(readLesson(lesson).items()), "originals"));
	}

	@Test
	@DisplayName("[items/R15-S12] A share copy of a course keeps each value")
	void aShareCopyOfACourseKeepsEachValue() {
		// given a course link to a course with two lessons, each with a flagged and an unflagged gap fill
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		List<UUID> lessons = new ArrayList<>();
		for (int i = 1; i <= 2; i++) {
			UUID lesson = createLesson(teacherA, course, "Басня " + i, i);
			UUID part = createPart(teacherA, lesson, "Разбор", 1);
			gapFill(teacherA, part, 1, true);
			gapFill(teacherA, part, 2, false);
			lessons.add(lesson);
		}
		String token = insertCourseLink(teacherA, course);
		namedTeacher("Борис Орлов", "b@example.com");
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher B copies the course
		Response response = copyCourse(clientB, token, "Копия курса");
		List<UUID> copied = lessonIdsOf(copiedCourseId(response));

		// then the response is 201 and both copied lessons have true and false as the source
		assertCourseCreated(response);
		assertEquals(2, copied.size());
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < 2; i++) {
			UUID copy = copied.get(i);
			UUID source = lessons.get(i);
			String name = "lesson " + (i + 1);
			checks.add(() -> assertEquals(List.of(true, false), flags(readLesson(copy).items()), name + " copy"));
			checks.add(() -> assertEquals(List.of(true, false), flags(readLesson(source).items()), name + " source"));
		}
		assertAll(checks);
	}
}
