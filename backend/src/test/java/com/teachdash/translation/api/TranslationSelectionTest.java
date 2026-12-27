package com.teachdash.translation.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.translation.support.TranslationApiTest;

/** translation R1: only words of an item the caller may read are translated. */
class TranslationSelectionTest extends TranslationApiTest {

	private static final String SENTENCE = "I like green apples.";

	@Value("${teachdash.llm.model:}")
	private String model;

	/** A student with a native language of ru, and an open theory item of an en/en course. */
	private record Scene(
			UUID teacherId,
			Item item,
			TestClient student,
			TestClient teacher) {
	}

	private Scene scene(String title, String type, String payload) {
		UUID teacherId = teacher("teacher@example.com", "ru");
		UUID course = createCourse(teacherId, "English", "en", "en");
		Item item = item(teacherId, course, type, title, payload);
		UUID studentId = student(teacherId, "Anna Smith", "anna@example.com", "ru");
		open(item, studentId);
		return new Scene(teacherId, item, loggedInAs("anna@example.com"), loggedInAs("teacher@example.com"));
	}

	private Scene theoryScene(String text) {
		return scene(null, "theory", theory(text));
	}

	private void willAnswer(int times) {
		for (int i = 0; i < times; i++) {
			llm.willAnswer("перевод", 1, 1);
		}
	}

	/**
	 * A live cache entry of an en to ru request with already clean values, so that a refused request is refused even
	 * when the cache holds its translation.
	 */
	private void seedCache(String selection, String context) {
		insertCached(expectedKey("en", "ru", model, selection, context), "cached", Instant.now(clock));
	}

	private static void assertTranslated(Response response) {
		response.then().statusCode(200);
	}

	private static Map<String, String> error(String field, String code) {
		return Map.of("field", field, "code", code);
	}

	@SafeVarargs
	private static void assertInvalid(Response response, Map<String, String>... errors) {
		response.then().statusCode(400)
				.body("code", equalTo("VALIDATION_FAILED"))
				.body("errors", equalTo(List.of(errors)));
	}

	private static void assertTranslation(Response response, String translation, String source, String target) {
		response.then().statusCode(200).header("Cache-Control", equalTo("no-store"));
		assertEquals(Map.of("translation", translation, "sourceLanguage", source, "targetLanguage", target),
				response.jsonPath().getMap("$"));
	}

	@Test
	@DisplayName("[translation/R1-S1] A student and a teacher get a translation of an item's words")
	void aStudentAndATeacherGetATranslationOfAnItemsWords() {
		// given
		Scene scene = scene("Fruit", "theory", theory(SENTENCE));
		UUID other = teacher("other@example.com", "en");
		UUID russian = createCourse(other, "Russian", "ru", "ru");
		Item russianItem = item(other, russian, "theory", null, theory("Я люблю зелёные яблоки."));
		TestClient otherTeacher = loggedInAs("other@example.com");
		llm.willAnswer("зелёные яблоки", 1, 1);
		llm.willAnswer("apples", 1, 1);

		// when
		Response anna = translate(scene.student(), scene.item().studentPath(), "green apples", SENTENCE);
		Response teacher = translate(scene.teacher(), scene.item().teacherPath(), "green apples", SENTENCE);
		Response russianAnswer = translate(otherTeacher, russianItem.teacherPath(), "яблоки",
				"Я люблю зелёные яблоки.");

		// then
		assertTranslation(anna, "зелёные яблоки", "en", "ru");
		assertTranslation(teacher, "зелёные яблоки", "en", "ru");
		assertTranslation(russianAnswer, "apples", "ru", "en");
	}

