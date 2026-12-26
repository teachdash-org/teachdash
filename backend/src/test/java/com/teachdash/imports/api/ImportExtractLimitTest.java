package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import ch.qos.logback.classic.Level;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Tag;
import io.restassured.response.Response;

import com.teachdash.common.ApiException;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.HeldProvider;
import com.teachdash.imports.support.ImportExtractApiTest;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.llm.LlmRequest;
import com.teachdash.llm.domain.LlmLimitProperties;
import com.teachdash.llm.support.LlmLogCapture;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

/** content-import R8: the list of types, the limits, the metering and what may not be logged. */
class ImportExtractLimitTest extends ImportExtractApiTest {

	/** The daily tokens of the tier free. */
	private static final long FREE_TIER_TOKENS = 200_000;

	@MockitoSpyBean
	private FakeLlmClient spiedProvider;

	@Autowired
	private ApplicationContext context;

	@Autowired
	private LlmLimitProperties limits;

	@Autowired
	private MeterRegistry meters;

	/** Sends the teacher's extraction of the whole page, with a session copy of its own. */
	private static Future<Response> send(HeldProvider provider, Scene scene) {
		TestClient client = scene.client().snapshot();
		String path = scene.path();
		String body = scene.body();
		return provider.send(() -> client.post(path, body));
	}

	private static List<String> outcomes(List<Future<Response>> responses) {
		return responses.stream().map(HeldProvider::answerOf).map(ImportExtractLimitTest::outcome).toList();
	}

	private void willAnswerTimes(int times) {
		for (int i = 0; i < times; i++) {
			willAnswer(theory("text"));
		}
	}

	@Test
	@DisplayName("[content-import/R8-S1] A teacher reads the types that can be extracted")
	void aTeacherReadsTheTypesThatCanBeExtracted() {
		// given teacher A, an admin, a student and no session
		Scene a = scene("a@example.com");
		TestClient admin = loggedInAdmin();
		createStudent("student@example.com", "student-pass-1");
		TestClient student = loggedInAs("student@example.com");

		// when
		Response teacher = a.client().get(EXTRACTORS);
		List<String> refused = List.of(
				outcome(admin.get(EXTRACTORS)),
				outcome(student.get(EXTRACTORS)),
				outcome(newClient().get(EXTRACTORS)));

		// then
		assertEquals("200", outcome(teacher), teacher.asString());
		assertEquals(Set.of("types"), teacher.jsonPath().getMap("$").keySet());
		List<String> types = teacher.jsonPath().getList("types", String.class);
		assertEquals(types.stream().sorted().toList(), types);
		assertTrue(types.contains("theory"), types.toString());
		assertEquals(extractorCodes(context), types);
		assertEquals(List.of("403 FORBIDDEN", "403 FORBIDDEN", "401 UNAUTHENTICATED"), refused);
	}

	@Test
	@DisplayName("[content-import/R8-S2] A third running extraction of one teacher is refused")
	void aThirdRunningExtractionOfOneTeacherIsRefused() {
		// given teachers A and B, A with a cut page too, and held provider calls
		Scene a = scene("a@example.com");
		Scene b = scene("b@example.com");
		UUID cut = cutImportOf(a.teacherId());
		UUID processing = new PdfImportRows(jdbc, clock, importRoot())
				.processing(a.teacherId(), PdfFixtures.onePage())
				.id();

		// when
		boolean bothHeld;
		List<Response> refused;
		int providerCallsAfterRefusals;
		List<String> usageAfterRefusals;
		Response ofB;
		Response notReady;
		List<String> held;
		Response again;
		try (HeldProvider provider = new HeldProvider(spiedProvider)) {
			provider.hold(2);
			Future<Response> first = send(provider, a);
			Future<Response> second = send(provider, a);
			bothHeld = provider.awaitHeld(2);
			refused = List.of(
					a.extract(),
					a.extract(cut, FULL),
					a.extract(a.importId(), "0,0,0.05,1"),
					a.extract(UUID.randomUUID(), FULL));
			notReady = a.extract(processing, FULL);
			providerCallsAfterRefusals = provider.requests().size();
			usageAfterRefusals = usage();
			willAnswerTimes(1);
			ofB = b.extract();
			willAnswerTimes(2);
			provider.release();
			held = outcomes(List.of(first, second));
			willAnswerTimes(1);
			again = a.extract();
		}

		// then
		assertTrue(bothHeld, "two provider calls never started");
		assertEquals(List.of("429 RATE_LIMITED", "429 RATE_LIMITED", "429 RATE_LIMITED", "404 NOT_FOUND"),
				refused.stream().map(ImportExtractLimitTest::outcome).toList());
		for (Response response : refused.subList(0, 3)) {
			assertEquals("30", response.header("Retry-After"));
		}
		assertEquals(2, providerCallsAfterRefusals);
		assertEquals(List.of(), usageAfterRefusals);
		assertEquals("200", outcome(ofB), ofB.asString());
		assertEquals(List.of("200", "200"), held);
		assertEquals("200", outcome(again), again.asString());
		// an import that is not ready is refused before the limit (R6)
		assertEquals("409 IMPORT_NOT_READY", outcome(notReady));
	}

