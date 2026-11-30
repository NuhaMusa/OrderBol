// OrderBol server — zero dependencies (Node 22 built-ins only).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOPS, PRODUCTS, SUBSTITUTES, DEMOS } from './seed.js';
import { parseOrder, parseCorrection, CONFIDENT } from './parser.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'orderbol.json');
const PORT = Number(process.env.PORT || 3000);
const SARVAM_KEY = process.env.SARVAM_API_KEY || '';
const STT_MODEL = process.env.SARVAM_STT_MODEL || 'saarika:v2.5';

// ---------- tiny JSON store ----------
function freshDb() {
  return { shops: structuredClone(SHOPS), products: structuredClone(PRODUCTS), orders: [], history: {}, seq: 1000, invoiceSeq: 1 };
}
let db;
function load() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { db = freshDb(); save(); }
}
function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}
load();

const product = (sku) => db.products.find((p) => p.sku === sku);
const shop = (id) => db.shops.find((s) => s.id === id);
const rupees = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

// ---------- order building ----------
function buildLine(item) {
  const p = product(item.sku);
  const reasons = [];
  if (item.confidence < CONFIDENT) reasons.push('unsure_product');
  if (item.qtyGuessed) reasons.push('no_quantity');
  if (item.unusualQty) reasons.push('unusual_quantity');
  const line = {
    spoken: item.spoken, sku: p.sku, name: p.name, pack: p.pack, rate: p.rate, qty: item.qty,
    amount: p.rate * item.qty, confidence: item.confidence, alternatives: item.alternatives || [p.sku],
    reasons, outOfStock: !p.inStock, substitute: !p.inStock ? SUBSTITUTES[p.sku] || null : null,
  };
  if (line.outOfStock) reasons.push('out_of_stock');
  return line;
}

function recompute(order) {
  for (const l of order.lines) {
    const p = product(l.sku);
    Object.assign(l, { name: p.name, pack: p.pack, rate: p.rate, amount: p.rate * l.qty, outOfStock: !p.inStock });
    if (!l.outOfStock) l.reasons = l.reasons.filter((r) => r !== 'out_of_stock');
  }
  order.total = order.lines.reduce((s, l) => s + l.amount, 0);
  const open = order.lines.some((l) => l.reasons.length) || order.unclear.length;
  if (!['confirmed', 'billed'].includes(order.status)) order.status = open ? 'needs_check' : 'awaiting_shop';
  order.reply = replyText(order);
}

// What the shopkeeper hears / reads back, in their language.
const T = {
  'en-IN': { got: 'Got your order', total: 'Total', ok: 'Reply OK to confirm.', which: 'Which one did you mean', qty: 'quantity — correct?', oos: 'is out of stock. Send', instead: 'instead?', hear: "Couldn't hear clearly — please send again, closer to the phone.", none: 'Did not catch any item. Please say quantity and item, e.g. "10 Parle-G".', unclear: 'Did not understand', done: 'Order confirmed. Bill', delivery: 'Delivery today.' },
  'ta-IN': { got: 'உங்கள் ஆர்டர் கிடைத்தது', total: 'மொத்தம்', ok: 'சரி என்றால் OK சொல்லுங்கள்.', which: 'எது வேண்டும்', qty: 'அளவு சரியா?', oos: 'ஸ்டாக் இல்லை. அதற்கு பதில்', instead: 'அனுப்பலாமா?', hear: 'சரியாக கேட்கவில்லை — போனுக்கு அருகில் மீண்டும் அனுப்புங்கள்.', none: 'பொருள் புரியவில்லை. அளவும் பொருளும் சொல்லுங்கள், உதா: "பத்து பார்லே".', unclear: 'புரியவில்லை', done: 'ஆர்டர் உறுதி. பில்', delivery: 'இன்று டெலிவரி.' },
  'hi-IN': { got: 'आपका ऑर्डर मिल गया', total: 'कुल', ok: 'पक्का करने के लिए OK बोलिए।', which: 'कौन सा चाहिए', qty: 'मात्रा — सही है?', oos: 'स्टॉक में नहीं है। इसकी जगह', instead: 'भेजें?', hear: 'साफ़ सुनाई नहीं दिया — फ़ोन के पास से फिर भेजिए।', none: 'कोई सामान समझ नहीं आया। मात्रा और सामान बोलिए, जैसे "दस पारले-जी"।', unclear: 'समझ नहीं आया', done: 'ऑर्डर पक्का। बिल', delivery: 'आज डिलीवरी।' },
};
function replyText(order) {
  const t = T[order.lang] || T['en-IN'];
  if (order.notes.includes('too_short')) return t.hear;
  if (!order.lines.length) return order.unclear.length ? `${t.unclear}: "${order.unclear.map((u) => u.spoken).join(', ')}". ${t.none}` : t.none;
  if (order.status === 'confirmed' || order.status === 'billed') return `${t.done} ${rupees(order.total)}. ${t.delivery}`;
  const parts = [`${t.got}: ` + order.lines.map((l) => `${l.qty} × ${l.name} ${l.pack}`).join(', ') + `. ${t.total} ${rupees(order.total)}.`];
  for (const l of order.lines) {
    if (l.outOfStock && l.substitute) { const s = product(l.substitute); parts.push(`${l.name} ${t.oos} ${s.name} ${s.pack} ${t.instead}`); }
    else if (l.reasons.includes('unsure_product')) parts.push(`"${l.spoken}" — ${t.which}: ${l.alternatives.slice(0, 2).map((a) => `${product(a).name} ${product(a).pack}`).join(' / ')}?`);
    else if (l.reasons.includes('unusual_quantity') || l.reasons.includes('no_quantity')) parts.push(`${l.name}: ${l.qty} ${t.qty}`);
  }
  if (order.unclear.length) parts.push(`${t.unclear}: "${order.unclear.map((u) => u.spoken).join(', ')}"`);
  parts.push(t.ok);
  return parts.join(' ');
}

