package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import ch.qos.logback.classic.Level;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Tag;
import io.restassured.response.Response;

import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.HeldProvider;
import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.LlmImage;
import com.teachdash.llm.LlmRequest;
import com.teachdash.llm.support.LlmLogCapture;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

/** content-import R13: no place of R8 is taken, and no content reaches logs, meters, exceptions or string forms. */
class PageAnalysisPrivacyTest extends PageAnalysisTestBase {

	// the name of the field is part of the context key: it is that of the other extraction tests
	@MockitoSpyBean
	private FakeLlmClient spiedProvider;

	@Autowired
	private MeterRegistry meters;

	@Test
	@DisplayName("[content-import/R13-S2] Running extractions do not stop an analysis")
	void runningExtractionsDoNotStopAnAnalysis() {
		// given teacher A with two extractions held at the provider through the endpoint
		Scene a = scene("a@example.com");
		UUID page = pageOf(a.teacherId(), 400, 400);

		// when
		boolean bothHeld;
		Outcome outcome;
		Response third;
		try (HeldProvider provider = new HeldProvider(spiedProvider)) {
			provider.hold(2);
			List<Future<Response>> held = new ArrayList<>();
			for (int i = 0; i < 2; i++) {
				TestClient client = a.client().snapshot();
				String path = a.path();
				String body = a.body();
				held.add(provider.send(() -> client.post(path, body)));
			}
			bothHeld = provider.awaitHeld(2);
			willAnswer(layout(theoryBlock("0,0,1,0.25")));
			willAnswer(theory("Done."));
			outcome = analyse(a.teacherId(), page, a.course(), new Calls());
			third = a.extract();
			// the held calls take their answers only now
			llm.reset();
			willAnswer(theory("held"));
			willAnswer(theory("held"));
			provider.release();
			held.forEach(HeldProvider::answerOf);
		}

		// then
		assertTrue(bothHeld, "two provider calls never started");
		assertEquals("429 RATE_LIMITED", outcome(third));
		assertEquals(List.of("0 theory EXTRACTED null"), states(outcome.result()));
	}

