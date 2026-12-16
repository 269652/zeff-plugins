import { AuthError, github, prOfUrl, tFor } from "./lib.mjs";

/**
 * One pull request, as the agents board's review takes it (the flow github.review): its branch and the one it goes into, its newest commit,
 * its description, and who approved it already (their latest review). Reads only.
 * { url } → { host: "github", url, repo, number, title, author, source, target, sha, description, approvedBy, state, draft }
 */
export async function handler(event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  if (!token) throw new Error(t("GitHub: no token yet — set it in the GitHub plugin's settings."));
  const pr = prOfUrl(event?.url);
  if (!pr) throw new Error(t("That isn't a pull request's link on github.com (…/owner/repo/pull/<n>)."));
  const gh = github(token);
  try {
    const r = await gh.get(`/repos/${pr.repo}/pulls/${pr.number}`);
    if (!r.ok || !r.body) throw new Error(t("GitHub has no pull request {ref} — or the token can't read it.", { ref: `${pr.repo}#${pr.number}` }));
    const p = r.body;
    const reviews = await gh.get(`/repos/${pr.repo}/pulls/${pr.number}/reviews?per_page=100`);
    // (each reviewer's latest say: approved, unless they asked for changes or were dismissed after)
    const last = new Map();
    for (const v of Array.isArray(reviews.body) ? reviews.body : []) if (v?.user?.login && v.state !== "COMMENTED" && v.state !== "PENDING") last.set(v.user.login, v.state);
    return {
      host: "github",
      url: String(p.html_url ?? `https://github.com/${pr.repo}/pull/${pr.number}`),
      repo: pr.repo,
      number: pr.number,
      title: String(p.title ?? ""),
      author: String(p.user?.login ?? ""),
      source: String(p.head?.ref ?? ""),
      target: String(p.base?.ref ?? ""),
      sha: String(p.head?.sha ?? ""),
      description: String(p.body ?? "").slice(0, 8000),
      approvedBy: [...last].filter(([, s]) => s === "APPROVED").map(([who]) => who),
      state: p.merged_at ? "merged" : String(p.state ?? "open"),
      draft: !!p.draft,
    };
  } catch (e) {
    if (e instanceof AuthError) throw new Error(t("GitHub: sign in again — the token was refused (401: expired or revoked?)."));
    throw e;
  }
}
