package com.teachdash.items.domain;

import java.util.UUID;

/** Whether a homework still holds an item; implemented by the homework package. */
public interface ItemHomeworkUse {

	/** True when the item is in a homework of any student whose status is not completed. */
	boolean isInOpenHomework(UUID itemId);
}
