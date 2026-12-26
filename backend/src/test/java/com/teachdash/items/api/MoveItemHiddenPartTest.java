package com.teachdash.items.api;

import static com.teachdash.items.support.MoveRequests.path;
import static com.teachdash.items.support.MoveRequests.targetBody;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.homework.support.HomeworkApiTest;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** items R10: moves into and out of hidden parts. */
class MoveItemHiddenPartTest extends HomeworkApiTest {

	private record Where(
			UUID course,
			UUID lesson,
			UUID part) {
	}

	/** Everything a move could change or delete. */
	private record Stored(
			List<String> items,
			List<String> answers,
			List<AnswerFiles.Link> links,
			List<Row> files,
			List<Boolean> bytes,
			List<String> homework,
			List<String> homeworkItems) {
	}

	private Stored stored() {
		List<Row> rows = files().rows();
		return new Stored(itemSnapshot(), rows("select to_jsonb(a)::text from answers a order by 1"), files().links(),
				rows, rows.stream().map(row -> files().bytesExist(row)).toList(),
				rows("select to_jsonb(h)::text from homework h order by 1"),
				rows("select to_jsonb(h)::text from homework_items h order by 1"));
	}

	private List<String> rows(String sql) {
		return jdbc.sql(sql).query(String.class).list();
	}

	private static Response move(TestClient client, Where source, UUID item, Where target) {
		return client.post(path(source.course(), source.lesson(), source.part(), item),
				targetBody(target.course(), target.lesson(), target.part()));
	}

	private UUID homework(UUID teacher, UUID course, UUID student, String status, UUID... items) {
		return createHomework(teacher, course, student, null, null, null, status, Instant.now(clock), items);
	}

	/** A hidden part of the lesson. */
	private Where hiddenPart(UUID teacher, UUID course, UUID lesson, int position) {
		UUID part = createPart(teacher, lesson, "Hidden " + position, position);
		hidePart(part);
		return new Where(course, lesson, part);
	}

