package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.common.ApiException;
import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.llm.domain.LlmUsageService;

/** content-import R13: whose data an analysis serves, what it records and what it stores. */
class PageAnalysisScopeTest extends PageAnalysisTestBase {

	@Autowired
	private PlatformTransactionManager transactions;

	@Test
	@DisplayName("[content-import/R13-S1] Another teacher's data and an import not ready are refused before the provider")
	void anotherTeachersDataAndAnImportNotReadyAreRefused() {
		// given teacher A with a ready and a processing import and a narrow page, and teacher B
		Desk a = desk("a@example.com");
		Desk b = desk("b@example.com");
		UUID processing = new PdfImportRows(jdbc, clock, importRoot())
				.processing(a.teacher(), PdfFixtures.onePage())
				.id();
		UUID narrow = pageOf(a.teacher(), 400, 31);
		willAnswer("{\"blocks\": []}");
		Calls calls = new Calls();

		// when
		List<String> actual = new ArrayList<>();
		actual.add(analyse(b.teacher(), a.page(), b.course(), calls).code());
		actual.add(analyse(b.teacher(), processing, b.course(), calls).code());
		actual.add(analyse(a.teacher(), a.page(), b.course(), calls).code());
		actual.add(analyse(a.teacher(), narrow, b.course(), calls).code());
		actual.add(capture(() -> analyser.analyse(a.teacher(), a.page(), 2, a.course(), calls)).code());
		actual.add(analyse(a.teacher(), UUID.randomUUID(), a.course(), calls).code());
		actual.add(capture(() -> analyser.analyse(a.teacher(), processing, 2, b.course(), calls)).code());
		int requests = llm.requests().size();
		List<String> rows = usage();
		int runs = calls.count();
		// the same provider answer and callback serve A's own page
		Outcome own = analyse(a.teacher(), a.page(), a.course(), calls);

		// then
		assertEquals(List.of("NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND",
				"IMPORT_NOT_READY"), actual);
		assertEquals(0, requests);
		assertEquals(List.of(), rows);
		assertEquals(0, runs);
		assertNoBlocks(own.result(), null, "LAYOUT_INVALID", null);
		assertEquals(1, llm.requests().size());
		assertEquals(1, calls.count());
	}

	@Test
	@DisplayName("[content-import/R13-S3] Every answered call is recorded for the teacher as import")
	void everyAnsweredCallIsRecordedForTheTeacherAsImport() {
		// given no usage rows and three blocks: a valid answer, one rejected twice and a timeout
		Desk a = desk("a@example.com");
		llm.willAnswer(layout(
				theoryBlock("0,0,1,0.25"),
				theoryBlock("0,0.25,1,0.25"),
				theoryBlock("0,0.5,1,0.25")), 100, 10);
		llm.willAnswer(theory("Done."), 200, 20);
		llm.willAnswer("prose", 300, 30);
		llm.willAnswer("prose", 310, 40);
		llm.willFail(new ApiException(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT"));

		// when
		Outcome outcome = analyse(a);

		// then
		assertEquals(List.of(
				"0 theory EXTRACTED null",
				"1 theory FAILED EXTRACTION_INVALID",
				"2 theory FAILED LLM_TIMEOUT"), states(outcome.result()));
		String row = a.teacher() + " import ";
		assertEquals(List.of(row + "100/10", row + "200/20", row + "610/70"), usage());
	}

	@Test
	@DisplayName("[content-import/R13-S4] An analysis inside a transaction is refused before the provider")
	void anAnalysisInsideATransactionIsRefusedBeforeTheProvider() {
		// given a ready import and a scripted layout answer
		Desk a = desk("a@example.com");
		willAnswer(layout(theoryBlock("0,0,1,0.25")));
		willAnswer(theory("Done."));
		TransactionTemplate transaction = new TransactionTemplate(transactions);

		// when
		Outcome inside = capture(() -> transaction.execute(
				status -> analyser.analyse(a.teacher(), a.page(), 1, a.course(), new Calls())));
		int requestsInside = llm.requests().size();
		List<String> rowsInside = usage();
		Outcome outside = analyse(a);

		// then the refusal is the one of the usage check, which keeps its trace
		assertInstanceOf(IllegalStateException.class, inside.failure(), inside.code());
		assertTrue(Arrays.stream(inside.failure().getStackTrace())
				.anyMatch(frame -> frame.getClassName().equals(LlmUsageService.class.getName())
						&& frame.getMethodName().equals("check")),
				Arrays.toString(inside.failure().getStackTrace()));
		assertEquals(0, requestsInside);
		assertEquals(List.of(), rowsInside);
		assertEquals(List.of("0 theory EXTRACTED null"), states(outside.result()));
		assertEquals(2, llm.requests().size());
	}

	@Test
	@DisplayName("[content-import/R13-S7] An analysis stores nothing")
	void anAnalysisStoresNothing() {
		// given teacher A with a course, a lesson part and a ready import
		Desk a = desk("a@example.com");
		UUID lesson = createLesson(a.teacher(), a.course(), "Unit 1", 1);
		createPart(a.teacher(), lesson, "Part", 1);
		willAnswer(layout(theoryBlock("0,0,1,0.25"), theoryBlock("0,0.5,1,0.25")));
		willAnswer(theory("Done."));
		willAnswer("{\"status\":\"empty\"}");
		List<ImportRow> importsBefore = importRows();
		List<PageRow> pagesBefore = pageRows();
		List<String> keysBefore = storedKeys();
		byte[] bytesBefore = storedBytes(keysBefore.get(0));

		// when
		Outcome outcome = analyse(a);

		// then
		assertEquals(List.of("0 theory EXTRACTED null", "1 theory FAILED NOTHING_RECOGNISED"),
				states(outcome.result()));
		assertNothingStored();
		assertEquals(0, countRows("items"));
		assertEquals(importsBefore, importRows());
		assertEquals(pagesBefore, pageRows());
		assertEquals(keysBefore, storedKeys());
		assertArrayEquals(bytesBefore, storedBytes(keysBefore.get(0)));
	}
}
