package com.teachdash.homework.api;

import static com.teachdash.support.OverLimitBodies.LIMIT;
import static com.teachdash.support.OverLimitBodies.NOT_FOUND;
import static com.teachdash.support.OverLimitBodies.TOO_LARGE;
import static com.teachdash.support.OverLimitBodies.outcome;
import static com.teachdash.support.OverLimitBodies.over;
import static com.teachdash.support.OverLimitBodies.pad;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.assertj.core.api.SoftAssertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** api-errors R4: a body over 64 KiB is refused after the not-found checks, for the homework and answer writes. */
class HomeworkOverLimitApiTest extends HomeworkReviewApiTest {

	private static final String JSON = "application/json";

	private static final String PATCH_BODY = "{\"title\": \"T\", \"instruction\": null, \"dueDate\": null}";

	private static final String COMMENT_BODY = "{\"comment\": \"Fine\"}";

	private static final String SUBMIT_BODY = "{\"answer\": [\"cat\"]}";

	/** One write with its small valid body. */
	private record Write(
			String name,
			TestClient client,
			String method,
			String path,
			String body) {

		Response send(String text) {
			return switch (method) {
				case "PUT" -> client.put(path, text);
				case "PATCH" -> client.patch(path, JSON, text);
				default -> client.post(path, JSON, text);
			};
		}

		Response sendValid() {
			return send(body);
		}

		Response sendOver() {
			return send(over(body));
		}
	}

	private static String verdictPath(Object course, Object student, Object lesson, Object item) {
		return answerReviewPath(course, student, lesson, item) + "/verdict";
	}

	private static String commentPath(Object course, Object student, Object lesson, Object item) {
		return answerReviewPath(course, student, lesson, item) + "/comment";
	}

	private static String answerReviewPath(Object course, Object student, Object lesson, Object item) {
		return "/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson + "/items/" + item
				+ "/answer";
	}

	/** The verdict body with the submittedAt of the stored answer. */
	private String verdictBodyFor(UUID student, UUID item) {
		return "{\"result\": \"correct\", \"submittedAt\": \"" + readAnswer(student, item).submittedAt() + "\"}";
	}

	/** The PATCH, item state, return and complete of one homework path. */
	private static List<Write> homeworkWrites(String target, TestClient teacher, Object course, Object student,
			Object homework, Object item) {
		return List.of(
				new Write("PATCH " + target, teacher, "PATCH", homeworkPath(course, student, homework), PATCH_BODY),
				new Write("item state " + target, teacher, "PUT", statePath(course, student, homework, item),
						STATE_DONE),
				new Write("return " + target, teacher, "POST", returnPath(course, student, homework), COMMENT_BODY),
				new Write("complete " + target, teacher, "POST", completePath(course, student, homework),
						COMMENT_BODY));
	}