	@Test
	@DisplayName("[translation/R1-S2] CSRF, session and role are checked before anything else")
	void csrfSessionAndRoleAreCheckedBeforeAnythingElse() {
		// given
		Scene scene = theoryScene(SENTENCE);
		createAdmin("admin@example.com", "admin-password-1");
		TestClient admin = loggedInAs("admin@example.com");
		llm.willAnswer("яблоки", 1, 1);
		llm.willAnswer("яблоки", 1, 1);
		String studentPath = scene.item().studentPath();
		String teacherPath = scene.item().teacherPath();
		Map<String, Object> body = body("apples", SENTENCE);

		// when
		List<Response> noCsrf = List.of(
				loggedInAs("anna@example.com").withoutCsrfHeader().post(studentPath, body),
				loggedInAs("teacher@example.com").withoutCsrfHeader().post(teacherPath, body),
				newClient().withoutCsrfHeader().post(studentPath, body),
				newClient().withoutCsrfHeader().post(teacherPath, body));
		List<Response> noSession = List.of(
				newClient().post(studentPath, body),
				newClient().post(teacherPath, body));
		List<Response> wrongRole = List.of(
				scene.teacher().post(studentPath, body),
				admin.post(studentPath, body),
				scene.student().post(teacherPath, body),
				admin.post(teacherPath, body));
		int callsOfRefused = llm.requests().size();
		Response student = scene.student().post(studentPath, body);
		Response teacher = scene.teacher().post(teacherPath, body);

		// then
		noCsrf.forEach(response -> response.then().statusCode(403).body("code", equalTo("CSRF_INVALID")));
		noSession.forEach(TranslationSelectionTest::assertUnauthenticated);
		wrongRole.forEach(TranslationSelectionTest::assertForbidden);
		assertEquals(0, callsOfRefused);
		assertTranslated(student);
		assertTranslated(teacher);
	}

	@Test
	@DisplayName("[translation/R1-S3] A malformed id is 404 before the body, and a bad body is 400")
	void aMalformedIdIs404BeforeTheBodyAndABadBodyIs400() {
		// given
		Scene scene = theoryScene(SENTENCE);
		Item item = scene.item();
		llm.willAnswer("яблоки", 1, 1);
		llm.willAnswer("яблоки", 1, 1);

		// when
		List<Response> malformedIds = List.of(
				scene.student().post(studentPath("abc", item.lessonId(), item.itemId()), "{"),
				scene.student().post(studentPath(item.courseId(), "abc", item.itemId()), "{"),
				scene.student().post(studentPath(item.courseId(), item.lessonId(), "abc"), "{"),
				scene.teacher().post(teacherPath("abc", item.lessonId(), item.partId(), item.itemId()), "{"),
				scene.teacher().post(teacherPath(item.courseId(), "abc", item.partId(), item.itemId()), "{"),
				scene.teacher().post(teacherPath(item.courseId(), item.lessonId(), "abc", item.itemId()), "{"),
				scene.teacher().post(teacherPath(item.courseId(), item.lessonId(), item.partId(), "abc"), "{"));
		List<Response> unreadable = new ArrayList<>();
		List<Response> empty = new ArrayList<>();
		for (Map.Entry<TestClient, String> caller : Map.of(
				scene.student(), item.studentPath(), scene.teacher(), item.teacherPath()).entrySet()) {
			unreadable.add(caller.getKey().post(caller.getValue(), "{"));
			unreadable.add(caller.getKey().post(caller.getValue()));
			empty.add(caller.getKey().post(caller.getValue(), "{}"));
			empty.add(caller.getKey().post(caller.getValue(), body(null, null)));
			empty.add(caller.getKey().post(caller.getValue(), body(" ", " \n ")));
		}
		int callsOfRefused = llm.requests().size();
		Response student = translate(scene.student(), item.studentPath(), "apples", SENTENCE);
		Response teacher = translate(scene.teacher(), item.teacherPath(), "apples", SENTENCE);

		// then
		malformedIds.forEach(response -> response.then().statusCode(404).body("code", equalTo("NOT_FOUND")));
		unreadable.forEach(response -> response.then().statusCode(400).body("code", equalTo("MALFORMED_REQUEST")));
		empty.forEach(response -> assertInvalid(response,
				error("context", "REQUIRED"), error("selection", "REQUIRED")));
		assertEquals(0, callsOfRefused);
		assertTranslated(student);
		assertTranslated(teacher);
	}

	private static String numbered(int count) {
		return IntStream.rangeClosed(1, count).mapToObj(i -> "n" + i).collect(Collectors.joining(" "));
	}

