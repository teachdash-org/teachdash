package com.teachdash.items.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.question;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.items.support.AudioPayloads;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.DropdownPayloads;
import com.teachdash.items.support.EmbedPayloads;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.ImagePayloads;
import com.teachdash.items.support.LabelPicturesPayloads;
import com.teachdash.items.support.LinkPayloads;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.items.support.NumericPayloads;
import com.teachdash.items.support.PhotoAnswerPayloads;
import com.teachdash.items.support.ReorderPayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.TrueFalsePayloads;
import com.teachdash.items.support.UncheckedTestPayloads;
import com.teachdash.items.support.VideoPayloads;
import com.teachdash.items.support.VoiceRecordingPayloads;
import com.teachdash.items.support.WordBoxPayloads;
import com.teachdash.items.support.WordlistPayloads;

/** items R14: the attempt limit a new item gets. */
class ItemDefaultAttemptsTest extends ItemApiTest {

	/** One valid payload of each automatically checked type, with the words of one language. */
	private Map<String, Object> checkedPayloads(
			Setup setup,
			String word,
			String other,
			String sentence) {
		UUID first = ImagePayloads.uploadPng(setup.client());
		UUID second = ImagePayloads.uploadPng(setup.client());
		Map<String, Object> payloads = new LinkedHashMap<>();
		payloads.put("gap-fill", GapFillPayloads.payload(GapFillPayloads.gap(word)));
		payloads.put("gap-fill-word-box",
				WordBoxPayloads.payload(WordBoxPayloads.text(sentence), WordBoxPayloads.gap(word)));
		payloads.put("dropdown", DropdownPayloads.payload(DropdownPayloads.gap(0, word, other)));
		payloads.put("test", ChoicePayloads.payload(question(sentence, option(word, true), option(other, false))));
		payloads.put("numeric", NumericPayloads.payload(NumericPayloads.question(sentence, "1", "0")));
		payloads.put("true-false", TrueFalsePayloads.payload(TrueFalsePayloads.statement(sentence, "true")));
		payloads.put("matching", MatchingPayloads.payload(MatchingPayloads.pair(word, other),
				MatchingPayloads.pair(other, sentence)));
		payloads.put("sort", SortPayloads.payload(SortPayloads.column(word, other),
				SortPayloads.column(other, sentence)));
		payloads.put("reorder", ReorderPayloads.payload("words", ReorderPayloads.entry(word, other)));
		payloads.put("label-pictures", LabelPicturesPayloads.pick(
				LabelPicturesPayloads.picture(first, word), LabelPicturesPayloads.picture(second, other)));
		return payloads;
	}

	private Map<String, Object> uncheckedPayloads(Setup setup) {
		UUID image = ImagePayloads.uploadPng(setup.client());
		UUID audio = AudioPayloads.uploadMp3(setup.client());
		Map<String, Object> payloads = new LinkedHashMap<>();
		payloads.put("theory", Map.of("text", "A rule."));
		payloads.put("link", LinkPayloads.payload("https://example.com/page", "Page"));
		payloads.put("video", VideoPayloads.payload(VideoPayloads.VALID_URL));
		payloads.put("image", ImagePayloads.payload(image));
		payloads.put("audio", AudioPayloads.payload(audio));
		payloads.put("embed", EmbedPayloads.payload(EmbedPayloads.VALID_URL, "Game"));
		payloads.put("wordlist", WordlistPayloads.payload("ru", WordlistPayloads.row("cat", "кот")));
		payloads.put("free-text", FreeTextPayloads.payload("Tell about your day."));
		payloads.put("voice-recording", VoiceRecordingPayloads.valid());
		payloads.put("photo-answer", PhotoAnswerPayloads.valid());
		payloads.put("test", UncheckedTestPayloads.unchecked(UncheckedTestPayloads.freeDayEnglish()));
		return payloads;
	}

	private static Map<String, Response> addAll(Setup setup, Map<String, Object> payloads) {
		Map<String, Response> added = new LinkedHashMap<>();
		payloads.forEach((type, payload) -> added.put(type, setup.client().post(setup.items(), body(type, payload))));
		return added;
	}

	private static Executable added(String name, Response response, Integer maxAttempts) {
		return () -> {
			assertEquals(201, response.statusCode(), name + " " + response.asString());
			response.then().body("$", hasKey("maxAttempts")).body("version", equalTo(1));
			assertEquals(maxAttempts, response.<Integer>path("maxAttempts"), name);
		};
	}

	private static Executable listed(Response listed, int count, Integer maxAttempts) {
		return () -> {
			assertEquals(200, listed.statusCode(), listed.asString());
			assertEquals(Collections.nCopies(count, maxAttempts), listed.jsonPath().getList("maxAttempts"),
					listed.asString());
		};
	}

