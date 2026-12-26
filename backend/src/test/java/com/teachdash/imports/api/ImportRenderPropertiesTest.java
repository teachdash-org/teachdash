package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.util.unit.DataSize;

import com.teachdash.imports.domain.render.ImportRenderProperties;
import com.teachdash.imports.support.ImportCleanupTestBase;

/** content-import R4-S13: the application is started again with other render properties, with no test profile. */
class ImportRenderPropertiesTest extends ImportCleanupTestBase {

	private static final String PAGE_TIMEOUT = "teachdash.import.render.page-timeout";

	private static final String MAX_PAGES = "teachdash.import.max-pdf-pages";

	private static final String DPI = "teachdash.import.render-dpi";

	private static final String PDF_MAX_BYTES = "teachdash.import.pdf-max-bytes";

	private static final String RUN_TIMEOUT = "teachdash.import.render.run-timeout";

	private static final String MAX_SIDE = "teachdash.import.max-render-side";

	@Test
	@DisplayName("[content-import/R4-S13] The render limits are read from configuration and a bad value stops the start")
	void renderLimitsComeFromConfigurationAndBadValuesStopTheStart() {
		// given no render properties, then each of these bad values in turn
		Map<String, String> bad = new LinkedHashMap<>();
		bad.put(PAGE_TIMEOUT, "5m");
		bad.put(MAX_PAGES, "0");
		bad.put(DPI, "0");
		bad.put(PDF_MAX_BYTES, "0");
		bad.put(RUN_TIMEOUT, "0");
		bad.put(MAX_SIDE, "31");

		// when the application starts with each
		ImportRenderProperties defaults;
		try (ConfigurableApplicationContext app = start(Map.of())) {
			defaults = app.getBean(ImportRenderProperties.class);
		}
		Map<String, Throwable> failures = new LinkedHashMap<>();
		bad.forEach((property, value) -> failures.put(property, startFailure(Map.of(property, value))));

		// then with no property it starts with the default limits
		assertAll(
				() -> assertEquals(40, defaults.maxPdfPages()),
				() -> assertEquals(150, defaults.renderDpi()),
				() -> assertEquals(2500, defaults.maxRenderSide()),
				() -> assertEquals(DataSize.ofMegabytes(768), defaults.render().maxHeap()),
				() -> assertEquals(Duration.ofMinutes(2), defaults.render().pageTimeout()),
				() -> assertEquals(Duration.ofMinutes(30), defaults.render().runTimeout()));
		// and each other value stops the start with a message naming the property
		assertAll(List.copyOf(failures.entrySet()).stream()
				.map(entry -> () -> assertNamed(entry.getKey(), entry.getValue())));
	}

	private static void assertNamed(String property, Throwable failure) {
		assertNotNull(failure, "the application started with a bad " + property);
		StringBuilder messages = new StringBuilder();
		for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
			messages.append(cause.getMessage()).append('\n');
		}
		assertTrue(messages.toString().contains(property), messages.toString());
	}

	/** What stopped the start of the application with these properties, or null when it started. */
	private Throwable startFailure(Map<String, String> properties) {
		try (ConfigurableApplicationContext app = start(properties)) {
			return null;
		}
		catch (Exception e) {
			return e;
		}
	}

	/** Starts the application with the job worker and the scheduled cleanups off. */
	private ConfigurableApplicationContext start(Map<String, String> properties) {
		Map<String, String> all = new LinkedHashMap<>(Map.of(
				"teachdash.jobs.worker.enabled", "false",
				"teachdash.import.render.repair.enabled", "false",
				"teachdash.import.cleanup.enabled", "false",
				"teachdash.media.cleanup.enabled", "false",
				"teachdash.llm.usage-cleanup.enabled", "false",
				"teachdash.translation.cleanup.enabled", "false",
				"teachdash.pending-registration.cleanup.enabled", "false"));
		all.putAll(properties);
		return startApplication(all);
	}
}
