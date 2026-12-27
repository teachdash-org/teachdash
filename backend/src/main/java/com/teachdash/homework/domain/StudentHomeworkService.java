package com.teachdash.homework.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.answers.domain.AnswerReadService;
import com.teachdash.answers.domain.AnswerReadService.StudentAnswer;
import com.teachdash.answers.domain.UnfinishedAnswerService;
import com.teachdash.answers.domain.UnfinishedAnswerService.UnfinishedEntry;
import com.teachdash.answers.domain.UnfinishedSend;
import com.teachdash.common.ApiException;
import com.teachdash.homework.persistence.HomeworkRepository;
import com.teachdash.homework.persistence.HomeworkRepository.CourseTeacher;
import com.teachdash.notifications.domain.NotificationPair;
import com.teachdash.notifications.domain.NotificationType;
import com.teachdash.notifications.domain.Notifications;
import com.teachdash.studentcontent.domain.StudentLessonService;
import com.teachdash.studentcontent.domain.StudentLessonService.StudentItem;

@Service
public class StudentHomeworkService {

	private final HomeworkRepository homework;

	private final StudentLessonService lessons;

	private final AnswerReadService answers;

	private final UnfinishedAnswerService unfinished;

	private final UnfinishedSend unfinishedSend;

	private final HomeworkLockReader locks;

	private final Clock clock;

	private final UserRepository users;

	private final Notifications notifications;

	StudentHomeworkService(HomeworkRepository homework, StudentLessonService lessons, AnswerReadService answers,
			UnfinishedAnswerService unfinished, UnfinishedSend unfinishedSend, HomeworkLockReader locks,
			Clock clock, UserRepository users, Notifications notifications) {
		this.homework = homework;
		this.lessons = lessons;
		this.answers = answers;
		this.unfinished = unfinished;
		this.unfinishedSend = unfinishedSend;
		this.locks = locks;
		this.clock = clock;
		this.users = users;
		this.notifications = notifications;
	}

	@Transactional(readOnly = true)
	public List<StudentHomeworkSummary> list(UUID studentId) {
		return homework.findStudentList(studentId);
	}

	@Transactional(readOnly = true)
	public StudentHomeworkView read(UUID studentId, UUID homeworkId) {
		StudentHomeworkHead head = homework.findStudentHomework(studentId, homeworkId)
				.orElseThrow(ApiException::notFound);
		List<StudentHomeworkItemRow> rows = homework.findStudentItems(homeworkId);
		List<UUID> allIds = rows.stream().map(row -> row.item().itemId()).toList();
		List<UUID> openIds = rows.stream()
				.filter(StudentHomeworkItemRow::available)
				.map(row -> row.item().itemId())
				.toList();
		Map<UUID, StudentItem> projections = lessons.projectItems(openIds);
		Set<UUID> locked = locks.lockedItems(studentId, allIds);
		Map<UUID, StudentAnswer> entries = answers.entriesForItems(studentId, head.courseId(), openIds, locked);
		Map<UUID, UnfinishedEntry> unfinishedEntries = unfinished.entriesForItems(studentId, head.courseId(), openIds);
		List<StudentHomeworkItem> items = rows.stream()
				.map(row -> toItem(row, projections, entries, unfinishedEntries, locked))
				.toList();
		return new StudentHomeworkView(head, items);
	}

	/**
	 * Submits the unfinished answers while the items are not yet locked by the new status. Locks the teacher's row
	 * first, as the teacher's writes do and as adding a notification needs, then the student's row, as a submit does,
	 * the assignment and the homework row.
	 */
	@Transactional
	public void send(UUID studentId, UUID homeworkId) {
		CourseTeacher target = homework.findStudentHomeworkCourse(studentId, homeworkId)
				.orElseThrow(ApiException::notFound);
		UUID courseId = target.courseId();
		User teacher = users.findActiveByIdForUpdate(target.teacherId()).orElseThrow(ApiException::notFound);
		User student = users.findByIdForUpdate(studentId).orElseThrow(ApiException::notFound);
		if (!homework.lockAssignmentForUpdate(courseId, studentId)) {
			throw ApiException.notFound();
		}
		String status = homework.lockHomework(courseId, studentId, homeworkId)
				.orElseThrow(ApiException::notFound);
		if (!status.equals("new") && !status.equals("returned")) {
			throw ApiException.homeworkNotSendable();
		}
		submitUnfinished(studentId, courseId, homeworkId);
		homework.markSent(homeworkId, Instant.now(clock).truncatedTo(ChronoUnit.MILLIS));
		notifications.add(teacher.getId(), NotificationType.HOMEWORK_SENT,
				Map.of("homeworkId", homeworkId, "studentId", studentId, "studentName", student.getName(),
						"courseId", courseId),
				new NotificationPair(teacher.getId(), studentId));
	}

	private void submitUnfinished(UUID studentId, UUID courseId, UUID homeworkId) {
		List<HomeworkItemView> available = homework.findStudentItems(homeworkId)
				.stream()
				.filter(StudentHomeworkItemRow::available)
				.map(StudentHomeworkItemRow::item)
				.toList();
		Set<UUID> locked = locks.lockedItems(studentId, available.stream().map(HomeworkItemView::itemId).toList());
		unfinishedSend.submit(studentId, courseId, available.stream()
				.filter(item -> !locked.contains(item.itemId()))
				.map(item -> new UnfinishedSend.Item(item.itemId(), item.lessonId()))
				.toList());
	}

	private StudentHomeworkItem toItem(StudentHomeworkItemRow row, Map<UUID, StudentItem> projections,
			Map<UUID, StudentAnswer> entries, Map<UUID, UnfinishedEntry> unfinishedEntries, Set<UUID> locked) {
		HomeworkItemView item = row.item();
		StudentItem projection = projections.get(item.itemId());
		return new StudentHomeworkItem(
				item.itemId(),
				item.type(),
				item.title(),
				projection == null ? null : projection.content(),
				projection == null ? null : projection.hint(),
				projection == null ? null : projection.maxAttempts(),
				item.lessonId(),
				item.lessonTitle(),
				row.available(),
				item.state(),
				locked.contains(item.itemId()),
				entries.get(item.itemId()),
				unfinishedEntries.get(item.itemId()));
	}
}
