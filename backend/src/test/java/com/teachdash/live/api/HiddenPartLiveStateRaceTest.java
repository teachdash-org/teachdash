package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** live-lesson R7: hiding a part racing a follow or a focus, behind the lesson row held by the test. */
class HiddenPartLiveStateRaceTest extends LiveEventApiTest {

	private static final String LOCK_LESSON = "select 1 from lessons where id = ? for update";

	@Autowired
	private DataSource dataSource;

	/** The stored follow state after a run. */
	private record Stored(
			UUID partId,
			UUID itemId) {
	}

	private Stored stored(UUID session) {
		return jdbc.sql("select follow_part_id, focus_item_id from live_sessions where id = :id")
				.param("id", session)
				.query((rs, i) -> new Stored(rs.getObject("follow_part_id", UUID.class),
						rs.getObject("focus_item_id", UUID.class)))
				.single();
	}

	private static void assertStatus(String run, Response response, int status) {
		assertEquals(status, response.statusCode(), run + ": " + response.asString());
	}

	private static void assertError(String run, Response response, String code) {
		assertStatus(run, response, 409);
		assertEquals(code, response.jsonPath().getString("code"), run + ": " + response.asString());
	}

	@Test
	@DisplayName("[live-lesson/R7-S19] Hiding racing a follow never leaves a hidden part followed")
	void hidingRacingAFollowNeverLeavesAHiddenPartFollowed() throws Exception {
		// given an active session on a lesson with a part with an item for each run
		UUID teacher = teacher("Teacher A", "a@example.com");
		Teaching teaching = teaching(teacher, "English B1", "Past simple");
		UUID session = activeSession(teaching);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		List<Executable> checks = new ArrayList<>();
		int position = 1;

		// when the hide PUT and the state PUT are sent in both orders behind the held lesson row
		for (String kind : List.of("follow", "focus")) {
			for (boolean hideFirst : List.of(true, false)) {
				String run = kind + (hideFirst ? ", hide first" : ", state first");
				UUID part = createPart(teacher, teaching.lesson(), "Part " + position, position);
				UUID item = createItem(teacher, part, "free-text",
						FreeTextPayloads.json(FreeTextPayloads.payload("Task " + position)), 1);
				position++;
				storeState(session, null, null, Instant.now(clock));
				Callable<Response> hide = () -> client.put("/api/teacher/courses/" + teaching.course() + "/lessons/"
						+ teaching.lesson() + "/parts/" + part + "/hidden");
				String itemText = kind.equals("focus") ? "\"" + item + "\"" : "null";
				Callable<Response> state = () -> other.put(START + "/" + session + "/state",
						"{\"partId\": \"" + part + "\", \"itemId\": " + itemText + "}");

				Held held = HeldRace.behind(dataSource, jdbc, run, LOCK_LESSON, teaching.lesson(),
						hideFirst ? hide : state, hideFirst ? state : hide);
				Stored after = stored(session);

				// then hide first refuses the state PUT, state first is 204 and then cleared
				checks.add(held::assertQueued);
				if (hideFirst) {
					checks.add(() -> assertStatus(run + ", hide", held.first(), 200));
					checks.add(() -> assertError(run + ", state", held.second(),
							kind.equals("follow") ? "PART_HIDDEN" : "ITEM_TEACHER_ONLY"));
				}
				else {
					checks.add(() -> assertStatus(run + ", state", held.first(), 204));
					checks.add(() -> assertStatus(run + ", hide", held.second(), 200));
				}
				// and the stored partId and itemId are null in every run
				checks.add(() -> assertNull(after.partId(), run + ": a part is followed"));
				checks.add(() -> assertNull(after.itemId(), run + ": an item is focused"));
				checks.add(() -> assertTrue(isPartHidden(part), run + ": not hidden"));
			}
		}
		assertAll(checks);
	}
}