	@Test
	@DisplayName("[content-import/R8-S3] No more extractions run at once than the global cap")
	void noMoreExtractionsRunAtOnceThanTheGlobalCap() {
		// given the default cap of 10, teachers A to F and held provider calls
		List<Scene> teachers = new ArrayList<>();
		for (String name : List.of("a", "b", "c", "d", "e", "f")) {
			teachers.add(scene(name + "@example.com"));
		}
		Scene f = teachers.get(5);

		// when
		boolean tenHeld;
		List<Response> overCap;
		Response unknown;
		int providerCallsOverCap;
		List<String> usageOverCap;
		List<String> firstHeld;
		boolean twoOfFHeld;
		boolean tenHeldAgain;
		Response overCapAgain;
		Response thirdOfF;
		List<String> secondHeld;
		try (HeldProvider provider = new HeldProvider(spiedProvider)) {
			provider.hold(10);
			List<Future<Response>> running = new ArrayList<>();
			for (Scene teacher : teachers.subList(0, 5)) {
				running.add(send(provider, teacher));
				running.add(send(provider, teacher));
			}
			tenHeld = provider.awaitHeld(10);
			overCap = List.of(f.extract(), f.extract());
			unknown = f.extract(UUID.randomUUID(), FULL);
			providerCallsOverCap = provider.requests().size();
			usageOverCap = usage();
			willAnswerTimes(10);
			provider.release();
			firstHeld = outcomes(running);

			// F's two, then the cap is filled again: a place freed twice would let one more through
			provider.hold(2);
			List<Future<Response>> further = new ArrayList<>();
			further.add(send(provider, f));
			further.add(send(provider, f));
			twoOfFHeld = provider.awaitHeld(2);
			provider.holdMore(8);
			for (Scene teacher : teachers.subList(0, 4)) {
				further.add(send(provider, teacher));
				further.add(send(provider, teacher));
			}
			tenHeldAgain = provider.awaitHeld(8);
			overCapAgain = teachers.get(4).extract();
			thirdOfF = f.extract();
			willAnswerTimes(10);
			provider.release();
			secondHeld = outcomes(further);
		}

		// then
		assertTrue(tenHeld, "ten provider calls never started");
		assertEquals("404 NOT_FOUND", outcome(unknown));
		for (Response response : overCap) {
			assertEquals("503 LLM_UNAVAILABLE", outcome(response));
			assertEquals(null, response.header("Retry-After"));
		}
		assertEquals(10, providerCallsOverCap);
		assertEquals(List.of(), usageOverCap);
		assertEquals(Collections.nCopies(10, "200"), firstHeld);
		assertTrue(twoOfFHeld, "F's two calls never started");
		assertTrue(tenHeldAgain, "the cap was not filled again");
		assertEquals("503 LLM_UNAVAILABLE", outcome(overCapAgain));
		assertEquals("429 RATE_LIMITED", outcome(thirdOfF));
		assertEquals(Collections.nCopies(10, "200"), secondHeld);
	}

