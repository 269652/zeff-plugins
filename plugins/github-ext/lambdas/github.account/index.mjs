import { AuthError, github, tFor } from "./lib.mjs";

/**
 * Who the token signs you in as, for the GitHub page: GET /user. A classic token says its scopes (x-oauth-scopes): project boards need
 * read:project (or project), moving a card needs project. A fine-grained token says none — what it may is seen when it is used.
 */
export async function handler(_event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  if (!token) return { tokenSet: false, connected: false };
  const classic = !token.startsWith("github_pat_");
  try {
    const r = await github(token).get("/user");
    if (!r.ok || !r.body?.login) return { tokenSet: true, connected: false, refused: false, classic, error: t("GitHub didn't answer ({status}).", { status: r.status }) };
    const scopes = String(r.scopes ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const has = (s) => scopes.includes(s);
    return {
      tokenSet: true,
      connected: true,
      refused: false,
      login: r.body.login,
      signedIn: t("Signed in as @{login}", { login: r.body.login }),
      name: r.body.name || r.body.login,
      avatar: r.body.avatar_url ?? "",
      url: r.body.html_url ?? `https://github.com/${r.body.login}`,
      classic,
      scopes,
      canBoards: classic ? has("project") || has("read:project") : null,
      canMove: classic ? has("project") : null,
      boardsReadOnly: classic && !has("project"),
    };
  } catch (e) {
    if (e instanceof AuthError) return { tokenSet: true, connected: false, refused: true, classic };
    return { tokenSet: true, connected: false, refused: false, classic, error: e instanceof Error ? e.message : String(e) };
  }
}
