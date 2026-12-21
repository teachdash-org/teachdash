package com.teachdash.sharelinks.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.common.ApiException;
import com.teachdash.sharelinks.persistence.ShareLinkRepository;
import com.teachdash.sharelinks.persistence.ShareLinkRepository.SharedCourseRow;
import com.teachdash.sharelinks.persistence.ShareLinkRepository.SharedLessonRow;
import com.teachdash.studentcontent.domain.StudentLessonService;
import com.teachdash.studentcontent.domain.StudentLessonService.StudentLesson;

/** Read-only preview of a shared course or lesson; every invalid case is the same 404. */
@Service
public class SharePreviewService {

	public sealed interface Preview {
	}

	public record CoursePreview(
			String title,
			String instructionLanguage,
			String targetLanguage,
			String teacherName,
			List<SharedLessonRow> lessons) implements Preview {
	}

	public record LessonPreview(
			String teacherName,
			String instructionLanguage,
			String targetLanguage,
			StudentLesson lesson) implements Preview {
	}

	private final ShareLinkService links;
	private final ShareLinkRepository repository;
	private final StudentLessonService lessons;

	SharePreviewService(ShareLinkService links, ShareLinkRepository repository, StudentLessonService lessons) {
		this.links = links;
		this.repository = repository;
		this.lessons = lessons;
	}

	@Transactional(readOnly = true)
	public Preview preview(String token) {
		ShareTarget target = resolve(token);
		String teacherName = teacherName(target);
		if (target.kind() == ShareTarget.Kind.LESSON) {
			return lessonPreview(target, teacherName, target.lessonId());
		}
		SharedCourseRow course = repository.findCourse(target.courseId(), target.teacherId())
				.orElseThrow(ApiException::notFound);
		return new CoursePreview(
				course.title(),
				course.instructionLanguage(),
				course.targetLanguage(),
				teacherName,
				repository.findLessons(target.courseId(), target.teacherId()));
	}

	@Transactional(readOnly = true)
	public LessonPreview previewLesson(String token, UUID lessonId) {
		ShareTarget target = resolve(token);
		if (target.kind() == ShareTarget.Kind.LESSON && !lessonId.equals(target.lessonId())) {
			throw ApiException.notFound();
		}
		return lessonPreview(target, teacherName(target), lessonId);
	}

	private LessonPreview lessonPreview(ShareTarget target, String teacherName, UUID lessonId) {
		SharedCourseRow course = repository.findCourse(target.courseId(), target.teacherId())
				.orElseThrow(ApiException::notFound);
		return new LessonPreview(
				teacherName,
				course.instructionLanguage(),
				course.targetLanguage(),
				lesson(target, lessonId));
	}

	private ShareTarget resolve(String token) {
		return links.findByToken(token).orElseThrow(ApiException::notFound);
	}

	private String teacherName(ShareTarget target) {
		Optional<String> name = repository.findTeacherName(target.teacherId());
		return name.orElseThrow(ApiException::notFound);
	}

	private StudentLesson lesson(ShareTarget target, UUID lessonId) {
		return lessons.readUnrestricted(target.teacherId(), target.courseId(), lessonId);
	}
}