	@Test
	@DisplayName("[items/R14-S1] Each automatically checked type gets 3, in English and Russian")
	void eachAutomaticallyCheckedTypeGetsThreeInEnglishAndRussian() {
		// given teacher A with an English part and a Russian part
		Setup english = teacherWithPart();
		UUID course = createCourse(english.teacher(), "Русский язык", "ru", null);
		UUID lesson = createLesson(english.teacher(), course, "Падежи", 1);
		Setup russian = new Setup(english.teacher(), course, lesson,
				createPart(english.teacher(), lesson, "Разминка", 1), english.client());
		Map<String, Object> englishPayloads = checkedPayloads(english, "cat", "dog", "The sun is a star.");
		Map<String, Object> russianPayloads = checkedPayloads(russian, "ёлка", "ёж", "Москва — город.");

		// when teacher A adds one item of each automatically checked type to each part and lists the parts
		Map<String, Response> englishAdded = addAll(english, englishPayloads);
		Map<String, Response> russianAdded = addAll(russian, russianPayloads);
		Response englishListed = english.client().get(english.items());
		Response russianListed = russian.client().get(russian.items());

		// then every add is 201 with the limit 3 and version 1
		List<Executable> checks = new ArrayList<>();
		englishAdded.forEach((type, response) -> checks.add(added(type, response, 3)));
		russianAdded.forEach((type, response) -> checks.add(added("ru " + type, response, 3)));
		// and every listed item has the limit 3
		checks.add(listed(englishListed, englishPayloads.size(), 3));
		checks.add(listed(russianListed, russianPayloads.size(), 3));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R14-S2] An item that is not checked automatically gets no limit")
	void anItemThatIsNotCheckedAutomaticallyGetsNoLimit() {
		// given teacher A with a part
		Setup setup = teacherWithPart();
		Map<String, Object> payloads = uncheckedPayloads(setup);

		// when teacher A adds one item of each such type and an unchecked test, and lists the part
		Map<String, Response> responses = addAll(setup, payloads);
		Response list = setup.client().get(setup.items());

		// then every add is 201 and every item has no limit, in the responses and in the list
		List<Executable> checks = new ArrayList<>();
		responses.forEach((type, response) -> checks.add(added(type, response, null)));
		checks.add(listed(list, payloads.size(), null));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R14-S4] An edit never sets the limit again")
	void anEditNeverSetsTheLimitAgain() {
		// given two gap-fill items added by teacher A, with the limit 3
		Setup setup = teacherWithPart();
		Map<String, Object> payload = GapFillPayloads.payload(GapFillPayloads.gap("cat"));
		UUID first = addedId(setup, "gap-fill", payload);
		UUID second = addedId(setup, "gap-fill", payload);
		setMaxAttempts(first, 3);
		setMaxAttempts(second, 3);
		String firstPath = item(setup.course(), setup.lesson(), setup.part(), first);
		String secondPath = item(setup.course(), setup.lesson(), setup.part(), second);
		Map<String, Object> edit = Map.of("version", 1, "payload",
				GapFillPayloads.payload(GapFillPayloads.gap("kitten")));

		// when teacher A removes the limit of the first and sets 7 on the second, then edits both
		Response removed = setup.client().delete(firstPath + "/attempts");
		Response set = setup.client().put(secondPath + "/attempts", Map.of("maxAttempts", 7));
		Response firstEdit = setup.client().patch(firstPath, edit);
		Response secondEdit = setup.client().patch(secondPath, edit);

		// then both edits are 200 with version 2, the first item has no limit and the second 7
		assertAll(
				() -> assertEquals(200, removed.statusCode(), removed.asString()),
				() -> assertEquals(200, set.statusCode(), set.asString()),
				edited(firstEdit, null),
				() -> assertEquals(2, firstEdit.<Integer>path("version")),
				() -> assertEquals(2, secondEdit.<Integer>path("version")),
				edited(secondEdit, 7),
				() -> assertNull(storedMaxAttempts(first)),
				() -> assertEquals(7, storedMaxAttempts(second)));
	}

	@Test
	@DisplayName("[items/R14-S6] A test that becomes checked later keeps no limit")
	void aTestThatBecomesCheckedLaterKeepsNoLimit() {
		// given teacher A with a test item added checked, with the limit 3, and one added unchecked
		Setup setup = teacherWithPart();
		Map<String, Object> checked = ChoicePayloads.payload(
				question("Capital of France?", option("Paris", true), option("Rome", false)));
		Map<String, Object> unchecked = UncheckedTestPayloads.unchecked(UncheckedTestPayloads.freeDayEnglish());
		UUID first = addedId(setup, "test", checked);
		UUID second = addedId(setup, "test", unchecked);
		setMaxAttempts(first, 3);
		String firstPath = item(setup.course(), setup.lesson(), setup.part(), first);
		String secondPath = item(setup.course(), setup.lesson(), setup.part(), second);

		// when teacher A edits the first to unchecked and back, and the second to checked
		Response off = setup.client().patch(firstPath, Map.of("version", 1, "payload", unchecked));
		Response on = setup.client().patch(firstPath, Map.of("version", 2, "payload", checked));
		Response other = setup.client().patch(secondPath, Map.of("version", 1, "payload", checked));

		// then every edit is 200 and both items have no limit
		assertAll(
				() -> assertEquals(200, off.statusCode(), off.asString()),
				edited(on, null),
				edited(other, null),
				() -> assertNull(storedMaxAttempts(first)),
				() -> assertNull(storedMaxAttempts(second)));
	}

	private static UUID addedId(
			Setup setup,
			String type,
			Object payload) {
		Response response = setup.client().post(setup.items(), body(type, payload));
		response.then().statusCode(201);
		return UUID.fromString(response.path("id"));
	}

	private static Executable edited(Response response, Integer maxAttempts) {
		return () -> {
			assertEquals(200, response.statusCode(), response.asString());
			response.then().body("$", hasKey("maxAttempts"));
			assertEquals(maxAttempts, response.<Integer>path("maxAttempts"), response.asString());
		};
	}
}