function learnAlias(spoken, sku) {
  const p = product(sku);
  const a = String(spoken || '').trim().toLowerCase();
  if (!p || a.length < 2 || p.aliases.includes(a) || p.name.toLowerCase() === a || /^\d/.test(a)) return false;
  p.aliases.push(a);
  p.learned = [...(p.learned || []), a];
  return true;
}

function createOrder({ shopId, transcript, lang, channel }) {
  const s = shop(shopId);
  if (!s) throw httpError(400, 'Unknown shop');
  const parsed = parseOrder(transcript, db.products, db.history[shopId] || {});
  const order = {
    id: `OB-${++db.seq}`, shopId, shopName: s.name, lang: lang || s.lang, channel: channel || 'voice_note',
    transcript, createdAt: new Date().toISOString(), status: 'awaiting_shop', notes: parsed.notes,
    lines: parsed.items.map(buildLine), unclear: parsed.unclear, log: [{ at: Date.now(), by: 'shop', text: transcript }],
  };
  recompute(order);
  db.orders.unshift(order);
  save();
  return order;
}

// ---------- HTTP plumbing ----------
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
async function readJson(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 15e6) throw httpError(413, 'Too large'); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw httpError(400, 'Bad JSON'); }
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };
function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
}

async function sarvamStt(audioBase64, mime, lang) {
  if (!SARVAM_KEY) throw httpError(400, 'SARVAM_API_KEY not set — using the browser speech engine instead.');
  const form = new FormData();
  form.append('file', new Blob([Buffer.from(audioBase64, 'base64')], { type: mime || 'audio/webm' }), 'order.webm');
  form.append('model', STT_MODEL);
  form.append('language_code', lang || 'unknown');
  const r = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': SARVAM_KEY }, body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw httpError(502, j?.error?.message || `Sarvam error ${r.status}`);
  return j.transcript || '';
}

