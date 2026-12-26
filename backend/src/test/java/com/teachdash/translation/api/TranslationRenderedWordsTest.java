package com.teachdash.translation.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.translation.support.HostilePatterns;
import com.teachdash.translation.support.TranslationApiTest;

/** translation R1: the words of a Markdown field as the reader sees them. */
class TranslationRenderedWordsTest extends TranslationApiTest {

	private static final String TRANSLATION = "перевод";

	@Value("${teachdash.llm.model:}")
	private String model;

	private UUID teacherId;

	private UUID studentId;

	/** The first item of the en/en course; the others are its siblings, so one lesson holds them all. */
	private Item first;

	/** A request for words of an item; the label names the case in a failure. */
	private record Words(
			String label,
			Item item,
			String selection,
			String context) {
	}

	/** The answer to a request and the number of provider calls it made. */
	private record Answer(
			String label,
			Response response,
			int calls) {
	}

	private static Words words(Item item, String words) {
		return new Words(words, item, words, words);
	}

	/** Teacher and student of an en/en course, both with native ru, and an item open to the student. */
	private Item scene(String type, String title, String payload) {
		teacherId = teacher("teacher@example.com", "ru");
		UUID course = createCourse(teacherId, "English", "en", "en");
		first = item(teacherId, course, type, title, payload);
		studentId = student(teacherId, "Anna Smith", "anna@example.com", "ru");
		open(first, studentId);
		return first;
	}

	private Item add(String type, String title, String payload) {
		return sibling(first, type, title, payload);
	}

	/** Theory items with the texts, stored exactly as given. */
	private List<Item> theories(String... texts) {
		List<Item> items = new ArrayList<>();
		for (String text : texts) {
			Item item = items.isEmpty() ? scene("theory", null, theory(text)) : add("theory", null, theory(text));
			assertEquals(text, storedText(item));
			items.add(item);
		}
		return items;
	}

	private String storedText(Item item) {
		return jdbc.sql("select payload ->> 'text' from items where id = :id")
				.param("id", item.itemId())
				.query(String.class)
				.single();
	}

	private void willAnswer(int times) {
		for (int i = 0; i < times; i++) {
			llm.willAnswer(TRANSLATION, 1, 1);
		}
	}

	/** Caches a translation of each request, so that one that is wrongly accepted is answered 200. */
	private void seedCache(List<Words> requests) {
		requests.stream()
				.map(request -> List.of(request.selection(), request.context()))
				.distinct()
				.forEach(pair -> insertCached(expectedKey("en", "ru", model, pair.get(0), pair.get(1)), "cached",
						Instant.now(clock)));
	}

	private Answer ask(TestClient client, String path, String label, String selection, String context) {
		int before = llm.requests().size();
		Response response = translate(client, path, selection, context);
		return new Answer(label, response, llm.requests().size() - before);
	}

	private List<Answer> ask(TestClient student, List<Words> requests) {
		return requests.stream()
				.map(request -> ask(student, request.item().studentPath(), request.label(), request.selection(),
						request.context()))
				.toList();
	}

	private static void assertAccepted(Answer answer) {
		assertAll(answer.label(),
				() -> assertEquals(200, answer.response().statusCode(),
						answer.label() + ": " + answer.response().asString()),
				() -> assertEquals(TRANSLATION, answer.response().jsonPath().getString("translation"),
						answer.label()));
	}

	private static void assertRefused(Answer answer) {
		assertAll(answer.label(),
				() -> assertEquals(400, answer.response().statusCode(),
						answer.label() + ": " + answer.response().asString()),
				() -> assertEquals("VALIDATION_FAILED", answer.response().jsonPath().getString("code"),
						answer.label()),
				() -> assertEquals(List.of(Map.of("field", "context", "code", "NOT_IN_ITEM")),
						answer.response().jsonPath().getList("errors"), answer.label()),
				() -> assertEquals(0, answer.calls(), answer.label() + ": provider calls"));
	}

	private static void assertAllAccepted(List<Answer> answers) {
		assertAll(answers.stream().map(answer -> () -> assertAccepted(answer)));
	}

	private static void assertAllRefused(List<Answer> answers) {
		assertAll(answers.stream().map(answer -> () -> assertRefused(answer)));
	}

