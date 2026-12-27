package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** live-lesson R7 for hidden parts. */
class HiddenPartLiveStateApiTest extends LiveEventApiTest {

	private static final String STUDENT_STATE = "/api/student/live-session/state";

	/** The stored state of a session. */
	private record Stored(
			UUID partId,
			UUID itemId,
			Instant updatedAt) {
	}

	private Stored stored(UUID session) {
		return jdbc.sql("select follow_part_id, focus_item_id, state_updated_at from live_sessions where id = :id")
				.param("id", session)
				.query((rs, i) -> {
					Timestamp updatedAt = rs.getTimestamp("state_updated_at");
					return new Stored(rs.getObject("follow_part_id", UUID.class),
							rs.getObject("focus_item_id", UUID.class),
							updatedAt == null ? null : updatedAt.toInstant());
				})
				.single();
	}

	private UUID freeText(UUID teacher, UUID part, String prompt, int position) {
		return createItem(teacher, part, "free-text", FreeTextPayloads.json(FreeTextPayloads.payload(prompt)),
				position);
	}

	private static String statePath(Object session) {
		return START + "/" + session + "/state";
	}

	private static Response follow(TestClient client, UUID session, UUID part, UUID item) {
		String itemText = item == null ? "null" : "\"" + item + "\"";
		return client.put(statePath(session), "{\"partId\": \"" + part + "\", \"itemId\": " + itemText + "}");
	}

	private static String hiddenPath(Teaching teaching, UUID part) {
		return "/api/teacher/courses/" + teaching.course() + "/lessons/" + teaching.lesson() + "/parts/" + part
				+ "/hidden";
	}

	/** A session on a lesson with a visible part with an item and a hidden part with a plain and a teacher-only one. */
	private record Lesson(
			UUID session,
			UUID visiblePart,
			UUID visibleItem,
			UUID hiddenPart,
			UUID plain,
			UUID secret,
			TestClient teacher,
			SseStream owner,
			SseStream student) {
	}

	private Lesson lesson(String email, String course, String title, String studentEmail) {
		UUID teacher = teacher("Teacher " + email, email);
		Teaching teaching = teaching(teacher, course, title);
		UUID student = openStudent(teaching, "Student " + studentEmail, studentEmail);
		UUID visiblePart = createPart(teacher, teaching.lesson(), "Reading", 1);
		UUID hiddenPart = createPart(teacher, teaching.lesson(), "Draft", 2);
		UUID visibleItem = freeText(teacher, visiblePart, "Task", 1);
		UUID plain = freeText(teacher, hiddenPart, "Plain", 1);
		UUID secret = freeText(teacher, hiddenPart, "Note", 2);
		hideItem(secret);
		hidePart(hiddenPart);
		UUID session = activeSession(teaching, student);
		storeState(session, visiblePart, visibleItem, Instant.now(clock));
		TestClient client = loggedInAs(email);
		SseStream owner = stream(client, teacherEvents(session));
		owner.awaitEvent("state");
		SseStream studentStream = stream(loggedInAs(studentEmail), STUDENT_EVENTS);
		studentStream.awaitEvent("state");
		return new Lesson(session, visiblePart, visibleItem, hiddenPart, plain, secret, client, owner, studentStream);
	}

	private static void assertError(Response response, int status, String code) {
		assertEquals(status, response.statusCode(), response.asString());
		assertEquals(code, response.jsonPath().getString("code"), response.asString());
	}

	/** The data holds exactly these ids, a null as a JSON null. */
	private static void assertIds(JsonNode data, UUID part, UUID item, String text) {
		assertEquals(part == null ? null : part.toString(), asText(data.get("partId")), text);
		assertEquals(item == null ? null : item.toString(), asText(data.get("itemId")), text);
	}

	private static String asText(JsonNode node) {
		return node.isNull() ? null : node.asString();
	}

