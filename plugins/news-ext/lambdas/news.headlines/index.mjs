/**
 * Plain headlines (optional, the setting "Rewrite clickbait headlines"): the best new items whose headline hasn't been looked at yet go to the AI with
 * their headline and the text of the article (read ahead, else the summary). A headline that teases — a question, "you won't believe", a withheld name or
 * number, all caps, exaggeration — is rewritten to say what the article says; one that is fine stays. The original is kept (title_orig; '' = looked at
 * and left as it was, null = not looked at). Handed back as statements for the flow to write (a lambda only reads).
 * event: { batches } (1–3 batches of 25). Returns { statements, looked, rewritten }.
 */
const BATCH = 25;
const UNREADABLE = "\u0001";

const INSTRUCTIONS =
  "Du bist die Redaktion, die Schlagzeilen sachlich macht. Für jede nummerierte Meldung bekommst du die Überschrift und den Anfang des Artikeltextes.\n" +
  "- Ist die Überschrift ein Klickköder (Frage statt Aussage, zurückgehaltene Namen oder Zahlen, „Das wird Sie überraschen“, „Darum …“, Großbuchstaben, Übertreibung, Cliffhanger), schreibe sie neu: ein sachlicher Satz, der sagt, was im Text steht (wer, was, die Zahl, das Ergebnis).\n" +
  "- Ist sie schon sachlich, gib sie unverändert zurück (title = die Originalüberschrift, changed = false).\n" +
  "- Nimm nur Fakten aus dem Text. Erfinde nichts, übertreibe nicht, bewerte nicht. Bleib in der Sprache der Überschrift. Höchstens 110 Zeichen, kein Punkt am Ende, keine Anführungszeichen drumherum.\n" +
  "- Kennt der Text die Antwort nicht (nur ein Teaser), lass die Überschrift unverändert.\n" +
  "Antworte mit items: n (die Nummer), title, changed.";

const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: { n: { type: "integer" }, title: { type: "string" }, changed: { type: "boolean" } },
        required: ["n", "title", "changed"],
      },
    },
  },
  required: ["items"],
};

const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

export async function handler(event, context) {
  const zeff = context.zeff;
  const prefs = (await zeff.call("pref.get", { key: "news:prefs" })).value ?? {};
  if (!prefs.plainTitles) return { statements: [], looked: 0, rewritten: 0 };
  const maxAgeDays = Number(prefs.maxAgeDays) || 7;
  const instructions = (await zeff.call("prompts.fill", { key: "news-headlines", template: INSTRUCTIONS, vars: {} })).text;
  const statements = [];
  const done = [];
  let looked = 0;
  let rewritten = 0;
  for (let b = 0; b < Math.max(1, Math.min(3, Number(event?.batches) || 2)); b++) {
    const batch = (
      await zeff.call("sql.query", {
        sql: `select i.id, i.title, i.summary, i.content from news_items i where i.title_orig is null and i.state = 'new' and i.score > -50 and i.published_at > ?${prefs.funnel ? " and i.gate in ('pass', 'top')" : ""} and i.id not in (select value from json_each(?)) order by i.score desc limit ${BATCH}`,
        params: [new Date(Date.now() - maxAgeDays * 864e5).toISOString(), JSON.stringify(done)],
        limit: BATCH,
      })
    ).rows;
    if (!batch.length) break;
    const numbered = batch.map((it, i) => {
      const text = it.content && it.content !== UNREADABLE ? it.content : it.summary;
      return `${i + 1}. Überschrift: ${oneLine(it.title)}\n   Text: ${oneLine(text).slice(0, 700) || "(kein Text)"}`;
    });
    let answer;
    try {
      answer = await zeff.call("ai.json", { prompt: [instructions, "", ...numbered].join("\n"), schema: SCHEMA, task: "news-ext.headlines", budget: 0.25 });
    } catch {
      break;
    }
    const seen = new Set();
    for (const a of answer.items ?? []) {
      const it = batch[(Number(a.n) || 0) - 1];
      if (!it || seen.has(it.id)) continue;
      seen.add(it.id);
      const title = oneLine(a.title).replace(/^["„“]+|["“”]+$/g, "").slice(0, 160);
      const changed = a.changed === true && title.length >= 8 && title !== oneLine(it.title);
      if (changed) {
        statements.push({ sql: "update news_items set title_orig = title, title = ? where id = ? and title_orig is null", params: [title, it.id] });
        rewritten++;
      } else statements.push({ sql: "update news_items set title_orig = '' where id = ? and title_orig is null", params: [it.id] });
      looked++;
    }
    // (what the AI left out is looked at next time — but not asked again in this round)
    done.push(...batch.map((x) => x.id));
    if (!seen.size) break;
  }
  return { statements, looked, rewritten };
}
