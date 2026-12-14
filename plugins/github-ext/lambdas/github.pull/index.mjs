import { AuthError, KINDS, MAX_GONE, MAX_MENTIONS, MAX_PER_KIND, MENTION_DAYS, RateError, excerptOf, github, keyOf, seenRows, tFor } from "./lib.mjs";

/**
 * What needs you on GitHub now, as todos for the flow github.sync: per kind (a review asked of you, assigned to you, your pull request's
 * checks failing, a mention to answer) what is open — each with what its card shows — and what left a list since the last run, looked up:
 * merged or closed, reviewed by you, green again, answered, or no longer yours. Only a kind GitHub answered for in full is settled: a
 * failed or partial read never ticks anything off. Reads only.
 *
 * A mention is a todo of its own (its ref names the comment): answered — you wrote in that conversation after it — it is ticked off; a
 * new mention after your answer is a new todo. Only mentions of the last MENTION_DAYS days make one; at most MAX_MENTIONS conversations
 * are read per run (one whose turn hasn't come keeps its todo as it is).
 * { ok, authFailed, message, open: [todo items], gone: [{ ref, status, state }], keep: [store rows], drop: [refs] }
 */
export async function handler(event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  const empty = { open: [], gone: [], keep: [], drop: [] };
  if (!token) return { ok: false, authFailed: false, message: t("GitHub: no token yet — set it in the GitHub plugin's settings."), ...empty };
  const gh = github(token);
  const now = new Date();
  try {
    const seen = await seenRows(context.zeff);
    const me = String((await gh.get("/user")).body?.login ?? "");
    const open = [];
    const counts = { review: 0, assigned: 0, checks: 0, mentioned: 0 };
    const complete = new Set();
    const failed = [];
    /** Refs to leave as they are this run (a conversation not read). */
    const hold = new Set();
    /** Mentions answered: their todos ticked off. */
    const answered = [];
    for (const [kind, k] of Object.entries(KINDS)) {
      const items = [];
      let whole = true;
      const pages = k.pages ?? MAX_PER_KIND / 50;
      for (let page = 1; page <= pages; page++) {
        const r = await gh.get(`/search/issues?q=${encodeURIComponent(k.q)}&sort=updated&order=desc&per_page=50&page=${page}`);
        if (!r.ok || !r.body) {
          whole = false;
          break;
        }
        const got = r.body.items ?? [];
        items.push(...got);
        if (r.body.incomplete_results) whole = false;
        if (!got.length || items.length >= (r.body.total_count ?? 0)) break;
        if (page === pages && kind !== "mentioned") whole = false; // (more than are read: what is missing can't be told)
      }
      if (kind === "mentioned" && whole) {
        let read = 0;
        const listed = new Set();
        for (const it of items) {
          const key = keyOf(it);
          if (!key) continue;
          listed.add(key);
          const mine = seen.filter((r) => String(r.ref).startsWith(`github:mentioned:${key}@`));
          if (read >= MAX_MENTIONS || !me) {
            for (const r of mine) hold.add(r.ref);
            continue;
          }
          read++;
          const m = await lastMention(gh, it, key, me, now);
          if (!m) {
            for (const r of mine) hold.add(r.ref);
            continue;
          }
          if (m.answered) {
            for (const r of mine) answered.push(r.ref);
            continue;
          }
          // One todo per conversation while it waits: the one made for an earlier mention goes on, else one for this mention.
          const ref = mine[0]?.ref ?? `github:mentioned:${key}@${m.id}`;
          for (const r of mine.slice(1)) hold.add(r.ref);
          counts.mentioned++;
          open.push({
            kind,
            text: `${t(k.text, { who: m.who, title: String(it.title ?? "").trim() })} (${key})`.slice(0, 480),
            ref,
            source: k.source,
            site: "GitHub",
            url: m.url ?? it.html_url,
            title: String(it.title ?? "").trim(),
            author: m.who,
            at: m.at,
            excerpt: excerptOf(m.body),
            state: k.state,
          });
        }
        // (a full page: the conversations beyond it weren't listed — their todos stay as they are, not "gone")
        if (items.length >= 50) for (const r of seen) if (r.kind === "mentioned" && !listed.has(String(r.ref).replace(/^github:mentioned:/, "").replace(/@.*$/, ""))) hold.add(r.ref);
      } else if (kind !== "mentioned") {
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
      if (whole) complete.add(kind);
      else failed.push(kind);
    }

    // What left a list: looked up, so its todo is ticked off (done there) or taken away (no longer yours) — the right one.
    const openRefs = new Set(open.map((o) => o.ref));
    const gone = answered.map((ref) => ({ ref, status: "done", state: "answered" }));
    const settled = new Set(answered);
    const left = seen.filter((r) => complete.has(r.kind) && !openRefs.has(r.ref) && !hold.has(r.ref) && !settled.has(r.ref)).slice(0, MAX_GONE);
    for (const row of left) {
      const m = /^github:(\w+):([^/]+\/[^#]+)#(\d+)(?:@.*)?$/.exec(String(row.ref));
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
        const reviews = await gh.get(`/repos/${repo}/pulls/${num}/reviews?per_page=100`);
        if (!reviews.ok) continue;
        const mine = (reviews.body ?? []).some((v) => me && v.user?.login === me);
        gone.push({ ref: row.ref, status: mine ? "done" : "dismissed", state: mine ? "reviewed" : "review request removed" });
      } else if (kind === "checks") gone.push({ ref: row.ref, status: "done", state: "checks pass" });
      else if (kind === "mentioned") gone.push({ ref: row.ref, status: "dismissed", state: "no longer mentions you" });
      else gone.push({ ref: row.ref, status: "dismissed", state: "unassigned" });
    }

    const message = [
      t("{review} to review · {assigned} assigned · {checks} with failing checks · {mentioned} mentions to answer", counts),
      failed.length ? t("GitHub didn't answer for {kinds} — those todos stay as they are.", { kinds: failed.join(", ") }) : "",
    ]
      .filter(Boolean)
      .join(" ");
    const at = now.toISOString();
    return {
      ok: !failed.length,
      authFailed: false,
      message,
      open: open.map(({ kind: _kind, ...item }) => item),
      gone,
      keep: open.map((o) => ({ ref: o.ref, kind: o.kind, seen_at: at })),
      drop: gone.map((g) => g.ref),
    };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, authFailed: true, message: t("GitHub: sign in again — the token was refused (401: expired or revoked?)."), ...empty };
    if (e instanceof RateError) return { ok: false, authFailed: false, message: t("GitHub's rate limit is reached — next run."), ...empty };
    throw e;
  }
}

/**
 * The last mention of you in a conversation (its description, or a comment of someone else's) within MENTION_DAYS, and whether you wrote
 * in it after that: { id, who, at, url, body, answered } — null when none is found that recent (or the conversation couldn't be read).
 */
async function lastMention(gh, it, key, me, now) {
  const since = new Date(now.getTime() - MENTION_DAYS * 864e5).toISOString();
  const named = new RegExp(`@${me.replace(/[-]/g, "\\-")}(?![\\w-])`, "i");
  const [repo, num] = key.split("#");
  const r = await gh.get(`/repos/${repo}/issues/${num}/comments?since=${encodeURIComponent(since)}&per_page=100`);
  if (!r.ok || !Array.isArray(r.body)) return null;
  const mentions = r.body.filter((c) => c.user?.login !== me && named.test(String(c.body ?? ""))).map((c) => ({ id: String(c.id), who: c.user?.login ?? "?", at: c.created_at, url: c.html_url, body: c.body }));
  if (it.user?.login !== me && named.test(String(it.body ?? "")) && String(it.created_at ?? "") >= since) mentions.push({ id: "body", who: it.user?.login ?? "?", at: it.created_at, url: it.html_url, body: it.body });
  const last = mentions.sort((a, b) => String(a.at).localeCompare(String(b.at))).at(-1);
  if (!last) return null;
  const answered = r.body.some((c) => c.user?.login === me && String(c.created_at) > String(last.at));
  return { ...last, answered };
}
