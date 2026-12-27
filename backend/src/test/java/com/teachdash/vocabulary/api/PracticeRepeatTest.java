package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static com.teachdash.support.EchoCheck.assertLogAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;
import java.util.stream.Stream;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.persistence.VocabularyPracticeRepository.KeptResult;
import com.teachdash.vocabulary.support.PracticeApiTest;

/** vocabulary R14: a repeated practice answer is counted once. */
class PracticeRepeatTest extends PracticeApiTest {

	private static final String LOCK_ENTRY = "select id from vocabulary_entries where id = ? for update";

	private static final String KEY = "3f2b8c1a-7d4e-4a9b-9c21-5e6f7a8b9c0d";
	private static final String KEY_2 = "a1c4e7f0-2b5d-4e8a-b3c6-9d0f1a2b3c4d";
	private static final String KEY_3 = "6d9e0f12-3a4b-4c5d-8e6f-708192a3b4c5";

	@Autowired
	private DataSource dataSource;

	private static Map<String, Object> json(Response response) {
		return response.jsonPath().getMap("$");
	}

	private static void assertSameBody(Response first, Response repeat) {
		assertEquals(json(first), json(repeat), "the body of the first call");
	}

	/** Lets time pass, so that a write of a later call differs from the stored {@code last_practised_at}. */
	private void later() {
		testClock().advance(Duration.ofMinutes(1));
	}

	@Test
	@DisplayName("[vocabulary/R14-S1] A repeat gets the first result and writes nothing")
	void aRepeatGetsTheFirstResultAndWritesNothing() {
		// given a ru student with a never practised "apple" and "pear" with streak 2, and an en student with "Ёлка"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID first = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(first, teacher, "apple", "яблоко");
		UUID pear = enRu(first, teacher, "pear", "груша");
		insertState(pear, 2, false, true, Instant.now(clock));
		UUID second = student(teacher, "Ben", "ben@example.com", "en");
		UUID fir = ruEn(second, teacher, "Ёлка", "fir tree");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient ben = loggedInAs("ben@example.com");

		// when each answer is posted with its own key, the states are made older, and each call is posted again
		Response appleFirst = answerKeyed(anna, apple, "TYPE", "apple", KEY);
		Response pearFirst = answerKeyed(anna, pear, "TYPE", "pear", KEY_2);
		Response firFirst = answerKeyed(ben, fir, "TYPE", "ель", KEY_3);
		jdbc.sql("update vocabulary_practice set last_practised_at = :at")
				.param("at", Timestamp.from(Instant.now(clock).minus(Duration.ofDays(1))))
				.update();
		List<State> appleBefore = states(apple);
		List<State> pearBefore = states(pear);
		List<State> firBefore = states(fir);
		Response appleRepeat = answerKeyed(anna, apple, "TYPE", "apple", KEY.toUpperCase(Locale.ROOT));
		Response pearRepeat = answerKeyed(anna, pear, "TYPE", "pear", KEY_2);
		Response firRepeat = answerKeyed(ben, fir, "TYPE", "ель", KEY_3);

		// then each repeat is the first result with no-store, and every stored state is unchanged
		assertAll(
				() -> assertAll("apple, the key in upper case",
						() -> assertResult(appleRepeat, true, "apple", 1, false),
						() -> assertSameBody(appleFirst, appleRepeat),
						() -> assertEquals(appleBefore, states(apple))),
				() -> assertAll("pear",
						() -> assertResult(pearRepeat, true, "pear", 3, true),
						() -> assertSameBody(pearFirst, pearRepeat),
						() -> assertEquals(pearBefore, states(pear))),
				() -> assertAll("Ёлка, a wrong answer",
						() -> assertResult(firRepeat, false, "Ёлка", 0, false),
						() -> assertSameBody(firFirst, firRepeat),
						() -> assertEquals(firBefore, states(fir))));
	}

