package com.teachdash.accounts.domain;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Refuses to start in response mode unless APP_BASE_URL is an http loopback URL (localhost, 127.0.0.1 or [::1]),
 * so links never leak in a response in production (R17).
 * <p>
 * The guard reads only the configured APP_BASE_URL, not how the server is reached. A response-mode instance made
 * reachable from other machines (changed port mapping, reverse proxy, tunnel) still starts and hands out set-password
 * and reset links, and the email verification link of a visitor's join, in responses, so response mode must never be
 * reachable from other machines.
 */
@Component
public class MailDeliveryGuard {

	private static final Set<String> LOOPBACK_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]");

	MailDeliveryGuard(
			MailDeliveryProperties properties,
			Environment environment,
			@Value("${APP_BASE_URL}") String baseUrl) {
		// The binder reads a blank value as absent and applies the default, so the raw value is checked here.
		String raw = environment.getProperty("teachdash.mail.delivery");
		if (raw != null && raw.isBlank()) {
			throw new IllegalStateException("teachdash.mail.delivery must not be blank");
		}
		if (properties.delivery() == MailDelivery.RESPONSE && !isHttpLoopback(baseUrl)) {
			throw new IllegalStateException(
					"teachdash.mail.delivery=response is allowed only with an http loopback APP_BASE_URL");
		}
	}

	private static boolean isHttpLoopback(String baseUrl) {
		URI uri;
		try {
			uri = new URI(baseUrl.trim());
		}
		catch (URISyntaxException e) {
			return false;
		}
		String host = uri.getHost();
		return "http".equalsIgnoreCase(uri.getScheme())
				&& host != null
				&& LOOPBACK_HOSTS.contains(host.toLowerCase(Locale.ROOT));
	}
}
