package com.teachdash.lessons.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.lessons.support.LessonCopyApiTest;
import com.teachdash.support.TestClient;

/** content-copy R1: a copy keeps hidden parts hidden. */
class CopyLessonHiddenPartTest extends LessonCopyApiTest {

	/** A lesson with a hidden part between two visible ones, and the hidden part with its texts. */
	private record Source(
			UUID course,
			UUID lesson,
			UUID hiddenPart,
			List<String> secrets) {
	}

	private Source source(UUID teacher, UUID student, String language, String title, String word) {
		UUID course = createCourse(teacher, title, language, language);
		assignCourse(course, student);
		UUID lesson = createLesson(teacher, course, title, 1);
		UUID first = createPart(teacher, lesson, title + " first", 1);
		createItem(teacher, first, "theory", "{\"text\":\"One\"}", 1, "one");
		UUID hidden = createPart(teacher, lesson, "part " + word, 2);
		createItem(teacher, hidden, "theory", "{\"text\":\"text " + word + "\"}", 1, "title " + word);
		UUID last = createPart(teacher, lesson, title + " last", 3);
		createItem(teacher, last, "theory", "{\"text\":\"Three\"}", 1, "three");
		hidePart(hidden);
		return new Source(course, lesson, hidden, List.of("part " + word, "title " + word, "text " + word));
	}

	@Test
	@DisplayName("[content-copy/R1-S10] A copy keeps hidden parts hidden")
	void aCopyKeepsHiddenPartsHidden() {
		// given an English and a Russian lesson of teacher A, each with a hidden part between two visible ones, and a
		// student for whom the copy is then opened
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", STUDENT_PASSWORD, true);
		assignStudent(teacher, anna);
		Source english = source(teacher, anna, "en", "Greetings", "zq-secret");
		Source russian = source(teacher, anna, "ru", "Приветствия", "зщ-секрет");
		TestClient client = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when teacher A copies each, lists the parts of the copies, the student reads them, and teacher A then shows
		// the part of the English copy
		List<LessonContent> copies = new ArrayList<>();
		List<Response> listed = new ArrayList<>();
		List<Response> reads = new ArrayList<>();
		List<List<Boolean>> stored = new ArrayList<>();
		for (Source source : List.of(english, russian)) {
			LessonContent copy = readLesson(copiedId(copy(client, source.course(), source.lesson())));
			openLesson(source.course(), anna, copy.id());
			copies.add(copy);
			listed.add(client.get(lessonPath(source.course(), copy.id()) + "/parts"));
			reads.add(student.get("/api/student/courses/" + source.course() + "/lessons/" + copy.id()));
			stored.add(copy.parts().stream().map(part -> isPartHidden(part.id())).toList());
		}
		LessonContent shown = copies.get(0);
		Response show = client.delete(lessonPath(english.course(), shown.id()) + "/parts/"
				+ shown.parts().get(1).id() + "/hidden");

		// then each copy has the same positions and hidden values, the student reads no hidden part of a copy, and the
		// original parts stay hidden
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(200, show.statusCode(), "show: " + show.asString()));
		for (int i = 0; i < 2; i++) {
			Source source = i == 0 ? english : russian;
			LessonContent copy = copies.get(i);
			Response list = listed.get(i);
			Response read = reads.get(i);
			List<Boolean> flags = stored.get(i);
			String name = i == 0 ? "English" : "Russian";
			checks.add(() -> assertEquals(200, list.statusCode(), list.asString()));
			checks.add(() -> assertEquals(List.of(1, 2, 3), list.jsonPath().getList("position"), name));
			checks.add(() -> assertEquals(List.of(false, true, false), list.jsonPath().getList("hidden"), name));
			checks.add(() -> assertEquals(List.of(false, true, false), flags, name + " stored"));
			checks.add(() -> assertEquals(200, read.statusCode(), read.asString()));
			checks.add(() -> assertEquals(
					List.of(copy.parts().get(0).id().toString(), copy.parts().get(2).id().toString()),
					read.jsonPath().getList("parts.id"), name + " read"));
			checks.add(() -> {
				for (String secret : source.secrets()) {
					assertFalse(read.asString().contains(secret), name + " read has " + secret);
				}
			});
			checks.add(() -> assertTrue(isPartHidden(source.hiddenPart()), name + " original"));
		}
		assertAll(checks);
	}
}
