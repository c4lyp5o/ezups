import { RATE_LIMIT } from "../config.js";
import { clientIp as resolveCaller } from "../utils/clientIp.js";

const hits = new Map();
let lastSweep = 0;

// The caller's IP: the ez standard rule in utils/clientIp.js. X-Forwarded-For is
// read only from a trusted proxy (TRUSTED_PROXIES, default private), walked from
// the right. Before, the last hop was taken from anyone, so a client reaching
// the port directly could pick a fresh bucket per request and enumerate the
// six-character share keys.
export function clientIp(request, server) {
	return resolveCaller(request, server) ?? "unknown";
}

// Bun-native, dependency-free sliding-window limiter. Replaces express-rate-limit.
export function rateLimit({ request, server, set }) {
	const now = Date.now();
	const ip = clientIp(request, server);

	// Sweep at most once a second. Doing it on every request made the limiter
	// O(live IPs) per request, which is exactly the wrong shape under attack.
	if (now - lastSweep >= 1000) {
		lastSweep = now;
		for (const [k, v] of hits) {
			if (now >= v.resetAt) hits.delete(k);
		}
	}

	const entry = hits.get(ip);

	if (!entry || now >= entry.resetAt) {
		hits.set(ip, { count: 1, resetAt: now + RATE_LIMIT.windowMs });
		return;
	}

	entry.count += 1;
	if (entry.count > RATE_LIMIT.limit) {
		set.status = 429;
		return { message: "Too many requests from this IP, please try again after a minute" };
	}
}