	@Test
	@DisplayName("[live-lesson/R7-S17] A hidden part cannot be followed and its items cannot be focused")
	void aHiddenPartCannotBeFollowedAndItsItemsCannotBeFocused() {
		// given active sessions on an English and a Russian lesson, each with a visible part with an item and a hidden
		// part with a plain and a teacher-only item
		List<Lesson> lessons = List.of(
				lesson("a@example.com", "English B1", "Past simple", "anna@example.com"),
				lesson("b@example.com", "Литература 9 класс", "Падежи и склонения", "boris@example.com"));
		List<Executable> checks = new ArrayList<>();
		for (Lesson f : lessons) {
			Stored before = stored(f.session());
			testClock().advance(Duration.ofMinutes(5));

			// when the teacher sets the hidden part with no item, with each of its items, with the visible part's item
			// and with an unknown item id
			Response noItem = follow(f.teacher(), f.session(), f.hiddenPart(), null);
			Response plain = follow(f.teacher(), f.session(), f.hiddenPart(), f.plain());
			Response secret = follow(f.teacher(), f.session(), f.hiddenPart(), f.secret());
			Response otherPart = follow(f.teacher(), f.session(), f.hiddenPart(), f.visibleItem());
			Response unknown = follow(f.teacher(), f.session(), f.hiddenPart(), UUID.randomUUID());
			Stored after = stored(f.session());
			List<Item> ownerItems = readQuiet(f.owner());
			List<Item> studentItems = readQuiet(f.student());

			// then 409 PART_HIDDEN, 409 ITEM_TEACHER_ONLY twice, 400 on itemId and 404, the 409s without errors
			checks.add(() -> assertError(noItem, 409, "PART_HIDDEN"));
			checks.add(() -> assertError(plain, 409, "ITEM_TEACHER_ONLY"));
			checks.add(() -> assertError(secret, 409, "ITEM_TEACHER_ONLY"));
			for (Response response : List.of(noItem, plain, secret)) {
				checks.add(() -> assertFalse(response.asString().contains("\"errors\""), response.asString()));
			}
			checks.add(() -> assertFieldError(otherPart, "itemId", "INVALID_FORMAT"));
			checks.add(() -> assertError(unknown, 404, "NOT_FOUND"));
			// and the state and updatedAt are unchanged and no event is sent
			checks.add(() -> assertEquals(before, after));
			checks.add(() -> assertNoEvent(ownerItems));
			checks.add(() -> assertNoEvent(studentItems));
		}
		assertAll(checks);
	}

	private static List<Event> events(List<Item> items) {
		return items.stream().filter(Event.class::isInstance).map(Event.class::cast).toList();
	}

	private static void assertNoEvent(List<Item> items) {
		assertEquals(List.of(), events(items));
	}

	/** Exactly one content-changed with data {}, the announcement of a hide or a show, and no other event. */
	private static void assertContentChangedOnly(List<Item> items) {
		assertEquals(List.of("content-changed {}"),
				events(items).stream().map(event -> event.name() + " " + event.data()).toList(), items.toString());
	}

	/** Exactly one state-changed, with both ids null, then one content-changed with data {}. */
	private static void assertClearedAndContentChanged(List<Item> items) {
		List<Event> events = events(items);
		assertEquals(2, events.size(), items.toString());
		assertEquals("state-changed", events.get(0).name(), items.toString());
		assertIds(events.get(0).json(), null, null, events.get(0).data());
		assertEquals("content-changed", events.get(1).name(), items.toString());
		assertEquals("{}", events.get(1).data(), items.toString());
	}

