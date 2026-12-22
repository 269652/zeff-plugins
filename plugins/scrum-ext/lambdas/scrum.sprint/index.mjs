/** The sprint overview: a scrum board's sprint (the active one, or the one asked for) with its tickets sorted by where they stand. */
import { bucketOf, burndown, dayOf, verdict, workdaysBetween } from "./lib.mjs";

const ORDER = { wrap: 0, doing: 1, open: 2, done: 3 };

export async function handler(event, context) {
  const zeff = context.zeff;
  const q = async (sql, params = [], limit = 2000) => (await zeff.call("sql.query", { sql, params, limit })).rows;
  const now = Date.now();
  const de = String(context.language ?? "").startsWith("de");
  const w = (en, deText) => (de ? deText : en);
  // The scrum boards Zeff reads, those with an open sprint first.
  const boards = await q(
    `select b.id as id, b.name as name, (select count(*) from jira_sprints s where s.board_id = b.id and s.state = 'active') as active
       from jira_boards b where b.enabled = 1 and lower(coalesce(b.type, '')) = 'scrum' order by active desc, b.name`,
    [],
    100,
  );
  if (!boards.length) return { none: w("No scrum board is followed — choose one on the Jira tab.", "Kein Scrum-Board wird verfolgt — wähle eines im Jira-Tab.") };
  const board = boards.find((b) => String(b.id) === String(event.board ?? "")) ?? boards[0];
  const sprints = await q(`select id, name, state, start, "end" as finish, goal from jira_sprints where board_id = ? order by case state when 'active' then 0 when 'future' then 1 else 2 end, start desc`, [board.id], 50);
  const sprint = sprints.find((s) => String(s.id) === String(event.sprint ?? "")) ?? sprints.find((s) => s.state === "active") ?? null;
  const base = {
    boards: boards.map((b) => ({ id: String(b.id), name: b.name ?? "" })),
    boardOptions: boards.map((b) => [String(b.id), b.name ?? ""]),
    board: { id: String(board.id), name: board.name ?? "" },
    manyBoards: boards.length > 1,
    manySprints: sprints.filter((s) => s.state !== "closed").length > 1,
    sprintOptions: sprints.filter((s) => s.state !== "closed").map((s) => [String(s.id), `${s.name}${s.state === "active" ? w(" (active)", " (aktiv)") : ""}`]),
  };
  if (!sprint) return { ...base, none: w("No sprint runs on this board right now.", "Auf diesem Board läuft gerade kein Sprint.") };

  const rows = await q(
    `select t."key" as "key", t.summary as summary, t.status as status, t.status_category as category, t.assignee as assignee, t.url as url,
            t.updated_at as updated, t.resolved_at as resolved, t.mine as mine
       from jira_board_tickets m join jira_tickets t on upper(t."key") = m."key"
      where m.board_id = ? and m.sprint = ?`,
    [board.id, sprint.name],
  );
  const tickets = rows
    .map((r) => {
      const t = { key: String(r.key), summary: r.summary ?? "", status: r.status ?? "", category: r.category ?? "", assignee: r.assignee ?? "", url: r.url ?? "", updatedAt: r.updated ?? "", resolvedAt: r.resolved ?? "", mine: !!r.mine };
      return { ...t, bucket: bucketOf(t) };
    })
    .sort((a, b) => ORDER[a.bucket] - ORDER[b.bucket] || Number(b.mine) - Number(a.mine) || a.key.localeCompare(b.key, undefined, { numeric: true }));
  const by = (k) => tickets.filter((t) => t.bucket === k);
  const startMs = Date.parse(sprint.start) || now;
  const endMs = Date.parse(sprint.finish) || now;
  const ended = now > endMs;
  const daysLeft = ended ? 0 : Math.max(0, Math.ceil((new Date(dayOf(endMs) + "T12:00:00") - new Date(dayOf(now) + "T12:00:00")) / 864e5));
  const workLeft = ended ? 0 : workdaysBetween(now, endMs);
  const done = by("done").length;
  const left = tickets.length - done;
  const mine = tickets.filter((t) => t.mine && t.bucket !== "done");
  return {
    ...base,
    sprint: {
      id: String(sprint.id),
      name: sprint.name ?? "",
      state: sprint.state ?? "",
      goal: sprint.goal ?? "",
      start: dayOf(startMs),
      end: dayOf(endMs),
      daysLeft,
      workLeft,
      ended,
      dayOfSprint: Math.min(Math.max(1, Math.floor((now - startMs) / 864e5) + 1), Math.max(1, Math.round((endMs - startMs) / 864e5))),
      length: Math.max(1, Math.round((endMs - startMs) / 864e5)),
    },
    counts: { total: tickets.length, done, wrap: by("wrap").length, doing: by("doing").length, open: by("open").length, mine: mine.length },
    verdict: verdict({ total: tickets.length, done, left, workLeft, ended }, de),
    daysText: ended ? w("over", "vorbei") : w(`${daysLeft} days left`, `noch ${daysLeft} Tage`),
    wrap: by("wrap"),
    doing: by("doing"),
    open: by("open"),
    done: by("done"),
    mine,
    mineKeys: mine.map((t) => t.key).join(", "),
    burndown: burndown(tickets, startMs, endMs, now),
  };
}
