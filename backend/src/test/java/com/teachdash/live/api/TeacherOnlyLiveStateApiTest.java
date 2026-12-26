package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** live-lesson R7 for teacher-only items. */
class TeacherOnlyLiveStateApiTest extends LiveEventApiTest {

	private static final String LOCK_LESSON = "select id from lessons where id = ? for update";

	private static final long REQUEST_LIMIT_SECONDS = 30;

	@Autowired
	private DataSource dataSource;

	/** The stored state of a session. */
	private record Stored(
			UUID partId,
			UUID itemId,
			Instant updatedAt) {
	}

	/** A session of a teacher on a lesson with two parts, the first holding a hidden and a visible item. */
	private record Fixture(
			Teaching teaching,
			UUID session,
			UUID reading,
			UUID writing,
			UUID hidden,
			UUID visible,
			TestClient teacher,
			SseStream owner,
			SseStream student) {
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

	private static String flagPath(Teaching teaching, UUID part, UUID item) {
		return "/api/teacher/courses/" + teaching.course() + "/lessons/" + teaching.lesson() + "/parts/" + part
				+ "/items/" + item + "/teacher-only";
	}

	private Fixture fixture(String email, String course, String lesson, String studentEmail) {
		UUID teacher = teacher("Teacher " + email, email);
		Teaching teaching = teaching(teacher, course, lesson);
		UUID student = openStudent(teaching, "Student " + studentEmail, studentEmail);
		UUID reading = createPart(teacher, teaching.lesson(), "Reading", 1);
		UUID writing = createPart(teacher, teaching.lesson(), "Writing", 2);
		UUID hidden = freeText(teacher, reading, "Note", 1);
		UUID visible = freeText(teacher, reading, "Task", 2);
		UUID session = activeSession(teaching, student);
		TestClient client = loggedInAs(email);
		SseStream owner = stream(client, teacherEvents(session));
		owner.awaitEvent("state");
		SseStream studentStream = stream(loggedInAs(studentEmail), STUDENT_EVENTS);
		studentStream.awaitEvent("state");
		return new Fixture(teaching, session, reading, writing, hidden, visible, client, owner, studentStream);
	}

	/** The next event of the stream is state-changed with exactly these ids. */
	private static void assertNextChange(SseStream stream, UUID part, UUID item) {
		Event event = stream.awaitEvent("state-changed");
		JsonNode data = event.json();
		assertEquals(Set.of("partId", "itemId"), keys(data));
		assertEquals(part.toString(), data.get("partId").asString(), event.data());
		if (item == null) {
			assertTrue(data.get("itemId").isNull(), event.data());
		}
		else {
			assertEquals(item.toString(), data.get("itemId").asString(), event.data());
		}
	}

	private static void assertContentChanged(Event event) {
		assertEquals("content-changed {}", event.name() + " " + event.data());
	}

	/** For a few heartbeats the stream gets exactly one content-changed, no other event, and stays open. */
	private void assertOnlyContentChanged(SseStream stream) {
		List<SseStream.Item> items = readQuiet(stream);
		assertEquals(List.of("content-changed {}"), items.stream()
				.filter(Event.class::isInstance)
				.map(item -> ((Event) item).name() + " " + ((Event) item).data())
				.toList());
		assertTrue(items.stream().noneMatch(SseStream.Closed.class::isInstance), "the stream was closed");
	}

	/** The state read holds these ids and this time. */
	private static void assertStateRead(Fixture f, UUID item, Instant updatedAt) {
		Response response = f.teacher().get(statePath(f.session()));
		assertEquals(200, response.statusCode(), response.asString());
		JsonNode state = json(response);
		assertEquals(f.reading().toString(), state.get("partId").asString(), response.asString());
		if (item == null) {
			assertTrue(state.get("itemId").isNull(), response.asString());
		}
		else {
			assertEquals(item.toString(), state.get("itemId").asString(), response.asString());
		}
		assertEquals(updatedAt, Instant.parse(state.get("updatedAt").asString()));
	}

	@Test
	@DisplayName("[live-lesson/R7-S14] A teacher-only item cannot be followed")
	void aTeacherOnlyItemCannotBeFollowed() {
		// given an active session on an English and on a Russian lesson, each with a hidden item and a stored state
		List<Fixture> fixtures = List.of(
				fixture("a@example.com", "English B1", "Past simple", "anna@example.com"),
				fixture("b@example.com", "Литература 9 класс", "Падежи и склонения", "boris@example.com"));
		Instant storedAt = Instant.now(clock);
		for (Fixture f : fixtures) {
			storeState(f.session(), f.reading(), f.visible(), storedAt);
			hideItem(f.hidden());
		}
		testClock().advance(Duration.ofMinutes(5));

		for (Fixture f : fixtures) {
			// when the teacher sets the hidden item with its part, and then with another part
			Response own = follow(f.teacher(), f.session(), f.reading(), f.hidden());
			Response other = follow(f.teacher(), f.session(), f.writing(), f.hidden());

			// then the first is 409 ITEM_TEACHER_ONLY with no errors and the second 400 on itemId
			assertConflict(own, "ITEM_TEACHER_ONLY");
			assertFieldError(other, "itemId", "INVALID_FORMAT");
			// and the state is unchanged
			assertEquals(new Stored(f.reading(), f.visible(), storedAt), stored(f.session()));
			// and no event is sent: the next one on each stream is that of a later change
			assertEmpty(follow(f.teacher(), f.session(), f.writing(), null), 204);
			assertNextChange(f.owner(), f.writing(), null);
			assertNextChange(f.student(), f.writing(), null);
		}
	}

	@Test
	@DisplayName("[live-lesson/R7-S15] Hiding the followed item clears it and tells the streams")
	void hidingTheFollowedItemClearsItAndTellsTheStreams() {
		// given an active session following an item, with the teacher and a student connected
		Fixture f = fixture("a@example.com", "English B1", "Past simple", "anna@example.com");
		UUID followed = f.visible();
		UUID other = f.hidden();
		assertEmpty(follow(f.teacher(), f.session(), f.reading(), followed), 204);
		assertNextChange(f.owner(), f.reading(), followed);
		assertNextChange(f.student(), f.reading(), followed);
		Instant storedAt = stored(f.session()).updatedAt();
		testClock().advance(Duration.ofMinutes(5));

		// when the teacher hides another item
		Response hideOther = f.teacher().put(flagPath(f.teaching(), f.reading(), other));

		// then it sends content-changed only, no state-changed, and the focus stays
		assertEquals(200, hideOther.statusCode(), hideOther.asString());
		assertOnlyContentChanged(f.owner());
		assertOnlyContentChanged(f.student());
		assertStateRead(f, followed, storedAt);

		// when the teacher hides the followed one
		Response hide = f.teacher().put(flagPath(f.teaching(), f.reading(), followed));

		// then both streams are sent the part with no item, and a state read gives the same
		assertEquals(200, hide.statusCode(), hide.asString());
		assertNextChange(f.owner(), f.reading(), null);
		assertNextChange(f.student(), f.reading(), null);
		assertContentChanged(f.owner().awaitEvent());
		assertContentChanged(f.student().awaitEvent());
		assertStateRead(f, null, storedAt);

		// when the teacher clears its flag
		Response clear = f.teacher().delete(flagPath(f.teaching(), f.reading(), followed));

		// then it sends content-changed only, no state-changed: the next event is that of a later change
		assertEquals(200, clear.statusCode(), clear.asString());
		assertStateRead(f, null, storedAt);
		assertOnlyContentChanged(f.owner());
		assertOnlyContentChanged(f.student());
		assertEmpty(follow(f.teacher(), f.session(), f.reading(), followed), 204);
		assertNextChange(f.owner(), f.reading(), followed);
		assertNextChange(f.student(), f.reading(), followed);
	}

	/** The responses of two requests sent in order behind the held row, and those not seen waiting there. */
	private record Raced(
			Response first,
			Response second,
			List<String> notWaiting) {
	}

	private Raced race(UUID lesson, String firstName, Callable<Response> first, String secondName,
			Callable<Response> second) throws Exception {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, LOCK_LESSON, lesson)) {
			ExecutorService pool = Executors.newFixedThreadPool(2);
			try {
				Set<Integer> waiting = new HashSet<>();
				Future<Response> firstRequest = pool.submit(first);
				awaitWaiting(lock, waiting, firstName, firstRequest, notWaiting);
				Future<Response> secondRequest = pool.submit(second);
				awaitWaiting(lock, waiting, secondName, secondRequest, notWaiting);
				lock.release();
				return new Raced(firstRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
						secondRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS), notWaiting);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}
	}

	private void awaitWaiting(HeldLock lock, Set<Integer> waiting, String name, Future<Response> request,
			List<String> notWaiting) {
		try {
			lock.awaitNewWaiter(jdbc, waiting, name, request);
		}
		catch (AssertionError e) {
			notWaiting.add(e.getMessage());
		}
	}

	@Test
	@DisplayName("[live-lesson/R7-S16] Hiding racing a follow never leaves a hidden item followed")
	void hidingRacingAFollowNeverLeavesAHiddenItemFollowed() throws Exception {
		// given an active session, and two items to hide while they are followed
		UUID teacher = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacher, "English B1", "Past simple");
		UUID reading = createPart(teacher, english.lesson(), "Reading", 1);
		UUID hideFirst = freeText(teacher, reading, "Exercise 1", 1);
		UUID followFirst = freeText(teacher, reading, "Exercise 2", 2);
		UUID session = activeSession(english);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();

		// when the flag PUT and the follow wait behind the held lesson row, the flag first
		Raced flag = race(english.lesson(),
				"the PUT", () -> client.put(flagPath(english, reading, hideFirst)),
				"the follow", () -> follow(other, session, reading, hideFirst));
		Stored afterFlag = stored(session);
		// and in the other order
		Raced followed = race(english.lesson(),
				"the follow", () -> follow(other, session, reading, followFirst),
				"the PUT", () -> client.put(flagPath(english, reading, followFirst)));
		Stored afterFollow = stored(session);

		// then with the flag first the follow is 409 ITEM_TEACHER_ONLY and nothing is followed
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(200, flag.first().statusCode(), flag.first().asString()));
		checks.add(() -> assertConflict(flag.second(), "ITEM_TEACHER_ONLY"));
		checks.add(() -> assertNull(afterFlag.itemId(), afterFlag.toString()));
		checks.add(() -> assertNull(afterFlag.partId(), afterFlag.toString()));
		// and with the follow first it is 204 and the hide then clears the item
		checks.add(() -> assertEquals(204, followed.first().statusCode(), followed.first().asString()));
		checks.add(() -> assertEquals(200, followed.second().statusCode(), followed.second().asString()));
		checks.add(() -> assertEquals(reading, afterFollow.partId(), afterFollow.toString()));
		checks.add(() -> assertNull(afterFollow.itemId(), afterFollow.toString()));
		checks.add(() -> assertTrue(isHidden(hideFirst) && isHidden(followFirst)));
		// and every request was seen queued behind the held row, so each order was really held
		checks.add(() -> assertTrue(flag.notWaiting().isEmpty(), flag.notWaiting().toString()));
		checks.add(() -> assertTrue(followed.notWaiting().isEmpty(), followed.notWaiting().toString()));
		assertAll(checks);
	}
}
