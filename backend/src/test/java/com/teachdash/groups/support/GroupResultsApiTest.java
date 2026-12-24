package com.teachdash.groups.support;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.support.TestClient;

/**
 * Base of the group-results tests (groups R7 and R8). Everything is created directly in the database, so setup
 * never depends on the endpoints under test.
 */
public abstract class GroupResultsApiTest extends AnswersApiTest {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private static final String FREE_TEXT = "{\"prompt\":\"Write about your day\",\"minLength\":1,\"maxLength\":100}";

	private static final String PHOTO = "{\"prompt\":\"Photograph your written answer\",\"maxPhotos\":3}";

	protected static final String THEORY = "{\"text\":\"Theory text\"}";

	protected static final String CORRECT = "correct";

	protected static final String WRONG = "wrong";

	protected static final String UNCHECKED = "unchecked";

	@Autowired
	private DataSource dataSource;

	protected static String resultsPath(Object group, Object lesson) {
		return "/api/teacher/groups/" + group + "/lessons/" + lesson + "/results";
	}

	protected static String membersPath(Object group, Object lesson) {
		return "/api/teacher/groups/" + group + "/lessons/" + lesson + "/members";
	}

	/** A student of the teacher assigned to the course and a member of the group, with the lesson closed. */
	protected UUID closedMember(UUID teacher, UUID group, UUID course, String name, String email) {
		UUID student = enrolledStudent(teacher, course, name, email);
		insertGroupMember(group, student);
		return student;
	}

	/** As {@link #closedMember} with the lesson open. */
	protected UUID openMember(UUID teacher, UUID group, UUID course, UUID lesson, String name, String email) {
		UUID student = closedMember(teacher, group, course, name, email);
		createAccess(course, student, lesson);
		return student;
	}

	protected UUID createCats(UUID teacher, UUID part, String title, int position) {
		return createGapFillItem(teacher, part, title, position, 1, gap("cat"));
	}

	protected UUID createFreeText(UUID teacher, UUID part, String title, int position) {
		return createItem(teacher, part, "free-text", title, FREE_TEXT, position, 1);
	}

	/**
	 * Data around the group under test that must show in no result, so that a missing filter changes a number: a second
	 * lesson of the course whose item the given members (assigned to the course) answered, a second group of the same
	 * teacher and a student in no group, both with the lesson open and an answer to the given item, and another
	 * teacher with a group, a lesson and an answer. A null item adds no answers to the lesson under test.
	 */
	protected void addNoise(UUID teacher, UUID course, UUID lesson, UUID item, UUID... members) {
		UUID otherLesson = createLesson(teacher, course, "Noise lesson", 9);
		UUID otherPart = createPart(teacher, otherLesson, "Noise part", 1);
		UUID otherItem = createCats(teacher, otherPart, "Noise item", 1);
		for (UUID member : members) {
			createAccess(course, member, otherLesson);
			createAnswer(member, otherItem, CORRECT, "[\"cat\"]");
		}
		UUID otherGroup = insertGroup(teacher, "Noise group");
		UUID neighbour = openMember(teacher, otherGroup, course, lesson, "Noise Neighbour", "neighbour@example.com");
		UUID outsider = enrolledStudent(teacher, course, "Noise Outsider", "outsider@example.com");
		createAccess(course, outsider, lesson);
		if (item != null) {
			createAnswer(neighbour, item, CORRECT, "[\"cat\"]");
			createAnswer(outsider, item, WRONG, "[\"dog\"]");
		}
		UUID foreign = createTeacher("noise-teacher@example.com", TEACHER_PASSWORD);
		UUID foreignCourse = createCourse(foreign, "Noise course", "en", "en");
		UUID foreignLesson = createLesson(foreign, foreignCourse, "Noise foreign lesson", 1);
		UUID foreignPart = createPart(foreign, foreignLesson, "Noise foreign part", 1);
		UUID foreignItem = createCats(foreign, foreignPart, "Noise foreign item", 1);
		UUID foreignGroup = insertGroup(foreign, "Noise foreign group");
		UUID foreignStudent = openMember(foreign, foreignGroup, foreignCourse, foreignLesson, "Noise Foreigner",
				"foreigner@example.com");
		createAnswer(foreignStudent, foreignItem, CORRECT, "[\"cat\"]");
	}

