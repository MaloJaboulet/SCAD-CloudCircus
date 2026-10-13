package ch.zhaw.scad.dto;

import java.util.List;

public record ListFeedbackResponseDto(int count, List<FeedbackDto> items) {
}
