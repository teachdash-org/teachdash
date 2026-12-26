package com.teachdash.support;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.apache.http.cookie.Cookie;
import org.apache.http.entity.mime.HttpMultipartMode;
import org.apache.http.impl.client.BasicCookieStore;
import org.apache.http.impl.cookie.BasicClientCookie;

import io.restassured.RestAssured;
import io.restassured.builder.MultiPartSpecBuilder;
import io.restassured.config.HttpClientConfig;
import io.restassured.config.MultiPartConfig;
import io.restassured.filter.cookie.CookieFilter;
import io.restassured.response.Response;
import io.restassured.specification.RequestSpecification;

/**
 * Cookies via RestAssured's CookieFilter. Starts with its own XSRF-TOKEN (double-submit),
 * so no priming GET is needed.
 */
public class TestClient {

	private final int port;
	private final CookieFilter cookies = new CookieFilter();
	private boolean sendCsrfHeader = true;
	private final Map<String, String> headers = new HashMap<>();

	TestClient(int port) {
		this.port = port;
		withCookie("XSRF-TOKEN", UUID.randomUUID().toString());
	}

	private BasicCookieStore store() {
		return (BasicCookieStore) cookies.getCookieStore();
	}

	public TestClient withCookie(String name, String value) {
		BasicClientCookie cookie = new BasicClientCookie(name, value);
		cookie.setDomain("localhost");
		cookie.setPath("/");
		store().addCookie(cookie);
		return this;
	}

	/** Keeps the XSRF cookie but sends no X-XSRF-TOKEN header, like a cross-site request. */
	public TestClient withoutCsrfHeader() {
		sendCsrfHeader = false;
		return this;
	}

	public TestClient withHeader(String name, String value) {
		headers.put(name, value);
		return this;
	}

	public TestClient snapshot() {
		TestClient copy = new TestClient(port);
		copy.sendCsrfHeader = sendCsrfHeader;
		copy.store().clear();
		store().getCookies().forEach(copy.store()::addCookie);
		return copy;
	}

	public String cookie(String name) {
		return store().getCookies()
				.stream()
				.filter(cookie -> cookie.getName().equals(name))
				.map(Cookie::getValue)
				.findFirst()
				.orElse(null);
	}

	private RequestSpecification spec() {
		RequestSpecification spec = RestAssured.given()
				.port(port)
				.contentType("application/json")
				.headers(headers)
				.filter(cookies);
		String xsrf = cookie("XSRF-TOKEN");
		return xsrf == null || !sendCsrfHeader ? spec : spec.header("X-XSRF-TOKEN", xsrf);
	}

	public Response get(String path) {
		return spec().get(path);
	}

	public Response head(String path) {
		return spec().head(path);
	}

	/** GET with query parameters given as name, value pairs; the client encodes the values. */
	public Response getWithQuery(String path, String... namesAndValues) {
		RequestSpecification spec = spec();
		for (int i = 0; i < namesAndValues.length; i += 2) {
			spec = spec.queryParam(namesAndValues[i], namesAndValues[i + 1]);
		}
		return spec.get(path);
	}

	public Response post(String path, Object body) {
		return spec().body(body).post(path);
	}

	/** Sends the path as is, so percent-encoded characters reach the server unchanged. */
	public Response postWithoutUrlEncoding(String path, Object body) {
		return spec().urlEncodingEnabled(false).body(body).post(path);
	}

	/** POST with the given content type and the body sent as in {@link #put(String, String, Object)}. */
	public Response post(String path, String contentType, String body) {
		return spec().contentType(utf8(contentType)).body(body.getBytes(java.nio.charset.StandardCharsets.UTF_8))
				.post(path);
	}

	/** POST of a form body given as text; RestAssured sends an ASCII text as is, so a percent-encoded NUL stays. */
	public Response postForm(String path, String body) {
		return spec().contentType("application/x-www-form-urlencoded").body(body).post(path);
	}

	/** Sends the path as is, so percent-encoded characters reach the server unchanged. */
	public Response getWithoutUrlEncoding(String path) {
		return spec().urlEncodingEnabled(false).get(path);
	}

	/** Sends the path as is, so percent-encoded characters reach the server unchanged. */
	public Response patchWithoutUrlEncoding(String path, Object body) {
		return spec().urlEncodingEnabled(false).body(body).patch(path);
	}

	/** Sends the path as is, so percent-encoded characters reach the server unchanged. */
	public Response putWithoutUrlEncoding(String path) {
		return spec().urlEncodingEnabled(false).put(path);
	}

	/** PUT with a JSON body; the path is sent as is, as in {@link #putWithoutUrlEncoding(String)}. */
	public Response putWithoutUrlEncoding(String path, String body) {
		return spec().urlEncodingEnabled(false)
				.body(body.getBytes(java.nio.charset.StandardCharsets.UTF_8))
				.put(path);
	}

