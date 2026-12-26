package com.teachdash.imports.domain.extract;

import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.courses.domain.Course;
import com.teachdash.courses.domain.CourseService;
import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.ImportCropService;
import com.teachdash.imports.domain.ImportService;

/**
 * Turns a rectangle of an imported page into the draft of an item and stores none of it. Not transactional: no database
 * connection is held while the model is asked. No image, prompt, answer or payload reaches a log or an exception.
 */
@Service
public class ImportExtractionService {

	private static final Logger log = LoggerFactory.getLogger(ImportExtractionService.class);

	private final ItemExtractorRegistry extractors;
	private final ImportService imports;
	private final ImportCropService crops;
	private final CourseService courses;
	private final ExtractionPermits permits;
	private final RegionExtractor regions;

	ImportExtractionService(
			ItemExtractorRegistry extractors,
			ImportService imports,
			ImportCropService crops,
			CourseService courses,
			ExtractionPermits permits,
			RegionExtractor regions) {
		this.extractors = extractors;
		this.imports = imports;
		this.crops = crops;
		this.courses = courses;
		this.permits = permits;
		this.regions = regions;
	}

	/** The item type codes that can be extracted, sorted. */
	public List<String> types() {
		return extractors.codes().stream().sorted().toList();
	}

	/**
	 * The draft, an accepted answer of status {@code OK} whose payload passed the item validator. The order of the checks
	 * decides what a caller learns: type, access, limits, page. Writes one line for every request that passed the access
	 * checks.
	 */
	public ExtractionAnswer extract(UUID teacherId, UUID importId, int n, UUID courseId, CropRect rect, String type) {
		ItemExtractor extractor = extractors.find(type)
				.orElseThrow(() -> ApiException.fields(List.of(new FieldErrorDetail("type", "UNKNOWN_TYPE"))));
		imports.requirePage(teacherId, importId, n);
		Course course = courses.get(teacherId, courseId);

		String outcome = "INTERNAL_ERROR";
		try (ExtractionPermits.Permit permit = permits.acquire(teacherId)) {
			byte[] jpeg = crops.cut(teacherId, importId, n, rect);
			ExtractionAnswer draft = regions.ask(teacherId, course, extractor, jpeg);
			outcome = "OK";
			return draft;
		}
		catch (ApiException e) {
			outcome = e.code();
			throw e;
		}
		catch (RuntimeException e) {
			throw withoutContent(e);
		}
		finally {
			// The type is that of a registered extractor, so it is safe to log.
			log.info("Extraction: import {} page {} type {} outcome {}", importId, n, extractor.type(), outcome);
		}
	}

	/**
	 * An unexpected exception is logged whole, and its message or cause may quote content: only its class name and trace
	 * go on.
	 */
	private static IllegalStateException withoutContent(RuntimeException failure) {
		IllegalStateException replaced = new IllegalStateException(
				"Extraction failed: " + failure.getClass().getName());
		replaced.setStackTrace(failure.getStackTrace());
		return replaced;
	}
}
