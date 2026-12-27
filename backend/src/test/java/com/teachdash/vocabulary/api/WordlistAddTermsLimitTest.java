package com.teachdash.vocabulary.api;

import static com.teachdash.items.support.WordlistPayloads.row;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.WordlistAddApiTest;

/** item-wordlist R4: the per-student limit of terms, set to 3. */
@TestPropertySource(properties = "teachdash.vocabulary.max-per-student=3")
class WordlistAddTermsLimitTest extends WordlistAddApiTest {

	@Autowired
	private DataSource dataSource;

	private static Executable labelled(String label, Executable check) {
		return () -> assertAll(label, check);
	}

	@Test
	@DisplayName("[item-wordlist/R4-S3] The cap counts words and terms, a repeat at the cap is skipped, and parallel adds stay under it")
	void theCapCountsWordsAndTerms() throws Exception {
		// given the cap 3, students X and Y with one word each, and two lists of a course with no target language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		UUID x = assignedStudent(teacher, course, "Xenia", "x@example.com", "ru");
		UUID y = assignedStudent(teacher, course, "Yan", "y@example.com", "ru");
		WordlistLesson first = wordlistLesson(teacher, course, x, "First", 1, null,
				List.of(row("a", "1"), row("b", "2"), row("c", "3")));
		WordlistLesson second = wordlistLesson(teacher, course, x, "Second", 2, null,
				List.of(row("d", "4"), row("e", "5")));
		createAccess(course, y, first.lessonId());
		createAccess(course, y, second.lessonId());
		insertEntry(x, teacher, "word", "слово", "en", "ru");
		insertEntry(y, teacher, "word", "слово", "en", "ru");
		TestClient xenia = loggedInAs("x@example.com");
		TestClient yanFirst = loggedInAs("y@example.com");
		TestClient yanSecond = loggedInAs("y@example.com");

		// when X posts three words, then two, then the same two, and Y adds to both items at the same time
		Response over = postWords(xenia, first, "{\"words\": [\"a\", \"b\", \"c\"]}");
		long afterOver = countEntries(x);
		Response two = postWords(xenia, first, "{\"words\": [\"a\", \"b\"]}");
		Response repeat = postWords(xenia, first, "{\"words\": [\"a\", \"b\"]}");
		HeldRace.Held held = HeldRace.behind(dataSource, jdbc, "Y",
				"select 1 from users where id = ? for no key update", y,
				() -> postWords(yanFirst, first, "{\"words\": [\"a\", \"b\"]}"),
				() -> postWords(yanSecond, second, "{\"all\": true}"));

		// then
		assertAll(
				labelled("X over the cap", () -> {
					assertConflict(over, "VOCABULARY_LIMIT_REACHED");
					assertEquals(1, afterOver);
				}),
				labelled("X two terms", () -> {
					assertAdded(two);
					assertEquals(List.of("a", "b"), addedTexts(two));
					assertEquals(List.of("TERM", "TERM"), two.jsonPath().getList("added.kind"));
				}),
				labelled("X repeat", () -> {
					assertAdded(repeat);
					assertEquals(List.of(), addedTexts(repeat));
					assertSkipped(repeat, "a", "b");
				}),
				labelled("Y queued", held::assertQueued),
				labelled("Y", () -> {
					assertEquals(List.of(200, 409),
							List.of(held.first().statusCode(), held.second().statusCode()).stream().sorted().toList());
					Response loser = held.first().statusCode() == 409 ? held.first() : held.second();
					assertConflict(loser, "VOCABULARY_LIMIT_REACHED");
					assertEquals(3, countEntries(y));
				}));
	}
}
