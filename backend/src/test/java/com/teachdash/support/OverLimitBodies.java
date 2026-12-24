package com.teachdash.support;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import io.restassured.response.Response;

/** Bodies around the 64 KiB limit and the one-line outcome of a response, for the tests of api-errors R4. */
public final class OverLimitBodies {

	public static final int LIMIT = 64 * 1024;

	public static final String NOT_FOUND = "404 NOT_FOUND";

	public static final String TOO_LARGE = "413 FILE_TOO_LARGE limitBytes=65536";

	private OverLimitBodies() {
	}

	/**
	 * The JSON text padded with spaces to exactly the given number of UTF-8 bytes. Send it as a String through a client
	 * method that writes the UTF-8 bytes (put, or post and patch with a content type); a byte array passed as an Object
	 * would be serialised, not sent as is.
	 */
	public static String pad(String json, int length) {
		return json + " ".repeat(length - json.getBytes(StandardCharsets.UTF_8).length);
	}

	/** One byte over the limit. */
	public static String over(String json) {
		return pad(json, LIMIT + 1);
	}

	/** The status, then the code if any, "errors" if the body has that property and limitBytes if it has one. */
	public static String outcome(Response response) {
		StringBuilder outcome = new StringBuilder(String.valueOf(response.statusCode()));
		if (response.asString().startsWith("{")) {
			Map<String, Object> body = response.jsonPath().getMap("$");
			if (body.containsKey("code")) {
				outcome.append(' ').append(body.get("code"));
			}
			if (body.containsKey("errors")) {
				outcome.append(" errors");
			}
			if (body.containsKey("limitBytes")) {
				outcome.append(" limitBytes=").append(body.get("limitBytes"));
			}
		}
		return outcome.toString();
	}
}
