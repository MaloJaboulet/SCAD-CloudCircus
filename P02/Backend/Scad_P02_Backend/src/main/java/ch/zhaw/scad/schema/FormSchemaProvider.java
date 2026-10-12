package ch.zhaw.scad.schema;

import ch.zhaw.scad.dto.FieldDto;
import ch.zhaw.scad.dto.FormSchemaDto;

import java.util.List;

public final class FormSchemaProvider {

    private static final FormSchemaDto SCHEMA = new FormSchemaDto(
            "Feedback",
            "Tell us what you think.",
            List.of(
                    new FieldDto("name", "Your name", FieldDto.TYPE_TEXT, true, null, 100),
                    new FieldDto("feeling", "How are you feeling?", FieldDto.TYPE_CHOICE, true,
                            List.of("Great", "Good", "Neutral", "Could be better", "Not good"), null),
                    new FieldDto("rating", "Overall rating", FieldDto.TYPE_CHOICE, true,
                            List.of("1", "2", "3", "4", "5", "6", "7", "8", "9", "10"), null),
                    new FieldDto("question", "What would make your day better?", FieldDto.TYPE_TEXTAREA, true, null, 2000)
            ));

    private FormSchemaProvider() {
    }

    public static FormSchemaDto get() {
        return SCHEMA;
    }
}