	@Test
	@DisplayName("[content-import/R13-S5] Logs, exceptions, metrics and string forms hold no content")
	void logsExceptionsMetricsAndStringFormsHoldNoContent() {
		// given marked strings in the course title, the block answers, a type and an exception message
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		String title = "MARKED-TITLE-41aa";
		UUID course = createCourse(teacher, title, "en", null);
		byte[] noise = CropFixtures.pngOf(CropFixtures.noise(400, 400));
		String drafted = "MARKED-DRAFT-7f3a";
		String layoutProse = "MARKEDLAYOUT2c4d";
		String blockProse = "MARKEDPROSE9b2e";
		String markedType = "marked-type-8e1f";
		String thrown = "MARKED-EXCEPTION-5d1c";
		List<UUID> pages = new ArrayList<>();
		for (int i = 0; i < 6; i++) {
			pages.add(importOf(teacher, noise, 400, 400));
		}
		String first = theoryBlock("0,0,1,0.25");
		String second = theoryBlock("0,0.25,1,0.25");
		UnsupportedOperationException atLayout = new UnsupportedOperationException(thrown);
		UnsupportedOperationException atBlock = new UnsupportedOperationException(thrown);

		// when
		List<Outcome> outcomes = new ArrayList<>();
		List<String> logged;
		List<String> infos;
		List<LlmRequest> requests;
		try (HeldProvider provider = new HeldProvider(spiedProvider); LlmLogCapture log = new LlmLogCapture()) {
			// success
			willAnswer(layout(first, second));
			willAnswer(theory(drafted));
			willAnswer(theory(drafted));
			outcomes.add(analyse(teacher, pages.get(0), course, new Calls()));
			// a layout rejected twice
			willAnswer(layoutProse);
			willAnswer(layoutProse);
			outcomes.add(analyse(teacher, pages.get(1), course, new Calls()));
			// a block rejected twice
			willAnswer(layout(first));
			willAnswer(blockProse);
			willAnswer(blockProse);
			outcomes.add(analyse(teacher, pages.get(2), course, new Calls()));
			// an unknown type among four blocks
			willAnswer(layout(
					entry(markedType, "0,0,1,0.25"),
					second,
					theoryBlock("0,0.5,1,0.25"),
					theoryBlock("0,0.75,1,0.25")));
			for (int i = 0; i < 3; i++) {
				willAnswer(theory(drafted));
			}
			outcomes.add(analyse(teacher, pages.get(3), course, new Calls()));
			// an unexpected exception at the layout call, then at a block call
			llm.reset();
			provider.failNext(atLayout);
			outcomes.add(analyse(teacher, pages.get(4), course, new Calls()));
			willAnswer(layout(first));
			outcomes.add(analyse(teacher, pages.get(5), course, new Calls().at(1, () -> provider.failNext(atBlock))));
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
		PageAnalysis success = outcomes.get(0).result();
		assertEquals(List.of("0 theory EXTRACTED null", "1 theory EXTRACTED null"), states(success));
		assertEquals(Map.of("text", drafted), success.blocks().get(0).payload());
		assertNoBlocks(outcomes.get(1).result(), null, "LAYOUT_INVALID", null);
		assertEquals(List.of("0 theory FAILED EXTRACTION_INVALID"), states(outcomes.get(2).result()));
		assertEquals("0 null FAILED UNKNOWN_TYPE", states(outcomes.get(3).result()).get(0));

		List<String> places = new ArrayList<>(logged);
		places.addAll(tags);
		for (Outcome outcome : outcomes.subList(0, 4)) {
			places.add(outcome.result().toString());
			outcome.result().blocks().forEach(block -> places.add(block.toString()));
		}
		List<UnsupportedOperationException> originals = List.of(atLayout, atBlock);
		for (int i = 0; i < 2; i++) {
			RuntimeException caught = outcomes.get(4 + i).failure();
			assertInstanceOf(IllegalStateException.class, caught, outcomes.get(4 + i).code());
			assertTrue(caught.getMessage().contains(UnsupportedOperationException.class.getName()),
					caught.getMessage());
			assertArrayEquals(originals.get(i).getStackTrace(), caught.getStackTrace());
			assertNull(caught.getCause());
			assertEquals(0, caught.getSuppressed().length);
			places.add(caught.toString());
		}

		List<String> secrets = new ArrayList<>(
				List.of(title, drafted, layoutProse, blockProse, markedType, thrown));
		for (LlmRequest request : requests) {
			for (LlmImage image : request.images()) {
				byte[] bytes = image.bytes();
				byte[] middle = Arrays.copyOfRange(bytes, bytes.length / 2, bytes.length / 2 + 24);
				secrets.add(HexFormat.of().formatHex(middle));
				secrets.add(HexFormat.of().withUpperCase().formatHex(middle));
				String base64 = Base64.getEncoder().encodeToString(bytes);
				secrets.add(base64.substring(base64.length() / 2, base64.length() / 2 + 40));
				secrets.add(Base64.getEncoder().encodeToString(middle));
			}
			(request.systemText() + "\n" + request.userText()).lines()
					.map(String::strip)
					.filter(line -> line.length() >= 20)
					.forEach(secrets::add);
		}
		for (String secret : secrets.stream().distinct().toList()) {
			assertFalse(places.stream().anyMatch(place -> place.contains(secret)), "leaked: " + secret);
		}

		// blocks, extracted and outcome of the four finished analyses
		List<List<String>> finished = List.of(
				List.of("2", "2", "OK"),
				List.of("0", "0", "LAYOUT_INVALID"),
				List.of("1", "0", "OK"),
				List.of("4", "3", "OK"));
		for (int i = 0; i < finished.size(); i++) {
			String id = pages.get(i).toString();
			List<String> lines = infos.stream().filter(line -> line.contains(id)).toList();
			assertEquals(1, lines.size(), "INFO lines of analysis " + i + ": " + lines);
			String line = lines.get(0).replace(id, "");
			assertFound("page( number)?\\W{0,3}1\\b", line);
			assertFound(count("blocks", finished.get(i).get(0)), line);
			assertFound(count("extracted", finished.get(i).get(1)), line);
			assertFound("\\b" + finished.get(i).get(2) + "\\b", line);
		}
	}

	/** "word 2" or "2 word", with a little punctuation between. */
	private static String count(String word, String number) {
		return "\\b" + word + "\\W{0,3}" + number + "\\b|\\b" + number + "\\W{0,3}" + word + "\\b";
	}

	private static void assertFound(String pattern, String line) {
		assertTrue(Pattern.compile("(?i)" + pattern).matcher(line).find(), pattern + " not in: " + line);
	}
}
