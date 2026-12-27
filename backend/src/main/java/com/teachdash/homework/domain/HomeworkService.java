package com.teachdash.homework.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.answers.domain.AnswerReadService;
import com.teachdash.answers.domain.AnswerReadService.TeacherAnswer;
import com.teachdash.answers.domain.UnfinishedAnswerService;
import com.teachdash.answers.domain.UnfinishedAnswerService.UnfinishedEntry;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.OptionalTitle;
import com.teachdash.common.RequestBodyText;
import com.teachdash.common.validation.Normalize;
import com.teachdash.courses.persistence.CourseRepository;
import com.teachdash.homework.persistence.HomeworkRepository;
import com.teachdash.homework.persistence.HomeworkRepository.CourseItem;
import com.teachdash.items.domain.CommentText;
import com.teachdash.notifications.domain.NotificationPair;
import com.teachdash.notifications.domain.NotificationType;
import com.teachdash.notifications.domain.Notifications;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class HomeworkService {

	private static final Pattern DUE_DATE = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");

	private static final Set<String> ITEM_STATES = Set.of("todo", "done", "redo");

	private static final Pattern UUID_FORM = Pattern
			.compile("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

	private final UserRepository users;

	private final CourseRepository courses;

	private final HomeworkRepository homework;

	private final HomeworkRules rules;

	private final OptionalTitle titles;

	private final ObjectMapper mapper;

	private final Clock clock;

	private final AnswerReadService answers;

	private final UnfinishedAnswerService unfinished;

	private final Notifications notifications;

	HomeworkService(
			UserRepository users,
			CourseRepository courses,
			HomeworkRepository homework,
			HomeworkRules rules,
			OptionalTitle titles,
			ObjectMapper mapper,
			Clock clock,
			AnswerReadService answers,
			UnfinishedAnswerService unfinished,
			Notifications notifications) {
		this.users = users;
		this.courses = courses;
		this.homework = homework;
		this.rules = rules;
		this.titles = titles;
		this.mapper = mapper;
		this.clock = clock;
		this.answers = answers;
		this.unfinished = unfinished;
		this.notifications = notifications;
	}

	/** Locks in the order of the answers submit: teacher, course, assignment. */
	@Transactional
	public HomeworkView create(UUID teacherId, UUID courseId, UUID studentId, RequestBodyText body) {
		User teacher = users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!courses.lockCourse(courseId, teacherId) || !homework.lockAssignmentForUpdate(courseId, studentId)) {
			throw ApiException.notFound();
		}
		CreateInput input = parseCreate(body.text());
		rules.checkItems(courseId, studentId, input.itemIds());
		rules.checkHomeworkLimit(courseId, studentId);
		UUID id = UUID.randomUUID();
		Instant now = now();
		homework.insert(id, teacherId, courseId, studentId, input.title(), input.instruction(), input.dueDate(), now);
		for (int i = 0; i < input.itemIds().size(); i++) {
			homework.insertItem(id, input.itemIds().get(i), i + 1);
		}
		notifyAssigned(teacher.getName(), teacherId, courseId, studentId, id, input);
		return homework.find(teacherId, courseId, studentId, id).orElseThrow();
	}

	@Transactional(readOnly = true)
	public List<HomeworkSummary> list(UUID teacherId, UUID courseId, UUID studentId) {
		if (!homework.assignmentExists(teacherId, courseId, studentId)) {
			throw ApiException.notFound();
		}
		return homework.list(courseId, studentId);
	}

	@Transactional(readOnly = true)
	public HomeworkView read(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId) {
		HomeworkView found = homework.find(teacherId, courseId, studentId, homeworkId)
				.orElseThrow(ApiException::notFound);
		return withAnswers(studentId, courseId, found);
	}

	private HomeworkView withAnswers(UUID studentId, UUID courseId, HomeworkView view) {
		List<UUID> itemIds = view.items().stream().map(HomeworkItemView::itemId).toList();
		Map<UUID, TeacherAnswer> entries = answers.teacherEntriesForItems(studentId, courseId, itemIds);
		Map<UUID, UnfinishedEntry> unfinishedEntries = unfinished.teacherEntriesForItems(studentId, courseId, itemIds);
		return view.withItems(view.items().stream()
				.map(item -> item.withAnswers(entries.get(item.itemId()), unfinishedEntries.get(item.itemId())))
				.toList());
	}

	/** Locks: teacher, course, assignment, then the homework; the 404s come before the 413, the 400 and the lock check. */
	@Transactional
	public HomeworkView patch(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId, RequestBodyText body) {
		String status = lockWrite(teacherId, courseId, studentId, homeworkId).status();
		PatchInput input = parsePatch(body.text());
		requireNew(status);
		homework.updateFields(homeworkId, input.title(), input.instruction(), input.dueDate(), now());
		return homework.find(teacherId, courseId, studentId, homeworkId).orElseThrow();
	}

	@Transactional
	public void delete(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId) {
		requireNew(lockWrite(teacherId, courseId, studentId, homeworkId).status());
		homework.delete(homeworkId);
	}

	@Transactional
	public HomeworkView addItem(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId, UUID itemId) {
		String status = lockWrite(teacherId, courseId, studentId, homeworkId).status();
		CourseItem item = homework.findCourseItem(courseId, itemId).orElseThrow(ApiException::notFound);
		requireNew(status);
		if (!homework.hasItem(homeworkId, itemId)) {
			rules.checkAddedItem(courseId, studentId, item);
			rules.checkItemLimit(homeworkId);
			homework.insertItem(homeworkId, itemId, homework.nextPosition(homeworkId));
			homework.touch(homeworkId, now());
		}
		return homework.find(teacherId, courseId, studentId, homeworkId).orElseThrow();
	}

	/** The homework after the removal, or empty when the removed item was the last and the homework is gone. */
	@Transactional
	public Optional<HomeworkView> removeItem(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId,
			UUID itemId) {
		String status = lockWrite(teacherId, courseId, studentId, homeworkId).status();
		if (!homework.hasItem(homeworkId, itemId)) {
			throw ApiException.notFound();
		}
		requireNew(status);
		homework.deleteItem(homeworkId, itemId);
		Optional<HomeworkView> left = homework.find(teacherId, courseId, studentId, homeworkId);
		if (left.isPresent()) {
			homework.touch(homeworkId, now());
			return homework.find(teacherId, courseId, studentId, homeworkId);
		}
		return Optional.empty();
	}

	@Transactional
	public void setItemState(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId, UUID itemId,
			RequestBodyText body) {
		String status = lockWrite(teacherId, courseId, studentId, homeworkId).status();
		if (!homework.hasItem(homeworkId, itemId)) {
			throw ApiException.notFound();
		}
		String state = parseState(body.text());
		requireOnReview(status);
		if (homework.setItemState(homeworkId, itemId, state) > 0) {
			homework.touch(homeworkId, now());
		}
	}

	@Transactional
	public void returnHomework(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId, RequestBodyText body) {
		LockedHomework locked = lockWrite(teacherId, courseId, studentId, homeworkId);
		String comment = parseComment(body.text());
		requireOnReview(locked.status());
		if (homework.countItemsNotDone(homeworkId) == 0) {
			throw ApiException.conflict("HOMEWORK_ITEMS_ALL_DONE");
		}
		homework.markReturned(homeworkId, comment, now());
		notifyReviewed(NotificationType.HOMEWORK_RETURNED, locked.teacherName(), teacherId, studentId, homeworkId);
	}

	@Transactional
	public void completeHomework(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId, RequestBodyText body) {
		LockedHomework locked = lockWrite(teacherId, courseId, studentId, homeworkId);
		String comment = parseComment(body.text());
		requireOnReview(locked.status());
		if (homework.countItemsNotDone(homeworkId) > 0) {
			throw ApiException.conflict("HOMEWORK_ITEMS_OPEN");
		}
		homework.markCompleted(homeworkId, comment, now());
		notifyReviewed(NotificationType.HOMEWORK_COMPLETED, locked.teacherName(), teacherId, studentId, homeworkId);
	}

	/** The teacher's name and the status of the homework, both read under their row locks. */
	private record LockedHomework(
			String teacherName,
			String status) {
	}

	/** Takes the three locks of decision 5 and the homework row. */
	private LockedHomework lockWrite(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId) {
		User teacher = users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!courses.lockCourse(courseId, teacherId) || !homework.lockAssignmentForUpdate(courseId, studentId)) {
			throw ApiException.notFound();
		}
		String status = homework.lockHomework(courseId, studentId, homeworkId).orElseThrow(ApiException::notFound);
		return new LockedHomework(teacher.getName(), status);
	}

	private void notifyAssigned(String teacherName, UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId,
			CreateInput input) {
		// The title and date keys are kept when not given, which Map.of cannot hold.
		Map<String, Object> params = new HashMap<>();
		params.put("homeworkId", homeworkId);
		params.put("courseId", courseId);
		params.put("title", input.title());
		params.put("dueDate", input.dueDate() == null ? null : input.dueDate().toString());
		params.put("teacherName", teacherName);
		notifications.add(studentId, NotificationType.HOMEWORK_ASSIGNED, params,
				new NotificationPair(teacherId, studentId));
	}

	private void notifyReviewed(NotificationType type, String teacherName, UUID teacherId, UUID studentId,
			UUID homeworkId) {
		notifications.add(studentId, type, Map.of("homeworkId", homeworkId, "teacherName", teacherName),
				new NotificationPair(teacherId, studentId));
	}

	private static void requireNew(String status) {
		if (!"new".equals(status)) {
			throw ApiException.homeworkLocked();
		}
	}

	private static void requireOnReview(String status) {
		if (!"on review".equals(status)) {
			throw ApiException.conflict("HOMEWORK_NOT_ON_REVIEW");
		}
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
	}

	private record CreateInput(
			String title,
			String instruction,
			LocalDate dueDate,
			List<UUID> itemIds) {
	}

	private record PatchInput(
			String title,
			String instruction,
			LocalDate dueDate) {
	}

	private CreateInput parseCreate(String body) {
		JsonNode node = parse(body);
		List<FieldErrorDetail> errors = new ArrayList<>();
		String title = title(property(node, "title"), errors);
		String instruction = instruction(property(node, "instruction"), errors);
		LocalDate dueDate = dueDate(property(node, "dueDate"), errors);
		List<UUID> itemIds = parseItemIds(property(node, "itemIds"), errors);
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		return new CreateInput(title, instruction, dueDate, itemIds);
	}

	/** All three fields must be present; null clears one. */
	private PatchInput parsePatch(String body) {
		JsonNode node = parse(body);
		List<FieldErrorDetail> errors = new ArrayList<>();
		for (String field : List.of("title", "instruction", "dueDate")) {
			if (!node.isObject() || !node.has(field)) {
				errors.add(new FieldErrorDetail(field, FieldErrorCodes.REQUIRED));
			}
		}
		String title = errors.stream().anyMatch(e -> e.field().equals("title")) ? null
				: title(property(node, "title"), errors);
		String instruction = errors.stream().anyMatch(e -> e.field().equals("instruction")) ? null
				: instruction(property(node, "instruction"), errors);
		LocalDate dueDate = errors.stream().anyMatch(e -> e.field().equals("dueDate")) ? null
				: dueDate(property(node, "dueDate"), errors);
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		return new PatchInput(title, instruction, dueDate);
	}

	private String parseState(String body) {
		JsonNode node = property(parse(body), "state");
		if (node == null) {
			throw ApiException.fields(List.of(new FieldErrorDetail("state", FieldErrorCodes.REQUIRED)));
		}
		if (!node.isString()) {
			throw ApiException.fields(List.of(new FieldErrorDetail("state", FieldErrorCodes.INVALID_TYPE)));
		}
		String state = node.asString();
		if (!ITEM_STATES.contains(state)) {
			throw ApiException.fields(List.of(new FieldErrorDetail("state", FieldErrorCodes.INVALID_FORMAT)));
		}
		return state;
	}

	/** The overall comment of a return or completion; null when absent. */
	private String parseComment(String body) {
		JsonNode node = property(parse(body), "comment");
		if (node == null) {
			return null;
		}
		if (!node.isString()) {
			throw ApiException.fields(List.of(new FieldErrorDetail("comment", FieldErrorCodes.INVALID_TYPE)));
		}
		String comment = node.asString();
		String code = CommentText.errorCode(comment);
		if (code != null) {
			throw ApiException.fields(List.of(new FieldErrorDetail("comment", code)));
		}
		return comment;
	}

	private String title(JsonNode node, List<FieldErrorDetail> errors) {
		if (node == null) {
			return null;
		}
		if (!node.isString()) {
			errors.add(new FieldErrorDetail("title", FieldErrorCodes.INVALID_TYPE));
			return null;
		}
		String title = Normalize.name(node.asString());
		for (FieldErrorDetail error : titles.errors(title)) {
			errors.add(new FieldErrorDetail("title", error.code()));
		}
		return title;
	}

	private static String instruction(JsonNode node, List<FieldErrorDetail> errors) {
		if (node == null) {
			return null;
		}
		if (!node.isString()) {
			errors.add(new FieldErrorDetail("instruction", FieldErrorCodes.INVALID_TYPE));
			return null;
		}
		String instruction = node.asString();
		String code = CommentText.errorCode(instruction);
		if (code != null) {
			errors.add(new FieldErrorDetail("instruction", code));
		}
		return instruction;
	}

	private static LocalDate dueDate(JsonNode node, List<FieldErrorDetail> errors) {
		if (node == null) {
			return null;
		}
		if (!node.isString()) {
			errors.add(new FieldErrorDetail("dueDate", FieldErrorCodes.INVALID_TYPE));
			return null;
		}
		LocalDate dueDate = parseDueDate(node.asString());
		if (dueDate == null) {
			errors.add(new FieldErrorDetail("dueDate", FieldErrorCodes.INVALID_FORMAT));
		}
		return dueDate;
	}

	private static List<UUID> parseItemIds(JsonNode node, List<FieldErrorDetail> errors) {
		if (node == null) {
			errors.add(new FieldErrorDetail("itemIds", FieldErrorCodes.REQUIRED));
			return List.of();
		}
		if (!node.isArray()) {
			errors.add(new FieldErrorDetail("itemIds", FieldErrorCodes.INVALID_TYPE));
			return List.of();
		}
		if (node.isEmpty()) {
			errors.add(new FieldErrorDetail("itemIds", FieldErrorCodes.REQUIRED));
			return List.of();
		}
		if (node.size() > HomeworkRules.MAX_ITEMS) {
			errors.add(new FieldErrorDetail("itemIds", FieldErrorCodes.TOO_LONG));
			return List.of();
		}
		List<UUID> ids = new ArrayList<>();
		Set<UUID> seen = new HashSet<>();
		for (int i = 0; i < node.size(); i++) {
			JsonNode entry = node.get(i);
			String field = "itemIds[" + i + "]";
			if (entry.isNull()) {
				errors.add(new FieldErrorDetail(field, FieldErrorCodes.REQUIRED));
			}
			else if (!entry.isString()) {
				errors.add(new FieldErrorDetail(field, FieldErrorCodes.INVALID_TYPE));
			}
			else if (!UUID_FORM.matcher(entry.asString()).matches()) {
				errors.add(new FieldErrorDetail(field, FieldErrorCodes.INVALID_FORMAT));
			}
			else {
				UUID id = UUID.fromString(entry.asString());
				if (seen.add(id)) {
					ids.add(id);
				}
				else {
					errors.add(new FieldErrorDetail(field, FieldErrorCodes.INVALID_FORMAT));
				}
			}
		}
		return ids;
	}

	private static LocalDate parseDueDate(String text) {
		if (!DUE_DATE.matcher(text).matches()) {
			return null;
		}
		try {
			return LocalDate.parse(text);
		}
		catch (DateTimeParseException e) {
			return null;
		}
	}

	private JsonNode parse(String body) {
		if (body.isBlank()) {
			return mapper.nullNode();
		}
		try {
			return mapper.readerFor(JsonNode.class)
					.with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
					.readTree(body);
		}
		catch (JacksonException e) {
			throw ApiException.malformed();
		}
	}

	/** Null when the body is not an object, or the property is missing or null. */
	private static JsonNode property(JsonNode body, String name) {
		if (!body.isObject()) {
			return null;
		}
		JsonNode value = body.get(name);
		return value == null || value.isNull() ? null : value;
	}
}
