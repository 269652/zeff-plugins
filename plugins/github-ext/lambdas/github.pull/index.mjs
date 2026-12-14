import { AuthError, KINDS, MAX_GONE, MAX_PER_KIND, RateError, excerptOf, github, keyOf, seenRows, tFor } from "./lib.mjs";

/**
 * What needs you on GitHub now, as todos for the flow github.sync: per kind (a review asked of you, assigned to you, your pull request's
 * checks failing) what is open — each with what its card shows — and what left a list since the last run, looked up: merged or closed,
 * reviewed by you, green again, or no longer yours. Only a kind GitHub answered for in full is settled: a failed or partial read
 * never ticks anything off. Reads only.
 * { ok, authFailed, message, open: [todo items], gone: [{ ref, status, state }], keep: [store rows], drop: [refs] }
 */
export async function handler(event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  const empty = { open: [], gone: [], keep: [], drop: [] };
  if (!token) return { ok: false, authFailed: false, message: t("GitHub: no token yet — set it in the GitHub plugin's settings."), ...empty };
  const gh = github(token);
  const now = new Date().toISOString();
  try {
    const open = [];
    const counts = { review: 0, assigned: 0, checks: 0 };
    const complete = new Set();
    const failed = [];
    for (const [kind, k] of Object.entries(KINDS)) {
      const items = [];
      let whole = true;
      for (let page = 1; page <= MAX_PER_KIND / 50; page++) {
        const r = await gh.get(`/search/issues?q=${encodeURIComponent(k.q)}&sort=updated&order=desc&per_page=50&page=${page}`);
        if (!r.ok || !r.body) {
          whole = false;
          break;
        }
        const got = r.body.items ?? [];
        items.push(...got);
        if (r.body.incomplete_results) whole = false;
        if (!got.length || items.length >= (r.body.total_count ?? 0)) break;
        if (page === MAX_PER_KIND / 50) whole = false; // (more than are read: what is missing can't be told)
      }
      if (whole) complete.add(kind);
      else failed.push(kind);
      for (const it of items) {
        const key = keyOf(it);
        if (!key) continue;
        counts[kind]++;
        open.push({
          kind,
          text: `${t(k.text, { title: String(it.title ?? "").trim() })} (${key})`.slice(0, 480),
          ref: `github:${kind}:${key}`,
          source: k.source,
          site: "GitHub",
          url: it.html_url,
          title: String(it.title ?? "").trim(),
          author: it.user?.login ?? null,
          at: it.updated_at ?? it.created_at ?? null,
          excerpt: excerptOf(it.body),
          state: k.state,
        });
      }
    }

    // What left a list: looked up, so its todo is ticked off (done there) or taken away (no longer yours) — the right one.
    const openRefs = new Set(open.map((o) => o.ref));
    const left = (await seenRows(context.zeff)).filter((r) => complete.has(r.kind) && !openRefs.has(r.ref)).slice(0, MAX_GONE);
    const gone = [];
    let me = null;
    for (const row of left) {
      const m = /^github:(\w+):([^/]+\/[^#]+)#(\d+)$/.exec(String(row.ref));
      if (!m) {
        gone.push({ ref: row.ref, status: "dismissed" });
        continue;
      }
      const [, kind, repo, num] = m;
      const r = await gh.get(`/repos/${repo}/issues/${num}`);
      if (r.status === 404 || r.status === 410) {
        gone.push({ ref: row.ref, status: "dismissed", state: "not found" });
        continue;
      }
      if (!r.ok || !r.body) continue; // (asked again next run)
      const merged = !!r.body.pull_request?.merged_at;
      if (r.body.state === "closed") {
        const done = merged || kind === "assigned";
        gone.push({ ref: row.ref, status: done ? "done" : "dismissed", state: merged ? "merged" : "closed" });
        continue;
      }
      if (kind === "review") {
        if (me === null) me = (await gh.get("/user")).body?.login ?? "";
        const reviews = await gh.get(`/repos/${repo}/pulls/${num}/reviews?per_page=100`);
        if (!reviews.ok) continue;
        const mine = (reviews.body ?? []).some((v) => me && v.user?.login === me);
        gone.push({ ref: row.ref, status: mine ? "done" : "dismissed", state: mine ? "reviewed" : "review request removed" });
      } else if (kind === "checks") gone.push({ ref: row.ref, status: "done", state: "checks pass" });
      else gone.push({ ref: row.ref, status: "dismissed", state: "unassigned" });
    }

    const message = [
      t("{review} to review · {assigned} assigned · {checks} with failing checks", counts),
      failed.length ? t("GitHub didn't answer for {kinds} — those todos stay as they are.", { kinds: failed.join(", ") }) : "",
    ]
      .filter(Boolean)
      .join(" ");
    return {
      ok: !failed.length,
      authFailed: false,
      message,
      open: open.map(({ kind: _kind, ...item }) => item),
      gone,
      keep: open.map((o) => ({ ref: o.ref, kind: o.kind, seen_at: now })),
      drop: gone.map((g) => g.ref),
    };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, authFailed: true, message: t("GitHub: sign in again — the token was refused (401: expired or revoked?)."), ...empty };
    if (e instanceof RateError) return { ok: false, authFailed: false, message: t("GitHub's rate limit is reached — next run."), ...empty };
    throw e;
  }
}
