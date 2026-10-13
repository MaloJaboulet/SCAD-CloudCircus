package ch.zhaw.scad.dto;

import java.util.Map;

public record AddFeedbackRequestDto(Map<String, String> answers) {}
