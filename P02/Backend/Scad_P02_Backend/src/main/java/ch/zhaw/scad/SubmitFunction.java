package ch.zhaw.scad;

import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.functions.HttpFunction;
import com.google.cloud.functions.HttpRequest;
import com.google.cloud.functions.HttpResponse;
import com.google.gson.JsonParseException;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;

public class SubmitFunction implements HttpFunction {


	private static final String ERROR = "error";

	@Override
	public void service(HttpRequest req, HttpResponse res) throws IOException {
		if (!Util.authorized(req, res)) return;
		if (!"POST".equals(req.getMethod())) {
			Util.json(res, 405, Map.of(ERROR, "POST required"));
			return;
		}

		FeedbackDTO dto;
		try {
			dto = Util.GSON.fromJson(req.getReader(), FeedbackDTO.class);
		} catch (JsonParseException e) {
			dto = null;
		}

		if (dto == null) {
			Util.json(res, 400, Map.of(ERROR, "invalid JSON"));
			return;
		}

		dto.normalize();
		dto.stamp(Instant.now());

		try {
			DocumentReference ref = Database.db().collection(Database.COLLECTION).document();
			ref.set(dto).get();                                           // DTO -> Firestore
			Util.json(res, 201, Map.of(
				"status", "stored", "id", ref.getId(), "timestamp", dto.getCreatedAtReadable()));
		} catch (Exception e) {
			Util.json(res, 500, Map.of(ERROR, "storage failure"));
		}
	}
}
