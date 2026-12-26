package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.MoveRequests;
import com.teachdash.sharelinks.support.ShareCopyApiTest;
import com.teachdash.support.TestClient;

/** items R14: a copy and a move keep the stored limit. */
class ItemDefaultAttemptsCopyTest extends ShareCopyApiTest {

	private static final List<Integer> LIMITS = Arrays.asList(7, null);

	/** A lesson with a limited and an unlimited item in its first part, and an empty second part. */
	private record Source(
			UUID course,
			UUID lesson,
			UUID part,
			UUID secondPart,
			UUID limited,
			UUID unlimited) {
	}

	private Source source(
			UUID teacher,
			String courseTitle,
			String title,
			String word) {
		UUID course = createCourse(teacher, courseTitle, "ru", "en");
		UUID lesson = createLesson(teacher, course, title, 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID secondPart = createPart(teacher, lesson, "Second", 2);
		String payload = GapFillPayloads.json(GapFillPayloads.payload(GapFillPayloads.gap(word)));
		UUID limited = createItem(teacher, part, "gap-fill", payload, 1);
		UUID unlimited = createItem(teacher, part, "gap-fill", payload, 2);
		setMaxAttempts(limited, 7);
		return new Source(course, lesson, part, secondPart, limited, unlimited);
	}

	private Executable copied(Response response) {
		return () -> {
			assertLessonCreated(response);
			LessonContent copy = readLesson(copiedId(response));
			assertEquals(LIMITS, copy.items().stream().map(item -> storedMaxAttempts(item.id())).toList());
		};
	}

	@Test
	@DisplayName("[items/R14-S5] A copy keeps the value of the source, null included")
	void aCopyKeepsTheValueOfTheSourceNullIncluded() {
		// given an English and a Russian lesson of teacher A with a limited and an unlimited item, a third lesson, and teacher B with a lesson link to each
		UUID teacherA = namedTeacher("Ольга Петрова", "a@example.com");
		Source english = source(teacherA, "English B1", "Greetings", "cat");
		Source russian = source(teacherA, "Литература 9 класс", "Басни Крылова", "сыр");
		UUID thirdLesson = createLesson(teacherA, english.course(), "Third", 2);
		UUID thirdPart = createPart(teacherA, thirdLesson, "Part", 1);
		String englishToken = insertLessonLink(teacherA, english.lesson());
		String russianToken = insertLessonLink(teacherA, russian.lesson());
		UUID teacherB = namedTeacher("Борис Орлов", "b@example.com");
		UUID target = createCourse(teacherB, "Мой курс", "ru", "en");
		TestClient clientA = loggedInAs("a@example.com");
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher A copies both lessons, teacher B copies both shared lessons, and teacher A moves each unlimited item twice
		List<Response> copies = List.of(
				copy(clientA, english.course(), english.lesson()),
				copy(clientA, russian.course(), russian.lesson()),
				copyShared(clientB, englishToken, english.lesson(), target),
				copyShared(clientB, russianToken, russian.lesson(), target));
		List<Response> moves = new ArrayList<>();
		for (Source source : List.of(english, russian)) {
			moves.add(clientA.post(
					MoveRequests.path(source.course(), source.lesson(), source.part(), source.unlimited()),
					MoveRequests.targetBody(source.course(), source.lesson(), source.secondPart())));
			moves.add(clientA.post(
					MoveRequests.path(source.course(), source.lesson(), source.secondPart(), source.unlimited()),
					MoveRequests.targetBody(english.course(), thirdLesson, thirdPart)));
		}

		// then every copy has the limits 7 and none, as the source
		List<Executable> checks = new ArrayList<>();
		copies.forEach(response -> checks.add(copied(response)));
		// and every move is 200 and the moved items keep no limit
		moves.forEach(response -> checks.add(() -> {
			assertEquals(200, response.statusCode(), response.asString());
			assertNull(response.<Integer>path("maxAttempts"), response.asString());
		}));
		for (Source source : List.of(english, russian)) {
			checks.add(() -> assertNull(storedMaxAttempts(source.unlimited())));
			checks.add(() -> assertEquals(7, storedMaxAttempts(source.limited())));
		}
		assertAll(checks);
	}
}
