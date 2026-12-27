package com.teachdash.items.domain.labelpictures;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.validation.CanonicalUuidValidator;
import com.teachdash.items.domain.AnswerContext;
import com.teachdash.items.domain.AnswerResult;
import com.teachdash.items.domain.AnswerText;
import com.teachdash.items.domain.AnswerValidation;
import com.teachdash.items.domain.ChoiceAnswerBody;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.MediaRef;
import com.teachdash.items.domain.normalise.CourseNormalisation;
import com.teachdash.media.domain.MediaSniffer;

import tools.jackson.databind.JsonNode;

@Component
public class LabelPicturesItemType implements ItemType<LabelPicturesPayload> {

	private static final String CORRUPT = "Corrupt label-pictures payload";

	private static final Set<String> MODES = Set.of(LabelPicturesPayload.MODE_PICK, LabelPicturesPayload.MODE_DRAG,
			LabelPicturesPayload.MODE_TYPE);

	@Override
	public String code() {
		return "label-pictures";
	}

	@Override
	public Class<LabelPicturesPayload> payloadClass() {
		return LabelPicturesPayload.class;
	}

	@Override
	public Object studentView(LabelPicturesPayload payload) {
		requireComplete(payload);
		List<StudentPicture> pictures = new ArrayList<>();
		for (LabelPicture picture : payload.pictures()) {
			pictures.add(new StudentPicture("/api/media/" + parsedMediaId(picture), picture.alt(), picture.caption()));
		}
		List<String> labels = LabelPicturesPayload.MODE_TYPE.equals(payload.mode()) ? null : shuffledLabels(payload);
		return new LabelPicturesStudentView(payload.mode(), pictures, labels);
	}

	private List<String> shuffledLabels(LabelPicturesPayload payload) {
		List<String> labels = new ArrayList<>();
		payload.pictures().forEach(picture -> labels.add(picture.label()));
		if (payload.extraLabels() != null) {
			labels.addAll(payload.extraLabels());
		}
		Collections.shuffle(labels);
		return labels;
	}

	@Override
	public boolean answerable() {
		return true;
	}

	@Override
	public boolean autoChecked() {
		return true;
	}

	@Override
	public boolean comparesText() {
		return true;
	}

	@Override
	public AnswerValidation validateAnswer(LabelPicturesPayload payload, JsonNode body, AnswerContext context) {
		requireComplete(payload);
		return ChoiceAnswerBody.validate(body, payload.pictures().size(), (unit, element) -> elementError(element));
	}

	private static String elementError(JsonNode element) {
		if (!element.isString()) {
			return FieldErrorCodes.INVALID_TYPE;
		}
		String text = element.asString();
		if (text.length() > LabelPicturesPayload.MAX_LABEL_LENGTH) {
			return FieldErrorCodes.TOO_LONG;
		}
		return AnswerText.hasForbiddenCharacter(text) ? FieldErrorCodes.INVALID_FORMAT : null;
	}

	@Override
	public AnswerResult check(LabelPicturesPayload payload, JsonNode answer, AnswerContext context) {
		return ChoiceAnswerBody.overall(marks(payload, answer, context));
	}

	@Override
	public List<AnswerResult> marks(LabelPicturesPayload payload, JsonNode answer, AnswerContext context) {
		requireStored(payload, answer);
		CourseNormalisation normalisation = context.normalisation();
		if (normalisation == null) {
			throw new IllegalStateException(
					"Item type label-pictures compares text but the answer context has no normalisation");
		}
		List<AnswerResult> marks = new ArrayList<>();
		for (int i = 0; i < payload.pictures().size(); i++) {
			List<String> accepted = accepted(payload, payload.pictures().get(i));
			marks.add(mark(accepted, ChoiceAnswerBody.element(answer, i), normalisation));
		}
		return marks;
	}

	private static AnswerResult mark(List<String> accepted, JsonNode given, CourseNormalisation normalisation) {
		if (given == null || !given.isString() || AnswerText.isBlank(given.asString())) {
			return AnswerResult.WRONG;
		}
		boolean same = accepted.stream()
				.anyMatch(text -> AnswerText.sameNormalised(normalisation, text, given.asString()));
		return same ? AnswerResult.CORRECT : AnswerResult.WRONG;
	}

	/** The label, then in the type mode the further answers in stored order. */
	private static List<String> accepted(LabelPicturesPayload payload, LabelPicture picture) {
		List<String> accepted = new ArrayList<>();
		accepted.add(picture.label());
		if (LabelPicturesPayload.MODE_TYPE.equals(payload.mode()) && picture.otherAnswers() != null) {
			accepted.addAll(picture.otherAnswers());
		}
		return accepted;
	}

	@Override
	public List<List<String>> acceptedAnswers(LabelPicturesPayload payload, JsonNode answer) {
		requireStored(payload, answer);
		return payload.pictures().stream()
				.map(picture -> accepted(payload, picture))
				.toList();
	}