	@Test
	@DisplayName("[translation/R1-S4] Lengths of selection and context have borders")
	void lengthsOfSelectionAndContextHaveBorders() {
		// given: letters outside the basic plane take two UTF-16 units each
		String astral = "\uD835\uDD52";
		String longest = astral.repeat(50);
		String tooLong = longest + "a";
		String contextWord = "\uD835\uDD53".repeat(298) + "b";
		String context600 = "n1 " + contextWord;
		String context601 = context600 + "b";
		String run = "z".repeat(10000);
		assertEquals(100, longest.length());
		assertEquals(600, context600.length());
		Scene scene = theoryScene(String.join("\n", numbered(121), longest, tooLong, context600, run));
		TestClient student = scene.student();
		String path = scene.item().studentPath();
		willAnswer(10);

		// when
		Response tenWords = translate(student, path, numbered(10), numbered(10));
		Response hundredUnits = translate(student, path, longest, longest);
		Response sixHundredUnits = translate(student, path, "n1", context600);
		Response hundredTwentyWords = translate(student, path, "n1", numbered(120));
		Response hundredUnitsAsSent = translate(student, path, "n1" + "\u00AD".repeat(98), "n1 n2");
		Response withTheLongRun = translate(student, path, "n2", "n1 n2");
		int callsBeforeRefusals = llm.requests().size();

		Response elevenWords = translate(student, path, numbered(11), numbered(11));
		Response hundredOneUnits = translate(student, path, tooLong, tooLong);
		Response sixHundredOneUnits = translate(student, path, "n1", context601);
		Response hundredTwentyOneWords = translate(student, path, "n1", numbered(121));
		Response longRunContext = translate(student, path, "n1", run);
		Response selectionOfPunctuation = translate(student, path, "?!\u2026", "n1 n2");
		Response contextOfPunctuation = translate(student, path, "n1", "?!\u2026");
		Response hundredOneUnitsAsSent = translate(student, path, "n1" + "\u00AD".repeat(99), "n1 n2");
		Response sixHundredOneUnitsAsSent = translate(student, path, "n1", "n1" + "\u00AD".repeat(599));
		Response longPunctuation = translate(student, path, "!".repeat(101), "n1 n2");
		Response longPunctuationContext = translate(student, path, "n1", "!".repeat(601));
		Response bothTooLong = translate(student, path, numbered(11), context601);
		Response missingAndTooShort = translate(student, path, null, "?!");
		Response tooShortAndMissing = student.post(path, Map.of("selection", "?!"));
		Response blankAndTooLong = translate(student, path, " ", numbered(121));
		// a red heart with its variation selector, and marks that show nothing
		Response selectionOfEmoji = translate(student, path, "\u2764\uFE0F", "n1 n2");
		Response selectionOfInvisible = translate(student, path, "\u034F\u180B\u180F\uDB40\uDD00", "n1 n2");
		// the other ends of the removed ranges
		Response selectionOfRangeEnds = translate(student, path, "\uFE00\u180D\uDB40\uDDEF", "n1 n2");
		int callsOfRefused = llm.requests().size() - callsBeforeRefusals;

		// then
		assertTranslated(tenWords);
		assertTranslated(hundredUnits);
		assertTranslated(sixHundredUnits);
		assertTranslated(hundredTwentyWords);
		assertTranslated(hundredUnitsAsSent);
		assertTranslated(withTheLongRun);
		assertInvalid(elevenWords, error("selection", "TOO_LONG"));
		assertInvalid(hundredOneUnits, error("selection", "TOO_LONG"));
		assertInvalid(sixHundredOneUnits, error("context", "TOO_LONG"));
		assertInvalid(hundredTwentyOneWords, error("context", "TOO_LONG"));
		assertInvalid(longRunContext, error("context", "TOO_LONG"));
		assertInvalid(selectionOfPunctuation, error("selection", "TOO_SHORT"));
		assertInvalid(contextOfPunctuation, error("context", "TOO_SHORT"));
		assertAll(
				() -> assertInvalid(selectionOfEmoji, error("selection", "TOO_SHORT")),
				() -> assertInvalid(selectionOfInvisible, error("selection", "TOO_SHORT")),
				() -> assertInvalid(selectionOfRangeEnds, error("selection", "TOO_SHORT")));
		assertInvalid(hundredOneUnitsAsSent, error("selection", "TOO_LONG"));
		assertInvalid(sixHundredOneUnitsAsSent, error("context", "TOO_LONG"));
		assertInvalid(longPunctuation, error("selection", "TOO_LONG"));
		assertInvalid(longPunctuationContext, error("context", "TOO_LONG"));
		assertInvalid(bothTooLong, error("context", "TOO_LONG"), error("selection", "TOO_LONG"));
		assertInvalid(missingAndTooShort, error("context", "TOO_SHORT"), error("selection", "REQUIRED"));
		assertInvalid(tooShortAndMissing, error("context", "REQUIRED"), error("selection", "TOO_SHORT"));
		assertInvalid(blankAndTooLong, error("context", "TOO_LONG"), error("selection", "REQUIRED"));
		assertEquals(0, callsOfRefused);
	}

