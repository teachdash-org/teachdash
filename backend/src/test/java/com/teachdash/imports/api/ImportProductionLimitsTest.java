package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.Environment;

import com.teachdash.TeachdashApplication;
import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** The production values of the import limits: the application is started again with no test profile. */
class ImportProductionLimitsTest extends ImportApiTest {

	@Autowired
	private Environment environment;

	private Response limitsOfProduction() {
		createTeacher("a@example.com", "teacher-pass-1");
		String session = loggedInAs("a@example.com").cookie("SESSION");
		try (ConfigurableApplicationContext app = new SpringApplicationBuilder(TeachdashApplication.class)
				.web(WebApplicationType.SERVLET)
				.properties(
						"server.port=0",
						"spring.main.banner-mode=off",
						"spring.datasource.url=" + environment.getProperty("spring.datasource.url"),
						"spring.datasource.username=" + environment.getProperty("spring.datasource.username"),
						"spring.datasource.password=" + environment.getProperty("spring.datasource.password"),
						"teachdash.media.dir=" + environment.getProperty("teachdash.media.dir"),
						"teachdash.import.dir=" + importRoot(),
						"teachdash.media.cleanup.enabled=false",
						"teachdash.import.cleanup.enabled=false",
						"teachdash.llm.usage-cleanup.enabled=false",
						"teachdash.translation.cleanup.enabled=false",
						"APP_BASE_URL=" + environment.getProperty("APP_BASE_URL"))
				.run()) {
			int serverPort = Integer.parseInt(app.getEnvironment().getProperty("local.server.port"));
			TestClient client = newClientOn(serverPort).withCookie("SESSION", session);
			return client.get(IMPORTS + "/limits");
		}
	}

	@Test
	@DisplayName("[content-import/R1-S15] The production value of the image size limit is 10485760")
	void productionImageLimitIs10Mib() {
		// given the application started with no test profile, and a logged-in teacher A
		// when teacher A reads the limits
		Response response = limitsOfProduction();

		// then the image limit of both types is 10485760
		assertEquals(200, response.statusCode());
		assertEquals(
				List.of(Map.of("contentType", "application/pdf", "maxBytes", 31457280),
						Map.of("contentType", "image/jpeg", "maxBytes", 10485760),
						Map.of("contentType", "image/png", "maxBytes", 10485760)),
				response.jsonPath().getList("types"));
	}

	@Test
	@DisplayName("[content-import/R1-S24] The production PDF size limit is 31457280")
	void productionPdfLimitIs30Mib() {
		// given the application started with no test profile, and a logged-in teacher A
		// when teacher A reads the limits
		Response response = limitsOfProduction();

		// then the PDF limit is 31457280
		assertEquals(200, response.statusCode());
		assertEquals(31457280, response.jsonPath()
				.<Integer>get("types.find { it.contentType == 'application/pdf' }.maxBytes"));
	}

	@Test
	@DisplayName("[content-import/R2-S9] The production values of the quota, the count and the retention are 209715200, 100 and 14")
	void productionQuotaCountAndRetention() {
		// given the application started with no test profile, and a logged-in teacher A
		// when teacher A reads the limits
		Response response = limitsOfProduction();

		// then the quota is 209715200, the count limit 100 and the retention 14 days
		assertEquals(200, response.statusCode());
		assertEquals(209715200, response.jsonPath().getInt("quotaBytes"));
		assertEquals(100, response.jsonPath().getInt("maxImports"));
		assertEquals(14, response.jsonPath().getInt("retentionDays"));
	}
}
