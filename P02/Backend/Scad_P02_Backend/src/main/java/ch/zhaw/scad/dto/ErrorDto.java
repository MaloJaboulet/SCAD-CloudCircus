package ch.zhaw.scad.dto;

import java.util.List;

public record ErrorDto(String error, List<String> details) {

    public static ErrorDto of(String error) {
        return new ErrorDto(error, List.of());
    }
}