	@Test
	@DisplayName("[vocabulary/R14-S2] A repeat gets the first result after the state has moved on")
	void aRepeatGetsTheFirstResultAfterTheStateHasMovedOn() {
		// given a student with a never practised entry
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(student, teacher, "apple", "яблоко");
		TestClient client = loggedInAs("anna@example.com");

		// when three right answers are posted, with K1, no key and K2, and then the first call again, each later
		Response first = answerKeyed(client, apple, "TYPE", "apple", KEY);
		later();
		answer(client, apple, "TYPE", "apple").then().statusCode(200);
		later();
		answerKeyed(client, apple, "TYPE", "apple", KEY_2).then().statusCode(200);
		List<State> afterThird = states(apple);
		later();
		Response repeat = answerKeyed(client, apple, "TYPE", "apple", KEY);

		// then the repeat is the first result, and the state stays that of the third call
		assertAll(
				() -> assertResult(repeat, true, "apple", 1, false),
				() -> assertSameBody(first, repeat),
				() -> assertEquals(3, afterThird.get(0).streak()),
				() -> assertTrue(afterThird.get(0).learned()),
				() -> assertEquals(afterThird, states(apple)));
	}

	@Test
	@DisplayName("[vocabulary/R14-S3] A key reused for another answer is refused")
	void aKeyReusedForAnotherAnswerIsRefused() {
		// given "apple", alone with its translation, answered right with K
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(student, teacher, "apple", "яблоко");
		TestClient client = loggedInAs("anna@example.com");
		Response first = answerKeyed(client, apple, "TYPE", "apple", KEY);
		assertResult(first, true, "apple", 1, false);
		List<State> counted = states(apple);
		later();

		// when the student posts four other answers with K, and then the first call again
		Response other = answerKeyed(client, apple, "TYPE", "banana", KEY);
		Response padded = answerKeyed(client, apple, "TYPE", "apple ", KEY);
		Response capital = answerKeyed(client, apple, "TYPE", "Apple", KEY);
		Response choose = answerKeyed(client, apple, "CHOOSE", "apple", KEY);
		Response repeat = answerKeyed(client, apple, "TYPE", "apple", KEY);

		// then the four are 409 REQUEST_ID_REUSED, and the last is the first result with the state of the first call
		assertAll(
				() -> assertAll("TYPE banana", () -> assertConflict(other, "REQUEST_ID_REUSED")),
				() -> assertAll("TYPE apple with a space", () -> assertConflict(padded, "REQUEST_ID_REUSED")),
				() -> assertAll("TYPE Apple", () -> assertConflict(capital, "REQUEST_ID_REUSED")),
				() -> assertAll("CHOOSE apple", () -> assertConflict(choose, "REQUEST_ID_REUSED")),
				() -> assertAll("the first call again",
						() -> assertResult(repeat, true, "apple", 1, false),
						() -> assertSameBody(first, repeat),
						() -> assertEquals(counted, states(apple))));

		// when a new key gets a Cyrillic answer, and later another one of the same length, so only the bytes differ
		later();
		Response cyrillic = answerKeyed(client, apple, "TYPE", "груша", KEY_2);
		cyrillic.then().statusCode(200);
		List<State> afterCyrillic = states(apple);
		later();
		Response otherCyrillic = answerKeyed(client, apple, "TYPE", "слива", KEY_2);

		// then it is refused, and the state stays that of the first Cyrillic answer
		assertAll("TYPE слива with the key of груша",
				() -> assertConflict(otherCyrillic, "REQUEST_ID_REUSED"),
				() -> assertEquals(afterCyrillic, states(apple)));
	}

	@Test
	@DisplayName("[vocabulary/R14-S4] Another key, another entry and no key are new answers")
	void anotherKeyAnotherEntryAndNoKeyAreNewAnswers() {
		// given a student with three never practised entries
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID a = enRu(student, teacher, "apple", "яблоко");
		UUID b = enRu(student, teacher, "pear", "груша");
		UUID c = enRu(student, teacher, "plum", "слива");
		TestClient client = loggedInAs("anna@example.com");

		// when A gets K1 and K2, B gets K1, C twice a null key, and then the first call to A again
		Response aFirst = answerKeyed(client, a, "TYPE", "apple", KEY);
		Response aSecond = answerKeyed(client, a, "TYPE", "apple", KEY_2);
		Response bFirst = answerKeyed(client, b, "TYPE", "pear", KEY);
		Response cFirst = answerKeyed(client, c, "TYPE", "plum", null);
		Response cSecond = answerKeyed(client, c, "TYPE", "plum", null);
		Response aRepeat = answerKeyed(client, a, "TYPE", "apple", KEY);

		// then each new answer counts, the repeat is the first result, and nothing is kept for C
		assertAll(
				() -> assertAll("A with K1", () -> assertResult(aFirst, true, "apple", 1, false)),
				() -> assertAll("A with K2", () -> assertResult(aSecond, true, "apple", 2, false)),
				() -> assertAll("B with K1", () -> assertResult(bFirst, true, "pear", 1, false)),
				() -> assertAll("C, first", () -> assertResult(cFirst, true, "plum", 1, false)),
				() -> assertAll("C, second", () -> assertResult(cSecond, true, "plum", 2, false)),
				() -> assertAll("the first call to A again",
						() -> assertResult(aRepeat, true, "apple", 1, false),
						() -> assertEquals(2, states(a).get(0).streak())),
				() -> assertAll("kept results of C", () -> assertEquals(Set.of(), keptKeys(c))));
	}