	@Test
	@DisplayName("[translation/R1-S5] A word keeps inner apostrophes, hyphens and stress marks, and comparison ignores "
			+ "form and case")
	void aWordKeepsInnerApostrophesHyphensAndStressMarks() {
		// given
		String english = "Don't tell my mother-in-law: it\u2019s 'our' caf\u00E9, and never mine.";
		String russian = "\u041C\u043E\u043B\u043E\u043A\u043E\u0301 \u0432 \u0441\u0442\u0430\u043A\u0430\u043D\u0435.";
		String milk = "\u043C\u043E\u043B\u043E\u043A\u043E\u0301";
		Scene scene = theoryScene(english);
		Item second = sibling(scene.item(), "theory", null,
				theory(russian + "\n\nexam\u00ADple\n\nRoom 12 is open.\n\nfiance\u00AD\u0301"));
		TestClient student = scene.student();
		String first = scene.item().studentPath();
		willAnswer(13);
		// a format character between a letter and its mark: composed only if NFC is applied after it is removed
		String split = "e\u00AD\u0301";
		// invisible marks inside words: U+034F, U+FE0F, U+180B and U+E0100
		Item marked = sibling(scene.item(), "theory", null,
				theory("gar\u034Fden wal\uFE0Fnut li\u180Bly ro\uDB40\uDD00se"));
		String plain = "garden walnut lily rose";

		// when
		List<Response> accepted = List.of(
				translate(student, first, "don't", english),
				translate(student, first, "mother-in-law", english),
				translate(student, first, "it\u2019s", english),
				translate(student, first, "our", english),
				translate(student, first, "CAFE\u0301", english),
				translate(student, second.studentPath(), milk, russian),
				translate(student, first, "Don't tell my mother-in-law it\u2019s our caf\u00E9 and never mine",
						english),
				translate(student, second.studentPath(), "example", "example"),
				translate(student, second.studentPath(), "exam\u2060ple", "exam\u00ADple"),
				translate(student, second.studentPath(), "12", "Room 12 is open."),
				translate(student, first, "caf" + split, english),
				translate(student, first, "caf\u00E9", english.replace("\u00E9", split)),
				translate(student, second.studentPath(), "fianc\u00E9", "fianc\u00E9"));
		willAnswer(4);
		List<Response> withoutTheMarks = List.of(
				translate(student, marked.studentPath(), "garden", plain),
				translate(student, marked.studentPath(), "walnut", plain),
				translate(student, marked.studentPath(), "lily", plain),
				translate(student, marked.studentPath(), "rose", plain));
		int callsBeforeRefusals = llm.requests().size();
		Response don = translate(student, first, "don", english);
		Response mother = translate(student, first, "mother", english);
		Response noStress = translate(student, second.studentPath(), "\u043C\u043E\u043B\u043E\u043A\u043E", russian);
		Response otherNumber = translate(student, second.studentPath(), "open", "Room 13 is open.");
		int callsOfRefused = llm.requests().size() - callsBeforeRefusals;

		// then
		accepted.forEach(TranslationSelectionTest::assertTranslated);
		withoutTheMarks.forEach(TranslationSelectionTest::assertTranslated);
		assertInvalid(don, error("selection", "NOT_IN_ITEM"));
		assertInvalid(mother, error("selection", "NOT_IN_ITEM"));
		assertInvalid(noStress, error("selection", "NOT_IN_ITEM"));
		assertInvalid(otherNumber, error("context", "NOT_IN_ITEM"));
		assertEquals(0, callsOfRefused);
	}

