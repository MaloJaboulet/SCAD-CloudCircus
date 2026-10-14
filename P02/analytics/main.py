from collections import Counter
from datetime import datetime, timezone
import hmac
import os

import functions_framework
from flask import jsonify
from google.cloud import firestore

db = firestore.Client()
API_KEY_ENV_VAR = "ANALYTICS_API_KEY"

@functions_framework.http
def hello_http(request):
    """Return aggregate statistics for the feedback documents."""
    if request.method != "GET":
        return jsonify({"error": "Only GET requests are supported"}), 405

    expected_key = os.environ.get(API_KEY_ENV_VAR)
    provided_key = request.headers.get("X-API-Key")
    if not expected_key or not provided_key or not hmac.compare_digest(
        provided_key, expected_key
    ):
        return jsonify({"error": "A valid API key is required"}), 401

    feedbacks = [doc.to_dict() for doc in db.collection("feedback").stream()]
    word_counts = []
    message_lengths = []
    ratings = []
    categories = Counter()
    frequency_by_day = Counter()
    timestamps = []

    for feedback in feedbacks:
        answers = feedback.get("answers") or {}

        message = answers.get("question")
        if isinstance(message, str):
            word_counts.append(len(message.split()))
            message_lengths.append(len(message))

        rating = answers.get("rating")
        try:
            ratings.append(float(rating))
        except (TypeError, ValueError):
            pass

        category = answers.get("feeling")
        if isinstance(category, str) and category:
            categories[category] += 1

        timestamp = _feedback_datetime(feedback.get("createdAt"))
        if timestamp is not None:
            timestamps.append(timestamp)
            frequency_by_day[timestamp.date().isoformat()] += 1

    count = len(feedbacks)
    first_feedback = min(timestamps) if timestamps else None
    last_feedback = max(timestamps) if timestamps else None
    span_days = (
        (last_feedback - first_feedback).total_seconds() / 86400
        if first_feedback and last_feedback
        else 0
    )

    result = {
        "feedbackCount": count,
        "averageWordsPerFeedback": _average(word_counts),
        "averageMessageCharacters": _average(message_lengths),
        "averageRating": _average(ratings),
        "ratingDistribution": dict(sorted(Counter(str(value) for value in ratings).items())),
        "categoryDistribution": dict(sorted(categories.items())),
        "feedbackFrequency": {
            "perDay": dict(sorted(frequency_by_day.items())),
            "averagePerDay": round(count / max(len(frequency_by_day), 1), 2),
            "timeSpanDays": round(span_days, 2),
            "firstFeedbackAt": first_feedback.isoformat().replace("+00:00", "Z")
            if first_feedback
            else None,
            "lastFeedbackAt": last_feedback.isoformat().replace("+00:00", "Z")
            if last_feedback
            else None,
        },
    }
    return jsonify(result)


def _average(values):
    return round(sum(values) / len(values), 2) if values else 0


def _feedback_datetime(value):
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc)
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value / 1000, tz=timezone.utc)
    if isinstance(value, str):
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(
                timezone.utc
            )
        except ValueError:
            return None
    return None