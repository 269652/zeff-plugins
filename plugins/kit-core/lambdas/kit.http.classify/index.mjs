/** Building block: what an HTTP answer means — the classification the connectors each wrote for themselves (401 → sign in again, a rate limit, a server hiccup). */
export async function handler(event) {
  const status = Number(event?.status);
  const h = event?.headers && typeof event.headers === "object" ? event.headers : {};
  const body = typeof event?.body === "string" ? event.body : "";
  if (!Number.isFinite(status)) return { kind: "error" };
  if (status >= 200 && status < 400) return { kind: "ok" };
  if (status === 401) return { kind: "auth" };
  const left = h["x-ratelimit-remaining"];
  const limited = status === 429 || (status === 403 && (left === "0" || /rateLimitExceeded|userRateLimitExceeded|rate limit/i.test(body)));
  if (limited) {
    const wait = Number(h["retry-after"]);
    return Number.isFinite(wait) && wait >= 0 ? { kind: "rate", waitSeconds: wait } : { kind: "rate" };
  }
  if (status >= 500) return { kind: "retry" };
  return { kind: "error" };
}