	private void assertStudentAccepted(List<Words> requests) {
		TestClient student = loggedInAs("anna@example.com");
		willAnswer(requests.size());

		// when
		List<Answer> answers = ask(student, requests);

		// then
		assertAllAccepted(answers);
	}

	private void assertStudentRefused(List<Words> requests) {
		seedCache(requests);
		TestClient student = loggedInAs("anna@example.com");

		// when
		List<Answer> answers = ask(student, requests);

		// then
		assertAllRefused(answers);
	}

	@Test
	@DisplayName("[translation/R1-S14] A word split by emphasis or a code span is accepted as the reader sees it")
	void aWordSplitByEmphasisOrACodeSpanIsAccepted() {
		// given
		String english = "**Anna**'s car is un*break*able: **dis*like*d**, over***flow***ing, re`set`s, 2*3*4.";
		String russian = "**Анна**'s дом, ё*ж*ик и **ё**лка.";
		Item item = theories(english).getFirst();
		UUID course = createCourse(teacherId, "Russian", "ru", "ru");
		Item russianItem = item(teacherId, course, "theory", null, theory(russian));
		open(russianItem, student(teacherId, "Bob Jones", "bob@example.com", "en"));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient bob = loggedInAs("bob@example.com");
		List<String> englishWords = List.of("Anna's", "unbreakable", "disliked", "overflowing", "resets", "234");
		List<String> russianWords = List.of("Анна's", "ёжик", "ёлка");
		willAnswer(englishWords.size() + russianWords.size());

		// when
		List<Answer> answers = new ArrayList<>();
		englishWords.forEach(word -> answers.add(ask(anna, item.studentPath(), word, word, word)));
		russianWords.forEach(word -> answers.add(ask(bob, russianItem.studentPath(), word, word, word)));

		// then
		assertAllAccepted(answers);
	}

	@Test
	@DisplayName("[translation/R1-S15] A word written with an entity or a backslash escape is accepted as the reader "
			+ "sees it")
	void aWordWrittenWithAnEntityOrAnEscapeIsAccepted() {
		// given
		List<Item> items = theories(
				"caf&eacute;, it&#8217;s, it&apos;s, Anna\\'s, mother\\-in\\-law, exam&shy;ple.",
				"мол&#1086;ко и стул&#x44C;я");
		List<Words> requests = new ArrayList<>();
		for (String word : List.of("café", "it’s", "it's", "Anna's", "mother-in-law", "example")) {
			requests.add(words(items.get(0), word));
		}
		requests.add(words(items.get(1), "молоко"));
		requests.add(words(items.get(1), "стулья"));

		// when, then
		assertStudentAccepted(requests);
	}

	@Test
	@DisplayName("[translation/R1-S16] A word split by a link is accepted as the page sends it")
	void aWordSplitByALinkIsAccepted() {
		// given
		Item item = theories("un[break](HTTP://x.example)able, [Anna](https://x.example)'s, re[mark](#top)able, "
				+ "under[stand](/a \"a title\")ing.").getFirst();

		// when, then
		assertStudentAccepted(List.of(words(item, "unbreak able"), words(item, "Anna 's"), words(item, "remarkable"),
				words(item, "understanding")));
	}

	@Test
	@DisplayName("[translation/R1-S17] A word split by an image is read with the alt text of the image")
	void aWordSplitByAnImageIsReadWithItsAltText() {
		// given
		Item item = theories("un![break](https://x.example/p.png)able").getFirst();

		// when, then
		assertStudentAccepted(List.of(words(item, "unbreakable")));
	}

	@Test
	@DisplayName("[translation/R1-S18] Every field shown as Markdown is matched as rendered")
	void everyFieldShownAsMarkdownIsMatchedAsRendered() {
		// given
		Item theory = theories("un*break*able").getFirst();
		Item audio = add("audio", "Listen", "{\"mediaId\":\"" + AUDIO_MEDIA_ID
				+ "\",\"script\":\"over*head*\",\"scriptHidden\":false}");
		Item freeText = add("free-text", "Write", "{\"prompt\":\"re*ad*ing\"}");
		Item photo = add("photo-answer", "Photo", "{\"prompt\":\"un*lock*ed\",\"maxPhotos\":1}");
		Item voice = add("voice-recording", "Speak",
				"{\"prompt\":\"dis*miss*ed\",\"text\":\"re*open*ed\",\"timeLimitSeconds\":60}");
		List<Words> requests = List.of(
				new Words("theory text", theory, "unbreakable", "unbreakable"),
				new Words("audio script", audio, "overhead", "overhead"),
				new Words("free-text prompt", freeText, "reading", "reading"),
				new Words("photo-answer prompt", photo, "unlocked", "unlocked"),
				new Words("voice prompt", voice, "dismissed", "dismissed"),
				new Words("voice text", voice, "reopened", "reopened"));
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("teacher@example.com");
		willAnswer(requests.size() * 2);

		// when
		List<Answer> answers = new ArrayList<>(ask(student, requests));
		requests.forEach(request -> answers.add(ask(teacher, request.item().teacherPath(),
				"teacher, " + request.label(), request.selection(), request.context())));

		// then
		assertAllAccepted(answers);
	}

