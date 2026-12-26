package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.imports.domain.ImportFile;
import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R33: the name of its file that an import keeps. The import limits are raised for many uploads. */
@TestPropertySource(properties = {
		"teachdash.import.max-imports=100",
		"teachdash.import.quota-bytes=10000000" })
class ImportFileNameTest extends ImportApiTest {

	private static Response uploadUtf8(TestClient teacher, String name, byte[] content) {
		return teacher.postMultipartUtf8(IMPORTS, "file", name, "image/png", content);
	}

	private static Response uploadUtf8(TestClient teacher, String name) {
		return uploadUtf8(teacher, name, ImportFixtures.png(10, 10));
	}

	/** The name goes between the quotes of the header as it is, for the names a client library would escape. */
	private static Response uploadRaw(TestClient teacher, String name) {
		return uploadDisposition(teacher, "form-data; name=\"file\"; filename=\"" + name + "\"");
	}

	private static Response uploadDisposition(TestClient teacher, String disposition) {
		return teacher.postMultipartWithDisposition(IMPORTS, disposition, "image/png", ImportFixtures.png(10, 10));
	}

	/** A name with every character outside printable ASCII written as its code point, for a failure message. */
	private static String visible(String name) {
		StringBuilder text = new StringBuilder();
		name.codePoints().forEach(point -> text.append(point >= 0x20 && point < 0x7f
				? Character.toString(point)
				: "<" + Integer.toHexString(point) + ">"));
		return text.length() > 60
				? text.substring(0, 30) + "..." + text.substring(text.length() - 30) + " (" + name.length() + ")"
				: text.toString();
	}

	/** Status 201 and the property {@code fileName} present with exactly this value, null included. */
	private static List<Executable> named(String label, Response response, String expected) {
		return List.of(
				() -> assertEquals(201, response.statusCode(), label),
				() -> assertTrue(response.jsonPath().getMap("$").containsKey("fileName"), label + ": no fileName"),
				() -> assertEquals(expected, response.jsonPath().getString("fileName"), label));
	}

	/** Uploads each key as a raw UTF-8 name and expects its value as fileName; a null value means null. */
	private static void assertStoredNames(TestClient teacher, Map<String, String> names) {
		List<Executable> claims = new ArrayList<>();
		names.forEach((sent, expected) -> claims.addAll(named(visible(sent), uploadRaw(teacher, sent), expected)));
		assertAll(claims);
	}

	private static Map<String, String> names(String... sentAndExpected) {
		Map<String, String> names = new LinkedHashMap<>();
		for (int i = 0; i < sentAndExpected.length; i += 2) {
			names.put(sentAndExpected[i], sentAndExpected[i + 1]);
		}
		return names;
	}

	@Test
	@DisplayName("[content-import/R33-S1] The upload, the list and the single import give the file name")
	void theThreeResponsesGiveTheFileName() {
		// given a logged-in teacher A and a valid PNG
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads it as "lesson 3.png", lists the imports and reads the import
		Response created = uploadUtf8(teacher, "lesson 3.png");
		Response list = teacher.get(IMPORTS);
		Response detail = teacher.get(IMPORTS + "/" + created.jsonPath().getString("id"));

		// then the upload is 201, and all three have the name
		assertAll(
				() -> assertEquals(201, created.statusCode()),
				() -> assertEquals("lesson 3.png", created.jsonPath().getString("fileName")),
				() -> assertEquals("lesson 3.png", list.jsonPath().getString("items[0].fileName")),
				() -> assertEquals("lesson 3.png", detail.jsonPath().getString("fileName")));
	}

	@Test
	@DisplayName("[content-import/R33-S2] Cyrillic, emoji and right-to-left names are kept exactly")
	void namesInOtherScriptsAreKeptExactly() {
		// given a logged-in teacher A and names in Cyrillic, with an emoji joined by U+200D, in Hebrew with U+200F
		// and in Arabic
		TestClient teacher = loggedInTeacher("a@example.com");
		List<String> names = List.of(
				"Урок 3, стр. 42.png",
				"\uD83D\uDC69\u200D\uD83C\uDFEB lesson.png",
				"שיעור\u200F 3.png",
				"درس 3.png");

		// when teacher A uploads a valid PNG under each name
		List<Executable> claims = new ArrayList<>();
		for (String name : names) {
			claims.addAll(named(visible(name), uploadUtf8(teacher, name), name));
		}

		// then each response is 201 with the sent name
		assertAll(claims);
	}

