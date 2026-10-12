package ch.zhaw.scad.function;

import ch.zhaw.scad.dto.FeedbackDto;
import ch.zhaw.scad.dto.ListFeedbackResponseDto;
import ch.zhaw.scad.repository.FeedbackRepository;
import com.google.cloud.functions.HttpFunction;
import com.google.cloud.functions.HttpRequest;
import com.google.cloud.functions.HttpResponse;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.concurrent.ExecutionException;


public class ListFeedbackFunction implements HttpFunction {

    private static final int DEFAULT_LIMIT = 500;
    private static final Logger LOGGER = LogManager.getLogger(ListFeedbackFunction.class);

    private FeedbackRepository repository;

    private synchronized FeedbackRepository repository() {
        if (repository == null) {
            repository = new FeedbackRepository();
        }
        return repository;
    }

    @Override
    public void service(HttpRequest request, HttpResponse response) throws IOException {
        if (HttpSupport.handleCors(request, response)) {
            LOGGER.debug("Handled CORS preflight request");
            return;
        }
        if (!"GET".equalsIgnoreCase(request.getMethod())) {
            LOGGER.warn("Rejected feedback list request with method: {}", request.getMethod());
            HttpSupport.writeError(response, 405, "Use GET");
            return;
        }
        if (!isAuthorized(request)) {
            LOGGER.warn("Rejected unauthorized feedback list request");
            HttpSupport.writeError(response, 401, "Missing or wrong password");
            return;
        }

        listFeedback(response);
    }

    private void listFeedback(HttpResponse response) throws IOException {
        try {
            List<FeedbackDto> items = repository().list(DEFAULT_LIMIT);
            HttpSupport.writeJson(response, 200, new ListFeedbackResponseDto(items.size(), items));
            LOGGER.info("Returned {} feedback item(s)", items.size());

        } catch (ExecutionException e) {
            LOGGER.error("Could not read feedback", e);
            HttpSupport.writeError(response, 500, "Could not read feedback");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            LOGGER.error("Interrupted while reading feedback", e);
            HttpSupport.writeError(response, 500, "Interrupted while reading feedback");
        }
    }

    private static boolean isAuthorized(HttpRequest request) {
        String expected = System.getenv("LIST_PASSWORD");
        if (expected == null || expected.isEmpty()) {
            return true; // protection not configured
        }
        String given = request.getFirstHeader("X-Password")
                .or(() -> request.getFirstQueryParameter("password"))
                .orElse("");
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                given.getBytes(StandardCharsets.UTF_8));
    }
}
