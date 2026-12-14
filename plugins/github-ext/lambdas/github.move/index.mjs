import { AuthError, graphql, tFor } from "./lib.mjs";

const FIELD = (owner) => `query($login: String!, $number: Int!) {
  ${owner}(login: $login) { projectV2(number: $number) { id field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } } } }
}`;
const MOVE = `mutation($project: ID!, $item: ID!, $field: ID!, $option: String!) {
  updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: { singleSelectOptionId: $option } }) { projectV2Item { id } }
}`;

/**
 * A card moved on its GitHub board — the one write of this plugin, done because you dropped the card into that column on the board Zeff
 * mirrors (the flow github.move-card). part: "users/<login>/<number>" | "orgs/<login>/<number>"; key: the card's item id; column: the
 * Status option's name. Moving needs a token that may change projects (classic: the project scope).
 */
export async function handler(event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  const m = /^(users|orgs)\/([A-Za-z0-9-]{1,39})\/(\d{1,6})$/.exec(String(event?.part ?? ""));
  const key = String(event?.key ?? "");
  const column = String(event?.column ?? "");
  if (!token) throw new Error(t("GitHub: no token yet — set it in the GitHub plugin's settings."));
  if (!m || !/^[A-Za-z0-9_-]{4,100}$/.test(key) || !column) throw new Error("part, key and column are needed.");
  const owner = m[1] === "orgs" ? "organization" : "user";
  try {
    const p = (await graphql(token, FIELD(owner), { login: m[2], number: Number(m[3]) }))?.[owner]?.projectV2;
    const option = p?.field?.options?.find((o) => o.name === column);
    if (!p || !option) throw new Error(t("The board on GitHub has no column “{column}”.", { column }));
    await graphql(token, MOVE, { project: p.id, item: key, field: p.field.id, option: option.id });
    return { ok: true, message: t("Moved to “{column}” on GitHub.", { column }) };
  } catch (e) {
    if (e instanceof AuthError) throw new Error(t("GitHub: sign in again — the token was refused (401: expired or revoked?)."));
    throw new Error(t("GitHub refused the move: {error}", { error: e instanceof Error ? e.message : String(e) }));
  }
}