	@Test
	@DisplayName("[live-lesson/R7-S18] Hiding the followed part clears follow and focus and tells the streams")
	void hidingTheFollowedPartClearsFollowAndFocusAndTellsTheStreams() {
		// given active sessions of two teachers, each following a part, with the teacher and a student connected
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID followed = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID item = freeText(teacherA, followed, "Task", 1);
		UUID firstOther = createPart(teacherA, english.lesson(), "Writing", 2);
		UUID secondOther = createPart(teacherA, english.lesson(), "Listening", 3);
		UUID session = activeSession(english, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching russian = teaching(teacherB, "Литература 9 класс", "Падежи");
		UUID boris = openStudent(russian, "Борис", "boris@example.com");
		UUID otherPart = createPart(teacherB, russian.lesson(), "Чтение", 1);
		UUID otherSession = activeSession(russian, boris);
		storeState(otherSession, otherPart, null, Instant.now(clock));
		Stored otherBefore = stored(otherSession);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream owner = stream(teacher, teacherEvents(session));
		owner.awaitEvent("state");
		SseStream studentStream = stream(student, STUDENT_EVENTS);
		studentStream.awaitEvent("state");
		SseStream bystander = stream(loggedInAs("boris@example.com"), STUDENT_EVENTS);
		bystander.awaitEvent("state");

		List<Executable> checks = new ArrayList<>();
		int run = 0;
		for (UUID focus : new UUID[] { null, item }) {
			UUID other = run++ == 0 ? firstOther : secondOther;
			String name = focus == null ? "following the part: " : "focused on the item: ";
			showPart(followed);
			assertEmpty(follow(teacher, session, followed, focus), 204);
			owner.awaitEvent("state-changed");
			studentStream.awaitEvent("state-changed");
			Instant storedAt = stored(session).updatedAt();
			testClock().advance(Duration.ofMinutes(5));

			// when teacher A hides another part, then the followed one, then shows it
			Response hideOther = teacher.put(hiddenPath(english, other));
			List<Item> ownerAfterOther = readQuiet(owner);
			List<Item> studentAfterOther = readQuiet(studentStream);
			Response hide = teacher.put(hiddenPath(english, followed));
			List<Item> ownerAfterHide = readQuiet(owner);
			List<Item> studentAfterHide = readQuiet(studentStream);
			Response read = student.get(STUDENT_STATE);
			SseStream reconnected = stream(student, STUDENT_EVENTS);
			Event first = reconnected.awaitEvent("state");
			reconnected.close();
			Response show = teacher.delete(hiddenPath(english, followed));
			List<Item> ownerAfterShow = readQuiet(owner);
			List<Item> studentAfterShow = readQuiet(studentStream);
			Stored storedAfter = stored(session);

			// then the first hide and the show send content-changed only and no state-changed
			checks.add(() -> assertEquals(200, hideOther.statusCode(), name + hideOther.asString()));
			checks.add(() -> assertContentChangedOnly(ownerAfterOther));
			checks.add(() -> assertContentChangedOnly(studentAfterOther));
			checks.add(() -> assertEquals(200, show.statusCode(), name + show.asString()));
			checks.add(() -> assertContentChangedOnly(ownerAfterShow));
			checks.add(() -> assertContentChangedOnly(studentAfterShow));
			// the hide of the followed part sends state-changed with both ids null to both streams, then content-changed
			checks.add(() -> assertEquals(200, hide.statusCode(), name + hide.asString()));
			checks.add(() -> assertClearedAndContentChanged(ownerAfterHide));
			checks.add(() -> assertClearedAndContentChanged(studentAfterHide));
			// the state read and the first state of a reconnected stream give the same, updatedAt unchanged
			checks.add(() -> {
				assertEquals(200, read.statusCode(), name + read.asString());
				JsonNode state = json(read);
				assertIds(state, null, null, name + read.asString());
				assertEquals(storedAt, Instant.parse(state.get("updatedAt").asString()), name);
			});
			checks.add(() -> assertIds(first.json(), null, null, name + first.data()));
			checks.add(() -> assertEquals(new Stored(null, null, storedAt), storedAfter, name));
		}
		// and the other teacher's session is untouched
		List<Item> bystanderItems = readQuiet(bystander);
		checks.add(() -> assertEquals(otherBefore, stored(otherSession)));
		checks.add(() -> assertNoEvent(bystanderItems));
		checks.add(() -> assertTrue(isPartHidden(firstOther) && isPartHidden(secondOther), "other parts hidden"));
		assertAll(checks);
	}
}
