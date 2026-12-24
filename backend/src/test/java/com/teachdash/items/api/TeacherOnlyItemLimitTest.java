package com.teachdash.items.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.items.support.ImagePayloads;
import com.teachdash.media.support.MediaApiTest;
import com.teachdash.support.TestClient;

/** items R9-S2: the teacher and the admin keep a hidden item. */
class TeacherOnlyItemLimitTest extends MediaApiTest {

	@Test
	@DisplayName("[items/R9-S2] The teacher still has the hidden item everywhere, and it counts toward 50")
	void theTeacherStillHasTheHiddenItemAndItCountsTowardFifty() {
		// given a part of teacher A with 50 items, one of them a hidden image item with an uploaded file
		UUID teacherId = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherId, "English B1", "en", "en");
		UUID lesson = createLesson(teacherId, course, "Present Simple", 1);
		UUID part = createPart(teacherId, lesson, "Warm-up", 1);
		MediaRow file = createImageFile(teacherId, new byte[] { 1, 2, 3 }, "image/png");
		UUID image = createItem(teacherId, part, "image", ImagePayloads.json(ImagePayloads.payload(file.id())), 1);
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", image)
				.param("media", file.id())
				.update();
		for (int i = 2; i <= 50; i++) {
			createItem(teacherId, part, "test-note", "{\"text\": \"Item " + i + "\"}", i);
		}
		hideItem(image);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		String items = "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";

		// when teacher A lists the part, reads the file and adds another item, and an admin reads the lesson
		Response listed = teacher.get(items);
		Response teacherFile = teacher.get("/api/media/" + file.id());
		Response added = teacher.post(items, Map.of("type", "test-note", "payload", Map.of("text", "Extra")));
		Response adminRead = admin
				.get("/api/admin/teachers/" + teacherId + "/courses/" + course + "/lessons/" + lesson);
		Response adminFile = admin.get("/api/media/" + file.id());

		// then the list and the admin read hold all 50 items, the hidden one with teacherOnly true
		listed.then().statusCode(200).body("$", hasSize(50))
				.body("[0].id", equalTo(image.toString()))
				.body("[0].teacherOnly", equalTo(true))
				.body("[1].teacherOnly", equalTo(false));
		adminRead.then().statusCode(200).body("parts[0].items", hasSize(50))
				.body("parts[0].items[0].id", equalTo(image.toString()))
				.body("parts[0].items[0].teacherOnly", equalTo(true))
				.body("parts[0].items[1].teacherOnly", equalTo(false));
		// and the file is 200 for both
		assertEquals(List.of(200, 200), List.of(teacherFile.statusCode(), adminFile.statusCode()));
		// and the add is 409 ITEM_LIMIT_REACHED
		added.then().statusCode(409).body("code", equalTo("ITEM_LIMIT_REACHED"));
	}
}
