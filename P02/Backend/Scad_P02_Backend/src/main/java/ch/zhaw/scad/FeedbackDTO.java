package ch.zhaw.scad;

import java.time.Instant;

public class FeedbackDTO {
	private String name;
	private String category;
	private String rating;
	private String message;
	private long createdAt;

	/**
	 * Required by Gson and Firestore.
	 */
	public FeedbackDTO() {
	}

	public String getName() {
		return name;
	}

	public void setName(String name) {
		this.name = name;
	}

	public String getCategory() {
		return category;
	}

	public void setCategory(String category) {
		this.category = category;
	}

	public String getRating() {
		return rating;
	}

	public void setRating(String rating) {
		this.rating = rating;
	}

	public String getMessage() {
		return message;
	}

	public void setMessage(String message) {
		this.message = message;
	}

	public long getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(long createdAt) {
		this.createdAt = createdAt;
	}

	public String getCreatedAtReadable() {
		return Instant.ofEpochMilli(createdAt).toString();
	}

	/**
	 * Trim all client-supplied text; null becomes "".
	 */
	public void normalize() {
		name = trim(name);
		category = trim(category);
		rating = trim(rating);
		message = trim(message);
	}

	/**
	 * Overwrite any client-supplied timestamp with the server time.
	 */
	public void stamp(Instant now) {
		createdAt = now.toEpochMilli();
	}

	/**
	 * Value of a schema field by name.
	 */
	public String value(String field) {
		return switch (field) {
			case "name" -> name;
			case "category" -> category;
			case "rating" -> rating;
			case "message" -> message;
			default -> "";
		};
	}

	private static String trim(String s) {
		return s == null ? "" : s.trim();
	}
}
