package com.teachdash.imports.domain.extract;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.ByteArrayInputStream;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AssignableTypeFilter;
import org.springframework.util.ClassUtils;

import com.teachdash.common.LlmCheckTitles;
import com.teachdash.courses.domain.Course;
import com.teachdash.courses.domain.CourseService;
import com.teachdash.imports.domain.ImportPage;
import com.teachdash.imports.domain.ImportService;
import com.teachdash.imports.domain.LlmCheckCrops;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.LlmCheckItems;
import com.teachdash.llm.MeteredLlmClient;

/** The analysis of one page image through the real services, for {@code llmCheck}. */
public final class LlmCheckPages {

	private LlmCheckPages() {
	}

	public static PageAnalysis analyse(MeteredLlmClient llm, ImportExtractProperties properties, byte[] png,
			int width, int height, String instructionLanguage, String targetLanguage) {
		UUID teacher = UUID.randomUUID();
		UUID importId = UUID.randomUUID();
		UUID courseId = UUID.randomUUID();
		ImportService imports = mock(ImportService.class);
		ImportPage page = new ImportPage(importId, 1, width, height, "llm-check", png.length);
		when(imports.get(any(), any())).thenReturn(new ImportService.Detail(null, List.of(page)));
		when(imports.openPage(any(), any(), anyInt())).thenAnswer(
				call -> new ImportService.PageImage("image/png", png.length, new ByteArrayInputStream(png)));
		CourseService courses = mock(CourseService.class);
		when(courses.get(any(), any())).thenReturn(new Course(
				courseId, teacher, "Course", instructionLanguage, targetLanguage, Instant.now(), Instant.now()));

		// found on the class path as Spring finds them, so a new extractor is in the check without a change here
		ItemExtractorRegistry extractors = new ItemExtractorRegistry(
				found(ItemExtractor.class, "com.teachdash.imports.domain.extract"),
				LlmCheckItems.types(types()));
		RegionExtractor regions = new RegionExtractor(new ExtractionAnswerParser(LlmCheckTitles.optionalTitle()), llm,
				LlmCheckItems.types(types()), LlmCheckItems.validator(), properties);
		PageAnalyser analyser = new PageAnalyser(
				extractors, imports, LlmCheckCrops.create(imports, 2000, 85), courses, llm, regions, properties);
		return analyser.analyse(teacher, importId, 1, courseId, () -> {
		});
	}

	@SuppressWarnings("unchecked")
	private static List<ItemType<?>> types() {
		return (List<ItemType<?>>) (List<?>) found(ItemType.class, "com.teachdash.items.domain");
	}

	private static <T> List<T> found(Class<T> kind, String basePackage) {
		var scanner = new ClassPathScanningCandidateComponentProvider(false);
		scanner.addIncludeFilter(new AssignableTypeFilter(kind));
		return scanner.findCandidateComponents(basePackage)
				.stream()
				.map(definition -> ClassUtils.resolveClassName(definition.getBeanClassName(), null))
				// test stand-ins of the same package are not part of the application
				.filter(found -> !found.getProtectionDomain().getCodeSource().getLocation().getPath()
						.contains("/test/"))
				.map(found -> {
					try {
						var constructor = found.getDeclaredConstructor();
						constructor.setAccessible(true);
						return kind.cast(constructor.newInstance());
					}
					catch (ReflectiveOperationException e) {
						throw new IllegalStateException("cannot create " + found.getName(), e);
					}
				})
				.toList();
	}
}
