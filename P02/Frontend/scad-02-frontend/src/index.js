import {getSchema, submitFeedback, listFeedback, getAnalytics} from "./apiClient.js";
import {
	page, formPage, thanksPage, submitErrorPage, loginPage, feedbackPage, analyticsPage,
} from "./templates.js";

// Constant-time string compare
function safeEqual(a, b) {
	const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
	let diff = ea.length ^ eb.length;
	for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
	return diff === 0;
}

async function showForm(env, ctx) {
	return formPage(await getSchema(env, ctx));
}

async function handleSubmit(request, env) {
	const form = await request.formData();
	const data = {};
	for (const [k, v] of form.entries()) data[k] = String(v);
	try {
		await submitFeedback(data, env);
		return thanksPage();
	} catch (e) {
		console.error(e);
		return submitErrorPage();
	}
}

async function adminRoute(request, env, pathname) {
	if (request.method !== "POST") return loginPage(pathname);
	const form = await request.formData();
	const user = String(form.get("username") ?? "");
	const pw = String(form.get("password") ?? "");
	// both checks always run (no early exit), then combine
	const userOk = safeEqual(user, env.ADMIN_USERNAME ?? "");
	const pwOk = safeEqual(pw, env.ADMIN_PASSWORD ?? "");
	if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD || !userOk || !pwOk)
		return loginPage(pathname, "Invalid username or password.");
	const res = pathname === "/feedback"
		? feedbackPage(await listFeedback(env))
		: analyticsPage(await getAnalytics(env));
	res.headers.set("Cache-Control", "no-store");
	return res;
}

export default {
	async fetch(request, env, ctx) {
		const {pathname} = new URL(request.url);
		try {
			if (pathname === "/" && request.method === "GET") return await showForm(env, ctx);
			if (pathname === "/" && request.method === "POST") return await handleSubmit(request, env);
			if (pathname === "/feedback" || pathname === "/analytics")
				return await adminRoute(request, env, pathname);
			return page("Not found", "<h1>404</h1>", 404);
		} catch (e) {
			console.error(e);
			return page("Error", "<h1>Service temporarily unavailable</h1>", 503);
		}
	},
};
