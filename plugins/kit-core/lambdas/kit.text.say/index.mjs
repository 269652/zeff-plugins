/**
 * Building block: a text in the person's language. The English text is the key; a language's table maps it to its own. The first two
 * letters of `lang` count ("de-DE" → de). {name} in the text is filled from `vars`; one that isn't given stays as written.
 */
export async function handler(event) {
  const key = String(event?.key ?? "");
  const lang = String(event?.lang ?? "").slice(0, 2).toLowerCase();
  const table = event?.strings && typeof event.strings === "object" ? event.strings[lang] : undefined;
  const found = table && typeof table[key] === "string" ? table[key] : key;
  const vars = event?.vars && typeof event.vars === "object" ? event.vars : {};
  return { text: found.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) };
}
