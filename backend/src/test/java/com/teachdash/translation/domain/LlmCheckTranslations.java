package com.teachdash.translation.domain;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.llm.LlmProperties;
import com.teachdash.llm.MeteredLlmClient;
import com.teachdash.studentcontent.domain.StudentLessonService;
import com.teachdash.studentcontent.domain.StudentLessonService.ReadableItem;
import com.teachdash.studentcontent.domain.StudentLessonService.StudentItem;
import com.teachdash.translation.persistence.TranslationCacheRepository;
import com.teachdash.translation.persistence.TranslationUsageRepository;

import tools.jackson.databind.json.JsonMapper;

/** One translation through the real service, for {@code llmCheck}: the item is a theory text, nothing is cached. */
public final class LlmCheckTranslations {

	private LlmCheckTranslations() {
	}

	public static String translate(MeteredLlmClient llm, LlmProperties llmProperties,
			TranslationProperties properties, String from, String into, String context, String selection) {
		StudentLessonService lessons = mock(StudentLessonService.class);
		when(lessons.readOwnItem(any(), any(), any(), any(), any())).thenReturn(new ReadableItem(
				new StudentItem(UUID.randomUUID(), "theory", null, Map.of("text", context), null, null), from));
		User reader = mock(User.class);
		when(reader.getNativeLanguage()).thenReturn(into);
		UserRepository users = mock(UserRepository.class);
		when(users.findById(any())).thenReturn(Optional.of(reader));
		TranslationUsageRepository usage = mock(TranslationUsageRepository.class);
		when(usage.reserve(any(), any(), anyInt())).thenReturn(true);
		TranslationService service = new TranslationService(lessons, users, mock(TranslationCacheRepository.class),
				usage, llm, llmProperties, properties, JsonMapper.builder().build(), Clock.systemUTC());
		return service.translateForTeacher(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
				UUID.randomUUID(), UUID.randomUUID(), selection, context).translation();
	}
}