	@Test
	@DisplayName("[api-errors/R4-S1] A homework create of 65537 bytes is not found unless the student is the teacher's own and assigned")
	void anOverLimitCreateIsNotFoundUnlessTheStudentIsOwnAndAssigned() {
		// given teacher A with two courses, each with an assigned student and an open lesson holding a gap-fill item, a student assigned to neither, teacher B with a course and a student, and a client with no session
		Setup english = englishSetup();
		UUID englishItem = item(english, "Cats");
		UUID russian = createCourse(english.teacher(), "Литература 9 класс", "ru", null);
		UUID russianStudent = assignedStudent(english.teacher(), russian, "Анна Иванова", "ivanova@example.com");
		UUID russianLesson = createLesson(english.teacher(), russian, "Сочинение", 1);
		createAccess(russian, russianStudent, russianLesson);
		UUID russianItem = createGapFillItem(english.teacher(), createPart(english.teacher(), russianLesson, "Part", 1),
				"Кот", 1, 1, gap("кот"));
		UUID unassigned = teacherStudent(english.teacher(), "Vera", "vera@example.com");
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID courseB = createCourse(teacherB, "Grammar", "en", "en");
		UUID studentB = assignedStudent(teacherB, courseB, "Boris", "boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient anonymous = newClient();
		TestClient noCsrf = loggedInAs("a@example.com").withoutCsrfHeader();
		String englishBody = "{\"itemIds\": [\"" + englishItem + "\"]}";
		String russianBody = "{\"itemIds\": [\"" + russianItem + "\"]}";
		String ownPath = homeworkPath(english.course(), english.student());
		String russianPath = homeworkPath(russian, russianStudent);

		// when teacher A sends the 65537 bytes and the unpadded body for every target that is not an own assigned student
		List<Write> foreign = List.of(
				new Write("unknown course", teacher, "POST", homeworkPath(UUID.randomUUID(), english.student()),
						englishBody),
				new Write("B's course and student", teacher, "POST", homeworkPath(courseB, studentB), englishBody),
				new Write("unassigned student", teacher, "POST", homeworkPath(english.course(), unassigned),
						englishBody),
				new Write("course abc", teacher, "POST", homeworkPath("abc", english.student()), englishBody),
				new Write("student abc", teacher, "POST", homeworkPath(english.course(), "abc"), englishBody));
		SoftAssertions soft = new SoftAssertions();
		for (Write write : foreign) {
			Response large = write.sendOver();
			Response small = write.sendValid();
			soft.assertThat(outcome(large)).as("65537 bytes, " + write.name()).isEqualTo(NOT_FOUND);
			soft.assertThat(outcome(small)).as("small body, " + write.name()).isEqualTo(NOT_FOUND);
			if (large.statusCode() == 404 && small.statusCode() == 404) {
				soft.assertThat(bodyOf(large)).as("equal bodies, " + write.name()).isEqualTo(bodyOf(small));
			}
		}
		// and the 65537 bytes for each own course and assigned student
		soft.assertThat(outcome(teacher.post(ownPath, JSON, over(englishBody))))
				.as("65537 bytes, own English student")
				.isEqualTo(TOO_LARGE);
		soft.assertThat(outcome(teacher.post(russianPath, JSON, over(russianBody))))
				.as("65537 bytes, own Russian student")
				.isEqualTo(TOO_LARGE);
		soft.assertThat(countHomework()).as("homework after the refusals").isZero();
		// and then the body padded to exactly 65536 bytes
		soft.assertThat(outcome(teacher.post(ownPath, JSON, pad(englishBody, LIMIT))))
				.as("65536 bytes, own English student")
				.isEqualTo("201");
		soft.assertThat(outcome(teacher.post(russianPath, JSON, pad(russianBody, LIMIT))))
				.as("65536 bytes, own Russian student")
				.isEqualTo("201");
		soft.assertThat(countHomework()).as("homework after the two accepted bodies").isEqualTo(2);
		// and the student, the client and teacher A without the CSRF header send the 65537 bytes
		soft.assertThat(outcome(student.post(ownPath, JSON, over(englishBody))))
				.as("the student")
				.isEqualTo("403 FORBIDDEN");
		soft.assertThat(outcome(anonymous.post(ownPath, JSON, over(englishBody))))
				.as("no session")
				.isEqualTo("401 UNAUTHENTICATED");
		soft.assertThat(outcome(noCsrf.post(ownPath, JSON, over(englishBody))))
				.as("no CSRF header")
				.isEqualTo("403 CSRF_INVALID");

		// then every response is as asserted above
		soft.assertAll();
	}

	@Test
	@DisplayName("[api-errors/R4-S2] An over-limit write to a missing target is 404, and on an own target 413 comes before every 409")
	void onAnOwnTargetTooLargeComesBeforeEveryConflict() {
		// given teacher A with two assigned students, homework of both with status new and on review, an item in none of them and an answer of Anna to a gap-fill item
		Setup anna = setup("English B1", "en", "en", "Анна Иванова", "anna@example.com");
		UUID boris = assignedStudent(anna.teacher(), anna.course(), "Boris Black", "boris@example.com");
		createAccess(anna.course(), boris, anna.lesson());
		UUID newItem = item(anna, "New");
		UUID lockedItem = answeredItem(anna, "Locked");
		UUID loose = item(anna, "Loose");
		UUID answered = answeredItem(anna, "Answered");
		UUID annaNew = homeworkOf(anna.teacher(), anna.course(), anna.student(), "new", newItem);
		UUID annaOnReview = homeworkOf(anna.teacher(), anna.course(), anna.student(), "on review", lockedItem);
		UUID borisNewItem = item(anna, "Boris new");
		UUID borisReviewItem = item(anna, "Boris review");
		UUID borisNew = homeworkOf(anna.teacher(), anna.course(), boris, "new", borisNewItem);
		UUID borisOnReview = homeworkOf(anna.teacher(), anna.course(), boris, "on review", borisReviewItem);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		String verdict = verdictBodyFor(anna.student(), answered);
		Rows before = rows();
		SoftAssertions soft = new SoftAssertions();

		// when teacher A sends 65537-byte bodies for an unknown homework id and for Boris's homework under Anna's path
		List<Write> missing = new ArrayList<>();
		missing.addAll(homeworkWrites("unknown homework", teacher, anna.course(), anna.student(), UUID.randomUUID(),
				newItem));
		missing.addAll(homeworkWrites("Boris's new homework", teacher, anna.course(), anna.student(), borisNew,
				borisNewItem));
		missing.addAll(homeworkWrites("Boris's homework on review", teacher, anna.course(), anna.student(),
				borisOnReview, borisReviewItem));
		// and the item state PUT for an own homework with an item not in it
		missing.add(new Write("item state, item not in the homework", teacher, "PUT",
				statePath(anna.course(), anna.student(), annaNew, loose), STATE_DONE));
		missing.add(new Write("item state, item not in the homework on review", teacher, "PUT",
				statePath(anna.course(), anna.student(), annaOnReview, loose), STATE_DONE));
		for (Write write : missing) {
			soft.assertThat(outcome(write.sendOver())).as(write.name()).isEqualTo(NOT_FOUND);
		}
		// and on Anna's own homework the PATCH to the on review one and the item state PUT, return and complete to the new one, a verdict PUT on the gap-fill answer and Anna's submit to the locked item
		List<Write> own = List.of(
				new Write("PATCH on review (HOMEWORK_LOCKED)", teacher, "PATCH",
						homeworkPath(anna.course(), anna.student(), annaOnReview), PATCH_BODY),
				new Write("item state on new (HOMEWORK_NOT_ON_REVIEW)", teacher, "PUT",
						statePath(anna.course(), anna.student(), annaNew, newItem), STATE_DONE),
				new Write("return on new (HOMEWORK_NOT_ON_REVIEW)", teacher, "POST",
						returnPath(anna.course(), anna.student(), annaNew), COMMENT_BODY),
				new Write("complete on new (HOMEWORK_NOT_ON_REVIEW)", teacher, "POST",
						completePath(anna.course(), anna.student(), annaNew), COMMENT_BODY),
				new Write("verdict (ANSWER_AUTO_CHECKED)", teacher, "PUT",
						verdictPath(anna.course(), anna.student(), anna.lesson(), answered), verdict),
				new Write("submit to a locked item (HOMEWORK_LOCKED)", student, "PUT",
						answerPath(anna.course(), anna.lesson(), lockedItem), SUBMIT_BODY));
		for (Write write : own) {
			soft.assertThat(outcome(write.sendOver())).as(write.name()).isEqualTo(TOO_LARGE);
		}

		// then no homework, item state or answer has changed
		soft.assertThat(rows()).as("stored rows").isEqualTo(before);
		soft.assertAll();
	}

	@Test
	@DisplayName("[api-errors/R4-S5] An over-limit write at another teacher's target or an unassigned course is 404")
	void anOverLimitWriteAtAForeignTargetOrAnUnassignedCourseIsNotFound() {
		// given teacher A with "Анна Иванова", her homework and answer, and a second course she is not assigned to; teacher B with a course, a student, a homework and an answer
		Setup anna = setup("English B1", "en", "en", "Анна Иванова", "anna@example.com");
		UUID item = answeredItem(anna, "Cats");
		UUID homework = homeworkOf(anna.teacher(), anna.course(), anna.student(), "on review", item);
		UUID second = createCourse(anna.teacher(), "English B2", "en", "en");
		UUID secondLesson = createLesson(anna.teacher(), second, "Food", 1);
		UUID secondItem = createGapFillItem(anna.teacher(), createPart(anna.teacher(), secondLesson, "Part", 1),
				"Soup", 1, 1, gap("soup"));
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID courseB = createCourse(teacherB, "Грамматика", "ru", null);
		UUID studentB = assignedStudent(teacherB, courseB, "Борис", "boris@example.com");
		UUID lessonB = createLesson(teacherB, courseB, "Глагол", 1);
		createAccess(courseB, studentB, lessonB);
		UUID itemB = createGapFillItem(teacherB, createPart(teacherB, lessonB, "Part", 1), "Бег", 1, 1, gap("бег"));
		createAnswer(studentB, itemB, "wrong", "[\"ход\"]");
		UUID homeworkB = homeworkOf(teacherB, courseB, studentB, "on review", itemB);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when teacher A sends the six writes, each with a small valid body and with 65537 bytes, for B's target and under the second course's path, and Anna sends the submit
		List<Write> writes = new ArrayList<>();
		writes.addAll(homeworkWrites("B's homework", teacher, courseB, studentB, homeworkB, itemB));
		writes.add(new Write("verdict, B's answer", teacher, "PUT", verdictPath(courseB, studentB, lessonB, itemB),
				verdictBodyFor(studentB, itemB)));
		writes.add(new Write("comment, B's answer", teacher, "PUT", commentPath(courseB, studentB, lessonB, itemB),
				"{\"text\": \"Good\", \"submittedAt\": \"" + readAnswer(studentB, itemB).submittedAt() + "\"}"));
		writes.addAll(homeworkWrites("unassigned course", teacher, second, anna.student(), homework, item));
		writes.add(new Write("verdict, unassigned course", teacher, "PUT",
				verdictPath(second, anna.student(), anna.lesson(), item), verdictBodyFor(anna.student(), item)));
		writes.add(new Write("comment, unassigned course", teacher, "PUT",
				commentPath(second, anna.student(), anna.lesson(), item),
				"{\"text\": \"Good\", \"submittedAt\": \"" + readAnswer(anna.student(), item).submittedAt() + "\"}"));
		writes.add(new Write("submit, unassigned course", student, "PUT",
				answerPath(second, secondLesson, secondItem), SUBMIT_BODY));
		writes.add(new Write("submit, B's course", student, "PUT", answerPath(courseB, lessonB, itemB), SUBMIT_BODY));
		Rows before = rows();
		SoftAssertions soft = new SoftAssertions();
		for (Write write : writes) {
			Response large = write.sendOver();
			Response small = write.sendValid();
			// then every response is 404 NOT_FOUND with no errors, the large body's equal to the small body's
			soft.assertThat(outcome(large)).as("65537 bytes, " + write.name()).isEqualTo(NOT_FOUND);
			soft.assertThat(outcome(small)).as("small body, " + write.name()).isEqualTo(NOT_FOUND);
			if (large.statusCode() == 404 && small.statusCode() == 404) {
				soft.assertThat(bodyOf(large)).as("equal bodies, " + write.name()).isEqualTo(bodyOf(small));
			}
		}
		// and no homework, item state or answer has changed
		soft.assertThat(rows()).as("stored rows").isEqualTo(before);
		soft.assertAll();
	}
}
