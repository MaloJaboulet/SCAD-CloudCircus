package ch.zhaw.scad.dto;

import java.util.Map;

/**
 * A stored feedback entry.
 *
 * @param id        Firestore document id
 * @param createdAt server-side timestamp
 * @param answers   field name -> answer
 */
public record FeedbackDto(String id, String createdAt, Map<String, String> answers) {
}
