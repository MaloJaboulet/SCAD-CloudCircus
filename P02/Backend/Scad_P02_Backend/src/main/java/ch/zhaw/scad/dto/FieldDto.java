package ch.zhaw.scad.dto;

import java.util.List;

/**
 * One field of the feedback form schema.
 *
 * @param name      key used in the submitted answers
 * @param label     human readable label
 * @param type      "text", "textarea" or "choice"
 * @param required  whether an answer is mandatory
 * @param options   allowed values (only for type "choice", otherwise null)
 * @param maxLength maximum length of the answer (only for text/textarea, otherwise null)
 */
public record FieldDto(
        String name,
        String label,
        String type,
        boolean required,
        List<String> options,
        Integer maxLength) {

    public static final String TYPE_TEXT = "text";
    public static final String TYPE_TEXTAREA = "textarea";
    public static final String TYPE_CHOICE = "choice";
}
