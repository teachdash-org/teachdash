package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.scheduling.config.FixedDelayTask;
import org.springframework.scheduling.config.ScheduledTask;
import org.springframework.scheduling.config.ScheduledTaskHolder;

import com.teachdash.imports.support.ImportCleanupTestBase;

/** content-import R5-S21: the application is started again with and without the repair run. */
class ImportRepairScheduleTest extends ImportCleanupTestBase {

	@Test
	@DisplayName("[content-import/R5-S21] The repair run is registered every minute, or not at all when disabled")
	void theRepairRunIsRegisteredEveryMinuteOrNotAtAll() {
		// given the application started with no render properties, then with the repair disabled
		// when the registered scheduled tasks are read
		List<Duration> defaults = repairDelays(Map.of());
		List<Duration> disabled = repairDelays(Map.of("teachdash.import.render.repair.enabled", "false"));

		// then one task of the import repair runs with a delay of one minute, or none
		assertAll(
				() -> assertEquals(List.of(Duration.ofMinutes(1)), defaults),
				() -> assertEquals(List.of(), disabled));
	}

	/** The delays of the fixed delay tasks of the import repair, of an application started with the properties. */
	private List<Duration> repairDelays(Map<String, String> properties) {
		Map<String, String> all = new LinkedHashMap<>(Map.of(
				"teachdash.jobs.worker.enabled", "false",
				"teachdash.import.cleanup.enabled", "false",
				"teachdash.media.cleanup.enabled", "false"));
		all.putAll(properties);
		try (ConfigurableApplicationContext app = startApplication(all)) {
			return app.getBeansOfType(ScheduledTaskHolder.class).values().stream()
					.flatMap(holder -> holder.getScheduledTasks().stream())
					.map(ScheduledTask::getTask)
					.filter(task -> task instanceof FixedDelayTask)
					.map(task -> (FixedDelayTask) task)
					.filter(task -> task.getRunnable().toString().contains("ImportRepair"))
					.map(FixedDelayTask::getIntervalDuration)
					.toList();
		}
	}
}