	@Test
	@DisplayName("[translation/R1-S6] The selection must be a contiguous run of the context words")
	void theSelectionMustBeAContiguousRunOfTheContextWords() {
		// given
		Scene scene = theoryScene("one two three");
		Item item = scene.item();
		String unknown = studentPath(item.courseId(), item.lessonId(), UUID.randomUUID());
		willAnswer(1);

		// when
		List<Response> refused = new ArrayList<>();
		for (String path : List.of(item.studentPath(), unknown)) {
			for (String selection : List.of("one three", "two one", "four")) {
				refused.add(translate(scene.student(), path, selection, "one two three"));
			}
		}
		int callsOfRefused = llm.requests().size();
		Response accepted = translate(scene.student(), item.studentPath(), "two three", "one two three");

		// then
		refused.forEach(response -> assertInvalid(response, error("selection", "NOT_IN_ITEM")));
		assertEquals(0, callsOfRefused);
		assertTranslated(accepted);
	}

	@Test
	@DisplayName("[translation/R1-S7] The rendered text of a block matches the stored Markdown")
	void theRenderedTextOfABlockMatchesTheStoredMarkdown() {
		// given
		Scene scene = theoryScene(
				"## Go\n\n**Run** [home](https://example.com/a-b) &amp; _rest_,\nthen sleep.");
		String path = scene.item().studentPath();
		willAnswer(2);

		// when
		Response rendered = translate(scene.student(), path, "rest", "Go Run home & rest, then sleep.");
		Response words = translate(scene.student(), path, "rest", "run rest sleep");

		// then
		assertTranslated(rendered);
		assertTranslated(words);
	}

	/** A request that must be refused; the label names the case in a failure. */
	private record Refusal(
			String label,
			TestClient client,
			String path,
			String selection,
			String context) {
	}

	@Test
	@DisplayName("[translation/R1-S8] A context that is not in one string of the item is refused")
	void aContextThatIsNotInOneStringOfTheItemIsRefused() {
		// given
		Scene scene = scene(null, "true-false", "{\"allowNotStated\":false,\"statements\":["
				+ "{\"text\":\"The cat sits.\",\"answer\":\"true\"},{\"text\":\"The dog runs.\",\"answer\":\"false\"}]}");
		Item statements = scene.item();
		Item marked = sibling(statements, "theory", null, theory("un*break*able [home](https://zqaddress.example) "
				+ "![pic](https://zqimage.example/p.png) snake_case 2*3"));
		Item audio = sibling(statements, "audio", "Listen", "{\"mediaId\":\"" + AUDIO_MEDIA_ID
				+ "\",\"script\":\"Se*cre*t narration\",\"scriptHidden\":true}");
		Item gapFill = sibling(statements, "gap-fill", "Fill",
				"{\"segments\":[{\"type\":\"text\",\"text\":\"We go to \"},"
						+ "{\"type\":\"gap\",\"answers\":[\"**sch**ool\"]}]}");
		TestClient student = scene.student();
		List<Refusal> refusals = List.of(
				new Refusal("two statements", student, statements.studentPath(), "cat", "The cat sits. The dog runs."),
				new Refusal("wrong order", student, statements.studentPath(), "cat", "sits cat The"),
				new Refusal("extra word", student, statements.studentPath(), "cat", "The cat sits quietly."),
				new Refusal("hidden script", student, audio.studentPath(), "Secret", "Secret narration"),
				new Refusal("gap answer", student, gapFill.studentPath(), "school", "school"),
				new Refusal("link address", student, marked.studentPath(), "unbreakable", "unbreakable zqaddress"),
				new Refusal("image address", student, marked.studentPath(), "unbreakable", "unbreakable zqimage"),
				new Refusal("underscore", student, marked.studentPath(), "snakecase", "snakecase"),
				new Refusal("digits", student, marked.studentPath(), "23", "23"),
				new Refusal("hidden script, teacher", scene.teacher(), audio.teacherPath(), "Secret",
						"Secret narration"));
		willAnswer(2);
		refusals.stream()
				.map(refusal -> List.of(refusal.selection(), refusal.context()))
				.distinct()
				.forEach(pair -> seedCache(pair.get(0), pair.get(1)));

		// when
		List<Response> refused = refusals.stream()
				.map(refusal -> translate(refusal.client(), refusal.path(), refusal.selection(), refusal.context()))
				.toList();
		int callsOfRefused = llm.requests().size();
		List<Response> accepted = List.of(
				translate(student, statements.studentPath(), "cat", "The cat sits."),
				translate(student, statements.studentPath(), "dog", "The dog runs."));

		// then
		assertAll(IntStream.range(0, refusals.size()).mapToObj(i -> () -> {
			String label = refusals.get(i).label();
			Response response = refused.get(i);
			assertAll(label,
					() -> assertEquals(400, response.statusCode(), label + ": " + response.asString()),
					() -> assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code"), label),
					() -> assertEquals(List.of(error("context", "NOT_IN_ITEM")),
							response.jsonPath().getList("errors"), label));
		}));
		assertEquals(0, callsOfRefused);
		accepted.forEach(TranslationSelectionTest::assertTranslated);
	}