	@Test
	@DisplayName("[content-import/R33-S3] A decomposed letter is composed")
	void aDecomposedLetterIsComposed() {
		// given a logged-in teacher A and a name with U+0438 followed by U+0306
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads a valid PNG under it
		Response response = uploadUtf8(teacher, "\u041C\u043E\u0438\u0306.png");

		// then fileName has the single code point U+0439
		assertAll(named("decomposed", response, "\u041C\u043E\u0439.png"));
	}

	@Test
	@DisplayName("[content-import/R33-S4] Only the text after the last slash or backslash is the name")
	void onlyTheTextAfterTheLastSeparatorIsTheName() {
		// given a logged-in teacher A and names with separators
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads a valid PNG under each name, then each response is 201 with the text after the last
		// separator
		assertStoredNames(teacher, names(
				"../../x.pdf", "x.pdf",
				"..\\..\\x.pdf", "x.pdf",
				"C:\\dir\\x.pdf", "x.pdf",
				"a/b\\c.png", "c.png",
				"<b>x</b>.png", "b>.png",
				"units/", null));
	}

	@Test
	@DisplayName("[content-import/R33-S5] HTML in a name is stored and returned as text")
	void htmlIsKeptAsText() {
		// given a logged-in teacher A and a name that holds HTML
		TestClient teacher = loggedInTeacher("a@example.com");
		String name = "<img src=x onerror=alert(1)>&amp;.png";

		// when teacher A uploads a valid PNG under it and reads the import
		Response created = uploadRaw(teacher, name);
		Response detail = teacher.get(IMPORTS + "/" + created.jsonPath().getString("id"));

		// then both responses have exactly the sent name
		assertAll(
				() -> assertEquals(201, created.statusCode()),
				() -> assertEquals(name, created.jsonPath().getString("fileName")),
				() -> assertEquals(name, detail.jsonPath().getString("fileName")));
	}

	@Test
	@DisplayName("[content-import/R33-S6] Control characters and line separators are removed and white space at the ends is trimmed")
	void controlCharactersAreRemovedAndTheEndsTrimmed() {
		// given a logged-in teacher A and a name with controls and line separators, and one with white space around it
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads a valid PNG under each name, then the names are cleaned, the inner space kept
		assertStoredNames(teacher, names(
				"a\tb\u0001c\u007Fd\u0085e\u2028f\u2029g.png", "abcdefg.png",
				"\u00A0\u3000 my lesson.png\u00A0 ", "my lesson.png"));
	}

	@Test
	@DisplayName("[content-import/R33-S7] Only the browser escapes of the quote, CR and LF are decoded, once")
	void onlyTheBrowserEscapesAreDecodedOnce() {
		// given a logged-in teacher A and names with percent sequences
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads a valid PNG under each name, then only the three escapes are decoded, once
		assertStoredNames(teacher, names(
				"a %221%22.png", "a \"1\".png",
				"a%0D%0Ab.png", "ab.png",
				"a%%0D22.png", "a%22.png",
				"100%20 %2522 %0a.png", "100%20 %2522 %0a.png"));
	}

	@Test
	@DisplayName("[content-import/R33-S8] A name of only white space and format characters is null")
	void aNameWithNothingVisibleIsNull() {
		// given a logged-in teacher A and names that show nothing
		TestClient teacher = loggedInTeacher("a@example.com");
		Map<String, String> names = names(
				"", null,
				"   ", null,
				"\u00A0", null,
				"\u200B\u200F", null,
				"\t\u0001", null,
				"\u200F \u200F", null,
				"\u3164", "\u3164");

		// when teacher A uploads a valid PNG under each name, then each is 201 with null, the last as sent
		assertStoredNames(teacher, names);
		// and the imports are stored
		assertEquals(names.size(), countRows("import_files"));
	}