	/** A value sent as {@code requestId} and the code its error must have. */
	private record BadKey(
			Object value,
			String code) {
	}

	private static String withGroup(int group, UnaryOperator<String> change) {
		String[] groups = KEY.split("-");
		groups[group] = change.apply(groups[group]);
		return String.join("-", groups);
	}

	/** {@code KEY} with one defect of its 8-4-4-4-12 form each. */
	private static List<BadKey> oneDefectKeys() {
		List<String> keys = new ArrayList<>();
		for (int group = 0; group < 5; group++) {
			keys.add(withGroup(group, hex -> hex.substring(1)));
			keys.add(withGroup(group, hex -> hex + "0"));
		}
		// the last group with a "g" is among the values written out in the test
		for (int group = 0; group < 4; group++) {
			keys.add(withGroup(group, hex -> "g" + hex.substring(1)));
		}
		for (int hyphen : List.of(8, 13, 18, 23)) {
			keys.add(new StringBuilder(KEY).deleteCharAt(hyphen).toString());
		}
		return keys.stream().map(key -> new BadKey(key, "INVALID_FORMAT")).toList();
	}

	@Test
	@DisplayName("[vocabulary/R14-S5] Only the hyphenated hex form is a key")
	void onlyTheHyphenatedHexFormIsAKey() {
		// given a student with a never practised entry, and an unknown id
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(student, teacher, "apple", "яблоко");
		List<UUID> ids = List.of(apple, UUID.randomUUID());
		TestClient client = loggedInAs("anna@example.com");
		List<BadKey> bad = new ArrayList<>(List.of(
				new BadKey("", "INVALID_FORMAT"),
				new BadKey("xyz-secret", "INVALID_FORMAT"),
				new BadKey("1-1-1-1-1", "INVALID_FORMAT"),
				new BadKey(KEY.replace("-", ""), "INVALID_FORMAT"),
				new BadKey("{" + KEY + "}", "INVALID_FORMAT"),
				new BadKey(KEY + " ", "INVALID_FORMAT"),
				new BadKey(KEY.substring(0, KEY.length() - 1) + "g", "INVALID_FORMAT"),
				new BadKey(5, "INVALID_TYPE"),
				new BadKey(true, "INVALID_TYPE"),
				new BadKey(List.of("x"), "INVALID_TYPE"),
				new BadKey(Map.of(), "INVALID_TYPE")));
		bad.addAll(oneDefectKeys());

		// when the student posts each value to both ids, then a right answer with the nil key twice
		List<Executable> checks = new ArrayList<>();
		for (UUID id : ids) {
			for (BadKey one : bad) {
				Response response = answerKeyed(client, id, "TYPE", "apple", one.value());
				String label = (id.equals(apple) ? "own entry" : "unknown id") + ", requestId <" + one.value() + ">";
				checks.add(() -> assertAll(label, () -> {
					assertValidationFailed(response, error("requestId", one.code()));
					response.then().header("Cache-Control", containsString("no-store"));
					assertAbsent(response, "xyz-secret", "1-1-1-1-1");
				}));
			}
		}
		List<State> afterBad = states(apple);
		String nil = "00000000-0000-0000-0000-000000000000";
		Response nilFirst = answerKeyed(client, apple, "TYPE", "apple", nil);
		Response nilSecond = answerKeyed(client, apple, "TYPE", "apple", nil);

		// then every bad value is a 400 on requestId and changes nothing
		checks.add(() -> assertEquals(List.of(), afterBad, "the entry has no state"));
		// and the nil key is a key
		checks.add(() -> assertAll("nil key, first", () -> assertResult(nilFirst, true, "apple", 1, false)));
		checks.add(() -> assertAll("nil key, again", () -> assertResult(nilSecond, true, "apple", 1, false)));
		assertAll(checks);
	}

