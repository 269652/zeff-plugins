/**
 * What the scraper makes of ADP World's page — pure, no browser (tested on its own): whether a URL is ADP's sign-in, which of the JSON the
 * page loaded and which of its links are payslips, and a payslip's stable key and file name.
 */

/** ADP's sign-in (its own, or a company's single sign-on it sends you to). */
export const isSignIn = (url) => /\/signin\/|\/login|online\.[a-z]+\.adp\.com\/signin|\/saml|\/oauth2?\/authorize|login\.microsoftonline\.com|\/idp\//i.test(String(url ?? ""));

/** Words that say a document is a payslip (German, English, a few ADP product names). */
export const PAYSLIP_WORDS = /pay ?slip|payslip|pay ?statement|paystub|entgelt|gehalts?abrechnung|lohnabrechnung|verdienstabrechnung|abrechnung|e-?payslip|salary|lohn|gehalt|monthly statement/i;
/** Words that say a link or a field downloads a file. */
const FILE_WORDS = /\.pdf\b|download|document|getfile|getdocument|content|attachment|binary|blob|archive/i;

const MONTHS = { jan: 1, januar: 1, january: 1, feb: 2, februar: 2, february: 2, mar: 3, mär: 3, maerz: 3, märz: 3, march: 3, apr: 4, april: 4, mai: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, okt: 10, oct: 10, oktober: 10, october: 10, nov: 11, november: 11, dez: 12, dec: 12, dezember: 12, december: 12 };

/** The pay month a text names ("2026-10", "10/2026", "Oktober 2026", "Okt. 2026", an ISO date) — "YYYY-MM", or "" when none. */
export function payMonth(text) {
  const s = String(text ?? "");
  let m = /\b(20\d{2})[-/.](0?[1-9]|1[0-2])\b/.exec(s);
  if (m) return `${m[1]}-${String(m[2]).padStart(2, "0")}`;
  m = /\b(0?[1-9]|1[0-2])[-/.](20\d{2})\b/.exec(s);
  if (m) return `${m[2]}-${String(m[1]).padStart(2, "0")}`;
  m = /\b([A-Za-zäÄ]{3,9})\.?\s+(20\d{2})\b/.exec(s);
  if (m && MONTHS[m[1].toLowerCase()]) return `${m[2]}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, "0")}`;
  return "";
}

/** A payslip's file name as the documents keep it ("ADP Gehaltsabrechnung 2026-10.pdf"). */
export function fileName(month, title, n) {
  const what = String(title ?? "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return `ADP Gehaltsabrechnung ${month || what || `#${n}`}.pdf`;
}

/** A stable key for a payslip (the same one each sync: taken once) — its id if the data has one, else its address without volatile parts. */
export function keyOf(c) {
  if (c.id) return `id:${String(c.id).slice(0, 200)}`;
  try {
    const u = new URL(c.url);
    for (const k of [...u.searchParams.keys()]) if (/^(t|ts|_|timestamp|token|sid|session|nonce|rnd|random|cache)$/i.test(k)) u.searchParams.delete(k);
    return `url:${(u.pathname + u.search).slice(0, 280)}`;
  } catch {
    return `url:${String(c.url).slice(0, 280)}`;
  }
}

const absolute = (href, base) => {
  try {
    return new URL(href, base).href;
  } catch {
    return null;
  }
};

/**
 * Payslips in the JSON the page loaded: objects that name a payslip (in a field or their address) and carry a download address or an id —
 * each { id, url, month, title }. `base`: what relative addresses are relative to.
 */
export function payslipsInJson(bodies, base) {
  const out = [];
  const seen = new Set();
  const visit = (o, from, depth) => {
    if (!o || depth > 12) return;
    if (Array.isArray(o)) return void o.slice(0, 500).forEach((x) => visit(x, from, depth + 1));
    if (typeof o !== "object") return;
    const fields = Object.entries(o);
    const text = fields.filter(([, v]) => typeof v === "string" && v.length < 300).map(([k, v]) => `${k}=${v}`).join(" ");
    const urlField = fields.find(([k, v]) => typeof v === "string" && /url|href|link|uri|path/i.test(k) && (FILE_WORDS.test(v) || /^https?:|^\//.test(v)));
    const idField = fields.find(([k, v]) => (typeof v === "string" || typeof v === "number") && /^(document|doc|file|payslip|statement|item|content)?_?id$/i.test(k));
    if ((PAYSLIP_WORDS.test(text) || PAYSLIP_WORDS.test(from)) && (urlField || idField)) {
      const url = urlField ? absolute(urlField[1], base) : null;
      const title = String(o.title ?? o.name ?? o.description ?? o.documentName ?? o.fileName ?? o.label ?? "").slice(0, 120);
      const month = payMonth(`${o.period ?? ""} ${o.payDate ?? o.paymentDate ?? o.date ?? o.documentDate ?? ""} ${title}`);
      const c = { id: idField ? String(idField[1]) : "", url, month, title };
      const k = c.url ?? c.id;
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(c);
      }
    }
    for (const [, v] of fields) if (v && typeof v === "object") visit(v, from, depth + 1);
  };
  for (const b of bodies) visit(b.body, b.url, 0);
  return out;
}

/** Payslips among the page's links (in every frame): a file link whose text, title or address names a payslip — each { id, url, month, title }. */
export function payslipsInLinks(links) {
  const out = [];
  const seen = new Set();
  for (const l of links) {
    const url = l.href;
    if (!url || seen.has(url) || /^javascript:|^mailto:/i.test(url)) continue;
    const said = `${l.text ?? ""} ${l.title ?? ""} ${l.aria ?? ""}`;
    if (!(FILE_WORDS.test(url) || /\.pdf/i.test(said)) || !(PAYSLIP_WORDS.test(said) || PAYSLIP_WORDS.test(url))) continue;
    seen.add(url);
    out.push({ id: "", url, month: payMonth(`${said} ${url}`), title: said.replace(/\s+/g, " ").trim().slice(0, 120) });
  }
  return out;
}

/** Newest first (by pay month; those without one last), at most `n`. */
export function newestFirst(list, n = 36) {
  return [...list].sort((a, b) => (b.month || "0").localeCompare(a.month || "0")).slice(0, n);
}
