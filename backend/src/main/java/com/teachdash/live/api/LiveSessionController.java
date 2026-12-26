package com.teachdash.live.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.live.domain.LiveSessionResponse;
import com.teachdash.live.domain.StartLiveSessionRequest;
import com.teachdash.live.domain.LiveSessionService;

@RestController
class LiveSessionController {

	private final LiveSessionService sessions;

	LiveSessionController(LiveSessionService sessions) {
		this.sessions = sessions;
	}

	@PostMapping("/api/teacher/live-sessions")
	@ResponseStatus(HttpStatus.CREATED)
	LiveSessionResponse start(@RequestBody StartLiveSessionRequest request, Principal principal) {
		return sessions.start(UUID.fromString(principal.getName()), request);
	}

	@GetMapping("/api/teacher/live-sessions/current")
	ResponseEntity<LiveSessionResponse> current(Principal principal) {
		return sessions.current(UUID.fromString(principal.getName()))
				.map(session -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(session))
				.orElseGet(() -> ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build());
	}

	@GetMapping("/api/teacher/live-sessions/{id}")
	ResponseEntity<LiveSessionResponse> read(@PathVariable String id, Principal principal) {
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(sessions.read(UUID.fromString(principal.getName()), id));
	}

	// STUB: pass 2 adds the students to the running session
	@PostMapping("/api/teacher/live-sessions/{id}/participants")
	ResponseEntity<Void> addParticipants() {
		return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
	}

	@PostMapping("/api/teacher/live-sessions/{id}/end")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void end(@PathVariable String id, Principal principal) {
		sessions.end(UUID.fromString(principal.getName()), id);
	}
}