	@Test
	@DisplayName("[vocabulary/R14-S6] A rejected call leaves its key free")
	void aRejectedCallLeavesItsKeyFree() {
		// given a never practised "apple", alone in its pair
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(student, teacher, "apple", "яблоко");
		TestClient client = loggedInAs("anna@example.com");

		// when K is sent with a blank answer and a refused CHOOSE, and twice after there are 4 translations
		Response blank = answerKeyed(client, apple, "CHOOSE", "  ", KEY);
		Response refused = answerKeyed(client, apple, "CHOOSE", "яблоко", KEY);
		enRu(student, teacher, "pear", "груша");
		enRu(student, teacher, "plum", "слива");
		enRu(student, teacher, "fig", "инжир");
		Response counted = answerKeyed(client, apple, "CHOOSE", "яблоко", KEY);
		later();
		Response repeat = answerKeyed(client, apple, "CHOOSE", "яблоко", KEY);

		// then 400, 409, the counted result and the same again, with a stored streak of 1
		assertAll(
				() -> assertAll("blank answer", () -> blank.then().statusCode(400)),
				() -> assertAll("refused CHOOSE", () -> assertConflict(refused, "NOT_ENOUGH_ENTRIES")),
				() -> assertAll("counted", () -> assertResult(counted, true, "яблоко", 1, false)),
				() -> assertAll("repeat",
						() -> assertResult(repeat, true, "яблоко", 1, false),
						() -> assertSameBody(counted, repeat)),
				() -> assertEquals(1, states(apple).get(0).streak()));
	}

	@Test
	@DisplayName("[vocabulary/R14-S7] A CHOOSE retry is answered when the check would now refuse")
	void aChooseRetryIsAnsweredWhenTheCheckWouldNowRefuse() {
		// given four entries with different translations, and a right CHOOSE answer counted with K
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(student, teacher, "apple", "яблоко");
		UUID pear = enRu(student, teacher, "pear", "груша");
		enRu(student, teacher, "plum", "слива");
		enRu(student, teacher, "fig", "инжир");
		TestClient client = loggedInAs("anna@example.com");
		Response first = answerKeyed(client, apple, "CHOOSE", "яблоко", KEY);
		assertResult(first, true, "яблоко", 1, false);

		// when another of the four is deleted, the call is posted again, and then with no key
		client.delete(entryPath(pear)).then().statusCode(204);
		Response repeat = answerKeyed(client, apple, "CHOOSE", "яблоко", KEY);
		Response unmarked = answer(client, apple, "CHOOSE", "яблоко");

		// then the repeat is the first body, and the unmarked call is refused
		assertAll(
				() -> assertAll("repeat",
						() -> assertResult(repeat, true, "яблоко", 1, false),
						() -> assertSameBody(first, repeat)),
				() -> assertAll("no requestId", () -> assertConflict(unmarked, "NOT_ENOUGH_ENTRIES")));
	}

	@Test
	@DisplayName("[vocabulary/R14-S8] A kept result survives an edit and goes with the entry")
	void aKeptResultSurvivesAnEditAndGoesWithTheEntry() {
		// given a right answer to "apple" counted with K
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(student, teacher, "apple", "яблоко");
		TestClient client = loggedInAs("anna@example.com");
		assertResult(answerKeyed(client, apple, "TYPE", "apple", KEY), true, "apple", 1, false);
		List<State> counted = states(apple);
		later();

		// when the text is changed and the call repeated, then the entry is deleted and the call repeated
		client.patch(entryPath(apple), fields("text", "pear")).then().statusCode(200);
		Response edited = answerKeyed(client, apple, "TYPE", "apple", KEY);
		List<State> afterEdit = states(apple);
		Set<UUID> keptBeforeDelete = keptKeys(apple);
		Response deleted = client.delete(entryPath(apple));
		Response gone = answerKeyed(client, apple, "TYPE", "apple", KEY);

		// then the first repeat is the first result, and the delete takes the kept result with it
		assertAll(
				() -> assertAll("repeat after the edit",
						() -> assertResult(edited, true, "apple", 1, false),
						() -> assertEquals(counted, afterEdit)),
				() -> assertEquals(Set.of(UUID.fromString(KEY)), keptBeforeDelete, "kept before the delete"),
				() -> deleted.then().statusCode(204),
				() -> assertAll("repeat after the delete", () -> assertNotFound(gone)),
				() -> assertEquals(Set.of(), keptKeys(apple), "kept after the delete"));
	}

