package com.teachdash.notifications.support;

import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.support.TestClient;

/**
 * Base of the tests of the student's notifications (notifications R5): a teacher with one student, both logged in, a
 * lesson open for the student, and the five teacher calls with their data created directly.
 */
public abstract class StudentEventNotificationApiTest extends HomeworkNotificationApiTest {

	/** Stored as the answer of a free-text item. */
	private static final String ANSWER_TEXT = "\"I get up at 7.\"";

	private static final JsonMapper BODIES = JsonMapper.builder().build();

	protected record Fixture(
			UUID teacher,
			String teacherName,
			UUID course,
			UUID student,
			UUID lesson,
			UUID part,
			TestClient teacherClient,
			TestClient studentClient) {
	}

	/** The five teacher calls that notify the student. */
	protected enum Call {

		CREATE(201, HOMEWORK_ASSIGNED),
		RETURN(204, HOMEWORK_RETURNED),
		COMPLETE(204, HOMEWORK_COMPLETED),
		VERDICT(204, ANSWER_CHECKED),
		COMMENT(204, ANSWER_COMMENTED);

		private final int success;

		private final String type;

		Call(int success, String type) {
			this.success = success;
			this.type = type;
		}

		public int success() {
			return success;
		}

		public String type() {
			return type;
		}
	}

	protected Fixture fixture(String teacherEmail, String teacherName, String courseTitle, String instruction,
			String target, String studentName, String studentEmail) {
		UUID teacher = createTeacher(teacherEmail, TEACHER_PASSWORD);
		rename(teacher, teacherName);
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID student = assignedStudent(teacher, course, studentName, studentEmail);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		return new Fixture(teacher, teacherName, course, student, lesson, part, loggedInAs(teacherEmail),
				loggedInAs(studentEmail));
	}

	/** Teacher "Maria Jones" with "Anna Smith" in "English B1"; the number keeps the emails apart. */
	protected Fixture english(int number) {
		return fixture("teacher" + number + "@example.com", "Maria Jones", "English B1", "en", "en", "Anna Smith",
				"anna" + number + "@example.com");
	}

	/** Teacher "Ольга Петрова" with "Анна Иванова" in "Литература 9 класс". */
	protected Fixture russian(int number) {
		return fixture("teacher" + number + "@example.com", "Ольга Петрова", "Литература 9 класс", "ru", null,
				"Анна Иванова", "anna" + number + "@example.com");
	}

	protected void rename(UUID user, String name) {
		jdbc.sql("update users set name = :name where id = :id").param("name", name).param("id", user).update();
	}

	/** A gap-fill item, which is checked automatically, in the next free position of the part. */
	protected UUID gapFill(Fixture f, String title) {
		return createGapFillItem(f.teacher(), f.part(), title, (int) countItems(f.part()) + 1, 1, gap("cat"));
	}

	/** A free-text item, which is not checked automatically, in the next free position of the part. */
	protected UUID freeText(Fixture f, UUID part, String title) {
		return createItem(f.teacher(), part, "free-text",
				FreeTextPayloads.json(FreeTextPayloads.payload("Write.", null, null)),
				(int) countItems(part) + 1, title);
	}

	protected UUID answeredFreeText(Fixture f) {
		UUID item = freeText(f, f.part(), "Essay " + countItems(f.part()));
		createAnswer(f.student(), item, "unchecked", ANSWER_TEXT);
		return item;
	}

	protected UUID answeredGapFill(Fixture f) {
		UUID item = gapFill(f, "Gap " + countItems(f.part()));
		createAnswer(f.student(), item, "wrong", "[\"dog\"]");
		return item;
	}

	protected String submittedAtOf(UUID student, UUID item) {
		return readAnswer(student, item).submittedAt().toString();
	}

	protected static String answerReviewPath(Fixture f, UUID lesson, UUID item, String part) {
		return "/api/teacher/courses/" + f.course() + "/students/" + f.student() + "/lessons/" + lesson + "/items/"
				+ item + "/answer/" + part;
	}

	protected static String verdictBody(String result, String submittedAt) {
		return BODIES.writeValueAsString(Map.of("result", result, "submittedAt", submittedAt));
	}

	protected static String textBody(String text, String submittedAt) {
		return BODIES.writeValueAsString(Map.of("text", text, "submittedAt", submittedAt));
	}

	protected static String createBody(String title, String instruction, String dueDate, UUID... items) {
		Map<String, Object> body = new LinkedHashMap<>();
		if (title != null) {
			body.put("title", title);
		}
		if (instruction != null) {
			body.put("instruction", instruction);
		}
		if (dueDate != null) {
			body.put("dueDate", dueDate);
		}
		body.put("itemIds", Arrays.stream(items).map(UUID::toString).toList());
		return BODIES.writeValueAsString(body);
	}

	protected static Response create(TestClient client, Fixture f, String body) {
		return client.post(homeworkPath(f.course(), f.student()), body);
	}

	/** An "on review" homework of one fresh item in the given state. */
	protected UUID onReview(Fixture f, String title, String state) {
		UUID item = gapFill(f, "Item " + countItems(f.part()));
		UUID homework = createHomework(f.teacher(), f.course(), f.student(), title, null, null, "on review",
				Instant.now(clock), item);
		setItemState(homework, item, state);
		return homework;
	}

	/**
	 * Fresh data for one of the five calls and the call itself, for any client of the teacher. The title is the one of
	 * the homework and the text the one of the overall or answer comment.
	 */
	protected Function<TestClient, Response> prepare(Fixture f, Call call, String title, String text) {
		return switch (call) {
			case CREATE -> {
				String body = createBody(title, null, null, gapFill(f, "Item " + countItems(f.part())));
				yield client -> create(client, f, body);
			}
			case RETURN -> {
				UUID homework = onReview(f, title, "todo");
				yield client -> client.post(returnPath(f.course(), f.student(), homework), commentBody(text));
			}
			case COMPLETE -> {
				UUID homework = onReview(f, title, "done");
				yield client -> client.post(completePath(f.course(), f.student(), homework), commentBody(text));
			}
			case VERDICT -> {
				UUID item = answeredFreeText(f);
				String body = verdictBody("wrong", submittedAtOf(f.student(), item));
				yield client -> client.put(answerReviewPath(f, f.lesson(), item, "verdict"), body);
			}
			case COMMENT -> {
				UUID item = answeredFreeText(f);
				String body = textBody(text, submittedAtOf(f.student(), item));
				yield client -> client.put(answerReviewPath(f, f.lesson(), item, "comment"), body);
			}
		};
	}

	protected List<NotificationApiTest.NotificationRow> readNotificationsOfType(String type) {
		return readNotifications().stream().filter(row -> row.type().equals(type)).collect(Collectors.toList());
	}

	/** The params of an answer notification. */
	protected static JsonNode answerParams(Fixture f, UUID lesson, UUID item, String teacherName) {
		return json("courseId", f.course(), "lessonId", lesson, "itemId", item, "teacherName", teacherName);
	}
}
