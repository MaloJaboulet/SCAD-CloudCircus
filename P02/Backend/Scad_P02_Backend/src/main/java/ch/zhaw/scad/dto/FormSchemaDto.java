package ch.zhaw.scad.dto;

import java.util.List;

public record FormSchemaDto(String title, String description, List<FieldDto> fields) {
}
