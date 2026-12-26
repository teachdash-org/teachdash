package com.teachdash.parts.domain;

import java.util.UUID;

/** Whether a homework still holds an item of a part; implemented by the homework package. */
public interface PartHomeworkUse {

	/** True when an item of the part is in a homework of any student whose status is not completed. */
	boolean isInOpenHomework(UUID partId);
}
