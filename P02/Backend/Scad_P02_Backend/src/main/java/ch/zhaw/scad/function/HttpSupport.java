package ch.zhaw.scad.function;

import ch.zhaw.scad.dto.ErrorDto;
import com.google.cloud.functions.HttpRequest;
import com.google.cloud.functions.HttpResponse;
import com.google.gson.Gson;

import java.io.IOException;
import java.io.PrintWriter;

final class HttpSupport {

    static final Gson GSON = new Gson();

    private HttpSupport() {
    }

    static boolean handleCors(HttpRequest request, HttpResponse response) {
        String origin = System.getenv().getOrDefault("ALLOWED_ORIGIN", "*");
        response.appendHeader("Access-Control-Allow-Origin", origin);
        response.appendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        response.appendHeader("Access-Control-Allow-Headers", "Content-Type, X-Password");
        response.appendHeader("Access-Control-Max-Age", "3600");
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            response.setStatusCode(204);
            return true;
        }
        return false;
    }

    static void writeJson(HttpResponse response, int status, Object body) throws IOException {
        response.setStatusCode(status);
        response.setContentType("application/json; charset=utf-8");
        PrintWriter writer = new PrintWriter(response.getWriter());
        writer.write(GSON.toJson(body));
        writer.flush();
    }

    static void writeError(HttpResponse response, int status, String message) throws IOException {
        writeJson(response, status, ErrorDto.of(message));
    }
}