	@Test
	@DisplayName("[content-import/R33-S9] A long name is cut to 200 code points with the extension kept")
	void aLongNameKeepsItsExtension() {
		// given a logged-in teacher A and names of about 200 code points
		TestClient teacher = loggedInTeacher("a@example.com");
		String cyrillic = "\u0430";
		String a195 = "a".repeat(195);
		String smile = "\uD83D\uDE00";

		// when teacher A uploads a valid PNG under each name, then each is at most 200 code points
		assertStoredNames(teacher, names(
				cyrillic.repeat(196) + ".pdf", cyrillic.repeat(196) + ".pdf",
				cyrillic.repeat(197) + ".pdf", cyrillic.repeat(196) + ".pdf",
				a195 + smile + "bbb.png", a195 + smile + ".png",
				a195 + " bbbb.png", a195 + ".png",
				a195 + "\u0438\u0306.png", a195 + "\u0439.png"));
	}

	@Test
	@DisplayName("[content-import/R33-S10] A long name with a long or no extension is cut plainly")
	void aLongNameWithoutAnExtensionIsCutPlainly() {
		// given a logged-in teacher A and long names with a long or no extension
		TestClient teacher = loggedInTeacher("a@example.com");
		String a200 = "a".repeat(200);

		// when teacher A uploads a valid PNG under each name, then each is cut with no ellipsis added
		assertStoredNames(teacher, names(
				a200 + ".abcdefghij", "a".repeat(189) + ".abcdefghij",
				a200 + ".abcdefghijk", a200,
				a200 + ".ab-c", a200,
				"b".repeat(201), "b".repeat(200),
				"b".repeat(199) + " c", "b".repeat(199),
				"\u200B".repeat(200) + "a", null));
	}

	@Test
	@DisplayName("[content-import/R33-S13] A malformed file name header is refused and stores nothing")
	void aMalformedHeaderIsRefused() {
		// given a logged-in teacher A and a valid PNG
		TestClient teacher = loggedInTeacher("a@example.com");
		Map<String, String> malformed = names(
				"NUL in filename", "form-data; name=\"file\"; filename=\"a\0.png\"",
				"filename* in windows-1251", "form-data; name=\"file\"; filename*=windows-1251''x.png",
				"encoded word with an unknown charset", "form-data; name=\"file\"; filename=\"=?x-unknown?Q?a?=\"");

		// when teacher A sends each of them, and then the part with no filename
		List<Executable> claims = new ArrayList<>();
		malformed.forEach((label, disposition) -> {
			Response response = uploadDisposition(teacher, disposition);
			// then each of the three is 400 MALFORMED_REQUEST with nothing stored
			claims.add(refused(label, response, "MALFORMED_REQUEST"));
			claims.addAll(nothingStored(label));
		});
		Response noName = uploadDisposition(teacher, "form-data; name=\"file\"");

		// and the fourth is 400 VALIDATION_FAILED for the file, with nothing stored
		claims.add(refused("no filename", noName, "VALIDATION_FAILED"));
		claims.add(() -> assertEquals(List.of(Map.of("field", "file", "code", "REQUIRED")),
				noName.jsonPath().getList("errors"), "no filename"));
		claims.addAll(nothingStored("no filename"));
		assertAll(claims);
	}

	private static Executable refused(String label, Response response, String code) {
		return () -> assertEquals("400 " + code, response.statusCode() + " " + response.jsonPath().getString("code"),
				label);
	}

	/** What is stored now, read at once, so that each request is checked on its own. */
	private List<Executable> nothingStored(String label) {
		long rows = countRows("import_files");
		List<String> keys = storedKeys();
		List<String> temp = tempFiles();
		return List.of(
				() -> assertEquals(0, rows, label + ": rows"),
				() -> assertEquals(List.of(), keys, label + ": stored files"),
				() -> assertEquals(List.of(), temp, label + ": temp files"));
	}

	@Test
	@DisplayName("[content-import/R33-S14] Two files with one name are two imports with that name")
	void twoFilesWithOneNameAreTwoImports() {
		// given a logged-in teacher A and two different valid PNG files
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads both as "lesson.png" and lists the imports
		Response first = uploadUtf8(teacher, "lesson.png", ImportFixtures.png(10, 10));
		Response second = uploadUtf8(teacher, "lesson.png", ImportFixtures.png(11, 11));
		Response list = teacher.get(IMPORTS);

		// then both are 201 with different ids, and both items have the name
		assertAll(
				() -> assertEquals(201, first.statusCode()),
				() -> assertEquals(201, second.statusCode()),
				() -> assertNotEquals(first.jsonPath().getString("id"), second.jsonPath().getString("id")),
				() -> assertEquals(Set.of(first.jsonPath().getString("id"), second.jsonPath().getString("id")),
						Set.copyOf(list.jsonPath().getList("items.id", String.class))),
				() -> assertEquals(List.of("lesson.png", "lesson.png"), list.jsonPath().getList("items.fileName")));
	}