	@Override
	public int unitOptions(LabelPicturesPayload payload, int unit) {
		if (LabelPicturesPayload.MODE_TYPE.equals(payload.mode())) {
			return 0;
		}
		return payload.pictures().size() + (payload.extraLabels() == null ? 0 : payload.extraLabels().size());
	}

	private void requireStored(LabelPicturesPayload payload, JsonNode answer) {
		requireComplete(payload);
		int count = payload.pictures().size();
		if (count < LabelPicturesPayload.MIN_PICTURES || count > LabelPicturesPayload.MAX_PICTURES
				|| answer == null || !answer.isArray()) {
			throw new IllegalStateException(CORRUPT);
		}
	}

	private void requireComplete(LabelPicturesPayload payload) {
		if (payload == null || payload.mode() == null || !MODES.contains(payload.mode())
				|| payload.pictures() == null) {
			throw new IllegalStateException(CORRUPT);
		}
		for (LabelPicture picture : payload.pictures()) {
			if (picture == null || picture.label() == null) {
				throw new IllegalStateException(CORRUPT);
			}
			if (LabelPicturesPayload.MODE_TYPE.equals(payload.mode()) && picture.otherAnswers() != null
					&& picture.otherAnswers().stream().anyMatch(Objects::isNull)) {
				throw new IllegalStateException(CORRUPT);
			}
			parsedMediaId(picture);
		}
		if (payload.extraLabels() != null && payload.extraLabels().stream().anyMatch(Objects::isNull)) {
			throw new IllegalStateException(CORRUPT);
		}
	}

	private static UUID parsedMediaId(LabelPicture picture) {
		if (picture == null || picture.mediaId() == null) {
			throw new IllegalStateException(CORRUPT);
		}
		return CanonicalUuidValidator.parse(picture.mediaId())
				.orElseThrow(() -> new IllegalStateException(CORRUPT));
	}

	@Override
	public List<FieldErrorDetail> extraChecks(LabelPicturesPayload payload) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		boolean hasExtras = payload.extraLabels() != null;
		boolean typed = LabelPicturesPayload.MODE_TYPE.equals(payload.mode());
		if (hasExtras && !payload.extraLabels().isEmpty() && typed) {
			errors.add(new FieldErrorDetail("extraLabels", FieldErrorCodes.INVALID_FORMAT));
		}
		Set<String> seenLabels = new HashSet<>();
		Set<String> seenMediaIds = new HashSet<>();
		for (int i = 0; i < payload.pictures().size(); i++) {
			LabelPicture picture = payload.pictures().get(i);
			String path = "pictures[" + i + "]";
			if (!seenLabels.add(picture.label()) && !typed) {
				errors.add(new FieldErrorDetail(path + ".label", FieldErrorCodes.INVALID_FORMAT));
			}
			if (!seenMediaIds.add(picture.mediaId())) {
				errors.add(new FieldErrorDetail(path + ".mediaId", FieldErrorCodes.INVALID_FORMAT));
			}
			checkOtherAnswers(picture, path + ".otherAnswers", typed, errors);
		}
		if (hasExtras) {
			Set<String> seenExtras = new HashSet<>();
			for (int i = 0; i < payload.extraLabels().size(); i++) {
				String extra = payload.extraLabels().get(i);
				if (seenLabels.contains(extra) || !seenExtras.add(extra)) {
					errors.add(new FieldErrorDetail("extraLabels[" + i + "]", FieldErrorCodes.INVALID_FORMAT));
				}
			}
		}
		return errors;
	}

	/**
	 * Outside the type mode a non-empty list is refused; in it an entry must differ from the label and earlier entries.
	 */
	private static void checkOtherAnswers(LabelPicture picture, String path, boolean typed,
			List<FieldErrorDetail> errors) {
		List<String> others = picture.otherAnswers();
		if (others == null || others.isEmpty()) {
			return;
		}
		if (!typed) {
			errors.add(new FieldErrorDetail(path, FieldErrorCodes.INVALID_FORMAT));
			return;
		}
		Set<String> seen = new HashSet<>();
		seen.add(picture.label());
		for (int i = 0; i < others.size(); i++) {
			if (!seen.add(others.get(i))) {
				errors.add(new FieldErrorDetail(path + "[" + i + "]", FieldErrorCodes.INVALID_FORMAT));
			}
		}
	}

	@Override
	public List<MediaRef> mediaRefs(LabelPicturesPayload payload) {
		if (payload == null || payload.pictures() == null) {
			throw new IllegalStateException(CORRUPT);
		}
		List<MediaRef> refs = new ArrayList<>();
		for (int i = 0; i < payload.pictures().size(); i++) {
			refs.add(new MediaRef("pictures[" + i + "].mediaId", parsedMediaId(payload.pictures().get(i))));
		}
		return refs;
	}

	@Override
	public String mediaKind() {
		return MediaSniffer.IMAGE;
	}
}
