package com.teachdash.notifications.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

import io.restassured.response.Response;

import tools.jackson.databind.JsonNode;

import com.teachdash.notifications.domain.NotificationPair;
import com.teachdash.notifications.domain.NotificationType;
import com.teachdash.notifications.domain.Notifications;
import com.teachdash.notifications.support.NotificationApiTest;
import com.teachdash.support.TestClient;

/** notifications R2: the list and the unread count. */
class NotificationReadTest extends NotificationApiTest {

	@Autowired
	private Notifications notifications;

	@Autowired
	private TransactionTemplate transaction;

	@Test
	@DisplayName("[notifications/R2-S1] The list is newest first with exact properties")
	void theListIsNewestFirstWithExactProperties() {
		// given a logged-in student with three notifications stored at different times, newest last
		UUID teacher = createUser("TEACHER", "Ольга Петрова", "olga@example.com", PASSWORD, true);
		UUID anna = teacherStudent(teacher, "Anna Smith", "anna@example.com");
		UUID other = teacherStudent(teacher, "Борис Орлов", "boris@example.com");
		Instant now = now();
		Instant oldest = now.minus(Duration.ofHours(3));
		Instant middle = now.minus(Duration.ofHours(2));
		Instant newest = now.minus(Duration.ofHours(1));
		JsonNode greetings = lessonOpenedParams(UUID.randomUUID(), UUID.randomUUID(), "Greetings", "Maria Jones");
		JsonNode russian = lessonsOpenedParams(UUID.randomUUID(), "Русский язык", 3, "Ольга Петрова");
		JsonNode fables = lessonOpenedParams(UUID.randomUUID(), UUID.randomUUID(), "Басни Крылова", "Ольга Петрова");
		// written neither oldest nor newest first, with ids whose order is not the order of the times
		UUID second = insertNotification(UUID.fromString("f0000000-0000-0000-0000-000000000002"), anna,
				LESSONS_OPENED, russian, teacher, anna, middle, null);
		UUID third = insertNotification(UUID.fromString("80000000-0000-0000-0000-000000000003"), anna, LESSON_OPENED,
				greetings, teacher, anna, oldest, now);
		UUID first = insertNotification(UUID.fromString("10000000-0000-0000-0000-000000000001"), anna, LESSON_OPENED,
				fables, teacher, anna, newest, null);
		unread(other, teacher, other, now);
		TestClient student = loggedInAs("anna@example.com");

		// when the student calls the list and the unread count
		Response list = listNotifications(student);
		Response count = unreadCount(student);

		// then both are 200 with no-store
		list.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		count.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		// and the list body has exactly items and total 3, the items newest first
		JsonNode body = bodyOf(list);
		assertEquals(Set.of("items", "total"), Set.copyOf(body.propertyNames()));
		assertInbox(list, first, second, third);
		// and each item has exactly the five properties with the stored values
		assertItem(body.get("items").get(0), LESSON_OPENED, fables, newest, false);
		assertItem(body.get("items").get(1), LESSONS_OPENED, russian, middle, false);
		assertItem(body.get("items").get(2), LESSON_OPENED, greetings, oldest, true);
		assertTrue(body.get("items").get(1).get("params").get("count").isNumber());
		// and the count body is exactly {count: 2}
		assertUnreadCount(count, 2);
	}

