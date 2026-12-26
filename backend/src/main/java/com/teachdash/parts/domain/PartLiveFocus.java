package com.teachdash.parts.domain;

import java.util.UUID;

/** Live lesson state that points at a part; implemented by the live package. */
public interface PartLiveFocus {

	/** Clears follow and focus of the part in every live session, keeping the state time. */
	void clear(UUID partId);
}