	@Test
	@DisplayName("[translation/R1-S19] What the stored text matched before stays accepted")
	void whatTheStoredTextMatchedBeforeStaysAccepted() {
		// given
		Item item = theories("un*break*able snake_case $p*q*r$ 2*3").getFirst();

		// when, then
		assertStudentAccepted(List.of(words(item, "un break able"), words(item, "snake case"), words(item, "p q r"),
				words(item, "2 3")));
	}

	@Test
	@DisplayName("[translation/R1-S20] A field shown literally is not rendered")
	void aFieldShownLiterallyIsNotRendered() {
		// given
		Item titled = scene("theory", "ti*tle*s", theory("Some text."));
		Item wordlist = add("wordlist", "Vocabulary",
				"{\"translationLanguage\":\"ru\",\"words\":[{\"word\":\"wo*rd*s\",\"translation\":\"слова\"}]}");
		Item gapFill = add("gap-fill", "Fill",
				"{\"segments\":[{\"type\":\"text\",\"text\":\"se*gme*nt \"},{\"type\":\"gap\",\"answers\":[\"here\"]}]}");

		// when, then
		assertStudentRefused(List.of(words(titled, "titles"), words(wordlist, "words"), words(gapFill, "segment")));
	}

	@Test
	@DisplayName("[translation/R1-S21] What the page shows literally stays literal")
	void whatThePageShowsLiterallyStaysLiteral() {
		// given
		Item item = theories(String.join("\n\n",
				"`co*de*x`",
				"```\nfe*nc*ed\n```",
				"    in*den*t",
				"$for*mu*la$",
				"$$\ndis*pla*y\n$$",
				"<https://x.example/au*to*link>",
				"es\\*cap\\*ed",
				"en&#42;tit&#42;y",
				"na\\&iuml;ve")).getFirst();

		// when, then
		assertStudentRefused(List.of(words(item, "codex"), words(item, "fenced"), words(item, "indent"),
				words(item, "formula"), words(item, "display"), words(item, "autolink"), words(item, "escaped"),
				words(item, "entity"), words(item, "naïve")));
	}

	@Test
	@DisplayName("[translation/R1-S22] A word is not joined where the page does not join it, or where the form is "
			+ "not known")
	void aWordIsNotJoinedWhereThePageDoesNotJoinIt() {
		// given
		List<Item> items = theories(
				"re[fer][r]ence\n\n[r]: https://x.example",
				"ko&zcaron;a",
				"ros&eacute wine",
				"*bl\n\nank*s",
				"*li\n- st*ed",
				"un_der_score",
				"lo*ne");

		// when, then
		assertStudentRefused(List.of(words(items.get(0), "reference"), words(items.get(1), "koža"),
				words(items.get(2), "rosé"), words(items.get(3), "anks"), words(items.get(4), "sted"),
				words(items.get(5), "underscore"), words(items.get(6), "lone")));
	}

	@Test
	@DisplayName("[translation/R1-S23] A context is matched within one form of a string")
	void aContextIsMatchedWithinOneFormOfAString() {
		// given
		Item item = theories("un*break*able [home](https://zqaddress.example)").getFirst();
		Words mixed = new Words("two forms", item, "unbreakable", "unbreakable zqaddress");
		seedCache(List.of(mixed));
		TestClient student = loggedInAs("anna@example.com");
		willAnswer(2);

		// when
		List<Answer> accepted = ask(student, List.of(words(item, "unbreakable"), words(item, "zqaddress")));
		List<Answer> refused = ask(student, List.of(mixed));

		// then
		assertAll(
				() -> assertAllAccepted(accepted),
				() -> assertAllRefused(refused));
	}

