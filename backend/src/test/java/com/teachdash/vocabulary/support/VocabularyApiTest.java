package com.teachdash.vocabulary.support;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import io.restassured.response.Response;

import com.teachdash.studentcontent.support.StudentContentApiTest;
import com.teachdash.support.TestClient;

/**
 * Base of the vocabulary tests. Students, courses, lessons, items, assignments, access rows and entries are created
 * directly, so setup never depends on the endpoints under test.
 */
public abstract class VocabularyApiTest extends StudentContentApiTest {

	protected static final String PATH = "/api/student/vocabulary";

	protected static final String NUL = String.valueOf((char) 0);

	/** The properties of every entry response. */
	protected static final Set<String> ENTRY_PROPERTIES = Set.of("id", "kind", "text", "translation", "context",
			"sourceLanguage", "translationLanguage", "course", "lesson", "itemId", "addedBy", "createdAt",
			"updatedAt");

	/** The properties of an item of the student's and the teacher's list. */
	protected static final Set<String> LIST_ITEM_PROPERTIES = Stream
			.concat(ENTRY_PROPERTIES.stream(), Stream.of("practice"))
			.collect(Collectors.toUnmodifiableSet());

	protected static String entryPath(Object id) {
		return PATH + "/" + id;
	}

	/** A create body with the three required fields; add the others with put. */
	protected static Map<String, Object> body(Object courseId, String text, String translation) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("courseId", courseId == null ? null : courseId.toString());
		body.put("text", text);
		body.put("translation", translation);
		return body;
	}

	protected static Response add(TestClient client, Map<String, Object> body) {
		return client.post(PATH, body);
	}

	protected static Response add(TestClient client, Object courseId, String text, String translation) {
		return add(client, body(courseId, text, translation));
	}

	/** A student of the teacher with the given native language and a password-less account. */
	protected UUID student(UUID teacherId, String name, String email, String nativeLanguage) {
		UUID id = createUser("STUDENT", name, email, null, true, nativeLanguage);
		assignStudent(teacherId, id);
		return id;
	}

	/** A student of the teacher who has the course assigned. */
	protected UUID assignedStudent(UUID teacherId, UUID courseId, String name, String email, String nativeLanguage) {
		UUID id = student(teacherId, name, email, nativeLanguage);
		assignCourse(courseId, id);
		return id;
	}

	/** A lesson of the course holding one part and one theory item, open for the student; returns the item. */
	protected record OpenLesson(
			UUID lessonId,
			UUID partId,
			UUID itemId) {
	}

	protected OpenLesson openLessonWithItem(
			UUID teacherId,
			UUID courseId,
			UUID studentId,
			String title,
			int position) {
		OpenLesson lesson = lessonWithItem(teacherId, courseId, title, position);
		createAccess(courseId, studentId, lesson.lessonId());
		return lesson;
	}

	/** A lesson of the course holding one part and one theory item; nobody has it open. */
	protected OpenLesson lessonWithItem(UUID teacherId, UUID courseId, String title, int position) {
		UUID lesson = createLesson(teacherId, courseId, title, position);
		UUID part = createPart(teacherId, lesson, "Part", 1);
		UUID item = createItem(teacherId, part, "theory", "{\"text\":\"Rule text\"}", 1, "Rule");
		return new OpenLesson(lesson, part, item);
	}

	/** Inserts an entry directly: the teacher of the course, STUDENT, created and updated at the given time. */
	protected UUID insertEntry(
			UUID studentId,
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID itemId,
			String text,
			String translation,
			String context,
			String sourceLanguage,
			String translationLanguage,
			Instant createdAt) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into vocabulary_entries (id, student_id, teacher_id, course_id, lesson_id, item_id, text,
				    translation, context, source_language, translation_language, added_by, created_at, updated_at)
				values (:id, :student, :teacher, :course, :lesson, :item, :text, :translation, :context, :source,
				    :target, 'STUDENT', :created, :created)
				""")
				.param("id", id)
				.param("student", studentId)
				.param("teacher", teacherId)
				.param("course", courseId)
				.param("lesson", lessonId)
				.param("item", itemId)
				.param("text", text)
				.param("translation", translation)
				.param("context", context)
				.param("source", sourceLanguage)
				.param("target", translationLanguage)
				.param("created", Timestamp.from(createdAt))
				.update();
		return id;
	}

	/** An entry with no source and no context, created at the clock time. */
	protected UUID insertEntry(
			UUID studentId,
			UUID teacherId,
			String text,
			String translation,
			String sourceLanguage,
			String translationLanguage) {
		return insertEntry(studentId, teacherId, null, null, null, text, translation, null, sourceLanguage,
				translationLanguage, Instant.now(clock));
	}

	/**
	 * Inserts a term directly, added by STUDENT, created and updated at the given time. {@code courseId} is null for a
	 * term of a deleted course; {@code termCourseId} is the course it was added for.
	 */
	protected UUID insertTerm(
			UUID studentId,
			UUID teacherId,
			UUID courseId,
			UUID termCourseId,
			UUID lessonId,
			UUID itemId,
			String text,
			String definition,
			String context,
			String sourceLanguage,
			Instant createdAt) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into vocabulary_entries (id, student_id, teacher_id, course_id, lesson_id, item_id, text,
				    translation, context, source_language, translation_language, added_by, created_at, updated_at,
				    kind, term_course_id)
				values (:id, :student, :teacher, :course, :lesson, :item, :text, :definition, :context, :source,
				    null, 'STUDENT', :created, :created, 'term', :termCourse)
				""")
				.param("id", id)
				.param("student", studentId)
				.param("teacher", teacherId)
				.param("course", courseId)
				.param("lesson", lessonId)
				.param("item", itemId)
				.param("text", text)
				.param("definition", definition)
				.param("context", context)
				.param("source", sourceLanguage)
				.param("created", Timestamp.from(createdAt))
				.param("termCourse", termCourseId)
				.update();
		return id;
	}

	/** A term of the course with no source and no context, created at the clock time. */
	protected UUID insertTerm(
			UUID studentId,
			UUID teacherId,
			UUID courseId,
			String text,
			String definition,
			String sourceLanguage) {
		return insertTerm(studentId, teacherId, courseId, courseId, null, null, text, definition, null,
				sourceLanguage, Instant.now(clock));
	}

	protected long countEntries(UUID studentId) {
		return jdbc.sql("select count(*) from vocabulary_entries where student_id = :student")
				.param("student", studentId)
				.query(Long.class)
				.single();
	}

	/** The stored texts of the student's entries, in order of their creation and id. */
	protected List<String> storedTexts(UUID studentId) {
		return jdbc.sql("select text from vocabulary_entries where student_id = :student order by created_at, id")
				.param("student", studentId)
				.query(String.class)
				.list();
	}

	/** GET of the list with query parameters given as name, value pairs. */
	protected static Response listEntries(TestClient client, String... namesAndValues) {
		return client.getWithQuery(PATH, namesAndValues);
	}

	/** The texts of the items of a list response, in the order returned. */
	protected static List<String> textsOf(Response response) {
		return response.jsonPath().getList("items.text");
	}

	/** The item of a list response with the given text. */
	protected static Map<String, Object> itemWithText(Response response, String text) {
		List<Map<String, Object>> items = response.jsonPath().getList("items");
		return items.stream().filter(item -> text.equals(item.get("text"))).findFirst().orElseThrow();
	}

	protected static Map<String, String> error(String field, String code) {
		return Map.of("field", field, "code", code);
	}

	/** 400 VALIDATION_FAILED with exactly the given errors and no-store left unchecked (the 400 comes from main). */
	@SafeVarargs
	protected static void assertValidationFailed(Response response, Map<String, String>... errors) {
		response.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		assertEquals(List.of(errors), response.jsonPath().getList("errors"));
	}

	/** A 409 problem with the code, no errors property and no-store. */
	protected static void assertConflict(Response response, String code) {
		response.then().statusCode(409)
				.body("code", equalTo(code))
				.body("$", not(hasKey("errors")))
				.header("Cache-Control", containsString("no-store"));
	}

	/** 201 with no-store, exactly the entry properties; returns the response for further checks. */
	protected static Response assertCreated(Response response) {
		response.then().statusCode(201).header("Cache-Control", containsString("no-store"));
		assertEquals(ENTRY_PROPERTIES, response.jsonPath().getMap("$").keySet());
		return response;
	}
}
