import { AuthError, RateError, chosenBoards, graphqlAll, tFor } from "./lib.mjs";

const FIELDS = "number title url closed updatedAt items { totalCount }";
const QUERY = `query {
  viewer {
    login
    projectsV2(first: 50) { nodes { ${FIELDS} } }
    organizations(first: 20) { nodes { login projectsV2(first: 30) { nodes { ${FIELDS} } } } }
  }
}`;

/**
 * Your project boards and your organizations', for the picker: open ones first, then by when they last changed. An organization that
 * can't be read (single sign-on not granted to the token, …) is left out and said; the others are listed. Reads only.
 */
export async function handler(_event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  if (!token) return { ok: false, message: t("GitHub: no token yet — set it in the GitHub plugin's settings."), projects: [] };
  try {
    const { data, errors } = await graphqlAll(token, QUERY);
    const v = data?.viewer;
    if (!v) return { ok: false, message: String(errors[0]?.message ?? t("GitHub didn't answer ({status}).", { status: "?" })).slice(0, 300), projects: [] };
    const chosen = new Set((await chosenBoards(context.zeff, context.secrets.GITHUB_BOARDS)).map((b) => b.part));
    const of = (kind, login) => (p) => ({
      part: `${kind}/${login}/${p.number}`,
      owner: login,
      title: String(p.title ?? "").slice(0, 200),
      url: p.url,
      cards: p.items?.totalCount ?? 0,
      closed: !!p.closed,
      updatedAt: p.updatedAt ?? null,
      chosen: chosen.has(`${kind}/${login}/${p.number}`),
    });
    const projects = [
      ...(v.projectsV2?.nodes ?? []).filter(Boolean).map(of("users", v.login)),
      ...(v.organizations?.nodes ?? []).filter(Boolean).flatMap((o) => (o.projectsV2?.nodes ?? []).filter(Boolean).map(of("orgs", o.login))),
    ].sort((a, b) => Number(a.closed) - Number(b.closed) || String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
    const message = errors.length ? t("Some boards couldn't be read: {error}", { error: String(errors[0]?.message ?? "").slice(0, 200) }) : "";
    return { ok: true, message, projects };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: t("GitHub: sign in again — the token was refused (401: expired or revoked?)."), projects: [] };
    if (e instanceof RateError) return { ok: false, message: t("GitHub's rate limit is reached — next run."), projects: [] };
    return { ok: false, message: e instanceof Error ? e.message : String(e), projects: [] };
  }
}