	@Test
	@DisplayName("[translation/R1-S25] A long hostile theory text is translated and refused like any other")
	void aLongHostileTheoryTextIsTranslatedAndRefusedLikeAnyOther() {
		// given
		List<String> patterns = new ArrayList<>(HostilePatterns.all().keySet());
		List<Item> items = theories(HostilePatterns.all()
				.values()
				.stream()
				.map(text -> text.apply(20_000))
				.toArray(String[]::new));
		List<Words> present = new ArrayList<>();
		List<Words> missing = new ArrayList<>();
		for (int i = 0; i < items.size(); i++) {
			present.add(new Words(patterns.get(i) + ": unbreakable", items.get(i), "unbreakable", "unbreakable"));
			missing.add(new Words(patterns.get(i) + ": zqmissing", items.get(i), "zqmissing", "zqmissing"));
		}
		seedCache(missing);
		TestClient student = loggedInAs("anna@example.com");
		willAnswer(present.size());

		// when
		List<Answer> accepted = new ArrayList<>();
		List<Answer> refused = new ArrayList<>();
		for (int i = 0; i < items.size(); i++) {
			accepted.addAll(ask(student, List.of(present.get(i))));
			refused.addAll(ask(student, List.of(missing.get(i))));
		}

		// then
		assertAll(
				() -> assertAllAccepted(accepted),
				() -> assertAllRefused(refused));
	}

	@Test
	@DisplayName("[translation/R1-S26] A split word is accepted in the common block shapes")
	void aSplitWordIsAcceptedInTheCommonBlockShapes() {
		// given
		List<Item> items = theories(
				"We are *not\nbreak*ing it.",
				"# Un*break*able\n## over*head*\nre*ad*ing is fun.",
				"Look at this:\n- un*lock*ed\n- re*open*ed",
				"1. over*look*ed\n2. under*stood*",
				"> dis*miss*ed",
				"| Word |\n| --- |\n| mis*spell*ed |");
		List<Words> requests = new ArrayList<>();
		List<List<String>> wordsOfItems = List.of(
				List.of("breaking"),
				List.of("Unbreakable", "overhead", "reading"),
				List.of("unlocked", "reopened"),
				List.of("overlooked", "understood"),
				List.of("dismissed"),
				List.of("misspelled"));
		for (int i = 0; i < items.size(); i++) {
			Item item = items.get(i);
			wordsOfItems.get(i).forEach(word -> requests.add(words(item, word)));
		}

		// when, then
		assertStudentAccepted(requests);
	}

	/** One request for each item, in order; the label also holds the item's text. */
	private List<Words> oneForEach(List<Item> items, String... words) {
		assertEquals(items.size(), words.length);
		List<Words> requests = new ArrayList<>();
		for (int i = 0; i < words.length; i++) {
			requests.add(new Words(words[i] + " in " + storedText(items.get(i)), items.get(i), words[i], words[i]));
		}
		return requests;
	}

	@Test
	@DisplayName("[translation/R1-S27] A code span and a formula that hold a pipe stay literal")
	void aCodeSpanAndAFormulaThatHoldAPipeStayLiteral() {
		// given
		List<Item> items = theories("`x|un*break*able`", "$|x| a*b*c$");

		// when, then
		assertStudentRefused(oneForEach(items, "unbreakable", "abc"));
	}

	@Test
	@DisplayName("[translation/R1-S28] Emphasis is not paired where the page does not pair it")
	void emphasisIsNotPairedWhereThePageDoesNotPairIt() {
		// given
		List<Item> items = theories(
				"# un*break\nable*",
				"un*break\n===\nable*",
				"*a\nb*c*d",
				"*a\n|-\nb*c*d",
				"| *pi | pe*d |\n| --- | --- |",
				"*ho\n# us*es",
				"> *qu\n> ===\n> art*z",
				"*bl\r\rank*s",
				"- x\n\n  *a|\n-|\nb*c*d|",
				"*a|\u00a0\n-|-\nb*c*d|e");

		// when, then
		assertStudentRefused(oneForEach(items, "unbreak", "unbreak", "bcd", "bcd", "ped", "uses", "artz", "anks",
				"bcd", "bcd"));
	}

