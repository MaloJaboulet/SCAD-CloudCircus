package ch.zhaw.scad.function;

import ch.zhaw.scad.dto.AddFeedbackRequestDto;
import ch.zhaw.scad.dto.AddFeedbackResponseDto;
import ch.zhaw.scad.dto.ErrorDto;
import ch.zhaw.scad.dto.FeedbackDto;
import ch.zhaw.scad.dto.FormSchemaDto;
import ch.zhaw.scad.repository.FeedbackRepository;
import ch.zhaw.scad.schema.FeedbackValidator;
import ch.zhaw.scad.schema.FormSchemaProvider;
import com.google.cloud.functions.HttpFunction;
import com.google.cloud.functions.HttpRequest;
import com.google.cloud.functions.HttpResponse;
import com.google.gson.JsonParseException;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.io.BufferedReader;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.ExecutionException;

public class AddFeedbackFunction implements HttpFunction {

    private static final Logger LOGGER = LogManager.getLogger(AddFeedbackFunction.class);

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
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            LOGGER.warn("Rejected feedback request with method: {}", request.getMethod());
            HttpSupport.writeError(response, 405, "Use POST");
            return;
        }

        AddFeedbackRequestDto body = parseRequest(request, response);
        if (body == null) {
            return;
        }

        FormSchemaDto schema = FormSchemaProvider.get();
        if (!validateAnswers(schema, body, response)) {
            return;
        }

        storeFeedback(schema, body, response);
    }

    private AddFeedbackRequestDto parseRequest(HttpRequest request, HttpResponse response) throws IOException {
        try (BufferedReader reader = request.getReader()) {
            AddFeedbackRequestDto body = HttpSupport.GSON.fromJson(reader, AddFeedbackRequestDto.class);
            if (body == null) {
                LOGGER.warn("Rejected feedback request with an empty body");
                HttpSupport.writeError(response, 400, "Request body is empty");
            }

            return body;
        } catch (JsonParseException e) {
            LOGGER.warn("Rejected feedback request with invalid JSON", e);
            HttpSupport.writeError(response, 400, "Body is not valid JSON");
            return null;
        }
    }

    private boolean validateAnswers(FormSchemaDto schema, AddFeedbackRequestDto body, HttpResponse response) throws IOException {
        List<String> errors = FeedbackValidator.validate(schema, body.answers());
        if (errors.isEmpty()) {
            return true;
        }

        HttpSupport.writeJson(response, 422, new ErrorDto("Validation failed", errors));
        LOGGER.warn("Rejected feedback request with {} validation error(s)", errors.size());
        return false;
    }

    private void storeFeedback(FormSchemaDto schema, AddFeedbackRequestDto body, HttpResponse response) throws IOException {
        try {
            FeedbackDto saved = repository().add(FeedbackValidator.normalize(schema, body.answers()));
            HttpSupport.writeJson(response, 201, new AddFeedbackResponseDto(saved.id(), saved.createdAt(), "Thank you for your feedback!"));
            LOGGER.info("Stored feedback with id: {}", saved.id());

        } catch (ExecutionException e) {
            LOGGER.error("Could not store feedback", e);
            HttpSupport.writeError(response, 500, "Could not store feedback");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            LOGGER.error("Interrupted while storing feedback", e);
            HttpSupport.writeError(response, 500, "Interrupted while storing feedback");
        }
    }
}
