/**
 * A Teams message sent the quick way: in the Teams tab of the automation Chrome (through that one tab's own socket — nothing else in
 * Chrome attached or woken), the person looked up in Teams' own store and the message posted to your chat with them by Teams' own chat
 * service, with the tab's own sign-in — which never leaves the tab. A third of a second, where opening the chat on screen took a minute
 * or two. Only for a chat that exists already: a first message to someone (no chat yet) goes the long way, on screen.
 */

/** Runs IN the Teams tab (its source is sent: self-contained). → { skip } (go the long way, nothing sent) or { sent } or { error }. */
async function sendInTab({ name, text, convId: wantConv }) {
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const open = (n) => new Promise((ok, no) => { const r = indexedDB.open(n); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const req = (r) => new Promise((ok) => { r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); });
  let convId = wantConv || null;
  let displayName = name;
  if (!convId) {
    const dbs = (await indexedDB.databases()).map((d) => d.name);
    const pName = dbs.find((n) => n && n.split(":")[1] === "profiles");
    const cName = dbs.find((n) => n && n.split(":")[1] === "conversation-manager");
    if (!pName || !cName) return { skip: "Teams hasn't stored its data in this tab yet." };
    const pdb = await open(pName);
    const profiles = (await req(pdb.transaction("profiles", "readonly").objectStore("profiles").getAll())) || [];
    pdb.close();
    const want = norm(name);
    const hits = profiles.filter((x) => x && x.displayName && x.mri && (norm(x.displayName) === want || norm(`${x.givenName || ""} ${x.surname || ""}`) === want));
    if (!hits.length) return { error: `Teams knows nobody called “${name}”.` };
    if (new Set(hits.map((h) => h.mri)).size > 1) return { error: `“${name}” isn't unique in Teams.` };
    const p = hits[0];
    displayName = p.displayName;
    const cm = await open(cName);
    const convs = (await req(cm.transaction("conversations", "readonly").objectStore("conversations").getAll())) || [];
    cm.close();
    const chat = convs.find((c) => /@unq\.gbl\.spaces$/.test(c.id) && (c.members || []).some((m) => m.id === p.mri));
    if (!chat) return { skip: "no chat yet", displayName };
    convId = chat.id;
  }
  // Teams' chat service — its region as Teams itself keeps it — and its sign-in for it, from this tab.
  let region = null;
  for (const k of Object.keys(localStorage)) {
    const m = /\/api\/chatsvc\/([a-z]+)\b/.exec(localStorage.getItem(k) || "");
    if (m) { region = m[1]; break; }
  }
  const key = Object.keys(localStorage).find((k) => /accesstoken/i.test(k) && /ic3\.teams\.office\.com/i.test(k));
  let auth = null;
  try { auth = JSON.parse(localStorage.getItem(key) || "null")?.secret || null; } catch { auth = null; }
  if (!region || !auth) return { skip: "Teams' chat service isn't known in this tab." };
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const content = `<p>${String(text).split("\n").map(esc).join("<br>")}</p>`;
  const clientmessageid = String(Date.now()) + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
  const res = await fetch(`/api/chatsvc/${region}/v1/users/ME/conversations/${encodeURIComponent(convId)}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${auth}`, "content-type": "application/json" },
    body: JSON.stringify({ content, messagetype: "RichText/Html", contenttype: "text", clientmessageid, properties: { importance: "" } }),
  });
  if (!res.ok) return { error: `Teams didn't take the message (${res.status}) — nothing was sent.` };
  const body = await res.json().catch(() => ({}));
  const sentAt = Number(body.OriginalArrivalTime) || Date.now();
  return { sent: { convId, displayName, id: String(body.OriginalArrivalTime || clientmessageid), sentAt, origin: location.origin } };
}

const ORIGINS = ["https://teams.cloud.microsoft", "https://teams.microsoft.com"];

/**
 * The quick way, through Zeff's evaluateInTab (kit). → null: no Teams tab answers, or this way can't — go the long way (nothing was sent);
 * { ok, to, … } sent; throws what failed (a message that may have gone out is never sent again the long way).
 */
export async function sendDirect(kit, cdp, { to, text, convId }) {
  if (typeof kit.evaluateInTab !== "function") return null;
  for (const origin of ORIGINS) {
    const r = await kit.evaluateInTab(cdp, { origin, timeout: 20000 }, sendInTab, { name: to, text, convId }).catch((e) => ({ value: { error: String(e?.message ?? e) } }));
    if (!r) continue;
    const v = typeof r.value === "string" ? JSON.parse(r.value) : r.value;
    if (!v || v.skip) return null;
    if (v.error) throw new Error(v.error);
    const s = v.sent;
    const link = `${s.origin}/l/message/${encodeURIComponent(s.convId)}/${s.id}?context=${encodeURIComponent('{"contextType":"chat"}')}`;
    return { ok: true, to: s.displayName, newChat: false, away: null, quick: true, message: null, link, sentAt: s.sentAt };
  }
  return null;
}

export { sendInTab };