	// Shared setups

	/** The setup of groups/R7-S1. */
	protected record Greetings(
			TestClient teacher,
			UUID group,
			UUID lesson,
			UUID warmUp,
			UUID practice,
			UUID cats,
			UUID freeText,
			UUID room,
			UUID anna,
			UUID boris,
			UUID clara,
			UUID dina) {
	}

	protected Greetings greetings() {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		// "Practice" and the free-text item are created first, and the item ids run against the expected order
		UUID practice = createPart(teacher, lesson, "Practice", 2);
		UUID warmUp = createPart(teacher, lesson, "Warm-up", 1);
		UUID freeText = withId(createFreeText(teacher, warmUp, null, 3), "00000000-0000-4000-8000-00000000c002");
		UUID room = withId(createItem(teacher, practice, "photo-answer", "Room", PHOTO, 1, 1),
				"00000000-0000-4000-8000-00000000c001");
		createItem(teacher, warmUp, "theory", "Rule", THEORY, 2, 1);
		UUID cats = withId(createCats(teacher, warmUp, "Cats", 1), "00000000-0000-4000-8000-00000000c003");
		UUID group = insertGroup(teacher, "Morning");
		UUID clara = openMember(teacher, group, course, lesson, "Clara", "clara@example.com");
		UUID anna = openMember(teacher, group, course, lesson, "Anna", "anna@example.com");
		UUID dina = openMember(teacher, group, course, lesson, "Dina", "dina@example.com");
		UUID boris = openMember(teacher, group, course, lesson, "Boris", "boris@example.com");
		createAnswer(anna, cats, CORRECT, "[\"cat\"]");
		createAnswer(boris, cats, CORRECT, "[\"cat\"]");
		createAnswer(clara, cats, WRONG, "[\"dog\"]");
		createAnswer(anna, freeText, UNCHECKED, "[\"My day\"]");
		createAnswer(boris, freeText, CORRECT, "[\"My day\"]");
		createAnswer(clara, freeText, WRONG, "[\"My day\"]");
		createAnswer(anna, room, UNCHECKED, "[]");
		addNoise(teacher, course, lesson, cats, anna, boris, clara, dina);
		return new Greetings(loggedInAs("a@example.com"), group, lesson, warmUp, practice, cats, freeText, room,
				anna, boris, clara, dina);
	}

	private UUID withId(UUID item, String id) {
		UUID newId = UUID.fromString(id);
		jdbc.sql("update items set id = :new where id = :old").param("new", newId).param("old", item).update();
		return newId;
	}

	/** The setup of groups/R7-S5. */
	protected record Roster(
			TestClient teacher,
			UUID group,
			UUID course,
			UUID lesson,
			UUID part,
			UUID item,
			UUID anna,
			UUID direct,
			UUID never,
			UUID closed,
			UUID unassigned) {
	}

	protected Roster roster() {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createCats(teacher, part, "Cats", 1);
		UUID group = insertGroup(teacher, "Morning");
		insertGroupCourse(group, course);
		insertGroupLesson(group, lesson);
		UUID anna = openMember(teacher, group, course, lesson, "Anna", "anna@example.com");
		createAnswer(anna, item, CORRECT, "[\"cat\"]");
		UUID direct = openMember(teacher, group, course, lesson, "Direct", "direct@example.com");
		createAnswer(direct, item, WRONG, "[\"dog\"]");
		UUID never = insertOwnStudent(teacher, "Never", "never@example.com");
		insertGroupMember(group, never);
		UUID closed = closedMember(teacher, group, course, "Closed", "closed@example.com");
		createAnswer(closed, item, CORRECT, "[\"cat\"]");
		UUID unassigned = openMember(teacher, group, course, lesson, "Unassigned", "unassigned@example.com");
		createAnswer(unassigned, item, CORRECT, "[\"cat\"]");
		jdbc.sql("delete from course_assignments where course_id = :course and student_id = :student")
				.param("course", course)
				.param("student", unassigned)
				.update();
		UUID removed = openMember(teacher, group, course, lesson, "Removed", "removed@example.com");
		createAnswer(removed, item, CORRECT, "[\"cat\"]");
		jdbc.sql("delete from student_group_members where group_id = :group and student_id = :student")
				.param("group", group)
				.param("student", removed)
				.update();
		UUID outsider = enrolledStudent(teacher, course, "Outsider", "stranger@example.com");
		createAccess(course, outsider, lesson);
		createAnswer(outsider, item, WRONG, "[\"dog\"]");
		// "Closed" has another lesson of the course open, so access to any lesson does not count as open
		addNoise(teacher, course, lesson, item, anna, closed);
		return new Roster(loggedInAs("a@example.com"), group, course, lesson, part, item, anna, direct, never,
				closed, unassigned);
	}

