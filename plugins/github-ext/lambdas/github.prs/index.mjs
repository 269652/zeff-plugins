import { AuthError, RateError, excerptOf, github, keyOf, tFor } from "./lib.mjs";

/** The repositories whose open pull requests are your team's: those you took part in lately (at most this many, the most recent first). */
const TEAM_REPOS = 8;
const TEAM_DAYS = 90;

/** A pull request as the list shows it. */
const itemOf = (it, kind) => {
  const key = keyOf(it);
  if (!key) return null;
  return {
    key,
    kind,
    repo: key.split("#")[0],
    number: it.number,
    ref: `#${it.number}`,
    title: String(it.title ?? ""),
    author: String(it.user?.login ?? ""),
    status: it.draft ? "draft" : String(it.state ?? "open"),
    url: String(it.html_url ?? ""),
    updatedAt: String(it.updated_at ?? ""),
    excerpt: excerptOf(it.body).slice(0, 200),
  };
};

/**
 * The pull requests for the GitHub page's list: those waiting for your review, your own open ones, and your team's — the open pull requests
 * of the repositories you took part in during the last TEAM_DAYS days (at most TEAM_REPOS). Each once, in the first list it is in. Reads only.
 * { ok, message, items: [{ key, kind: review|mine|team, repo, number, ref, title, author, status: open|draft, url, updatedAt, excerpt }], counts }
 */
export async function handler(_event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  const counts = { review: 0, mine: 0, team: 0 };
  if (!token) return { ok: false, message: t("GitHub: no token yet — set it in the GitHub plugin's settings."), items: [], counts };
  const gh = github(token);
  const search = async (q, n = 50) => {
    const r = await gh.get(`/search/issues?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=${n}`);
    if (!r.ok) throw new Error(t("GitHub didn't answer ({status}).", { status: r.status }));
    return Array.isArray(r.body?.items) ? r.body.items : [];
  };
  try {
    const items = [];
    const seen = new Set();
    const add = (list, kind) => {
      for (const it of list) {
        const x = itemOf(it, kind);
        if (!x || seen.has(x.key)) continue;
        seen.add(x.key);
        items.push(x);
        counts[kind]++;
      }
    };
    add(await search("is:open is:pr review-requested:@me archived:false"), "review");
    add(await search("is:open is:pr author:@me archived:false"), "mine");
    const since = new Date(Date.now() - TEAM_DAYS * 864e5).toISOString().slice(0, 10);
    const repos = [...new Set((await search(`is:pr involves:@me updated:>=${since}`, 100)).map((it) => keyOf(it)?.split("#")[0]).filter(Boolean))].slice(0, TEAM_REPOS);
    if (repos.length) add(await search(`is:open is:pr archived:false ${repos.map((r) => `repo:${r}`).join(" ")}`, 100), "team");
    return { ok: true, message: t("{review} to review · {mine} yours · {team} of your team", counts), items, counts };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: t("GitHub: sign in again — the token was refused (401: expired or revoked?)."), items: [], counts };
    if (e instanceof RateError) return { ok: false, message: t("GitHub's rate limit is reached — next run."), items: [], counts };
    return { ok: false, message: e instanceof Error ? e.message : String(e), items: [], counts };
  }
}
