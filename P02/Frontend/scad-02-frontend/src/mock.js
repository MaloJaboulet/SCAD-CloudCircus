// Dummy backend. Replace with real GCP calls later.
// Data lives in memory only and resets whenever the Worker restarts.
const feedback = [];

export async function getSchema() {
	return [
		{name: "name", label: "Name", type: "text", required: false},
		{name: "category", label: "Category", type: "choice", options: ["Bug", "Idea", "Other"], required: true},
		{name: "rating", label: "Rating", type: "choice", options: ["1", "2", "3", "4", "5"], required: true},
		{name: "message", label: "Message", type: "textarea", required: true},
	];
}

export async function submitFeedback(data) {
	const timestamp = new Date().toISOString();
	feedback.push({createdAtIso: timestamp, ...data});
	return {timestamp};
}

export async function listFeedback() {
	return feedback;
}

export async function getAnalytics() {
	const count = (key) =>
		feedback.reduce((acc, r) => ((acc[r[key]] = (acc[r[key]] || 0) + 1), acc), {});
	const total = feedback.length;
	const words = feedback.reduce((s, r) => s + String(r.message || "").split(/\s+/).filter(Boolean).length, 0);
	const ratings = feedback.map((r) => Number(r.rating)).filter((n) => !Number.isNaN(n));
	const perDay = {};
	for (const r of feedback) {
		const day = r.createdAtIso.slice(0, 10);
		perDay[day] = (perDay[day] || 0) + 1;
	}
	return {
		totalFeedback: total,
		avgWordsPerFeedback: total ? (words / total).toFixed(1) : 0,
		avgRating: ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2) : 0,
		feedbackPerDay: perDay,
		ratingDistribution: count("rating"),
		feedbackPerCategory: count("category"),
	};
}
