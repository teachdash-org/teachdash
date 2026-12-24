package com.teachdash.lessons.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.lessons.support.LessonCopyApiTest;
import com.teachdash.support.TestClient;

/** content-copy R1: a copy keeps the hints of its items, and they are its own. */
class CopyLessonHintTest extends LessonCopyApiTest {

	/** A lesson of one part with the items in order and their hints, null for none. */
	private record Source(
			UUID course,
			UUID lesson,
			UUID part,
			List<UUID> items,
			List<String> hints) {
	}

	private Source source(UUID teacher, String language, String title, String first, String last) {
		UUID course = createCourse(teacher, title, language, language);
		UUID lesson = createLesson(teacher, course, title, 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID one = createItem(teacher, part, "theory", "{\"text\":\"One\"}", 1, title + " one");
		UUID two = createItem(teacher, part, "theory", "{\"text\":\"Two\"}", 2, title + " two");
		UUID three = createItem(teacher, part, "theory", "{\"text\":\"Three\"}", 3, title + " three");
		setHint(one, first);
		setHint(three, last);
		return new Source(course, lesson, part, List.of(one, two, three), Arrays.asList(first, null, last));
	}

	private static String itemsPath(Object course, Object lesson, Object part) {
		return lessonPath(course, lesson) + "/parts/" + part + "/items";
	}

	private static void assertHints(Response listed, List<String> hints) {
		assertEquals(200, listed.statusCode(), listed.asString());
		assertEquals(List.of(1, 2, 3), listed.jsonPath().getList("position"));
		List<Map<String, Object>> items = listed.jsonPath().getList("$");
		assertEquals(List.of(true, true, true), items.stream().map(item -> item.containsKey("hint")).toList(),
				listed.asString());
		assertEquals(hints, listed.jsonPath().getList("hint"));
	}

	private List<String> storedHints(List<UUID> items) {
		List<String> hints = new ArrayList<>();
		items.forEach(item -> hints.add(storedHint(item)));
		return hints;
	}

	/** The item ids of the copy; random ids when the copy has not three items, so the test goes on to its THEN. */
	private static List<UUID> itemIds(LessonContent copy) {
		if (copy.items().size() != 3) {
			return List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
		}
		return copy.items().stream().map(ItemContent::id).toList();
	}

	@Test
	@DisplayName("[content-copy/R1-S8] A copy keeps the hints, and its hints are its own")
	void aCopyKeepsTheHintsAndItsHintsAreItsOwn() {
		// given an English and a Russian lesson of teacher A, each with hinted items and an item without a hint
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Source english = source(teacher, "en", "Greetings", "Think of the article", "Look at the verb");
		Source russian = source(teacher, "ru", "Приветствия", "Вспомните падеж", "Найдите сказуемое");
		TestClient client = loggedInAs("a@example.com");

		// when teacher A copies each, lists the copies, then replaces a hint on one copy and clears one on the other
		LessonContent englishCopy = readLesson(copiedId(copy(client, english.course(), english.lesson())));
		LessonContent russianCopy = readLesson(copiedId(copy(client, russian.course(), russian.lesson())));
		String englishItems = itemsPath(english.course(), englishCopy.id(), englishCopy.firstPartIdOrRandom());
		String russianItems = itemsPath(russian.course(), russianCopy.id(), russianCopy.firstPartIdOrRandom());
		Response englishListed = client.get(englishItems);
		Response russianListed = client.get(russianItems);
		Response englishOriginal = client.get(itemsPath(english.course(), english.lesson(), english.part()));
		Response russianOriginal = client.get(itemsPath(russian.course(), russian.lesson(), russian.part()));
		List<UUID> englishCopied = itemIds(englishCopy);
		List<UUID> russianCopied = itemIds(russianCopy);
		List<String> englishStored = englishCopy.items().size() == 3 ? storedHints(englishCopied) : List.of();
		List<String> russianStored = russianCopy.items().size() == 3 ? storedHints(russianCopied) : List.of();
		Response replaced = client.put(englishItems + "/" + englishCopied.get(0) + "/hint",
				Map.of("text", "A new hint"));
		Response cleared = client.delete(russianItems + "/" + russianCopied.get(0) + "/hint");
		Response englishAfter = client.get(englishItems);
		Response russianAfter = client.get(russianItems);

		// then each copy has the same hints at the same positions, and after the changes both originals keep theirs
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertHints(englishOriginal, english.hints()));
		checks.add(() -> assertHints(russianOriginal, russian.hints()));
		checks.add(() -> assertHints(englishListed, english.hints()));
		checks.add(() -> assertHints(russianListed, russian.hints()));
		checks.add(() -> assertEquals(english.hints(), englishStored));
		checks.add(() -> assertEquals(russian.hints(), russianStored));
		checks.add(() -> assertEquals(200, replaced.statusCode(), replaced.asString()));
		checks.add(() -> assertEquals(200, cleared.statusCode(), cleared.asString()));
		checks.add(() -> assertHints(englishAfter, Arrays.asList("A new hint", null, "Look at the verb")));
		checks.add(() -> assertHints(russianAfter, Arrays.asList(null, null, "Найдите сказуемое")));
		checks.add(() -> assertEquals(english.hints(), storedHints(english.items())));
		checks.add(() -> assertEquals(russian.hints(), storedHints(russian.items())));
		assertAll(checks);
	}
}