	/** A request for words that are the whole context. */
	private record Words(
			Item item,
			String words) {
	}

	@Test
	@DisplayName("[translation/R1-S9] The student view and the item title are translatable, technical values and "
			+ "hidden text are not")
	void theStudentViewAndTheItemTitleAreTranslatable() {
		// given
		UUID teacherId = teacher("teacher@example.com", "ru");
		UUID course = createCourse(teacherId, "English", "en", "en");
		UUID lesson = createLesson(teacherId, course, "Zqlessontitle", 1);
		UUID part = createPart(teacherId, lesson, "Zqparttitle", 1);
		Item link = new Item(teacherId, course, lesson, part, createItem(teacherId, part, "link",
				"{\"url\":\"https://zqurlhost.example.com/zqurlpath\",\"title\":\"Grammar page\","
						+ "\"note\":\"Read the second chapter\"}",
				1, "Useful resource"));
		Item video = sibling(link, "video", "Clip",
				"{\"url\":\"https://youtu.be/dQw4w9WgXcQ\",\"title\":\"Watch this\"}");
		Item wordlist = sibling(link, "wordlist", "Words",
				"{\"translationLanguage\":\"ru\",\"words\":[{\"word\":\"apple\",\"translation\":\"\u044F\u0431\u043B\u043E\u043A\u043E\"}]}");
		Item hiddenAudio = sibling(link, "audio", "Listen", "{\"mediaId\":\"" + AUDIO_MEDIA_ID
				+ "\",\"script\":\"Secret narration\",\"scriptHidden\":true}");
		Item shownAudio = sibling(link, "audio", "Listen again", "{\"mediaId\":\"" + AUDIO_MEDIA_ID
				+ "\",\"script\":\"Open narration\",\"scriptHidden\":false}");
		Item embed = sibling(link, "embed", "Exercise",
				"{\"url\":\"https://learningapps.org/watch?app=pn9r7abc5\",\"title\":\"Practice board\"}");
		Item reorder = sibling(link, "reorder", "Order",
				"{\"mode\":\"words\",\"entries\":[{\"units\":[\"one\",\"two\",\"three\"],\"hint\":\"count\"}]}");
		Item gapFill = sibling(link, "gap-fill", "Fill",
				"{\"segments\":[{\"type\":\"text\",\"text\":\"We walk to \"},{\"type\":\"gap\",\"answers\":[\"school\"]},"
						+ "{\"type\":\"text\",\"text\":\" every day.\"}]}");
		UUID studentId = student(teacherId, "Anna Smith", "anna@example.com", "ru");
		open(link, studentId);
		List<Words> translatable = List.of(
				new Words(link, "Useful resource"),
				new Words(link, "Read the second chapter"),
				new Words(wordlist, "apple"),
				new Words(wordlist, "\u044F\u0431\u043B\u043E\u043A\u043E"),
				new Words(shownAudio, "Open narration"),
				new Words(gapFill, "We walk to"));
		List<Words> hidden = List.of(
				new Words(link, "zqurlpath"),
				new Words(link, "note"),
				new Words(video, "youtube"),
				new Words(video, "dQw4w9WgXcQ"),
				new Words(embed, "learningapps"),
				new Words(embed, "pn9r7abc5"),
				new Words(wordlist, "ru"),
				new Words(reorder, "words"),
				new Words(gapFill, "gap"),
				new Words(gapFill, "school"),
				new Words(hiddenAudio, "Secret narration"),
				new Words(link, "Zqlessontitle"),
				new Words(link, "Zqparttitle"));
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("teacher@example.com");
		willAnswer(translatable.size());
		hidden.forEach(words -> seedCache(words.words(), words.words()));

		// when
		List<Response> accepted = new ArrayList<>();
		for (Words words : translatable) {
			accepted.add(translate(student, words.item().studentPath(), words.words(), words.words()));
			accepted.add(translate(teacher, words.item().teacherPath(), words.words(), words.words()));
		}
		int callsBeforeRefusals = llm.requests().size();
		List<Response> refused = new ArrayList<>();
		for (Words words : hidden) {
			refused.add(translate(student, words.item().studentPath(), words.words(), words.words()));
			refused.add(translate(teacher, words.item().teacherPath(), words.words(), words.words()));
		}
		int callsOfRefused = llm.requests().size() - callsBeforeRefusals;

		// then
		accepted.forEach(TranslationSelectionTest::assertTranslated);
		refused.forEach(response -> assertInvalid(response, error("context", "NOT_IN_ITEM")));
		assertEquals(0, callsOfRefused);
	}

