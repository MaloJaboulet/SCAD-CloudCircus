package ch.zhaw.scad;

import com.google.cloud.functions.HttpRequest;
import com.google.cloud.functions.HttpResponse;
import com.google.gson.Gson;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

public class Util {

	static final Gson GSON = new Gson();

	private Util() {}

	static boolean authorized(HttpRequest req, HttpResponse res) throws IOException {
		String expected = System.getenv("INTERNAL_KEY");
		String given = req.getFirstHeader("X-Internal-Key").orElse("");
		boolean ok = expected != null && !expected.isEmpty()
			&& MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
			given.getBytes(StandardCharsets.UTF_8));
		if (!ok) {
			json(res, 401, Map.of("error", "unauthorized"));
		}
		return ok;
	}

	static void json(HttpResponse res, int status, Object body) throws IOException {
		res.setStatusCode(status);
		res.setContentType("application/json");
		res.getWriter().write(GSON.toJson(body));
	}
}