function csvExport() {
  const rows = [['date', 'order_id', 'invoice', 'shop', 'sku_code', 'product', 'pack', 'qty', 'rate', 'amount']];
  for (const o of db.orders.filter((x) => x.status === 'billed')) {
    for (const l of o.lines) rows.push([o.createdAt.slice(0, 10), o.id, o.invoice, o.shopName, l.sku, l.name, l.pack, l.qty, l.rate, l.amount]);
  }
  return rows.map((r) => r.map((c) => `"${String(c ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
}

async function api(req, res, parts) {
  const m = req.method;
  const [, , a, b, c, d] = parts; // /api/a/b/c/d
  if (a === 'health') return send(res, 200, { ok: true });
  if (a === 'state' && m === 'GET') return send(res, 200, { shops: db.shops, products: db.products, orders: db.orders, demos: DEMOS, sttServer: Boolean(SARVAM_KEY) });
  if (a === 'reset' && m === 'POST') { db = freshDb(); save(); return send(res, 200, { ok: true }); }
  if (a === 'stt' && m === 'POST') { const body = await readJson(req); return send(res, 200, { transcript: await sarvamStt(body.audio, body.mime, body.lang) }); }
  if (a === 'export.csv') return send(res, 200, csvExport(), 'text/csv; charset=utf-8');
  if (a === 'orders' && !b && m === 'POST') return send(res, 201, createOrder(await readJson(req)));

  if (a === 'products' && b && c === 'aliases' && m === 'POST') {
    const body = await readJson(req);
    if (!product(b)) throw httpError(404, 'No such product');
    learnAlias(body.alias, b); save(); return send(res, 200, product(b));
  }
  if (a === 'products' && b && c === 'stock' && m === 'POST') {
    const p = product(b); if (!p) throw httpError(404, 'No such product');
    p.inStock = !p.inStock; save(); return send(res, 200, p);
  }

  if (a === 'orders' && b) {
    const order = db.orders.find((o) => o.id === b);
    if (!order) throw httpError(404, 'Order not found');
    const body = m === 'GET' ? {} : await readJson(req);
    if (c === 'confirm') { // shopkeeper says OK
      if (!order.lines.length) throw httpError(400, 'Nothing to confirm');
      for (const l of order.lines) {
        if (l.outOfStock && l.substitute && body.acceptSubstitutes !== false) { l.sku = l.substitute; l.substitute = null; }
        l.reasons = []; if (l.spoken) learnAlias(l.spoken, l.sku);
      }
      order.lines = order.lines.filter((l) => !product(l.sku) || product(l.sku).inStock);
      order.unclear = []; order.status = 'confirmed'; order.confirmedAt = new Date().toISOString();
      db.history[order.shopId] = { ...(db.history[order.shopId] || {}), ...Object.fromEntries(order.lines.map((l) => [l.sku, l.qty])) };
      order.log.push({ at: Date.now(), by: 'shop', text: 'OK' });
    } else if (c === 'correct') { // "surf rendu illa, moonu"
      const fix = parseCorrection(body.text, db.products);
      const target = order.lines.find((l) => l.sku === fix.sku) || order.lines.find((l) => l.reasons.length) || (order.lines.length === 1 ? order.lines[0] : null);
      if (!target || fix.qty == null) {
        const extra = createOrderLines(body.text, order);
        if (!extra) throw httpError(400, 'Could not understand the correction. Say item and new quantity, e.g. "Surf 3".');
      } else {
        target.qty = fix.qty; target.reasons = target.reasons.filter((r) => !['unusual_quantity', 'no_quantity'].includes(r));
      }
      order.log.push({ at: Date.now(), by: 'shop', text: body.text });
    } else if (c === 'lines' && d != null && m === 'PATCH') { // staff or shop picks product / qty
      const l = order.lines[Number(d)];
      if (!l) throw httpError(404, 'No such line');
      if (body.sku && product(body.sku)) { if (body.sku !== l.sku) { l.sku = body.sku; learnAlias(l.spoken, body.sku); } l.reasons = l.reasons.filter((r) => r !== 'unsure_product'); l.confidence = 1; }
      if (body.qty != null) { l.qty = Math.max(1, Number(body.qty) || 1); l.reasons = l.reasons.filter((r) => !['unusual_quantity', 'no_quantity'].includes(r)); }
      if (body.remove) order.lines.splice(Number(d), 1);
    } else if (c === 'bill') {
      if (order.status !== 'confirmed') throw httpError(400, 'Order must be confirmed by the shop (or staff) before billing');
      order.status = 'billed'; order.invoice = `INV-${String(db.invoiceSeq++).padStart(4, '0')}`; order.billedAt = new Date().toISOString();
    } else if (m !== 'GET') throw httpError(404, 'Unknown action');
    recompute(order); save();
    return send(res, 200, order);
  }
  throw httpError(404, 'Not found');
}

// A correction can also add items: "and 2 Vim also"
function createOrderLines(text, order) {
  const parsed = parseOrder(text, db.products, db.history[order.shopId] || {});
  if (!parsed.items.length) return false;
  order.lines.push(...parsed.items.map(buildLine));
  return true;
}

http.createServer(async (req, res) => {
  const parts = new URL(req.url, 'http://x').pathname.split('/');
  try {
    if (parts[1] === 'api') return await api(req, res, parts);
    return serveStatic(req, res);
  } catch (e) {
    if (!e.status) console.error(e);
    send(res, e.status || 500, { error: e.message || 'Server error' });
  }
}).listen(PORT, () => console.log(`OrderBol running on http://localhost:${PORT}`));