	@Test
	@DisplayName("[translation/R1-S29] A code block or a display formula is not reduced")
	void aCodeBlockOrADisplayFormulaIsNotReduced() {
		// given
		List<Item> items = theories(
				"# Words\n    un*break*able",
				"Words\n\n    | a*b*c |\n    | --- |",
				"$$\n# un*mend*ed\n$$",
				"Words\n\n\tun*mask*ed");

		// when, then
		assertStudentRefused(oneForEach(items, "unbreakable", "abc", "unmended", "unmasked"));
	}

	@Test
	@DisplayName("[translation/R1-S30] A fence sign off column 0 leaves the rest of the string literal")
	void aFenceSignOffColumn0LeavesTheRestOfTheStringLiteral() {
		// given
		List<Item> items = theories(
				"- ```\n  code\n\n```\n\nun*break*able",
				"x ```un*break*able\n    ```");

		// when, then
		assertStudentRefused(oneForEach(items, "unbreakable", "unbreakable"));
	}

	@Test
	@DisplayName("[translation/R1-S31] A fence reaches as far as the page surely ends it")
	void aFenceReachesAsFarAsThePageSurelyEndsIt() {
		// given
		List<Item> items = theories(
				"> ```\n> code\n\n```\n\nun*break*able",
				"```\ncode\n```\nun*der*go\n\nre*ad*ing",
				"```\ncode\n```\n```\n\nun*fold*ed",
				"```\n    ```\n\nun*tie*d");
		Words reading = words(items.get(1), "reading");
		List<Words> literal = List.of(
				words(items.get(0), "unbreakable"),
				words(items.get(1), "undergo"),
				words(items.get(2), "unfolded"),
				words(items.get(3), "untied"));
		seedCache(literal);
		TestClient student = loggedInAs("anna@example.com");
		willAnswer(1);

		// when
		List<Answer> accepted = ask(student, List.of(reading));
		List<Answer> refused = ask(student, literal);

		// then
		assertAll(
				() -> assertAllAccepted(accepted),
				() -> assertAllRefused(refused));
	}

	@Test
	@DisplayName("[translation/R1-S32] A block with a link form outside the list is not reduced")
	void aBlockWithALinkFormOutsideTheListIsNotReduced() {
		// given
		List<Item> items = theories(
				"un*break*able [home](<https://zqaddress.example>)",
				"un[a`b](/x)c`d",
				"![a\\](zq) c*d*e",
				"[<ab:](q)> c*d*e",
				"[a](\u007f)b",
				"`](` c*d*e");

		// when, then
		assertStudentRefused(oneForEach(items, "unbreakable", "bc", "cde", "cde", "ab", "cde"));
	}

	@Test
	@DisplayName("[translation/R1-S33] A reference definition adds no words")
	void aReferenceDefinitionAddsNoWords() {
		// given
		List<Item> items = theories(
				"See [this][r].\n\n[r]: https://x.example/zq*ad*dress \"un*break*able\"",
				"See this.\n\n[r\ns]: /zq*se*cond",
				"See this.\n\n> [q]: /zq*qu*oted");

		// when, then
		assertStudentRefused(List.of(words(items.get(0), "zqaddress"), words(items.get(0), "unbreakable"),
				words(items.get(1), "zqsecond"), words(items.get(2), "zqquoted")));
	}

	@Test
	@DisplayName("[translation/R1-S34] A link title is not part of the rendered form")
	void aLinkTitleIsNotPartOfTheRenderedForm() {
		// given
		Item item = theories("un*break*able [home](/a \"zqtitle\")").getFirst();

		// when, then
		assertStudentRefused(List.of(new Words("title", item, "unbreakable", "unbreakable zqtitle")));
	}

	@Test
	@DisplayName("[translation/R1-S35] An item without an optional Markdown field refuses a word it lacks")
	void anItemWithoutAnOptionalMarkdownFieldRefusesAWordItLacks() {
		// given
		Item voice = scene("voice-recording", "Speak", "{\"prompt\":\"Say it.\",\"timeLimitSeconds\":60}");
		Item audio = add("audio", "Listen", "{\"mediaId\":\"" + AUDIO_MEDIA_ID + "\"}");

		// when, then
		assertStudentRefused(List.of(
				new Words("voice without text", voice, "zqmissing", "zqmissing"),
				new Words("audio without script", audio, "zqmissing", "zqmissing")));
	}
}