	/** Sends the path as is, so percent-encoded characters reach the server unchanged. */
	public Response deleteWithoutUrlEncoding(String path) {
		return spec().urlEncodingEnabled(false).delete(path);
	}

	public Response post(String path) {
		return spec().post(path);
	}

	public Response patch(String path, Object body) {
		return spec().body(body).patch(path);
	}

	/** PATCH with the given content type and the body sent as UTF-8 bytes exactly as given. */
	public Response patch(String path, String contentType, String body) {
		return spec().contentType(utf8(contentType)).body(body.getBytes(java.nio.charset.StandardCharsets.UTF_8))
				.patch(path);
	}

	public Response patch(String path) {
		return spec().patch(path);
	}

	public Response put(String path) {
		return spec().put(path);
	}

	/** PUT with a JSON body sent as UTF-8 bytes exactly as given (a String is not re-encoded). */
	public Response put(String path, Object body) {
		return put(path, "application/json", body);
	}

	/** PUT with the given content type and the body sent as UTF-8 bytes; a String body is sent as is. */
	public Response put(String path, String contentType, Object body) {
		String type = utf8(contentType);
		if (body instanceof String text && contentType.contains("x-www-form-urlencoded")) {
			// RestAssured encodes a form body itself; an ASCII text is sent as is
			return spec().contentType(type).body(text).put(path);
		}
		if (body instanceof String text) {
			return spec().contentType(type).body(text.getBytes(java.nio.charset.StandardCharsets.UTF_8)).put(path);
		}
		return spec().contentType(type).body(body).put(path);
	}

	private static String utf8(String contentType) {
		return contentType.contains("charset") ? contentType : contentType + "; charset=UTF-8";
	}

	public Response delete(String path) {
		return spec().delete(path);
	}

	/** DELETE with a JSON body sent as UTF-8 bytes exactly as given. */
	public Response delete(String path, String body) {
		return spec().body(body.getBytes(java.nio.charset.StandardCharsets.UTF_8)).delete(path);
	}

	/** Multipart upload of one file part; a null file name sends a part without one. */
	public Response postMultipart(
			String path,
			String partName,
			String fileName,
			String partContentType,
			byte[] content) {
		return spec()
				.contentType("multipart/form-data")
				.multiPart(new MultiPartSpecBuilder(content)
						.controlName(partName)
						.fileName(fileName)
						.mimeType(partContentType)
						.build())
				.post(path);
	}

	/** As {@link #postMultipart}, but the file name is sent as raw UTF-8 bytes, not as question marks. */
	public Response postMultipartUtf8(
			String path,
			String partName,
			String fileName,
			String partContentType,
			byte[] content) {
		return spec()
				.config(RestAssured.config()
						.httpClient(HttpClientConfig.httpClientConfig()
								.httpMultipartMode(HttpMultipartMode.BROWSER_COMPATIBLE))
						.multiPartConfig(MultiPartConfig.multiPartConfig().defaultCharset("UTF-8")))
				.contentType("multipart/form-data")
				.multiPart(new MultiPartSpecBuilder(content)
						.controlName(partName)
						.fileName(fileName)
						.mimeType(partContentType)
						.build())
				.post(path);
	}

	/**
	 * Multipart upload of one part whose body is built by hand: the value of its {@code Content-Disposition} header is
	 * sent as these UTF-8 bytes, with no escaping.
	 */
	public Response postMultipartWithDisposition(
			String path,
			String disposition,
			String partContentType,
			byte[] content) {
		String boundary = "teachdash-" + UUID.randomUUID();
		ByteArrayOutputStream body = new ByteArrayOutputStream();
		body.writeBytes(("--" + boundary + "\r\nContent-Disposition: " + disposition + "\r\nContent-Type: "
				+ partContentType + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
		body.writeBytes(content);
		body.writeBytes(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
		return spec()
				.contentType("multipart/form-data; boundary=" + boundary)
				.body(body.toByteArray())
				.post(path);
	}

	/** Multipart request with no file part, only a text field, like a form without the file. */
	public Response postMultipartWithoutFile(String path) {
		return spec()
				.contentType("multipart/form-data")
				.multiPart("note", "no file here")
				.post(path);
	}

	/** A multipart request whose Content-Type has no boundary parameter. */
	public Response postMultipartWithoutBoundary(String path) {
		return spec()
				.contentType("multipart/form-data")
				.body("no boundary here".getBytes())
				.post(path);
	}

	/** GET with extra headers for this request only, such as Range, If-Range or If-None-Match. */
	public Response get(String path, Map<String, String> requestHeaders) {
		return spec().headers(requestHeaders).get(path);
	}

	public Response login(String email, String password) {
		return post("/api/auth/login", Map.of("email", email, "password", password));
	}

	public Response logout() {
		return post("/api/auth/logout");
	}
}
