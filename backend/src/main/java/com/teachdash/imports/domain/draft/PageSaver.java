package com.teachdash.imports.domain.draft;

import java.awt.Rectangle;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.common.ApiException;
import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.ImportCropService;
import com.teachdash.imports.domain.extract.PageAnalyser;
import com.teachdash.imports.domain.extract.PageAnalysis;
import com.teachdash.items.domain.ItemPayloadValidator;
import com.teachdash.items.domain.ItemService;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.media.domain.MediaService;
import com.teachdash.parts.domain.PartService;
import com.teachdash.plans.domain.PlanService;

/** Saves one analysed page as a new part of a lesson (design D-6 steps 4 to 7, D-7). Knows nothing of jobs. */
@Service
public class PageSaver {

	private static final String IMAGE = "image";

	/** Block codes for which no call was sent. */
	private static final Set<String> NOT_SENT = Set.of("UNKNOWN_TYPE", "CALL_LIMIT", "PICTURE_LIMIT");

	/** The drafted types that can stand behind their pictures. */
	private static final Set<String> OPEN_TASKS = Set.of("free-text", "voice-recording");

	/** A save knows no page size: fractions of a rectangle are compared in whole numbers of this many a side. */
	private static final int GRID = 10_000;

	private final ImportCropService cropper;
	private final ItemTypeRegistry itemTypes;
	private final ItemPayloadValidator validator;
	private final PartService parts;
	private final ItemService items;
	private final MediaService media;
	private final PlanService plans;

	PageSaver(
			ImportCropService cropper,
			ItemTypeRegistry itemTypes,
			ItemPayloadValidator validator,
			PartService parts,
			ItemService items,
			MediaService media,
			PlanService plans) {
		this.cropper = cropper;
		this.itemTypes = itemTypes;
		this.validator = validator;
		this.parts = parts;
		this.items = items;
		this.media = media;
		this.plans = plans;
	}

	/**
	 * A page ready to be saved, or why it fails. {@code analysis} holds the blocks as they are saved: a block that
	 * becomes an image is {@code FAILED}; it and each {@code PICTURE} have their crop in {@code crops} under their index.
	 * Not every picture is saved: see {@link PageSaver#save}. With a
	 * {@code failureCode} nothing is saved, and {@code endsDraft} says whether the later pages fail too.
	 */
	public record Prepared(
			String failureCode,
			boolean endsDraft,
			PageAnalysis analysis,
			Map<Integer, byte[]> crops) {

		/** Without the content. */
		@Override
		public String toString() {
			return "Prepared[failureCode=" + failureCode + ", endsDraft=" + endsDraft + "]";
		}
	}

	/** What became of the page; {@code partId} is null and the counts are 0 when nothing was saved. */
	public record Saved(
			UUID partId,
			int saved,
			int asImage,
			int failed,
			List<UUID> imageItemIds,
			String failureCode) {

		private static Saved nothing(String failureCode) {
			return new Saved(null, 0, 0, 0, List.of(), failureCode);
		}
	}

	/**
	 * Decides from the analysis, turns refused payloads into images and cuts the crops, outside any transaction.
	 * {@code afterCrop} runs after each crop.
	 */
	public Prepared prepare(UUID teacherId, UUID importId, int n, PageAnalysis analysis, Runnable afterCrop) {
		if (analysis.stoppedBy() != null) {
			return new Prepared(analysis.stoppedBy(), true, analysis, Map.of());
		}
		String failure = analysis.causeCode() != null ? analysis.causeCode() : outage(analysis.blocks());
		if (failure != null) {
			return new Prepared(failure, false, analysis, Map.of());
		}
		// a layout with no usable block: the whole page is one image
		List<PageAnalysis.Block> blocks = analysis.failureCode() != null
				? List.of(failed(0, new CropRect(0, 0, 1, 1), null, null, analysis.failureCode()))
				: analysis.blocks().stream().map(this::accepted).toList();
		Map<Integer, byte[]> crops = new HashMap<>();
		for (PageAnalysis.Block block : blocks) {
			if (block.status() != PageAnalysis.Status.EXTRACTED) {
				crops.put(block.index(), image(teacherId, importId, n, block));
				afterCrop.run();
			}
		}
		return new Prepared(null, false, new PageAnalysis(blocks, null, null, null), crops);
	}

	/** The code of the first sent block when every sent block met an outage, else null. A picture is never sent. */
	private static String outage(List<PageAnalysis.Block> blocks) {
		List<PageAnalysis.Block> sent = blocks.stream()
				.filter(block -> block.status() != PageAnalysis.Status.PICTURE)
				.filter(block -> block.failureCode() == null || !NOT_SENT.contains(block.failureCode()))
				.toList();
		boolean lost = sent.stream()
				.allMatch(block -> block.failureCode() != null
						&& PageAnalyser.PROVIDER_FAILURES.contains(block.failureCode()));
		return lost && !sent.isEmpty() ? sent.getFirst().failureCode() : null;
	}

	/** The block, or a failed one in its place when the item rules refuse its payload. */
	private PageAnalysis.Block accepted(PageAnalysis.Block block) {
		if (block.status() != PageAnalysis.Status.EXTRACTED) {
			return block;
		}
		try {
			validated(block.type(), block.payload());
			return block;
		}
		catch (ApiException e) {
			// neither it nor its field errors go on: they may quote the content
			return failed(block.index(), block.rect(), block.continues(), block.type(), "EXTRACTION_INVALID");
		}
	}

