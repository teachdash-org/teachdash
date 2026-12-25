package com.teachdash.enrolment.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.scheduling.config.CronTask;
import org.springframework.scheduling.config.ScheduledTask;
import org.springframework.scheduling.config.ScheduledTaskHolder;
import org.springframework.scheduling.support.SimpleTriggerContext;

import com.teachdash.TeachdashApplication;
import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.support.ApiTest;

/** accounts R21-S13: the application is started again with other properties. */
class PendingRegistrationScheduleTest extends ApiTest {

	private static final String ENABLED = "teachdash.pending-registration.cleanup.enabled";

	private static final String CRON = "teachdash.pending-registration.cleanup.cron";

	@Autowired
	private Environment environment;

	/** A purge cron task: its expression and the next time it fires after midnight UTC (read in a non-UTC clock zone). */
	private record Registered(
			String expression,
			Instant next) {
	}

	/** Starts the application again on the same database with no test profile; the caller closes it. */
	private ConfigurableApplicationContext startApplication(Map<String, String> properties) {
		List<String> all = new ArrayList<>(List.of(
				"server.port=0",
				"spring.main.banner-mode=off",
				"spring.datasource.url=" + environment.getProperty("spring.datasource.url"),
				"spring.datasource.username=" + environment.getProperty("spring.datasource.username"),
				"spring.datasource.password=" + environment.getProperty("spring.datasource.password"),
				"teachdash.media.dir=" + environment.getProperty("teachdash.media.dir"),
				"teachdash.import.dir=" + environment.getProperty("teachdash.import.dir"),
				"APP_BASE_URL=" + environment.getProperty("APP_BASE_URL")));
		properties.forEach((name, value) -> all.add(name + "=" + value));
		return new SpringApplicationBuilder(TeachdashApplication.class)
				.web(WebApplicationType.SERVLET)
				.properties(all.toArray(String[]::new))
				.run();
	}

	/** The purge is the only scheduled cron task of the enrolment feature. */
	private static List<CronTask> purgeCronTasks(ConfigurableApplicationContext app) {
		return app.getBeansOfType(ScheduledTaskHolder.class).values().stream()
				.flatMap(holder -> holder.getScheduledTasks().stream())
				.map(ScheduledTask::getTask)
				.filter(task -> task instanceof CronTask)
				.map(task -> (CronTask) task)
				.filter(task -> task.getRunnable().toString().startsWith("com.teachdash.enrolment."))
				.toList();
	}

	private List<Registered> purgeTasks(Map<String, String> properties) {
		try (ConfigurableApplicationContext app = startApplication(properties)) {
			Clock midnightUtcInTokyo = Clock.fixed(Instant.parse("2030-01-01T00:00:00Z"), ZoneId.of("Asia/Tokyo"));
			return purgeCronTasks(app).stream()
					.map(task -> new Registered(
							task.getExpression(),
							task.getTrigger().nextExecution(new SimpleTriggerContext(midnightUtcInTokyo))))
					.toList();
		}
	}

	@Test
	@DisplayName("[accounts/R21-S13] The purge is scheduled and enabled by default")
	void thePurgeIsScheduledAndEnabledByDefault() {
		// given the application started with no purge properties, then with enabled=false, then with the cron
		// "0 45 5 * * *"
		// when the registered scheduled tasks are read
		List<Registered> defaults = purgeTasks(Map.of());
		List<Registered> disabled = purgeTasks(Map.of(ENABLED, "false"));
		List<Registered> custom = purgeTasks(Map.of(CRON, "0 45 5 * * *"));

		// then with no properties one cron task of the purge is registered with "0 30 3 * * *" in the zone UTC
		assertEquals(1, defaults.size());
		assertEquals("0 30 3 * * *", defaults.get(0).expression());
		assertEquals(Instant.parse("2030-01-01T03:30:00Z"), defaults.get(0).next());
		// and with enabled=false no purge task is registered
		assertEquals(0, disabled.size());
		// and with the cron set the task has "0 45 5 * * *"
		assertEquals(1, custom.size());
		assertEquals("0 45 5 * * *", custom.get(0).expression());
		assertEquals(Instant.parse("2030-01-01T05:45:00Z"), custom.get(0).next());
		// and the registered task, run with no purge properties, deletes an expired registration (the application
		// started again uses the real clock)
		PendingRegistrations pending = new PendingRegistrations(jdbc, clock);
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		try (ConfigurableApplicationContext app = startApplication(Map.of())) {
			pending.insert(teacher, "old@example.com", clock.instant().minus(Duration.ofDays(8)));
			purgeCronTasks(app).forEach(task -> task.getRunnable().run());
			assertEquals(List.of(), pending.readAll());
		}
	}
}
