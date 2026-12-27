package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.PracticeApiTest;

/** vocabulary R13: a student practises terms by course. */
class PracticeTermsTest extends PracticeApiTest {

	private static final Set<String> TERM_BATCH_PROPERTIES = Set.of("mode", "groups", "groupId", "tasks");

	private static final Set<String> WORD_BATCH_PROPERTIES = Set.of("mode", "sourceLanguage", "translationLanguage",
			"pairs", "tasks");

	private static Executable labelled(String label, Executable check) {
		return () -> assertAll(label, check);
	}

	private static Response termBatch(TestClient client, String mode, String... namesAndValues) {
		List<String> parameters = new ArrayList<>(List.of("mode", mode, "kind", "TERM"));
		parameters.addAll(List.of(namesAndValues));
		return batch(client, parameters.toArray(String[]::new));
	}

	/** 200 with no-store and exactly the properties of a term batch. */
	private static Response assertTermBatch(Response response) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals(TERM_BATCH_PROPERTIES, response.jsonPath().getMap("$").keySet(), response.asString());
		return response;
	}

	private static List<Map<String, Object>> groups(Response response) {
		return response.jsonPath().getList("groups");
	}

	private static List<Map<String, Object>> tasks(Response response) {
		return response.jsonPath().getList("tasks");
	}

	private static String groupId(Response response) {
		return response.jsonPath().getString("groupId");
	}

	@SuppressWarnings("unchecked")
	private static List<String> options(Map<String, Object> task) {
		return (List<String>) task.get("options");
	}

	private static Map<String, Object> group(Object groupId, UUID courseId, String title, int total, int learned) {
		Map<String, Object> group = new LinkedHashMap<>();
		group.put("groupId", groupId);
		group.put("course", courseId == null ? null : Map.of("id", courseId.toString(), "title", title));
		group.put("total", total);
		group.put("learned", learned);
		return group;
	}

	/** The groupId of the group of the course; it must be there, as later steps use it. */
	private static String groupIdOf(Response response, UUID courseId) {
		assertTermBatch(response);
		for (Map<String, Object> group : groups(response)) {
			Object course = group.get("course");
			if (course instanceof Map<?, ?> map && courseId.toString().equals(map.get("id"))) {
				String id = (String) group.get("groupId");
				assertNotNull(id, "the group has no groupId: " + response.asString());
				return id;
			}
		}
		throw new AssertionError("no group of the course: " + response.asString());
	}

	private static void assertUuid(String id) {
		assertNotNull(id);
		assertEquals(id, UUID.fromString(id).toString());
	}

	private static int count(String text, String part) {
		return text.split(java.util.regex.Pattern.quote(part), -1).length - 1;
	}

	private UUID term(UUID student, UUID teacher, UUID course, String text, String definition, String language,
			Instant createdAt) {
		return insertTerm(student, teacher, course, course, null, null, text, definition, null, language, createdAt);
	}

	@Test
	@DisplayName("[vocabulary/R13-S1] A term batch has the exact shape for each mode")
	void aTermBatchHasTheExactShapeForEachMode() {
		// given a student with four terms of "Физика" and one of "Maths", newest first in the order listed
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID student = assignedStudent(teacher, physics, "Анна", "anna@example.com", "ru");
		assignCourse(maths, student);
		Instant now = Instant.now(clock);
		List<String> texts = List.of("Сила", "Масса", "Ёж", "Путь");
		List<String> definitions = List.of("F = m·a", "мера инертности", "зверь с иглами", "s = v·t");
		List<UUID> ids = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			ids.add(term(student, teacher, physics, texts.get(i), definitions.get(i), "ru", now.minusSeconds(i)));
		}
		term(student, teacher, maths, "set", "a collection", "en", now.minusSeconds(10));
		TestClient client = loggedInAs("anna@example.com");

		// when the student gets CHOOSE and TYPE batches of terms, one with bad language parameters
		Response choose = termBatch(client, "CHOOSE", "sourceLanguage", "eng", "translationLanguage", "r1");
		Response type = termBatch(client, "TYPE");

		// then each has exactly the properties, the groups "Физика" then "Maths" and the groupId of "Физика"
		assertTermBatch(choose);
		assertTermBatch(type);
		assertEquals("CHOOSE", choose.jsonPath().getString("mode"));
		assertEquals("TYPE", type.jsonPath().getString("mode"));
		String physicsGroup = groupIdOf(type, physics);
		String mathsGroup = groupIdOf(type, maths);
		assertUuid(physicsGroup);
		assertUuid(mathsGroup);
		assertNotEquals(physicsGroup, mathsGroup);
		assertNotEquals(physics.toString(), physicsGroup);
		assertNotEquals(maths.toString(), mathsGroup);
		for (Response response : List.of(choose, type)) {
			assertEquals(List.of(group(physicsGroup, physics, "Физика", 4, 0),
					group(mathsGroup, maths, "Maths", 1, 0)), groups(response));
			assertEquals(physicsGroup, groupId(response));
			// no body holds a course id other than in course
			assertEquals(1, count(response.asString(), physics.toString()));
			assertEquals(1, count(response.asString(), maths.toString()));
			assertAbsent(response, "a collection", "\"set\"");
		}
		// and the CHOOSE tasks have the term and the four definitions, the TYPE tasks the definition only
		assertEquals(4, tasks(choose).size());
		assertEquals(4, tasks(type).size());
		for (int i = 0; i < 4; i++) {
			Map<String, Object> chosen = tasks(choose).get(i);
			assertEquals(Set.of("entryId", "prompt", "options"), chosen.keySet());
			assertEquals(ids.get(i).toString(), chosen.get("entryId"));
			assertEquals(texts.get(i), chosen.get("prompt"));
			assertEquals(4, options(chosen).size());
			assertEquals(Set.copyOf(definitions), Set.copyOf(options(chosen)));
			assertEquals(Map.of("entryId", ids.get(i).toString(), "prompt", definitions.get(i)), tasks(type).get(i));
		}
	}

	@Test
	@DisplayName("[vocabulary/R13-S2] Terms of two courses never mix in options or in the count of four")
	void termsOfTwoCoursesNeverMix() {
		// given "Химия" with three definitions and "Biology" with six others, "моль" in both
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID chemistry = createCourse(teacher, "Химия", "ru", null);
		UUID biology = createCourse(teacher, "Biology", "ru", null);
		UUID student = assignedStudent(teacher, chemistry, "Анна", "anna@example.com", "ru");
		assignCourse(biology, student);
		Instant now = Instant.now(clock);
		UUID chemistryMole = term(student, teacher, chemistry, "моль", "единица количества вещества", "ru", now);
		term(student, teacher, chemistry, "атом", "мельчайшая частица элемента", "ru", now.minusSeconds(1));
		term(student, teacher, chemistry, "ион", "заряженная частица", "ru", now.minusSeconds(2));
		UUID biologyMole = term(student, teacher, biology, "моль", "бабочка, гусеницы которой едят шерсть", "ru",
				now.minusSeconds(3));
		List<String> biologyDefinitions = new ArrayList<>(List.of("бабочка, гусеницы которой едят шерсть"));
		int second = 4;
		for (String[] pair : new String[][] {
				{ "клетка", "единица живого" }, { "ядро", "хранит ДНК" }, { "гриб", "не растение" },
				{ "лист", "орган фотосинтеза" }, { "корень", "всасывает воду" } }) {
			term(student, teacher, biology, pair[0], pair[1], "ru", now.minusSeconds(second++));
			biologyDefinitions.add(pair[1]);
		}
		// and a second student with a term of "Химия" with a fourth definition
		UUID boris = assignedStudent(teacher, chemistry, "Борис", "boris@example.com", "ru");
		term(boris, teacher, chemistry, "валентность", "способность образовывать связи", "ru", now);
		TestClient client = loggedInAs("anna@example.com");
		Response groups = termBatch(client, "TYPE");
		String chemistryGroup = groupIdOf(groups, chemistry);
		String biologyGroup = groupIdOf(groups, biology);

		// when the student gets CHOOSE batches, answers both "моль", and gets 50 batches of one for "Biology"
		Response chemistryBatch = termBatch(client, "CHOOSE", "groupId", chemistryGroup);
		Response biologyBatch = termBatch(client, "CHOOSE", "groupId", biologyGroup);
		Response chemistryChoose = answer(client, chemistryMole, "CHOOSE", "единица количества вещества");
		List<State> chemistryStates = states(chemistryMole);
		Set<UUID> chemistryKept = keptKeys(chemistryMole);
		long stored = countEntries(student);
		Response biologyChoose = answer(client, biologyMole, "CHOOSE", "бабочка, гусеницы которой едят шерсть");
		Response chemistryType = answer(client, chemistryMole, "TYPE", "моль");
		List<Response> batches = new ArrayList<>();
		for (int i = 0; i < 50; i++) {
			batches.add(termBatch(client, "CHOOSE", "groupId", biologyGroup, "size", "1"));
		}

		// then "Химия" is 409 for the batch and for the answer, and nothing changes
		assertAll(
				labelled("batch of Химия", () -> assertConflict(chemistryBatch, "NOT_ENOUGH_ENTRIES")),
				labelled("answer of Химия", () -> assertConflict(chemistryChoose, "NOT_ENOUGH_ENTRIES")),
				labelled("nothing changed", () -> {
					assertEquals(List.of(), chemistryStates);
					assertEquals(Set.of(), chemistryKept);
					assertEquals(9, stored);
				}),
				labelled("TYPE answer of Химия", () -> assertResult(chemistryType, true, "моль", 1, false)),
				labelled("batch of Biology", () -> assertTermBatch(biologyBatch)),
				labelled("answer of Biology", () -> assertResult(biologyChoose, true,
						"бабочка, гусеницы которой едят шерсть", 1, false)),
				labelled("50 batches", () -> {
					for (Response response : batches) {
						assertTermBatch(response);
						assertEquals(1, tasks(response).size());
						List<String> options = options(tasks(response).get(0));
						assertEquals(4, options.size());
						assertTrue(biologyDefinitions.containsAll(options), "a definition of Химия in " + options);
					}
				}));
	}

	/** A group of R13-S3: its course and its four terms with their definitions and entry ids. */
	private record Terms(
			UUID course,
			List<String> texts,
			List<String> definitions,
			List<UUID> ids) {
	}

	private Terms fourTerms(UUID student, UUID teacher, UUID course, String language, String... textsAndDefinitions) {
		Terms terms = new Terms(course, new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
		for (int i = 0; i < textsAndDefinitions.length; i += 2) {
			terms.texts().add(textsAndDefinitions[i]);
			terms.definitions().add(textsAndDefinitions[i + 1]);
			terms.ids().add(term(student, teacher, course, textsAndDefinitions[i], textsAndDefinitions[i + 1],
					language, Instant.now(clock)));
		}
		return terms;
	}

	private static int learnedOf(Response response, String groupId) {
		for (Map<String, Object> group : groups(response)) {
			if (groupId.equals(group.get("groupId"))) {
				return (Integer) group.get("learned");
			}
		}
		return -1;
	}

	@Test
	@DisplayName("[vocabulary/R13-S3] The groups of deleted and unassigned courses stay apart and keep their id")
	void theGroupsOfDeletedAndUnassignedCoursesStayApart() {
		// given three courses with no target language with four terms each, "set" in two of them
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID sets = createCourse(teacher, "Sets", "en", null);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, maths, "Анна", "anna@example.com", "ru");
		assignCourse(sets, student);
		assignCourse(physics, student);
		Terms inMaths = fourTerms(student, teacher, maths, "en", "set", "a collection", "map", "a relation",
				"prime", "only two divisors", "limit", "the value approached");
		Terms inSets = fourTerms(student, teacher, sets, "en", "set", "distinct elements", "union", "either of two",
				"subset", "all of it is inside", "empty", "no elements");
		Terms inPhysics = fourTerms(student, teacher, physics, "ru", "Сила", "F = m·a", "Масса",
				"мера инертности", "Путь", "s = v·t", "Ёж", "зверь с иглами");
		// the answered term of Maths is one step from learned, so that counting a refused answer would show
		insertState(inMaths.ids().get(0), 1, false, true, Instant.now(clock));
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient client = loggedInAs("anna@example.com");
		Response before = termBatch(client, "TYPE");
		List<Terms> all = List.of(inMaths, inSets, inPhysics);
		Map<UUID, String> groupIds = new HashMap<>();
		for (Terms terms : all) {
			groupIds.put(terms.course(), groupIdOf(before, terms.course()));
		}

		// when two courses are deleted and the third unassigned, and the student practises each group
		assertEquals(204, teacherClient.delete("/api/teacher/courses/" + maths).statusCode());
		assertEquals(204, teacherClient.delete("/api/teacher/courses/" + sets).statusCode());
		jdbc.sql("delete from course_assignments where course_id = :course and student_id = :student")
				.param("course", physics)
				.param("student", student)
				.update();
		Response afterDeletion = termBatch(client, "TYPE");
		Map<Terms, Response> typed = new LinkedHashMap<>();
		Map<Terms, Response> chosen = new LinkedHashMap<>();
		Map<Terms, Response> right = new LinkedHashMap<>();
		Map<Terms, Response> wrong = new LinkedHashMap<>();
		for (Terms terms : all) {
			typed.put(terms, termBatch(client, "TYPE", "groupId", groupIds.get(terms.course())));
			chosen.put(terms, termBatch(client, "CHOOSE", "groupId", groupIds.get(terms.course())));
			right.put(terms, answer(client, terms.ids().get(0), "CHOOSE", terms.definitions().get(0)));
			wrong.put(terms, answer(client, terms.ids().get(1), "CHOOSE", terms.definitions().get(2)));
		}
		Response deleted = client.delete(entryPath(inMaths.ids().get(3)));
		UUID answered = inMaths.ids().get(0);
		List<State> stateBefore = states(answered);
		Response groupBefore = termBatch(client, "TYPE");
		Response refused = answer(client, answered, "CHOOSE", inMaths.definitions().get(0));
		List<State> stateAfter = states(answered);
		Response groupAfter = termBatch(client, "TYPE");
		assignCourse(physics, student);
		Response assigned = termBatch(client, "TYPE", "groupId", groupIds.get(physics));
		Response again = add(client, physics, "Сила", "другое определение");

		// then
		List<Executable> checks = new ArrayList<>();
		checks.add(labelled("three groups", () -> {
			assertTermBatch(afterDeletion);
			assertEquals(3, groups(afterDeletion).size(), afterDeletion.asString());
			Set<Object> ids = new HashSet<>();
			for (Map<String, Object> group : groups(afterDeletion)) {
				assertNull(group.get("course"));
				assertEquals(4, group.get("total"));
				ids.add(group.get("groupId"));
			}
			assertEquals(Set.copyOf(groupIds.values()), ids);
			groupIds.forEach((course, id) -> assertNotEquals(course.toString(), id));
		}));
		checks.add(labelled("no title", () -> {
			List<Response> responses = new ArrayList<>(List.of(afterDeletion, groupBefore, refused, groupAfter));
			for (Map<Terms, Response> map : List.of(typed, chosen, right, wrong)) {
				responses.addAll(map.values());
			}
			for (Response response : responses) {
				assertAbsent(response, "Физика");
			}
		}));
		int number = 0;
		for (Terms terms : all) {
			String name = "group " + ++number;
			Set<String> ids = new HashSet<>(terms.ids().stream().map(UUID::toString).toList());
			checks.add(labelled(name + ", TYPE batch", () -> {
				Response response = assertTermBatch(typed.get(terms));
				assertEquals(groupIds.get(terms.course()), groupId(response));
				assertEquals(4, tasks(response).size());
				assertEquals(ids, new HashSet<>(response.jsonPath().<String>getList("tasks.entryId")));
				assertEquals(Set.copyOf(terms.definitions()),
						new HashSet<>(response.jsonPath().<String>getList("tasks.prompt")));
			}));
			checks.add(labelled(name + ", CHOOSE batch", () -> {
				Response response = assertTermBatch(chosen.get(terms));
				assertEquals(4, tasks(response).size());
				assertEquals(ids, new HashSet<>(response.jsonPath().<String>getList("tasks.entryId")));
				assertEquals(Set.copyOf(terms.texts()),
						new HashSet<>(response.jsonPath().<String>getList("tasks.prompt")));
			}));
			checks.add(labelled(name + ", options", () -> {
				Response response = assertTermBatch(chosen.get(terms));
				for (Map<String, Object> task : tasks(response)) {
					assertEquals(4, options(task).size());
					assertEquals(Set.copyOf(terms.definitions()), Set.copyOf(options(task)));
				}
			}));
			checks.add(labelled(name + ", right answer", () -> {
				right.get(terms).then().statusCode(200);
				assertTrue(right.get(terms).jsonPath().getBoolean("correct"));
			}));
			checks.add(labelled(name + ", wrong answer", () -> {
				wrong.get(terms).then().statusCode(200);
				assertFalse(wrong.get(terms).jsonPath().getBoolean("correct"));
			}));
		}
		checks.add(labelled("409 after the deletion of a term", () -> {
			assertEquals(204, deleted.statusCode());
			assertConflict(refused, "NOT_ENOUGH_ENTRIES");
		}));
		checks.add(labelled("nothing counted", () -> {
			assertEquals(1, stateBefore.size());
			assertEquals(2, stateBefore.get(0).streak());
			assertEquals(stateBefore, stateAfter);
			assertTermBatch(groupBefore);
			assertTermBatch(groupAfter);
			assertEquals(0, learnedOf(groupBefore, groupIds.get(maths)));
			assertEquals(0, learnedOf(groupAfter, groupIds.get(maths)));
		}));
		checks.add(labelled("assigned again", () -> {
			assertEquals(groupIds.get(physics), groupIdOf(assigned, physics));
			assertEquals(groupIds.get(physics), groupId(assigned));
			assertEquals(List.of(Map.of("id", physics.toString(), "title", "Физика")), groups(assigned).stream()
					.filter(group -> groupIds.get(physics).equals(group.get("groupId")))
					.map(group -> group.get("course"))
					.toList());
		}));
		checks.add(labelled("Сила again", () -> assertConflict(again, "DUPLICATE_ENTRY")));
		assertAll(checks);
	}

	private static UUID derived(UUID student, UUID course) {
		return UUID.nameUUIDFromBytes((student + ":" + course).getBytes(StandardCharsets.UTF_8));
	}

	/** The order in which a hash map would give the courses, by the given key of each. */
	private static List<UUID> hashOrder(List<UUID> courses, Function<UUID, UUID> key) {
		Map<UUID, UUID> map = new HashMap<>();
		courses.forEach(course -> map.put(key.apply(course), course));
		return List.copyOf(map.values());
	}

	/**
	 * Four course ids, chosen by the derivation of design.md, so that the order of the first three by groupId as text
	 * differs from every order a wrong tie-break would give, and the fourth is last as text. No assertion depends on
	 * the derivation.
	 */
	private static List<UUID> coursesForTieOrder(UUID student) {
		Function<UUID, UUID> group = course -> derived(student, course);
		while (true) {
			List<UUID> three = List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
			UUID fourth = UUID.randomUUID();
			List<UUID> byText = three.stream()
					.sorted(Comparator.comparing(course -> group.apply(course).toString()))
					.toList();
			List<List<UUID>> wrong = List.of(
					three,
					three.reversed(),
					three.stream().sorted(Comparator.comparing(group)).toList(),
					three.stream().sorted(Comparator.comparing(UUID::toString)).toList(),
					three.stream().sorted().toList(),
					hashOrder(three, Function.identity()),
					hashOrder(three, group));
			boolean fourthLast = three.stream()
					.allMatch(course -> group.apply(course).toString().compareTo(group.apply(fourth).toString()) < 0);
			if (fourthLast && !wrong.contains(byText)) {
				return List.of(three.get(0), three.get(1), three.get(2), fourth);
			}
		}
	}

	@Test
	@DisplayName("[vocabulary/R13-S4] With no groupId the fullest group is served, and a named group is used")
	void withNoGroupIdTheFullestGroupIsServed() {
		// given three groups of one learned term with equal createdAt, an older fourth of two, and another's term in one of the three
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Анна", "anna@example.com", "ru");
		List<UUID> courses = coursesForTieOrder(student);
		List<String> titles = List.of("Физика", "Maths", "Химия", "Biology");
		Instant now = Instant.now(clock);
		int entry = 0;
		for (int i = 0; i < 4; i++) {
			createCourse(courses.get(i), teacher, titles.get(i), "ru", null, now);
			assignCourse(courses.get(i), student);
			for (int n = 0; n < (i == 3 ? 2 : 1); n++) {
				UUID id = withId(term(student, teacher, courses.get(i), "термин " + n, "определение " + n, "ru",
						i == 3 ? now.minusSeconds(100) : now),
						"00000000-0000-4000-8000-00000000000" + ++entry);
				insertState(id, 3, true, true, now);
			}
		}
		UUID other = student(teacher, "Ben", "ben@example.com", "en");
		// the other student's course is one of the three equal ones
		UUID otherCourse = courses.get(0);
		assignCourse(otherCourse, other);
		term(other, teacher, otherCourse, "набор", "собрание предметов", "ru", now);
		TestClient client = loggedInAs("anna@example.com");
		String otherGroup = groupIdOf(termBatch(loggedInAs("ben@example.com"), "TYPE"), otherCourse);

		// when the student gets batches with no, an empty, an own, another's, an unknown and two bad groupIds
		Response none = termBatch(client, "TYPE");
		Response empty = termBatch(client, "TYPE", "groupId", "");
		String named = groupIdOf(none, courses.get(1));
		Response own = termBatch(client, "TYPE", "groupId", named);
		Response foreign = termBatch(client, "TYPE", "groupId", otherGroup);
		String unknown = UUID.randomUUID().toString();
		Response missing = termBatch(client, "TYPE", "groupId", unknown);
		Response bad = termBatch(client, "TYPE", "groupId", "abc");
		Response shortened = termBatch(client, "TYPE", "groupId", "1-1-1-1-1");

		// then the first two serve the fourth group and list it first, the equal ones by groupId as text
		String fourth = groupIdOf(none, courses.get(3));
		List<String> three = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			three.add(groupIdOf(none, courses.get(i)));
		}
		List<String> expected = new ArrayList<>(List.of(fourth));
		expected.addAll(three.stream().sorted().toList());
		for (Response response : List.of(none, empty)) {
			assertTermBatch(response);
			assertEquals(expected, response.jsonPath().getList("groups.groupId"));
			assertEquals(group(fourth, courses.get(3), "Biology", 2, 2), groups(response).get(0));
			assertEquals(fourth, groupId(response));
			assertEquals(List.of(), tasks(response));
		}
		// and the named group is served, another's and an unknown one are echoed with no tasks
		assertFalse(expected.contains(otherGroup), "the other student's groupId is one of the student's");
		for (var sent : Map.of(named, own, otherGroup, foreign, unknown, missing).entrySet()) {
			assertTermBatch(sent.getValue());
			assertEquals(sent.getKey(), groupId(sent.getValue()));
			assertEquals(groups(none), groups(sent.getValue()));
			assertEquals(List.of(), tasks(sent.getValue()));
		}
		// and the bad ones are 400 on groupId
		assertAll(
				labelled("abc", () -> assertValidationFailed(bad, error("groupId", "INVALID_FORMAT"))),
				labelled("1-1-1-1-1", () -> assertValidationFailed(shortened, error("groupId", "INVALID_FORMAT"))));
	}

	@Test
	@DisplayName("[vocabulary/R13-S5] The newest term breaks a tie, and words and terms do not mix")
	void theNewestTermBreaksATie() {
		// given a student with one term in "Физика" and a newer one in "Maths", and a second with a word only
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Анна", "anna@example.com", "ru");
		// the newer group has the groupId that is later as text, chosen by the derivation of design.md
		UUID physics = UUID.randomUUID();
		UUID maths = UUID.randomUUID();
		while (derived(student, maths).toString().compareTo(derived(student, physics).toString()) < 0) {
			maths = UUID.randomUUID();
		}
		Instant now = Instant.now(clock);
		createCourse(physics, teacher, "Физика", "ru", null, now);
		createCourse(maths, teacher, "Maths", "en", null, now);
		assignCourse(physics, student);
		assignCourse(maths, student);
		UUID force = term(student, teacher, physics, "Сила", "F = m·a", "ru", now.minusSeconds(100));
		UUID set = term(student, teacher, maths, "set", "a collection", "en", now);
		// the older term comes first in the order the entries are read in
		insertState(force, 1, false, true, now.minusSeconds(50));
		insertState(set, 1, false, true, now);
		UUID words = student(teacher, "Ben", "ben@example.com", "ru");
		enRu(words, teacher, "apple", "яблоко");
		TestClient client = loggedInAs("anna@example.com");
		TestClient ben = loggedInAs("ben@example.com");

		// when the first gets batches with and without kind, and the second batches of terms
		Response terms = termBatch(client, "TYPE");
		Response plain = batch(client, "mode", "TYPE");
		Response none = termBatch(ben, "TYPE");
		String unknown = UUID.randomUUID().toString();
		Response namedUnknown = termBatch(ben, "TYPE", "groupId", unknown);

		// then "Maths" is served, the batch with no kind holds no term, and the second student has no group
		UUID newer = maths;
		assertAll(
				labelled("newest", () -> {
					String mathsGroup = groupIdOf(terms, newer);
					assertEquals(mathsGroup, groupId(terms));
					assertEquals(mathsGroup, groups(terms).get(0).get("groupId"));
					assertEquals(List.of(set.toString()), terms.jsonPath().getList("tasks.entryId"));
				}),
				labelled("no kind", () -> {
					plain.then().statusCode(200);
					assertEquals(WORD_BATCH_PROPERTIES, plain.jsonPath().getMap("$").keySet());
					assertEquals(List.of(), plain.jsonPath().getList("pairs"));
					assertNull(plain.jsonPath().getString("sourceLanguage"));
					assertNull(plain.jsonPath().getString("translationLanguage"));
					assertEquals(List.of(), tasks(plain));
				}),
				labelled("words only, no groupId", () -> {
					assertTermBatch(none);
					assertEquals(List.of(), groups(none));
					assertNull(groupId(none));
					assertEquals(List.of(), tasks(none));
				}),
				labelled("words only, a groupId", () -> {
					assertTermBatch(namedUnknown);
					assertEquals(List.of(), groups(namedUnknown));
					assertEquals(unknown, groupId(namedUnknown));
					assertEquals(List.of(), tasks(namedUnknown));
				}));
	}

	@Test
	@DisplayName("[vocabulary/R13-S6] Term answers are checked in both modes, right and wrong, and a repeat counts once")
	void termAnswersAreCheckedInBothModes() {
		// given a student with four terms of a Russian course and four of an English one
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID student = assignedStudent(teacher, physics, "Анна", "anna@example.com", "ru");
		assignCourse(maths, student);
		Terms inPhysics = fourTerms(student, teacher, physics, "ru", "P", "мощность", "Ёмкость", "C = q/U",
				"Сила", "F = m·a", "Путь", "s = v·t");
		Terms inMaths = fourTerms(student, teacher, maths, "en", "set", "a collection", "map", "a relation",
				"prime", "only two divisors", "limit", "the value approached");
		UUID p = inPhysics.ids().get(0);
		UUID capacity = inPhysics.ids().get(1);
		UUID set = inMaths.ids().get(0);
		UUID map = inMaths.ids().get(1);
		TestClient client = loggedInAs("anna@example.com");
		UUID requestId = UUID.randomUUID();

		// when the student answers, and repeats the last call with its requestId
		Response typedP = answer(client, p, "TYPE", "p");
		Response typedCapacity = answer(client, capacity, "TYPE", "емкость.");
		Response typedWrong = answer(client, p, "TYPE", "сила");
		Response chosenRight = answer(client, p, "CHOOSE", "мощность");
		Response chosenWrong = answer(client, p, "CHOOSE", "C = q/U");
		Response typedEnglish = answer(client, set, "TYPE", "set");
		Response chosenEnglish = answerKeyed(client, map, "CHOOSE", "a relation", requestId.toString());
		List<State> counted = states(map);
		Response repeated = answerKeyed(client, map, "CHOOSE", "a relation", requestId.toString());

		// then every response has exactly the four properties, with these values
		assertAll(
				labelled("TYPE p", () -> assertResult(typedP, true, "P", 1, false)),
				labelled("TYPE емкость.", () -> assertResult(typedCapacity, true, "Ёмкость", 1, false)),
				labelled("TYPE сила", () -> assertResult(typedWrong, false, "P", 0, false)),
				labelled("CHOOSE right", () -> assertResult(chosenRight, true, "мощность", 1, false)),
				labelled("CHOOSE wrong", () -> assertResult(chosenWrong, false, "мощность", 0, false)),
				labelled("TYPE en", () -> assertResult(typedEnglish, true, "set", 1, false)),
				labelled("CHOOSE en", () -> assertResult(chosenEnglish, true, "a relation", 1, false)),
				// and the repeat gets the first body and counts nothing
				labelled("repeat", () -> {
					assertResult(repeated, true, "a relation", 1, false);
					assertEquals(chosenEnglish.asString(), repeated.asString());
					assertEquals(1, counted.size());
					assertEquals(counted, states(map));
					assertEquals(1, states(map).get(0).streak());
					assertEquals(Set.of(requestId), keptKeys(map));
				}));
	}

	@Test
	@DisplayName("[vocabulary/R13-S7] The kind parameter of practice")
	void theKindParameterOfPractice() {
		// given a student with four words of one pair and four older terms of one course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, course, "Анна", "anna@example.com", "ru");
		Instant now = Instant.now(clock);
		List<UUID> words = new ArrayList<>();
		int i = 0;
		for (String[] pair : new String[][] {
				{ "apple", "яблоко" }, { "pear", "груша" }, { "plum", "слива" }, { "fig", "инжир" } }) {
			words.add(entry(student, teacher, pair[0], pair[1], "en", "ru", now.minusSeconds(i++)));
		}
		for (String[] pair : new String[][] {
				{ "Сила", "F = m·a" }, { "Масса", "мера инертности" }, { "Путь", "s = v·t" },
				{ "Ёж", "зверь с иглами" } }) {
			term(student, teacher, course, pair[0], pair[1], "ru", now.minusSeconds(100 + i++));
		}
		TestClient client = loggedInAs("anna@example.com");

		// when the student gets TYPE batches with each kind
		Response blank = batch(client, "mode", "TYPE", "kind", "");
		Response word = batch(client, "mode", "TYPE", "kind", "WORD");
		Response withGroup = batch(client, "mode", "TYPE", "kind", "WORD", "groupId", "abc");
		List<Response> bad = new ArrayList<>();
		for (String kind : List.of("ALL", "term", "секрет")) {
			bad.add(batch(client, "mode", "TYPE", "kind", kind));
		}
		Response twice = batch(client, "kind", "ALL", "sourceLanguage", "eng", "groupId", "abc");

		// then "" and "WORD" give the words only, the others are 400 on kind
		List<Executable> checks = new ArrayList<>();
		for (var sent : List.of(Map.entry("kind empty", blank), Map.entry("WORD", word),
				Map.entry("WORD with groupId", withGroup))) {
			checks.add(labelled(sent.getKey(), () -> {
				Response response = sent.getValue();
				response.then().statusCode(200);
				assertEquals(WORD_BATCH_PROPERTIES, response.jsonPath().getMap("$").keySet());
				assertEquals(List.of(Map.of("sourceLanguage", "en", "translationLanguage", "ru", "total", 4,
						"learned", 0)), response.jsonPath().getList("pairs"));
				assertEquals(words.stream().map(UUID::toString).toList(),
						response.jsonPath().getList("tasks.entryId"));
			}));
		}
		for (int n = 0; n < bad.size(); n++) {
			Response response = bad.get(n);
			checks.add(labelled("unknown kind " + n, () -> {
				assertValidationFailed(response, error("kind", "INVALID_FORMAT"));
				assertAbsent(response, "секрет");
			}));
		}
		checks.add(labelled("kind and no mode", () -> {
			assertValidationFailed(twice, error("kind", "INVALID_FORMAT"), error("mode", "REQUIRED"));
			assertAbsent(twice, "секрет");
		}));
		assertAll(checks);
	}
}
