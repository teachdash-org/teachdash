package com.teachdash.common;

import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.locks.ReentrantLock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

// Runs before the security filter chain, so a limited request gets 429 before CSRF or session checks.
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class RateLimitFilter extends OncePerRequestFilter {

	private static final String PREVIEW_PATH = "/api/join-links/preview";
	private static final Duration SWEEP_INTERVAL = Duration.ofSeconds(1);
	private static final String JOIN_PATH = "/api/join-links/join";
	private static final String SHARE_PREVIEW_PATH = "/api/teacher/share/preview";
	private static final String SHARE_PREVIEW_LESSON_PATH = "/api/teacher/share/preview/lesson";
	private static final String SHARE_COPY_PATH = "/api/teacher/share/copy";
	private static final String SHARE_COPY_COURSE_PATH = "/api/teacher/share/copy-course";
	private static final String LOGIN_PATH = "/api/auth/login";
	private static final String PASSWORD_CHANGE_PATH = "/api/me/password";
	private static final String PASSWORD_LINK_PATH = "/api/password-links";
	private static final String PASSWORD_LINK_CHECK_PATH = "/api/password-links/check";
	private static final String PASSWORD_RESET_PATH = "/api/password-resets";
	private static final String EMAIL_VERIFICATION_PATH = "/api/email-verifications";
	private static final Duration FULL_MAP_WARN_INTERVAL = Duration.ofMinutes(1);

	private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);

	private final Clock clock;
	private final Map<String, Limiter> limiters;

	@Autowired
	RateLimitFilter(
			Clock clock,
			@Value("${teachdash.rate-limit.preview.max}") int previewMax,
			@Value("${teachdash.rate-limit.preview.window}") Duration previewWindow,
			@Value("${teachdash.rate-limit.join.max}") int joinMax,
			@Value("${teachdash.rate-limit.join.window}") Duration joinWindow,
			@Value("${teachdash.rate-limit.share-preview.max}") int sharePreviewMax,
			@Value("${teachdash.rate-limit.share-preview.window}") Duration sharePreviewWindow,
			@Value("${teachdash.rate-limit.login-ip.max}") int loginMax,
			@Value("${teachdash.rate-limit.login-ip.window}") Duration loginWindow,
			@Value("${teachdash.rate-limit.password-change-ip.max}") int passwordChangeMax,
			@Value("${teachdash.rate-limit.password-change-ip.window}") Duration passwordChangeWindow,
			@Value("${teachdash.rate-limit.password-link-ip.max}") int passwordLinkMax,
			@Value("${teachdash.rate-limit.password-link-ip.window}") Duration passwordLinkWindow,
			@Value("${teachdash.rate-limit.password-link-check.max}") int passwordLinkCheckMax,
			@Value("${teachdash.rate-limit.password-link-check.window}") Duration passwordLinkCheckWindow,
			@Value("${teachdash.rate-limit.password-reset-ip.max}") int passwordResetMax,
			@Value("${teachdash.rate-limit.password-reset-ip.window}") Duration passwordResetWindow,
			@Value("${teachdash.rate-limit.email-verification.max}") int emailVerificationMax,
			@Value("${teachdash.rate-limit.email-verification.window}") Duration emailVerificationWindow,
			@Value("${teachdash.rate-limit.max-keys}") int maxKeys) {
		this.clock = clock;
		// Both share preview endpoints, the share copy and the share copy-course spend one per-IP budget.
		Limiter sharePreview = new Limiter("share-preview", sharePreviewMax, sharePreviewWindow, maxKeys, false);
		this.limiters = Map.ofEntries(
				Map.entry(SHARE_PREVIEW_PATH, sharePreview),
				Map.entry(SHARE_PREVIEW_LESSON_PATH, sharePreview),
				Map.entry(SHARE_COPY_PATH, sharePreview),
				Map.entry(SHARE_COPY_COURSE_PATH, sharePreview),
				Map.entry(PREVIEW_PATH, new Limiter("preview", previewMax, previewWindow, maxKeys, false)),
				Map.entry(JOIN_PATH, new Limiter("join", joinMax, joinWindow, maxKeys, false)),
				Map.entry(PASSWORD_LINK_CHECK_PATH,
						new Limiter("password-link-check", passwordLinkCheckMax, passwordLinkCheckWindow, maxKeys,
								false)),
				Map.entry(LOGIN_PATH, new Limiter("login", loginMax, loginWindow, maxKeys, true)),
				Map.entry(PASSWORD_CHANGE_PATH,
						new Limiter("password-change", passwordChangeMax, passwordChangeWindow, maxKeys, true)),
				Map.entry(PASSWORD_LINK_PATH,
						new Limiter("password-link", passwordLinkMax, passwordLinkWindow, maxKeys, true)),
				Map.entry(PASSWORD_RESET_PATH,
						new Limiter("password-reset", passwordResetMax, passwordResetWindow, maxKeys, true)),
				Map.entry(EMAIL_VERIFICATION_PATH,
						new Limiter("email-verification", emailVerificationMax, emailVerificationWindow, maxKeys,
								false)));
	}

	/** Keeps the password reset and email verification limits at their defaults for callers that tune only the older limits. */
	RateLimitFilter(
			Clock clock,
			int previewMax,
			Duration previewWindow,
			int joinMax,
			Duration joinWindow,
			int sharePreviewMax,
			Duration sharePreviewWindow,
			int loginMax,
			Duration loginWindow,
			int passwordChangeMax,
			Duration passwordChangeWindow,
			int passwordLinkMax,
			Duration passwordLinkWindow,
			int passwordLinkCheckMax,
			Duration passwordLinkCheckWindow,
			int maxKeys) {
		this(clock, previewMax, previewWindow, joinMax, joinWindow, sharePreviewMax, sharePreviewWindow, loginMax,
				loginWindow, passwordChangeMax, passwordChangeWindow, passwordLinkMax, passwordLinkWindow,
				passwordLinkCheckMax, passwordLinkCheckWindow, 10, Duration.ofMinutes(10), 30, Duration.ofMinutes(10),
				maxKeys);
	}

	/** IPv4 and IPv4-mapped IPv6 by the address, IPv6 by its /64 prefix, anything else by the raw string. */
	public static String ipKey(String remoteAddress) {
		String address = remoteAddress;
		int zone = address.indexOf('%');
		if (zone >= 0) {
			address = address.substring(0, zone);
		}
		byte[] ipv4 = parseIpv4(address);
		if (ipv4 != null) {
			return (ipv4[0] & 0xff) + "." + (ipv4[1] & 0xff) + "." + (ipv4[2] & 0xff) + "." + (ipv4[3] & 0xff);
		}
		if (address.indexOf(':') < 0 || !address.matches("[0-9A-Fa-f:][0-9A-Fa-f:.]*")) {
			return remoteAddress;
		}
		try {
			// Only hex digits, ':' and '.' reach getByName, so it parses a literal and never asks DNS.
			byte[] bytes = InetAddress.getByName(address).getAddress();
			if (bytes.length == 4) {
				return ipKey(InetAddress.getByAddress(bytes).getHostAddress());
			}
			return String.format("%02x%02x:%02x%02x:%02x%02x:%02x%02x::/64",
					bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7]);
		}
		catch (UnknownHostException e) {
			return remoteAddress;
		}
	}

	private static byte[] parseIpv4(String address) {
		String[] parts = address.split("\\.", -1);
		if (parts.length != 4) {
			return null;
		}
		byte[] bytes = new byte[4];
		for (int i = 0; i < 4; i++) {
			if (!parts[i].matches("[0-9]{1,3}")) {
				return null;
			}
			int octet = Integer.parseInt(parts[i]);
			if (octet > 255) {
				return null;
			}
			bytes[i] = (byte) octet;
		}
		return bytes;
	}

	@Override
	protected void doFilterInternal(
			HttpServletRequest request,
			HttpServletResponse response,
			FilterChain chain) throws ServletException, IOException {
		Limiter limiter = "POST".equals(request.getMethod()) ? limiters.get(request.getServletPath()) : null;
		if (limiter == null) {
			chain.doFilter(request, response);
			return;
		}
		Limit limit = limiter.acquire(ipKey(request.getRemoteAddr()), clock.instant());
		if (limit.retryAfter() == 0) {
			if (limit.uncounted() && limit.firstHit()) {
				log.warn("IP rate limit map is full, new clients are not counted: {}", request.getServletPath());
			}
			chain.doFilter(request, response);
			return;
		}
		if (limit.firstHit()) {
			log.info("Rate limit hit: {}", request.getServletPath());
		}
		long retryAfter = limit.retryAfter();
		response.setHeader("Retry-After", Long.toString(retryAfter));
		ProblemJson.write(response, 429, "Too Many Requests", "RATE_LIMITED");
	}

	private record Window(
			Instant start,
			int count,
			AtomicBoolean hitLogged) {
	}

	/** firstHit: log this outcome now. uncounted: a full map let the request through without counting it. */
	private record Limit(
			long retryAfter,
			boolean firstHit,
			boolean uncounted) {
	}

	private static final class Limiter {

		private final String name;
		private final int max;
		private final Duration window;
		private final int maxKeys;
		private final boolean failOpenWhenFull;
		private final Duration fullLogInterval;
		private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();
		private final AtomicReference<Instant> lastSweep = new AtomicReference<>(Instant.MIN);
		private final AtomicReference<Instant> lastFullLog = new AtomicReference<>(Instant.MIN);
		private final ReentrantLock evictionLock = new ReentrantLock();
		private volatile Instant evictionSuppressedUntil = Instant.MIN;

		Limiter(String name, int max, Duration window, int maxKeys, boolean failOpenWhenFull) {
			this.name = name;
			this.max = max;
			this.window = window;
			this.maxKeys = maxKeys;
			this.failOpenWhenFull = failOpenWhenFull;
			this.fullLogInterval = failOpenWhenFull ? FULL_MAP_WARN_INTERVAL : SWEEP_INTERVAL;
		}

		/** Retry-After is 0 when the request is allowed; firstHit is true for the first rejection in a window. */
		Limit acquire(String key, Instant now) {
			sweepIfFull(now);
			if (!failOpenWhenFull && windows.size() >= maxKeys && !windows.containsKey(key)) {
				makeRoom(now);
			}
			long[] retryAfter = { 0 };
			boolean[] firstHit = { false };
			boolean[] uncounted = { false };
			windows.compute(key, (k, current) -> {
				if (current == null || expired(current, now)) {
					if (current == null && windows.size() >= maxKeys) {
						if (failOpenWhenFull) {
							uncounted[0] = true;
						}
						else {
							retryAfter[0] = clampedSeconds(window.getSeconds());
						}
						firstHit[0] = mapFullLogDue(now);
						return null;
					}
					return new Window(now, 1, new AtomicBoolean());
				}
				if (current.count() >= max) {
					retryAfter[0] = secondsUntilEnd(current, now);
					firstHit[0] = current.hitLogged().compareAndSet(false, true);
				}
				return new Window(current.start(), current.count() + 1, current.hitLogged());
			});
			return new Limit(retryAfter[0], firstHit[0], uncounted[0]);
		}

		private boolean mapFullLogDue(Instant now) {
			Instant last = lastFullLog.get();
			return !now.isBefore(last.plus(fullLogInterval)) && lastFullLog.compareAndSet(last, now);
		}

		private void sweepIfFull(Instant now) {
			if (windows.size() < maxKeys) {
				return;
			}
			Instant last = lastSweep.get();
			if (now.isBefore(last.plus(SWEEP_INTERVAL)) || !lastSweep.compareAndSet(last, now)) {
				return;
			}
			windows.values().removeIf(w -> expired(w, now));
		}

		/** Drops expired windows, then below-limit windows by lowest count and oldest start; never a window at its limit. */
		private void makeRoom(Instant now) {
			if (now.isBefore(evictionSuppressedUntil)) {
				return;
			}
			evictionLock.lock();
			try {
				if (windows.size() < maxKeys || now.isBefore(evictionSuppressedUntil)) {
					return;
				}
				int target = maxKeys - Math.max(1, maxKeys / 100);
				int expiredDropped = dropExpired(now);
				int belowLimitDropped = 0;
				if (windows.size() > target) {
					belowLimitDropped = dropBelowLimit(now, target);
				}
				if (belowLimitDropped > 0) {
					log.warn("IP rate limit map was full, dropped {} below-limit windows: {}", belowLimitDropped, name);
				}
				if (expiredDropped + belowLimitDropped == 0) {
					evictionSuppressedUntil = now.plus(SWEEP_INTERVAL);
				}
			}
			finally {
				evictionLock.unlock();
			}
		}

		private int dropExpired(Instant now) {
			int dropped = 0;
			for (Map.Entry<String, Window> entry : windows.entrySet()) {
				if (expired(entry.getValue(), now) && windows.remove(entry.getKey(), entry.getValue())) {
					dropped++;
				}
			}
			return dropped;
		}

		private int dropBelowLimit(Instant now, int target) {
			List<Map.Entry<String, Window>> candidates = new ArrayList<>();
			for (Map.Entry<String, Window> entry : windows.entrySet()) {
				Window w = entry.getValue();
				if (w.count() < max && !expired(w, now)) {
					candidates.add(Map.entry(entry.getKey(), w));
				}
			}
			candidates.sort(Comparator
					.comparingInt((Map.Entry<String, Window> e) -> e.getValue().count())
					.thenComparing(e -> e.getValue().start()));
			int dropped = 0;
			for (Map.Entry<String, Window> candidate : candidates) {
				if (windows.size() <= target) {
					break;
				}
				if (windows.remove(candidate.getKey(), candidate.getValue())) {
					dropped++;
				}
			}
			return dropped;
		}

		private boolean expired(Window w, Instant now) {
			return !now.isBefore(w.start().plus(window));
		}

		private long secondsUntilEnd(Window w, Instant now) {
			Duration left = Duration.between(now, w.start().plus(window));
			long seconds = left.plusNanos(999_999_999).getSeconds();
			return clampedSeconds(seconds);
		}

		private long clampedSeconds(long seconds) {
			return Math.max(1, Math.min(seconds, window.getSeconds()));
		}
	}
}