	/** 404 as for a hidden lesson, and nothing of the item in the body. */
	private static void assertItemHidden(Response response) {
		assertHidden(response);
		assertFalse(response.asString().contains("Zqtitle"), response.asString());
		assertFalse(response.asString().contains("Zqbody"), response.asString());
	}

	private static final String HIDDEN_CONTEXT = "Zqbody private words";

	@Test
	@DisplayName("[translation/R1-S10] A student gets 404 for any item that is not open to them")
	void aStudentGets404ForAnyItemThatIsNotOpenToThem() {
		// given
		UUID teacherId = teacher("teacher@example.com", "ru");
		UUID course = createCourse(teacherId, "English", "en", "en");
		UUID secondCourse = createCourse(teacherId, "English 2", "en", "en");
		Item first = item(teacherId, course, "theory", "Zqtitle", theory(HIDDEN_CONTEXT));
		Item second = item(teacherId, course, "theory", "Zqtitle", theory(HIDDEN_CONTEXT));
		Item closed = item(teacherId, course, "theory", "Zqtitle", theory(HIDDEN_CONTEXT));
		Item elsewhere = item(teacherId, secondCourse, "theory", "Zqtitle", theory(HIDDEN_CONTEXT));
		UUID anna = student(teacherId, "Anna Smith", "anna@example.com", "ru");
		open(first, anna);
		open(second, anna);
		open(elsewhere, anna);
		assignStudent(teacher("other@example.com", "ru"),
				createUser("STUDENT", "Boris", "boris@example.com", "student-pass-1", true, "ru"));
		TestClient student = loggedInAs("anna@example.com");
		TestClient stranger = loggedInAs("boris@example.com");
		willAnswer(4);
		UUID unknown = UUID.randomUUID();

		// when
		List<String> paths = List.of(
				closed.studentPath(),
				studentPath(course, second.lessonId(), first.itemId()),
				studentPath(secondCourse, elsewhere.lessonId(), first.itemId()),
				studentPath(secondCourse, first.lessonId(), first.itemId()),
				studentPath(unknown, first.lessonId(), first.itemId()),
				studentPath(course, unknown, first.itemId()),
				studentPath(course, first.lessonId(), unknown));
		// accepted first, so that the refused selection is cached when it is asked for
		List<Response> accepted = List.of(
				translate(student, first.studentPath(), "private", HIDDEN_CONTEXT),
				translate(student, second.studentPath(), "words", HIDDEN_CONTEXT),
				translate(student, elsewhere.studentPath(), "Zqbody", HIDDEN_CONTEXT),
				translate(loggedInAs("teacher@example.com"), closed.teacherPath(), "private words",
						HIDDEN_CONTEXT));
		int callsBeforeRefusals = llm.requests().size();
		List<Response> refused = new ArrayList<>(paths.stream()
				.map(path -> translate(student, path, "private", HIDDEN_CONTEXT))
				.toList());
		refused.add(translate(stranger, first.studentPath(), "private", HIDDEN_CONTEXT));
		int callsOfRefused = llm.requests().size() - callsBeforeRefusals;

		// then
		refused.forEach(TranslationSelectionTest::assertItemHidden);
		assertEquals(0, callsOfRefused);
		accepted.forEach(TranslationSelectionTest::assertTranslated);
	}