	/** The setup of groups/R7-S7. */
	protected record Pair(
			TestClient teacher,
			UUID group,
			UUID course,
			UUID lesson,
			UUID part,
			UUID item,
			UUID anna,
			UUID boris) {
	}

	protected Pair annaAndBoris() {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Урок", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID item = createCats(teacher, part, "Кошки", 1);
		UUID group = insertGroup(teacher, "Утро");
		UUID anna = openMember(teacher, group, course, lesson, "Анна", "anna@example.com");
		UUID boris = openMember(teacher, group, course, lesson, "Борис", "boris@example.com");
		createAnswer(anna, item, CORRECT, "[\"cat\"]");
		createAnswer(boris, item, WRONG, "[\"dog\"]");
		addNoise(teacher, course, lesson, item, anna, boris);
		return new Pair(loggedInAs("a@example.com"), group, course, lesson, part, item, anna, boris);
	}

	/**
	 * Sends the GET while another transaction holds the answers table locked, waits until the request is seen waiting,
	 * closes the lesson for "Борис" in that transaction, commits and returns the response.
	 */
	protected Response readWhileBorisIsClosed(Pair pair, String path) throws Exception {
		ExecutorService pool = Executors.newSingleThreadExecutor(task -> {
			Thread thread = new Thread(task, "group-results-read");
			thread.setDaemon(true);
			return thread;
		});
		try {
			Future<Response> request;
			try (HeldLock lock = new HeldLock(dataSource, "select 1")) {
				lock.execute("lock table answers in access exclusive mode");
				request = pool.submit(() -> pair.teacher().get(path));
				lock.awaitNewWaiter(jdbc, new HashSet<>(), "the read", request);
				lock.execute("delete from lesson_access where course_id = ? and student_id = ? and lesson_id = ?",
						pair.course(), pair.boris(), pair.lesson());
				lock.commit();
			}
			return request.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
		}
		finally {
			pool.shutdownNow();
			if (!pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS)) {
				throw new AssertionError("the read did not end after the lock was released");
			}
		}
	}

	// Expected bodies, compared as JSON trees: exact property sets, types and array order

	protected static Map<String, Object> item(UUID item, UUID part, String type, String title, int correct,
			int wrong, int unchecked, int notAnswered) {
		Map<String, Object> map = new LinkedHashMap<>();
		map.put("itemId", item.toString());
		map.put("partId", part.toString());
		map.put("type", type);
		map.put("title", title);
		map.put("correct", correct);
		map.put("wrong", wrong);
		map.put("unchecked", unchecked);
		map.put("notAnswered", notAnswered);
		return map;
	}

	@SafeVarargs
	protected static JsonNode results(int total, int withLessonOpen, Map<String, Object>... items) {
		return MAPPER.valueToTree(Map.of(
				"members", Map.of("total", total, "withLessonOpen", withLessonOpen),
				"items", List.of(items)));
	}

	protected static Map<String, Object> member(UUID student, String name, boolean open, int answered, int correct,
			int wrong, int unchecked) {
		Map<String, Object> map = new LinkedHashMap<>();
		map.put("studentId", student.toString());
		map.put("name", name);
		map.put("open", open);
		map.put("answered", answered);
		map.put("correct", correct);
		map.put("wrong", wrong);
		map.put("unchecked", unchecked);
		return map;
	}

	@SafeVarargs
	protected static JsonNode memberList(Map<String, Object>... members) {
		return MAPPER.valueToTree(List.of(members));
	}

	/** 200 with no-store and exactly the expected body. */
	protected static void assertBody(JsonNode expected, Response response) {
		assertEquals(200, response.statusCode(), response.asString());
		response.then().header("Cache-Control", containsString("no-store"));
		assertEquals(expected, tree(response));
	}
}
