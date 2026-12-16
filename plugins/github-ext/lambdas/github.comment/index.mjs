import { API, tFor } from "./lib.mjs";

/**
 * A comment on a pull request — the review the agents board drafted, posted because you clicked its Post (the flow github.pr-comment).
 * GitHub's API takes no pictures: the screenshots stay on the card, the comment names them. Needs a token that may write pull requests
 * (classic: repo; fine-grained: Pull requests read and write).
 * { repo: "owner/repo", number, body } → { ok, url, message }
 */
export async function handler(event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  if (!token) throw new Error(t("GitHub: no token yet — set it in the GitHub plugin's settings."));
  const repo = String(event?.repo ?? "");
  const number = Number(event?.number);
  const body = String(event?.body ?? "").trim();
  if (!/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(repo) || !Number.isInteger(number) || number < 1 || !body) throw new Error("repo, number and body are needed.");
  const ref = `${repo}#${number}`;
  const r = await fetch(`${API}/repos/${repo}/issues/${number}/comments`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "Zeff", "content-type": "application/json" },
    body: JSON.stringify({ body: body.slice(0, 65000) }),
  });
  const out = await r.json().catch(() => null);
  if (r.status === 401) throw new Error(t("GitHub: sign in again — the token was refused (401: expired or revoked?)."));
  if (!r.ok) throw new Error(t("GitHub refused the comment ({status}): {error}", { status: r.status, error: String(out?.message ?? "").slice(0, 200) }));
  return { ok: true, url: String(out?.html_url ?? ""), message: t("Posted in {ref}.", { ref }) };
}
