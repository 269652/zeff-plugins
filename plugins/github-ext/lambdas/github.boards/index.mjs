import { AuthError, RateError, boardQuery, chosenBoards, graphql, tFor } from "./lib.mjs";

/** At most this many cards per board (10 pages of 100). */
const MAX_CARDS = 1000;

const KINDS = { Issue: "Issue", PullRequest: "Pull request", DraftIssue: "Draft" };
const STATES = { OPEN: "open", CLOSED: "closed", MERGED: "merged" };

/** A mirror's setup for a board: its columns as a board view, the card's other fields, its cards moved by the flow github.move-card. */
const setupOf = (title) => ({
  title,
  titleName: "Card",
  properties: [
    { id: "status", name: "Status", type: "select" },
    { id: "kind", name: "Kind", type: "select" },
    { id: "state", name: "State", type: "select" },
    { id: "ref", name: "Issue", type: "text" },
    { id: "assignees", name: "Assignees", type: "text" },
    { id: "url", name: "Link", type: "url" },
    { id: "key", name: "Key", type: "text" },
  ],
  views: [
    { name: "Board", type: "board", groupBy: "status", hidden: ["key"] },
    { name: "Table", type: "table", hidden: ["key"] },
  ],
  fullWidth: true,
  locked: true,
  source: "github",
  move: { flow: "github.move-card", prop: "status" },
});

/**
 * The project boards you picked on the GitHub page (and any linked in GITHUB_BOARDS), each as a mirror of a Workspace board for the flow github.sync-boards: its
 * Status field's options in GitHub's order as the columns, each card with its column, link, issue, kind, state and assignees. A card
 * GitHub doesn't let you see (REDACTED) is left out. A board that can't be read is said, the others go on. Reads only.
 */
export async function handler(event, context) {
  const t = tFor(context.language);
  const token = String(context.secrets.GITHUB_TOKEN ?? "").trim();
  const at = new Date().toISOString();
  if (!token) return { ok: false, authFailed: false, message: t("GitHub: no token yet — set it in the GitHub plugin's settings."), at, boards: [] };
  const named = await chosenBoards(context.zeff, context.secrets.GITHUB_BOARDS);
  if (!named.length) return { ok: true, authFailed: false, message: t("No boards picked yet — pick them on the GitHub page."), at, boards: [] };
  const boards = [];
  const failed = [];
  try {
    for (const b of named) {
      try {
        let after = null;
        let project = null;
        const records = [];
        do {
          const data = await graphql(token, boardQuery(b.owner), { login: b.login, number: b.number, after });
          const p = data?.[b.owner]?.projectV2;
          if (!p) throw new Error("not found");
          project ??= p;
          for (const it of p.items?.nodes ?? []) {
            const c = it.content;
            if (!c || it.type === "REDACTED") continue;
            const ref = c.repository?.nameWithOwner && c.number ? `${c.repository.nameWithOwner}#${c.number}` : "";
            records.push({
              key: it.id,
              title: String(c.title ?? "").slice(0, 300),
              cells: {
                status: it.fieldValueByName?.name ?? "",
                kind: KINDS[c.__typename] ?? "",
                state: STATES[c.state] ?? "",
                ref,
                assignees: (c.assignees?.nodes ?? []).map((a) => a.login).join(", "),
                url: c.url ?? p.url,
              },
              markdown: "",
              createdAt: it.createdAt ?? null,
              updatedAt: it.updatedAt ?? null,
            });
          }
          after = p.items?.pageInfo?.hasNextPage ? p.items.pageInfo.endCursor : null;
        } while (after && records.length < MAX_CARDS);
        boards.push({
          part: b.part,
          title: project.title,
          url: project.url,
          setup: setupOf(project.title),
          records,
          columns: (project.field?.options ?? []).map((o) => o.name),
        });
      } catch (e) {
        if (e instanceof AuthError || e instanceof RateError) throw e;
        failed.push({ part: b.part, error: e instanceof Error ? e.message : String(e) });
      }
    }
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, authFailed: true, message: t("GitHub: sign in again — the token was refused (401: expired or revoked?)."), at, boards: [] };
    if (e instanceof RateError) return { ok: false, authFailed: false, message: t("GitHub's rate limit is reached — next run."), at, boards };
    throw e;
  }
  const message = [t("{n} boards mirrored.", { n: boards.length }), failed.length ? t("GitHub couldn't read {boards}: {error}", { boards: failed.map((f) => f.part).join(", "), error: failed[0].error }) : ""].filter(Boolean).join(" ");
  return { ok: !failed.length, authFailed: false, message, at, boards };
}