	@Test
	@DisplayName("[notifications/R2-S2] Pages, defaults and equal times")
	void pagesDefaultsAndEqualTimes() {
		// given a logged-in student with 25 notifications, written in mixed time order
		UUID student = createStudent("anna@example.com", PASSWORD);
		UUID other = createStudent("boris@example.com", PASSWORD);
		Instant now = now();
		// positions 8, 9 and 10 (newest first) share one time, across the border of the first page of 10
		List<UUID> tied = List.of(
				UUID.fromString("10000000-0000-0000-0000-000000000000"),
				UUID.fromString("80000000-0000-0000-0000-000000000000"),
				UUID.fromString("f0000000-0000-0000-0000-000000000000"));
		UUID[] expected = new UUID[25];
		int writtenTies = 0;
		for (int i = 0; i < 25; i++) {
			int position = i * 7 % 25;
			boolean tie = position >= 8 && position <= 10;
			// the three equal times are written lowest id first; newest first then means highest id first
			UUID id = tie ? tied.get(writtenTies++) : UUID.randomUUID();
			if (!tie) {
				expected[position] = id;
			}
			insertNotification(id, student, LESSON_OPENED, someParams(), null, null,
					now.minus(Duration.ofMinutes(tie ? 8 : position)), null);
		}
		expected[8] = tied.get(2);
		expected[9] = tied.get(1);
		expected[10] = tied.get(0);
		unread(other, null, null, now);
		TestClient client = loggedInAs("anna@example.com");

		// when the student lists with no parameters, with the defaults spelled out and with pages of 10
		Response plain = listNotifications(client);
		Response defaults = client.get("/api/notifications?page=0&size=20");
		List<Response> pages = new ArrayList<>();
		for (int page = 0; page < 4; page++) {
			pages.add(client.get("/api/notifications?size=10&page=" + page));
		}

		// then every response is 200 with total 25
		List<Response> all = new ArrayList<>(pages);
		all.add(plain);
		all.add(defaults);
		for (Response response : all) {
			response.then().statusCode(200).body("total", equalTo(25));
		}
		// and the first two have the same 20 items, ordered by created_at and then id, both descending
		List<UUID> ordered = List.of(expected);
		assertEquals(ordered.subList(0, 20), itemIds(plain));
		assertEquals(ordered.subList(0, 20), itemIds(defaults));
		// and the pages of 10 hold 10, 10, 5 and 0 items, together all 25 without repeats
		assertEquals(ordered.subList(0, 10), itemIds(pages.get(0)));
		assertEquals(ordered.subList(10, 20), itemIds(pages.get(1)));
		assertEquals(ordered.subList(20, 25), itemIds(pages.get(2)));
		assertEquals(List.of(), itemIds(pages.get(3)));
	}

	@Test
	@DisplayName("[notifications/R2-S3] Bad and unusual paging parameters")
	void badAndUnusualPagingParameters() {
		// given a logged-in student with two notifications
		UUID student = createStudent("anna@example.com", PASSWORD);
		Instant now = now();
		unread(student, null, null, now.minus(Duration.ofHours(1)));
		unread(student, null, null, now);
		TestClient client = loggedInAs("anna@example.com");

		// when the student lists with each set of parameters
		List<Response> bad = new ArrayList<>();
		for (String query : List.of("page=-1", "size=0", "size=101", "size=1.5", "page=abc", "size=2147483648")) {
			bad.add(client.getWithoutUrlEncoding("/api/notifications?" + query));
		}
		List<Response> good = new ArrayList<>();
		for (String query : List.of("page=2147483647&size=100", "size=1&size=abc", "page=&size=", "limit=1",
				"size=100")) {
			good.add(client.getWithoutUrlEncoding("/api/notifications?" + query));
		}

		// then the first six are 400 VALIDATION_FAILED with exactly the one error each, without the sent text
		List<JsonNode> errors = List.of(
				error("page", "INVALID_FORMAT"),
				error("size", "INVALID_FORMAT"),
				error("size", "INVALID_FORMAT"),
				error("size", "INVALID_TYPE"),
				error("page", "INVALID_TYPE"),
				error("size", "INVALID_TYPE"));
		for (int i = 0; i < bad.size(); i++) {
			Response response = bad.get(i);
			response.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
			assertEquals(errors.get(i), bodyOf(response).get("errors"), response.asString());
			assertFalse(response.asString().contains("abc"), response.asString());
		}
		// and the rest are 200 with total 2 and 0, 1, 2, 2 and 2 items
		for (Response response : good) {
			response.then().statusCode(200).body("total", equalTo(2));
		}
		assertEquals(List.of(0, 1, 2, 2, 2), good.stream().map(response -> itemIds(response).size()).toList());
	}

	@Test
	@DisplayName("[notifications/R2-S4] A user never sees or counts another user's notifications")
	void aUserNeverSeesOrCountsAnotherUsersNotifications() {
		// given teacher A with "Anna Smith" and "Борис Орлов", teacher B with a student, and their unread notifications
		UUID teacherA = createUser("TEACHER", "Maria Jones", "a@example.com", PASSWORD, true);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(teacherA, "Борис Орлов", "boris@example.com");
		UUID teacherB = createUser("TEACHER", "Ольга Петрова", "b@example.com", PASSWORD, true);
		UUID kate = teacherStudent(teacherB, "Kate Brown", "kate@example.com");
		Instant now = now();
		UUID annaOld = unread(anna, teacherA, anna, now.minus(Duration.ofHours(1)));
		UUID annaNew = unread(anna, teacherA, anna, now);
		UUID borisOne = unread(boris, teacherA, boris, now);
		UUID kateOne = unread(kate, teacherB, kate, now);
		List<TestClient> students = List.of(loggedInAs("anna@example.com"), loggedInAs("boris@example.com"),
				loggedInAs("kate@example.com"));

		// when each of the three students lists and reads the unread count
		List<Response> lists = students.stream().map(client -> listNotifications(client)).toList();
		List<Response> counts = students.stream().map(client -> unreadCount(client)).toList();

		// then each response holds exactly that student's own, with total and count 2, 1 and 1
		assertInbox(lists.get(0), annaNew, annaOld);
		assertInbox(lists.get(1), borisOne);
		assertInbox(lists.get(2), kateOne);
		assertUnreadCount(counts.get(0), 2);
		assertUnreadCount(counts.get(1), 1);
		assertUnreadCount(counts.get(2), 1);
	}

