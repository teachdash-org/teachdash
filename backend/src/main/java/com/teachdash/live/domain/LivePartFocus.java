package com.teachdash.live.domain;

import java.util.UUID;

import org.springframework.stereotype.Component;

import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.parts.domain.PartLiveFocus;

@Component
class LivePartFocus implements PartLiveFocus {

	private final LiveSessionRepository sessions;

	LivePartFocus(LiveSessionRepository sessions) {
		this.sessions = sessions;
	}

	@Override
	public void clear(UUID partId) {
		sessions.clearFollow(partId);
	}
}