	@Test
	@DisplayName("[content-import/R33-S15] An import from before the change has no name")
	void anOldImportHasNoName() {
		// given teacher A with an import whose row was stored with no file_name
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		ImportRow old = createImport(teacherA, ImportFixtures.png(10, 10), "image/png", 10, 10);

		// when teacher A lists the imports and reads the import
		Response list = teacher.get(IMPORTS);
		Response detail = teacher.get(IMPORTS + "/" + old.id());

		// then both have the property fileName, and it is null
		assertAll(
				() -> assertTrue(list.jsonPath().getMap("items[0]").containsKey("fileName"), "list: no fileName"),
				() -> assertNull(list.jsonPath().get("items[0].fileName")),
				() -> assertTrue(detail.jsonPath().getMap("$").containsKey("fileName"), "import: no fileName"),
				() -> assertNull(detail.jsonPath().get("fileName")));
	}

	@Test
	@DisplayName("[content-import/R33-S16] The name is in no log line, error body or storage key")
	void theNameIsInNoLogErrorBodyOrKey() {
		// given a logged-in teacher A, the log output being captured, and names that all hold zqxname
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		try (LogCapture log = new LogCapture()) {
			// when teacher A uploads a PNG, an HTML page, a PNG over the size limit and a PNG with a NUL in the name,
			// then lists the imports and reads the accepted one
			Response accepted = uploadUtf8(teacher, "zqxname.png");
			Response html = uploadUtf8(teacher, "zqxname.html", ImportFixtures.html(200));
			Response tooLarge = uploadUtf8(teacher, "zqxname big.png", ImportFixtures.png(10, 10, 1001));
			Response nul = uploadRaw(teacher, "zqxname\0.png");
			Response list = teacher.get(IMPORTS);
			Response detail = teacher.get(IMPORTS + "/" + accepted.jsonPath().getString("id"));
			String text = log.text();
			String key = importRows().get(0).storageKey();
			String record = new ImportFile(UUID.randomUUID(), teacherA, "image/png", 100, "0".repeat(64), key,
					ImportFile.READY, null, Instant.now(clock), "zqxname.png").toString();

			// then the first is 201 with the name, the others are refused, and the name appears nowhere else
			assertAll(
					() -> assertEquals(201, accepted.statusCode()),
					() -> assertTrue(String.valueOf(accepted.jsonPath().getString("fileName")).contains("zqxname"),
							"fileName: " + accepted.jsonPath().getString("fileName")),
					() -> assertEquals(415, html.statusCode()),
					() -> assertEquals(413, tooLarge.statusCode()),
					() -> assertEquals(400, nul.statusCode()),
					() -> assertEquals(200, list.statusCode()),
					() -> assertEquals(200, detail.statusCode()),
					() -> assertFalse(text.contains("zqxname"), "a log line holds the name"),
					() -> assertFalse(html.asString().contains("zqxname"), html.asString()),
					() -> assertFalse(tooLarge.asString().contains("zqxname"), tooLarge.asString()),
					() -> assertFalse(nul.asString().contains("zqxname"), nul.asString()),
					() -> assertFalse(key.contains("zqxname"), key),
					() -> assertFalse(record.contains("zqxname"), record));
		}
	}

	@Test
	@DisplayName("[content-import/R33-S18] A `filename*` or an encoded word is decoded and cleaned like a plain name")
	void otherFormsAreDecodedAndCleaned() {
		// given a logged-in teacher A, a part with filename and filename*, and one with an encoded word "a/Урок 3.png"
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads a valid PNG in each
		Response extended = uploadDisposition(teacher, "form-data; name=\"file\"; filename=\"plain.png\"; "
				+ "filename*=UTF-8''..%2F%D0%A3%D1%80%D0%BE%D0%BA%2522%01.png");
		Response encoded = uploadRaw(teacher, "=?UTF-8?B?YS/Qo9GA0L7QuiAzLnBuZw==?=");

		// then each is 201 with the decoded and cleaned name
		List<Executable> claims = new ArrayList<>(named("filename*", extended, "Урок\".png"));
		claims.addAll(named("encoded word", encoded, "Урок 3.png"));
		assertAll(claims);
	}
}