	@Test
	@DisplayName("[items/R10-S13] Moving into a hidden part hides the item and moving it out shows it")
	void movingIntoAHiddenPartHidesTheItemAndMovingItOutShowsIt() {
		// given a student with an open Russian lesson: a visible part with an answered plain item and a teacher-only
		// item, and a hidden part
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература", "ru", null, "Анна", "anna@example.com");
		Where visible = new Where(open.course(), open.lesson(), open.part());
		Where hidden = hiddenPart(teacher, open.course(), open.lesson(), 2);
		UUID plain = createGapFillItem(teacher, visible.part(), "Обычное", 1, 1, gap("шёл"));
		UUID secret = createGapFillItem(teacher, visible.part(), "Только учителю", 2, 1, gap("пёк"));
		hideItem(secret);
		createAnswer(open.student(), plain, "correct", "[\"шёл\"]");
		TestClient owner = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		String lesson = "/api/student/courses/" + open.course() + "/lessons/" + open.lesson();
		Response lessonBefore = anna.get(lesson);
		Response answersBefore = studentReads(anna, open.course(), open.lesson());

		// when teacher A moves both items into the hidden part, the student reads, both are moved back and she reads
		// again
		Response plainIn = move(owner, visible, plain, hidden);
		Response secretIn = move(owner, visible, secret, hidden);
		Response lessonHidden = anna.get(lesson);
		Response answersHidden = studentReads(anna, open.course(), open.lesson());
		Response plainOut = move(owner, hidden, plain, visible);
		Response secretOut = move(owner, hidden, secret, visible);
		Response lessonAfter = anna.get(lesson);
		Response answersAfter = studentReads(anna, open.course(), open.lesson());

		// then every move is 200 with teacherOnly unchanged
		List<Executable> checks = new ArrayList<>();
		for (Response response : List.of(plainIn, plainOut)) {
			checks.add(() -> assertEquals(200, response.statusCode(), response.asString()));
			checks.add(() -> assertFalse(response.jsonPath().getBoolean("teacherOnly"), response.asString()));
		}
		for (Response response : List.of(secretIn, secretOut)) {
			checks.add(() -> assertEquals(200, response.statusCode(), response.asString()));
			checks.add(() -> assertTrue(response.jsonPath().getBoolean("teacherOnly"), response.asString()));
		}
		// while in the hidden part neither item nor its answer is read
		checks.add(() -> assertEquals(200, lessonHidden.statusCode(), lessonHidden.asString()));
		checks.add(() -> assertFalse(lessonHidden.asString().contains(plain.toString()), "plain item in the lesson"));
		checks.add(() -> assertFalse(lessonHidden.asString().contains(secret.toString()), "teacher-only item"));
		checks.add(() -> assertEquals(200, answersHidden.statusCode(), answersHidden.asString()));
		checks.add(() -> assertEquals("[]", answersHidden.asString(), "answers while hidden"));
		// after the move back the plain item and its answer are read as before, the teacher-only item stays out
		checks.add(() -> assertTrue(lessonBefore.asString().contains(plain.toString()), lessonBefore.asString()));
		checks.add(() -> assertEquals(tree(lessonBefore), tree(lessonAfter), "lesson"));
		checks.add(() -> assertFalse(lessonAfter.asString().contains(secret.toString()), "teacher-only item"));
		checks.add(() -> assertTrue(answersBefore.asString().contains(plain.toString()), answersBefore.asString()));
		checks.add(() -> assertEquals(tree(answersBefore), tree(answersAfter), "answers"));
		checks.add(() -> assertTrue(isHidden(secret), "the flag is kept"));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R10-S14] An item of a homework not yet completed cannot move into a hidden part, and nothing "
			+ "is lost")
	void anItemOfAHomeworkNotYetCompletedCannotMoveIntoAHiddenPartAndNothingIsLost() {
		// given answered items with files in a new, an on review and a returned homework, and hidden parts in the same
		// lesson, in another lesson of the course and in a lesson of another course of the same language pair
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		Where source = new Where(open.course(), open.lesson(), open.part());
		UUID otherLesson = createLesson(teacher, open.course(), "Other lesson", 2);
		UUID otherCourse = createCourse(teacher, "English B2", "en", "en");
		UUID otherCourseLesson = createLesson(teacher, otherCourse, "Past", 1);
		List<Where> targets = List.of(
				hiddenPart(teacher, open.course(), open.lesson(), 2),
				hiddenPart(teacher, open.course(), otherLesson, 1),
				hiddenPart(teacher, otherCourse, otherCourseLesson, 1));
		Where visibleTarget = new Where(open.course(), open.lesson(),
				createPart(teacher, open.lesson(), "Visible", 3));
		List<UUID> items = new ArrayList<>();
		for (String status : List.of("new", "on review", "returned")) {
			UUID item = photoItem(teacher, source.part(), items.size() + 1, 3);
			files().linkedImages(open.student(), teacher, item, PhotoFixtures.png(300));
			homework(teacher, open.course(), open.student(), status, item);
			items.add(item);
		}
		TestClient owner = loggedInAs("a@example.com");

		// when teacher A moves each item into each hidden part, and then one of them into a visible part of the lesson
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < items.size(); i++) {
			for (int j = 0; j < targets.size(); j++) {
				// each item starts with another target, so each kind of target is the first move of one item
				int kind = (i + j) % targets.size();
				String move = "item " + i + " to hidden target " + kind;
				Stored before = stored();
				Response response = move(owner, source, items.get(i), targets.get(kind));
				Stored after = stored();
				// then every move into a hidden part is 409 ITEM_IN_HOMEWORK with no errors and changes nothing
				checks.add(() -> assertEquals(409, response.statusCode(), move + ": " + response.asString()));
				checks.add(() -> assertEquals("ITEM_IN_HOMEWORK", response.jsonPath().getString("code"),
						move + ": " + response.asString()));
				checks.add(() -> assertFalse(response.asString().contains("\"errors\""), move));
				checks.add(() -> assertEquals(before, after, move));
			}
		}
		Response visibleMove = move(owner, source, items.get(0), visibleTarget);
		// and the last move is 200
		checks.add(() -> assertEquals(200, visibleMove.statusCode(), visibleMove.asString()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R10-S15] The homework refusal is the last check, and a completed homework does not block")
	void theHomeworkRefusalIsTheLastCheckAndACompletedHomeworkDoesNotBlock() {
		// given an item in a new homework, a hidden part with 50 items, a hidden part of a course of another language
		// pair, and an item in a completed homework only
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		Where source = new Where(open.course(), open.lesson(), open.part());
		Where full = hiddenPart(teacher, open.course(), open.lesson(), 2);
		for (int i = 1; i <= 50; i++) {
			createItem(teacher, full.part(), "theory", "{\"text\":\"Line\"}", i);
		}
		UUID russian = createCourse(teacher, "Русский", "ru", null);
		Where otherPair = hiddenPart(teacher, russian, createLesson(teacher, russian, "Урок", 1), 1);
		Where roomy = hiddenPart(teacher, open.course(), open.lesson(), 3);
		UUID first = createGapFillItem(teacher, source.part(), "First", 1, 1, gap("went"));
		UUID second = createGapFillItem(teacher, source.part(), "Second", 2, 1, gap("went"));
		homework(teacher, open.course(), open.student(), "new", first);
		homework(teacher, open.course(), open.student(), "completed", second);
		TestClient owner = loggedInAs("a@example.com");

		// when teacher A moves the first item to the full part and to the part of the other pair, the second item into
		// a hidden part of the same lesson, and, as a control, the first item into a hidden part that has room
		Response toFull = move(owner, source, first, full);
		Response toOtherPair = move(owner, source, first, otherPair);
		Response completed = move(owner, source, second, roomy);
		Response control = move(owner, source, first, roomy);

		// then the responses are 409 ITEM_LIMIT_REACHED, 409 LANGUAGE_PAIR_MISMATCH and 200, and the control is 409
		// ITEM_IN_HOMEWORK
		assertAll(
				() -> assertError(toFull, "ITEM_LIMIT_REACHED"),
				() -> assertError(toOtherPair, "LANGUAGE_PAIR_MISMATCH"),
				() -> assertEquals(200, completed.statusCode(), completed.asString()),
				() -> assertError(control, "ITEM_IN_HOMEWORK"));
	}

	private static void assertError(Response response, String code) {
		assertEquals(409, response.statusCode(), response.asString());
		assertEquals(code, response.jsonPath().getString("code"), response.asString());
	}
}