	@Test
	@DisplayName("[content-import/R8-S5] Limit, availability and provider errors come back unchanged")
	void limitAvailabilityAndProviderErrorsComeBackUnchanged() {
		// given A at the daily limit, B and C under it, and all users together at the global cap
		Scene a = scene("a@example.com");
		Scene b = scene("b@example.com");
		Scene c = scene("c@example.com");
		UUID other = createTeacher("d@example.com", "teacher-pass-1");
		testPlans().set(a.teacherId(), "free");
		insertUsage(a.teacherId(), FREE_TIER_TOKENS);
		UUID filler = insertUsage(other, limits.globalDailyTokens() - FREE_TIER_TOKENS);

		// when
		Response ofA = a.extract();
		Response ofC = c.extract();
		int providerCallsAtLimits = llm.requests().size();
		int rowsAtLimits = usage().size();
		deleteUsage(filler);
		List<String> ofB = new ArrayList<>();
		for (ApiException error : List.of(
				new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LLM_UNAVAILABLE"),
				new ApiException(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT"),
				new ApiException(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR"))) {
			llm.willFail(error);
			ofB.add(outcome(b.extract()));
		}

		// then
		assertEquals("429 LLM_LIMIT_REACHED", outcome(ofA));
		assertNotNull(ofA.header("Retry-After"));
		assertEquals("503 LLM_BUDGET_EXHAUSTED", outcome(ofC));
		assertEquals(0, providerCallsAtLimits);
		assertEquals(2, rowsAtLimits);
		assertEquals(List.of("503 LLM_UNAVAILABLE", "504 LLM_TIMEOUT", "502 LLM_PROVIDER_ERROR"), ofB);
		assertEquals(1, usage().size());
	}

	@Test
	@DisplayName("[content-import/R8-S6] Every answered call is recorded for the teacher")
	void everyAnsweredCallIsRecordedForTheTeacher() {
		// given teacher A with a readable and a cut page and no usage rows
		Scene a = scene("a@example.com");
		UUID cut = cutImportOf(a.teacherId());
		llm.willAnswer(theory("text"), 100, 20);
		llm.willAnswer("prose", 200, 30);
		llm.willAnswer("prose", 210, 40);
		llm.willAnswer("{\"status\":\"empty\"}", 300, 5);

		// when
		List<String> actual = new ArrayList<>();
		actual.add(outcome(a.extract()));
		actual.add(outcome(a.extract()));
		actual.add(outcome(a.extract()));
		actual.add(outcome(a.client().post(a.path(), extractBody(a.course(), FULL, "video"))));
		actual.add(outcome(a.client().post(a.path(), extractBody(UUID.randomUUID(), FULL, "theory"))));
		actual.add(outcome(a.extract(cut, FULL)));

		// then
		assertEquals(List.of("200", "422 EXTRACTION_INVALID", "422 NOTHING_RECOGNISED",
				"400 VALIDATION_FAILED [type:UNKNOWN_TYPE]", "404 NOT_FOUND", "422 PAGE_UNREADABLE"), actual);
		String row = a.teacherId() + " import ";
		assertEquals(List.of(row + "100/20", row + "300/5", row + "410/70"), usage());
	}

	@Test
	@DisplayName("[content-import/R8-S7] Logs and error bodies hold no content")
	void logsAndErrorBodiesHoldNoContent() {
		// given teacher A with a 400 by 400 page and marked strings
		Scene a = scene("a@example.com");
		UUID page = importOf(a.teacherId(), CropFixtures.pngOf(CropFixtures.noise(400, 400)), 400, 400);
		String rect = "0.1234567,0.2345671,0.3456712,0.4567123";
		String success = "MARKED-DRAFT-7f3a";
		String prose = "MARKEDPROSE9b2e";
		String longMark = "MARKLONG";
		String longText = longMark.repeat(2501).substring(0, 20001);
		String thrown = "MARKED-EXCEPTION-5d1c";
		UUID unknown = UUID.randomUUID();

		// when
		List<Response> responses = new ArrayList<>();
		List<String> logged;
		List<String> infos;
		List<LlmRequest> requests;
		try (HeldProvider provider = new HeldProvider(spiedProvider); LlmLogCapture log = new LlmLogCapture()) {
			willAnswer(theory(success));
			responses.add(a.extract(page, rect));
			willAnswer(prose);
			willAnswer(prose);
			responses.add(a.extract(page, rect));
			willAnswer(theory(longText));
			responses.add(a.extract(page, rect));
			provider.failNext(new IllegalStateException(thrown));
			responses.add(a.extract(page, rect));
			responses.add(a.extract(unknown, rect));
			logged = log.allMessages();
			infos = log.messages(Level.INFO, "");
			requests = provider.requests();
		}
		List<String> tags = meters.getMeters()
				.stream()
				.flatMap(meter -> meter.getId().getTags().stream())
				.map(Tag::getValue)
				.toList();

		// then
		assertEquals(List.of("200", "422 EXTRACTION_INVALID", "422 EXTRACTION_INVALID", "500 INTERNAL_ERROR",
				"404 NOT_FOUND"), responses.stream().map(ImportExtractLimitTest::outcome).toList());
		List<String> secrets = new ArrayList<>(
				List.of(success, prose, longMark, thrown, ".1234567", ".2345671", ".3456712", ".4567123"));
		LlmRequest first = requests.get(0);
		byte[] crop = first.images().get(0).bytes();
		byte[] middle = Arrays.copyOfRange(crop, crop.length / 2, crop.length / 2 + 24);
		secrets.add(HexFormat.of().formatHex(middle));
		secrets.add(HexFormat.of().withUpperCase().formatHex(middle));
		String base64 = Base64.getEncoder().encodeToString(crop);
		secrets.add(base64.substring(base64.length() / 2, base64.length() / 2 + 40));
		secrets.add(new String(Base64.getEncoder().encode(middle), StandardCharsets.US_ASCII));
		(first.systemText() + "\n" + first.userText()).lines()
				.map(String::strip)
				.filter(line -> line.length() >= 20)
				.forEach(secrets::add);
		List<String> places = new ArrayList<>(logged);
		places.addAll(tags);
		responses.subList(1, 5).forEach(response -> places.add(response.asString()));
		for (String secret : secrets) {
			assertFalse(places.stream().anyMatch(place -> place.contains(secret)), "leaked: " + secret);
		}
		List<String> lines = infos.stream()
				.filter(line -> line.contains(page.toString()) && line.contains("theory"))
				.toList();
		assertEquals(4, lines.size(), infos.toString());
		List<String> outcomes = List.of("OK", "EXTRACTION_INVALID", "EXTRACTION_INVALID", "INTERNAL_ERROR");
		for (int i = 0; i < 4; i++) {
			String line = lines.get(i);
			assertTrue(Pattern.compile("(?i)page( number)?\\W{0,3}1\\b").matcher(line).find(), line);
			assertTrue(Pattern.compile("\\b" + outcomes.get(i) + "\\b").matcher(line).find(), line);
		}
		assertFalse(infos.stream().anyMatch(line -> line.contains(unknown.toString()) && line.contains("theory")),
				infos.toString());
	}
}