	@Test
	@DisplayName("[notifications/R2-S5] Admin and teacher have their own inbox")
	void adminAndTeacherHaveTheirOwnInbox() {
		// given an admin, teachers A and B and a student of teacher A with one notification of teacher A's pair
		TestClient admin = loggedInAdmin();
		UUID teacherA = createUser("TEACHER", "Maria Jones", "a@example.com", PASSWORD, true);
		createUser("TEACHER", "Ольга Петрова", "b@example.com", PASSWORD, true);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID annaOne = unread(anna, teacherA, anna, now());
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when the admin and teacher A list and read the unread count
		Response adminList = listNotifications(admin);
		Response adminCount = unreadCount(admin);
		Response teacherList = listNotifications(a);
		Response teacherCount = unreadCount(a);

		// then both get an empty inbox
		assertInbox(adminList);
		assertUnreadCount(adminCount, 0);
		assertInbox(teacherList);
		assertUnreadCount(teacherCount, 0);

		// when a notification of the pair is added for teacher A through the internal operation
		testClock().advance(Duration.ofNanos(500_000));
		Instant added = Instant.now(clock);
		transaction.executeWithoutResult(status -> notifications.add(teacherA, NotificationType.LESSON_OPENED,
				Map.of("lessonTitle", "Басни Крылова"), new NotificationPair(teacherA, anna)));

		// then teacher A gets exactly that one, the student the own one, and the admin and teacher B none
		List<NotificationRow> ofA = readNotificationsOf(teacherA);
		assertEquals(1, ofA.size());
		assertEquals(new Stored(teacherA, LESSON_OPENED, json("lessonTitle", "Басни Крылова"), teacherA, anna,
				added.truncatedTo(ChronoUnit.MILLIS), null), ofA.get(0).stored());
		assertInbox(listNotifications(a), ofA.get(0).id());
		assertUnreadCount(unreadCount(a), 1);
		assertInbox(listNotifications(student), annaOne);
		assertUnreadCount(unreadCount(student), 1);
		for (TestClient none : List.of(admin, b)) {
			assertInbox(listNotifications(none));
			assertUnreadCount(unreadCount(none), 0);
		}
	}

	@Test
	@DisplayName("[notifications/R2-S6] No session and a deactivated teacher")
	void noSessionAndADeactivatedTeacher() {
		// given a client with no session, and a teacher who logged in and was then deactivated
		TestClient admin = loggedInAdmin();
		UUID teacher = createUser("TEACHER", "Maria Jones", "a@example.com", PASSWORD, true);
		createUser("TEACHER", "Ольга Петрова", "b@example.com", PASSWORD, true);
		TestClient anonymous = newClient();
		TestClient deactivated = loggedInAs("a@example.com");
		deactivateTeacher(admin, teacher).then().statusCode(204);

		// when each calls the list and the unread count
		List<Response> refused = List.of(
				listNotifications(anonymous),
				unreadCount(anonymous),
				listNotifications(deactivated),
				unreadCount(deactivated));

		// then every response is 401 UNAUTHENTICATED
		for (Response response : refused) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		// and an active logged-in teacher gets 200 from both
		TestClient active = loggedInAs("b@example.com");
		listNotifications(active).then().statusCode(200);
		unreadCount(active).then().statusCode(200);
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
	}

	private static JsonNode error(String field, String code) {
		return JSON.valueToTree(List.of(Map.of("field", field, "code", code)));
	}

	private static void assertItem(JsonNode item, String type, JsonNode params, Instant createdAt, boolean read) {
		assertEquals(Set.of("id", "type", "params", "createdAt", "read"), Set.copyOf(item.propertyNames()));
		assertEquals(type, item.get("type").asString());
		assertTrue(item.get("params").isObject(), "params is a JSON object");
		assertEquals(params, item.get("params"));
		assertEquals(createdAt, Instant.parse(item.get("createdAt").asString()));
		assertTrue(item.get("read").isBoolean(), "read is a boolean");
		assertEquals(read, item.get("read").booleanValue());
	}
}
