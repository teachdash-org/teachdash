package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;

import com.teachdash.languages.domain.Language;
import com.teachdash.languages.domain.LanguageCatalog;

/** content-import R13: the settings of page analysis through the application's configuration file. */
class ImportPageAnalysisSettingsTest {

	/** The real environment variables are removed, so a developer's own values do not change a result. */
	private final ApplicationContextRunner runner = new ApplicationContextRunner()
			.withInitializer(context -> context.getEnvironment()
					.getPropertySources()
					.remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME))
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withBean(LanguageCatalog.class, ImportPageAnalysisSettingsTest::catalog)
			.withUserConfiguration(ImportExtractConfig.class);

	private static LanguageCatalog catalog() {
		LanguageCatalog catalog = mock(LanguageCatalog.class);
		when(catalog.all()).thenReturn(List.of(new Language("en", true), new Language("ru", true)));
		return catalog;
	}

	/** "starts", "fails naming x" when the root cause names x, or the root cause of another failure. */
	private String start(String property, String value) {
		AtomicReference<String> result = new AtomicReference<>();
		runner.withPropertyValues(property + "=" + value).run(context -> {
			Throwable failure = context.getStartupFailure();
			if (failure == null) {
				result.set("starts");
				return;
			}
			while (failure.getCause() != null) {
				failure = failure.getCause();
			}
			String message = String.valueOf(failure.getMessage());
			result.set(message.contains(property) ? "fails naming " + property : "fails: " + message);
		});
		return result.get();
	}

	@Test
	@DisplayName("[content-import/R13-S6] A bad setting stops the start")
	void aBadSettingStopsTheStart() {
		// given the application's configuration and, per setting, the values with whether each is allowed
		Map<String, Map<String, Boolean>> cases = new LinkedHashMap<>();
		cases.put("teachdash.import.max-blocks", values(List.of("1", "50"), List.of("0", "51")));
		cases.put("teachdash.import.max-calls-per-page", values(List.of("1", "51"), List.of("0", "52")));
		cases.put("teachdash.import.layout-max-output-tokens",
				values(List.of("500", "16000"), List.of("499", "16001")));

		// when
		List<String> actual = new ArrayList<>();
		List<String> expected = new ArrayList<>();
		cases.forEach((property, values) -> values.forEach((value, allowed) -> {
			actual.add(property + " " + value + ": " + start(property, value));
			expected.add(property + " " + value + ": " + (allowed ? "starts" : "fails naming " + property));
		}));

		List<Integer> defaults = new ArrayList<>();
		runner.run(context -> {
			ImportExtractProperties properties = context.getBean(ImportExtractProperties.class);
			defaults.add(properties.maxBlocks());
			defaults.add(properties.maxCallsPerPage());
			defaults.add(properties.layoutMaxOutputTokens());
		});

		// then
		assertEquals(expected, actual);
		assertEquals(List.of(30, 31, 4000), defaults);
	}

	private static Map<String, Boolean> values(List<String> allowed, List<String> refused) {
		Map<String, Boolean> values = new LinkedHashMap<>();
		allowed.forEach(value -> values.put(value, true));
		refused.forEach(value -> values.put(value, false));
		return values;
	}
}