	private void shareLesson(UUID teacherId, UUID lessonId) {
		jdbc.sql("""
				insert into share_links (id, teacher_id, lesson_id, token_hash, created_at)
				values (:id, :teacher, :lesson, :hash, :now)
				""")
				.param("id", UUID.randomUUID())
				.param("teacher", teacherId)
				.param("lesson", lessonId)
				.param("hash", "a".repeat(64))
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	@Test
	@DisplayName("[translation/R1-S11] A teacher gets 404 for any item that is not theirs")
	void aTeacherGets404ForAnyItemThatIsNotTheirs() {
		// given
		Scene scene = scene("Zqtitle", "theory", theory(HIDDEN_CONTEXT));
		Item item = scene.item();
		UUID teacherId = scene.teacherId();
		UUID secondCourse = createCourse(teacherId, "English 2", "en", "en");
		UUID secondLesson = createLesson(teacherId, item.courseId(), "Second", 2);
		UUID secondPart = createPart(teacherId, item.lessonId(), "Second", 2);
		teacher("other@example.com", "ru");
		TestClient other = loggedInAs("other@example.com");
		shareLesson(teacherId, item.lessonId());
		willAnswer(1);
		UUID unknown = UUID.randomUUID();
		TestClient owner = scene.teacher();

		// when
		List<String> paths = List.of(
				teacherPath(item.courseId(), item.lessonId(), item.partId(), unknown),
				teacherPath(item.courseId(), item.lessonId(), secondPart, item.itemId()),
				teacherPath(item.courseId(), secondLesson, item.partId(), item.itemId()),
				teacherPath(secondCourse, item.lessonId(), item.partId(), item.itemId()),
				teacherPath(unknown, item.lessonId(), item.partId(), item.itemId()),
				teacherPath(item.courseId(), unknown, item.partId(), item.itemId()),
				teacherPath(item.courseId(), item.lessonId(), unknown, item.itemId()));
		// accepted first, so that the refused selection is cached when it is asked for
		Response accepted = translate(owner, item.teacherPath(), "private", HIDDEN_CONTEXT);
		int callsBeforeRefusals = llm.requests().size();
		List<Response> refused = new ArrayList<>(paths.stream()
				.map(path -> translate(owner, path, "private", HIDDEN_CONTEXT))
				.toList());
		refused.add(translate(other, item.teacherPath(), "private", HIDDEN_CONTEXT));
		int callsOfRefused = llm.requests().size() - callsBeforeRefusals;

		// then
		refused.forEach(TranslationSelectionTest::assertItemHidden);
		assertEquals(0, callsOfRefused);
		assertTranslated(accepted);
	}

	@Test
	@DisplayName("[translation/R1-S12] Access is checked before the language rule, and that before the context")
	void accessIsCheckedBeforeTheLanguageRuleAndThatBeforeTheContext() {
		// given
		UUID teacherId = teacher("teacher@example.com", "ru");
		UUID course = createCourse(teacherId, "Maths", "en", null);
		Item opened = item(teacherId, course, "theory", null, theory(SENTENCE));
		Item closed = item(teacherId, course, "theory", null, theory(SENTENCE));
		open(opened, student(teacherId, "Anna Smith", "anna@example.com", "ru"));
		TestClient student = loggedInAs("anna@example.com");
		willAnswer(1);

		// when
		Response hidden = translate(student, closed.studentPath(), "pears", "ripe pears");
		Response noPair = translate(student, opened.studentPath(), "pears", "ripe pears");

		// then
		hidden.then().statusCode(404).body("code", equalTo("NOT_FOUND")).body("$", not(hasKey("errors")));
		noPair.then().statusCode(409).body("code", equalTo("TRANSLATION_NOT_APPLICABLE"));
		assertEquals(0, llm.requests().size());
	}
}