	@Test
	@DisplayName("[vocabulary/R14-S9] A key gives nothing of another student's entry")
	void aKeyGivesNothingOfAnotherStudentsEntry() {
		// given students X and Y of teacher A and Z of teacher B, Y's answer counted with K
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		student(teacherA, "Xenia", "x@example.com", "ru");
		UUID y = student(teacherA, "Yan", "y@example.com", "ru");
		student(teacherB, "Zoe", "z@example.com", "ru");
		UUID ys = enRu(y, teacherA, "pear", "груша");
		TestClient xClient = loggedInAs("x@example.com");
		TestClient yClient = loggedInAs("y@example.com");
		TestClient zClient = loggedInAs("z@example.com");
		Response first = answerKeyed(yClient, ys, "TYPE", "pear", KEY);
		assertResult(first, true, "pear", 1, false);
		List<State> counted = states(ys);
		later();

		// when X and Z post to Y's id the same call, and one with another answer, and then Y repeats
		List<Response> refused = List.of(
				answerKeyed(xClient, ys, "TYPE", "pear", KEY),
				answerKeyed(xClient, ys, "TYPE", "banana", KEY),
				answerKeyed(zClient, ys, "TYPE", "pear", KEY),
				answerKeyed(zClient, ys, "TYPE", "banana", KEY));
		Response repeat = answerKeyed(yClient, ys, "TYPE", "pear", KEY);

		// then all four are 404 without a word of Y, and Y's repeat is the first body with the state unchanged
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < refused.size(); i++) {
			Response response = refused.get(i);
			String label = "refused call " + i;
			checks.add(() -> assertAll(label, () -> assertNotFoundWithout(response, "pear", "груша")));
		}
		checks.add(() -> assertAll("Y's repeat",
				() -> assertResult(repeat, true, "pear", 1, false),
				() -> assertSameBody(first, repeat),
				() -> assertEquals(counted, states(ys))));
		assertAll(checks);
	}

	@Test
	@DisplayName("[vocabulary/R14-S10] The newest 10 keys of each entry are kept")
	void theNewestTenKeysOfEachEntryAreKept() {
		// given two never practised entries and a right answer to B counted with KB
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID a = enRu(student, teacher, "apple", "яблоко");
		UUID b = enRu(student, teacher, "pear", "груша");
		TestClient client = loggedInAs("anna@example.com");
		// K1 to K11: their order as UUIDs is neither the order of sending nor its reverse
		List<UUID> k = Stream.of("50", "30", "b0", "10", "90", "70", "f0", "20", "d0", "40", "a0")
				.map(head -> UUID.fromString(head + "000000-0000-4000-8000-000000000000"))
				.toList();
		UUID kb = UUID.fromString("80000000-0000-4000-8000-000000000000");
		Response bFirst = answerKeyed(client, b, "TYPE", "pear", kb.toString());
		assertResult(bFirst, true, "pear", 1, false);
		List<State> bCounted = states(b);
		later();

		// when A gets K1 to K10 right and K11 wrong, then the calls of K2, K1 and B are repeated
		List<Response> sent = new ArrayList<>();
		for (int i = 0; i < 10; i++) {
			sent.add(answerKeyed(client, a, "TYPE", "apple", k.get(i).toString()));
		}
		sent.add(answerKeyed(client, a, "TYPE", "banana", k.get(10).toString()));
		sent.forEach(response -> response.then().statusCode(200));
		Set<UUID> keptAfterEleven = keptKeys(a);
		Response second = answerKeyed(client, a, "TYPE", "apple", k.get(1).toString());
		List<State> afterSecond = states(a);
		Response again = answerKeyed(client, a, "TYPE", "apple", k.get(0).toString());
		List<State> afterAgain = states(a);
		Response bRepeat = answerKeyed(client, b, "TYPE", "pear", kb.toString());

		// then K2 is still kept, K1 is counted again and B's result is not pruned by A's
		List<UUID> newest = new ArrayList<>(k.subList(2, 11));
		newest.add(k.get(0));
		assertAll(
				() -> assertEquals(Set.copyOf(k.subList(1, 11)), keptAfterEleven, "kept of A after K11"),
				() -> assertAll("the repeat of K2",
						() -> assertResult(second, true, "apple", 2, false),
						() -> assertSameBody(sent.get(1), second),
						() -> assertEquals(0, afterSecond.get(0).streak())),
				() -> assertAll("the call of K1 again",
						() -> assertResult(again, true, "apple", 1, false),
						() -> assertEquals(1, afterAgain.get(0).streak())),
				() -> assertAll("the call to B",
						() -> assertResult(bRepeat, true, "pear", 1, false),
						() -> assertEquals(bCounted, states(b))),
				() -> assertEquals(Set.copyOf(newest), keptKeys(a), "kept of A at the end"),
				() -> assertEquals(Set.of(kb), keptKeys(b), "kept of B at the end"));

		// and when C is answered with KC, D with 10 keys, C with a second key, and then the call with KC again
		UUID c = enRu(student, teacher, "plum", "слива");
		UUID d = enRu(student, teacher, "fig", "инжир");
		String kc = UUID.randomUUID().toString();
		String kcNext = UUID.randomUUID().toString();
		Response cFirst = answerKeyed(client, c, "TYPE", "plum", kc);
		assertResult(cFirst, true, "plum", 1, false);
		for (int i = 0; i < 10; i++) {
			answerKeyed(client, d, "TYPE", "fig", UUID.randomUUID().toString()).then().statusCode(200);
		}
		answerKeyed(client, c, "TYPE", "plum", kcNext).then().statusCode(200);
		List<State> cCounted = states(c);
		later();
		Response cRepeat = answerKeyed(client, c, "TYPE", "plum", kc);

		// then the keys of D have pushed none of C's out: the repeat is the first result and nothing is counted
		assertAll("the call to C again",
				() -> assertResult(cRepeat, true, "plum", 1, false),
				() -> assertSameBody(cFirst, cRepeat),
				() -> assertEquals(cCounted, states(c)),
				() -> assertEquals(Set.of(UUID.fromString(kc), UUID.fromString(kcNext)), keptKeys(c)));
	}

	private Held twoBehindTheEntry(String run, UUID entry, String text, TestClient client, String firstKey,
			String secondKey) throws Exception {
		TestClient one = client.snapshot();
		TestClient two = client.snapshot();
		return HeldRace.behind(dataSource, jdbc, run, LOCK_ENTRY, entry,
				() -> answerKeyed(one, entry, "TYPE", text, firstKey),
				() -> answerKeyed(two, entry, "TYPE", text, secondKey));
	}

	@Test
	@DisplayName("[vocabulary/R14-S11] The same answer twice at the same moment counts once")
	void theSameAnswerTwiceAtTheSameMomentCountsOnce() throws Exception {
		// given a never practised entry, and for the second run an entry with streak 1
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID fresh = enRu(student, teacher, "apple", "яблоко");
		UUID practised = enRu(student, teacher, "pear", "груша");
		insertState(practised, 1, false, true, Instant.now(clock));
		TestClient client = loggedInAs("anna@example.com");
		later();

		// when in each run two identical answers with one key wait behind the held row, which is then released
		Held never = twoBehindTheEntry("never practised", fresh, "apple", client, KEY, KEY);
		Held once = twoBehindTheEntry("streak 1", practised, "pear", client, KEY, KEY);

		// then both are the same 200, and the stored streak moved once
		assertAll(
				() -> never.assertQueued(),
				() -> once.assertQueued(),
				() -> assertCountedOnce(never, fresh, "apple", 1),
				() -> assertCountedOnce(once, practised, "pear", 2));
	}

	private void assertCountedOnce(Held held, UUID entry, String text, int streak) {
		assertAll(held.run(),
				() -> assertResult(held.first(), true, text, streak, false),
				() -> assertResult(held.second(), true, text, streak, false),
				() -> assertSameBody(held.first(), held.second()),
				() -> assertEquals(streak, states(entry).get(0).streak()));
	}

	@Test
	@DisplayName("[vocabulary/R14-S12] Two keys at the same moment both count")
	void twoKeysAtTheSameMomentBothCount() throws Exception {
		// given a never practised entry
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID apple = enRu(student, teacher, "apple", "яблоко");
		TestClient client = loggedInAs("anna@example.com");

		// when two answers with different keys wait behind the held row, and then each is posted again
		Held held = twoBehindTheEntry("two keys", apple, "apple", client, KEY, KEY_2);
		List<State> counted = states(apple);
		later();
		Response firstAgain = answerKeyed(client, apple, "TYPE", "apple", KEY);
		Response secondAgain = answerKeyed(client, apple, "TYPE", "apple", KEY_2);

		// then both are 200 with the streaks 1 and 2
		held.assertQueued();
		assertAll(
				() -> held.first().then().statusCode(200),
				() -> held.second().then().statusCode(200),
				() -> assertEquals(List.of(1, 2),
						Stream.of(held.first(), held.second())
								.map(response -> response.jsonPath().<Integer>get("streak"))
								.sorted(Comparator.nullsFirst(Comparator.naturalOrder()))
								.toList()),
				() -> assertEquals(List.of(2), counted.stream().map(State::streak).toList()),
				// and each call posted again gets its own first body, and nothing is counted
				() -> assertAll("K1 again", () -> assertSameBody(held.first(), firstAgain)),
				() -> assertAll("K2 again", () -> assertSameBody(held.second(), secondAgain)),
				() -> assertEquals(counted, states(apple)));
	}

	@Test
	@DisplayName("[vocabulary/R14-S13] No answer is stored, and a repeat logs no word")
	void noAnswerIsStoredAndARepeatLogsNoWord() {
		// given an entry with distinctive words and the log captured
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		String text = "Zq-Text-5511";
		String translation = "Жq-Перевод-6611";
		UUID entry = enRu(student, teacher, text, translation);
		String wrong = "Zq-Wrong-Ответ-3321";
		String other = "Zq-Other-Ответ-4421";
		TestClient client = loggedInAs("anna@example.com");

		try (LogCapture logs = new LogCapture()) {
			LoggerFactory.getLogger(PracticeRepeatTest.class).info("capture-marker-R14-S13");

			// when a wrong answer is posted with K, the same call again, and another answer with K
			Response first = answerKeyed(client, entry, "TYPE", wrong, KEY);
			Response repeat = answerKeyed(client, entry, "TYPE", wrong, KEY);
			Response reused = answerKeyed(client, entry, "TYPE", other, KEY);
			String log = logs.text();

			// then one result is kept, with the first answer in no column
			first.then().statusCode(200);
			repeat.then().statusCode(200);
			long rows = jdbc.sql("select count(*) from vocabulary_practice_results").query(Long.class).single();
			List<String> columns = jdbc.sql("""
					select c.value from vocabulary_practice_results r, jsonb_each_text(to_jsonb(r)) c
					""").query(String.class).list();
			assertAll(
					() -> assertEquals(1, rows, "kept results"),
					() -> assertStoredNowhere(columns, wrong),
					() -> assertFalse(new KeptResult(new byte[32], false, text, 0, false).toString().contains(text),
							"the toString of a kept result holds the expected word"),
					// and the log and the 409 body hold no word
					() -> assertTrue(log.contains("capture-marker-R14-S13"), "the log output is not captured"),
					() -> assertLogAbsent(log.toLowerCase(Locale.ROOT),
							lowerCase(text, translation, wrong, other)),
					() -> assertAll("another answer with K",
							() -> assertConflict(reused, "REQUEST_ID_REUSED"),
							() -> assertAbsent(reused, text, translation, wrong, other)));
		}
	}

	private static String[] lowerCase(String... values) {
		return Stream.of(values).map(value -> value.toLowerCase(Locale.ROOT)).toArray(String[]::new);
	}

	/** No column holds the value or its lower-case form, as text or as the hex of its UTF-8 bytes. */
	private static void assertStoredNowhere(List<String> columns, String value) {
		String stored = String.join("\n", columns).toLowerCase(Locale.ROOT);
		for (String form : List.of(value, value.toLowerCase(Locale.ROOT))) {
			String hex = HexFormat.of().formatHex(form.getBytes(StandardCharsets.UTF_8));
			assertTrue(!stored.contains(form.toLowerCase(Locale.ROOT)) && !stored.contains(hex),
					"a column of the kept result holds the answer");
		}
	}
}