	/** The pixels of the block: its rectangle, with where it goes on below. */
	private byte[] image(UUID teacherId, UUID importId, int n, PageAnalysis.Block block) {
		return block.continues() == null
				? cropper.cut(teacherId, importId, n, block.rect())
				: cropper.cut(teacherId, importId, n, block.rect(), block.continues());
	}

	private static PageAnalysis.Block failed(
			int index, CropRect rect, CropRect continues, String type, String code) {
		return new PageAnalysis.Block(index, rect, continues, type, PageAnalysis.Status.FAILED, null, null, code);
	}

	private ItemPayloadValidator.Validated validated(String type, Map<String, Object> payload) {
		return validator.validated(itemType(type), payload);
	}

	private ItemType<?> itemType(String code) {
		return itemTypes.find(code).orElseThrow();
	}

	/**
	 * Saves the page as the hidden part "Page n" in the caller's transaction, or one of its own. The free space goes to
	 * the images of failed blocks first. A picture that one of those images shows is not saved apart, unless a drafted
	 * open task stands behind it; the other pictures get what space is left, and one that does not fit counts as failed.
	 * A saved picture counts as saved, not as an image of a block. No refusal of a limit is
	 * caught, since it would leave the transaction rollback-only: the part count and the free space are read first. The
	 * caller holds the locks of the user and import rows (design D-5): without the user lock a parallel add can pass
	 * these two reads, and the refusal then rolls the page back.
	 */
	@Transactional
	public Saved save(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			int n,
			PageAnalysis analysis,
			Map<Integer, byte[]> crops) {
		if (!parts.hasRoom(teacherId, courseId, lessonId)) {
			return Saved.nothing("LESSON_FULL");
		}
		long free = plans.limitsOf(teacherId).mediaQuotaBytes() - media.usedBytes(teacherId);
		Set<Integer> fitting = new HashSet<>();
		List<PageAnalysis.Block> imaged = new ArrayList<>();
		for (PageAnalysis.Block block : analysis.blocks()) {
			if (block.status() == PageAnalysis.Status.FAILED && crops.get(block.index()).length <= free) {
				free -= crops.get(block.index()).length;
				fitting.add(block.index());
				imaged.add(block);
			}
		}
		Set<Integer> shown = shownByImages(analysis.blocks(), imaged);
		List<PageAnalysis.Block> taken = new ArrayList<>();
		for (PageAnalysis.Block block : analysis.blocks()) {
			if (block.status() == PageAnalysis.Status.EXTRACTED || fitting.contains(block.index())) {
				taken.add(block);
			}
			else if (block.status() == PageAnalysis.Status.PICTURE && !shown.contains(block.index())
					&& crops.get(block.index()).length <= free) {
				free -= crops.get(block.index()).length;
				fitting.add(block.index());
				taken.add(block);
			}
		}
		if (taken.isEmpty()) {
			return Saved.nothing("LIBRARY_FULL");
		}
		UUID part = parts.createHidden(teacherId, courseId, lessonId, "Page " + n).id();
		List<UUID> images = new ArrayList<>();
		for (PageAnalysis.Block block : taken) {
			boolean image = fitting.contains(block.index());
			String type = image ? IMAGE : block.type();
			Map<String, Object> payload = image
					? Map.of("mediaId", media.storeBytes(teacherId, crops.get(block.index())).id().toString())
					: block.payload();
			ItemPayloadValidator.Validated item = validated(type, payload);
			boolean suggested = !image && "suggested".equals(block.answerSource());
			UUID id = items
					.createDrafted(teacherId, courseId, lessonId, part, itemType(type), image ? null : block.title(),
							item.json(), item.mediaRefs(), suggested)
					.id();
			if (block.status() == PageAnalysis.Status.FAILED) {
				images.add(id);
			}
		}
		int failed = analysis.blocks().size() - shown.size() - taken.size();
		return new Saved(part, taken.size() - images.size(), images.size(), failed, List.copyOf(images),
				failed > 0 ? "LIBRARY_FULL" : null);
	}

	/**
	 * The indexes of the pictures that the saved image of a failed block shows, so that they are not saved apart. A
	 * picture on the drafted open task it stands before is not among them.
	 */
	private static Set<Integer> shownByImages(List<PageAnalysis.Block> blocks, List<PageAnalysis.Block> imaged) {
		Set<Integer> shown = new HashSet<>();
		PageAnalysis.Block behind = null;
		for (PageAnalysis.Block block : blocks.reversed()) {
			if (block.status() != PageAnalysis.Status.PICTURE) {
				behind = block;
			}
			else if (imaged.stream()
					.anyMatch(image -> mostlyOn(block.rect(), image.rect())
							|| (image.continues() != null && mostlyOn(block.rect(), image.continues())))
					&& !(behind != null && behind.status() == PageAnalysis.Status.EXTRACTED
							&& OPEN_TASKS.contains(behind.type()) && mostlyOn(block.rect(), behind.rect()))) {
				shown.add(block.index());
			}
		}
		return shown;
	}

	/** At least 90% of the area of {@code part} lies on {@code other}. */
	private static boolean mostlyOn(CropRect part, CropRect other) {
		Rectangle inner = part.pixels(GRID, GRID);
		Rectangle common = inner.intersection(other.pixels(GRID, GRID));
		return !common.isEmpty() && 10L * common.width * common.height >= 9L * inner.width * inner.height;
	}
}
