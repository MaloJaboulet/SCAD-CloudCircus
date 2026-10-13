package ch.zhaw.scad.function;

import ch.zhaw.scad.schema.FormSchemaProvider;
import com.google.cloud.functions.HttpFunction;
import com.google.cloud.functions.HttpRequest;
import com.google.cloud.functions.HttpResponse;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import java.io.IOException;

public class GetSchemaFunction implements HttpFunction {

    private static final Logger LOGGER = LogManager.getLogger(GetSchemaFunction.class);

    @Override
    public void service(HttpRequest request, HttpResponse response) throws IOException {
        if (HttpSupport.handleCors(request, response)) {
            LOGGER.debug("Handled CORS preflight request");
            return;
        }
        if (!"GET".equalsIgnoreCase(request.getMethod())) {
            LOGGER.warn("Rejected schema request with method: {}", request.getMethod());
            HttpSupport.writeError(response, 405, "Use GET");
            return;
        }
        HttpSupport.writeJson(response, 200, FormSchemaProvider.get());
        LOGGER.info("Returned feedback form schema");
    }
}
