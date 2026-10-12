package ch.zhaw.scad.schema;

import ch.zhaw.scad.dto.FieldDto;
import ch.zhaw.scad.dto.FormSchemaDto;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Validates submitted answers against the form schema.
 */
public final class FeedbackValidator {

    private FeedbackValidator() {
    }

    /**
     * @return list of problems, empty if the answers are valid
     */
    public static List<String> validate(FormSchemaDto schema, Map<String, String> answers) {
        List<String> errors = new ArrayList<>();
        if (answers == null) {
            errors.add("'answers' is missing");
            return errors;
        }

        Set<String> knownFields = new HashSet<>();
        for (FieldDto field : schema.fields()) {
            knownFields.add(field.name());
            validateField(field, answers.get(field.name()), errors);
        }

        for (String answerName : answers.keySet()) {
            if (!knownFields.contains(answerName)) {
                errors.add("unknown field '" + answerName + "'");
            }
        }
        return errors;
    }

    private static void validateField(FieldDto field, String value, List<String> errors) {
        if (value == null || value.isBlank()) {
            if (field.required()) {
                errors.add("'" + field.name() + "' is required");
            }
            return;
        }

        if (FieldDto.TYPE_CHOICE.equals(field.type()) && !field.options().contains(value)) {
            errors.add("'" + field.name() + "' must be one of " + field.options());
        } else if (field.maxLength() != null && value.length() > field.maxLength()) {
            errors.add("'" + field.name() + "' is longer than " + field.maxLength() + " characters");
        }
    }

    /**
     * Returns only the schema's fields, trimmed, with blank optional answers dropped.
     */
    public static Map<String, String> normalize(FormSchemaDto schema, Map<String, String> answers) {
        Map<String, String> clean = new HashMap<>();
        for (FieldDto field : schema.fields()) {
            String value = answers.get(field.name());
            if (value != null && !value.isBlank()) {
                clean.put(field.name(), value.trim());
            }
        }
        return clean;
    }
}
