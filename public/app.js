// OrderBol web client: shopkeeper (WhatsApp-style), distributor dashboard, product catalog.
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rupees = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const time = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
let S = { shops: [], products: [], orders: [], demos: [], sttServer: false };
let ui = { shopId: localStorage.getItem('ob_shop') || 's1', lang: localStorage.getItem('ob_lang') || 'ta-IN', correcting: null, selected: null, speak: true };

async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
async function refresh() { S = await api('/state'); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 3500); }
const prod = (sku) => S.products.find((p) => p.sku === sku) || { name: sku, pack: '' };

// ---------------- voice ----------------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null; let mediaRec = null;
function say(text, lang) {
  if (!ui.speak || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.95;
  const v = speechSynthesis.getVoices().find((x) => x.lang === lang); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
async function listen(onText, onLive, onEnd) {
  if (S.sttServer && navigator.mediaDevices && window.MediaRecorder) { // Sarvam STT on the server
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = []; mediaRec = new MediaRecorder(stream);
    mediaRec.ondataavailable = (e) => chunks.push(e.data);
    mediaRec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mediaRec.mimeType });
      if (blob.size < 3000) { onEnd(); return onText(''); }
      onLive('Understanding…');
      const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(blob); });
      try { const { transcript } = await api('/stt', { method: 'POST', body: { audio: b64, mime: blob.type, lang: ui.lang } }); onText(transcript); } catch (e) { toast(e.message); }
      onEnd();
    };
    mediaRec.start(); setTimeout(() => mediaRec?.state === 'recording' && mediaRec.stop(), 60000);
    return;
  }
  if (!SR) { toast('Voice input needs Chrome or Edge. You can type or use a sample order.'); onEnd(); return; }
  rec = new SR(); rec.lang = ui.lang; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += ' ' + e.results[i][0].transcript; else interim += e.results[i][0].transcript;
    }
    onLive((finalText + ' ' + interim).trim());
  };
  rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Mic error: ' + e.error); };
  rec.onend = () => { rec = null; onEnd(); onText(finalText.trim()); };
  rec.start();
}
function stopListening() { if (rec) rec.stop(); if (mediaRec?.state === 'recording') mediaRec.stop(); }

// ---------------- routing ----------------
const routes = { '': landing, shop: shopPage, dashboard, catalog };
let poll = null;
async function route() {
  const name = location.hash.replace(/^#\/?/, '').split('/')[0];
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#/' + name));
  clearInterval(poll);
  await refresh();
  (routes[name] || landing)();
  if (name === 'dashboard') poll = setInterval(async () => { await refresh(); dashboard(true); }, 3000);
}
window.addEventListener('hashchange', route);

// ---------------- landing ----------------
function landing() {
  app.innerHTML = `
  <section class="hero">
    <div>
      <h1>Kirana orders by voice → ready bills for the distributor.</h1>
      <p class="muted">Shops already order stock by phone call or WhatsApp voice note, in Tamil, Hindi or English mixed. OrderBol understands the order, confirms it back to the shopkeeper with prices, and hands the distributor a ready bill. Shopkeepers change nothing and install nothing.</p>
      <p><a class="btn" href="#/shop">Try as a shopkeeper</a> &nbsp; <a class="btn ghost" href="#/dashboard">Open distributor dashboard</a></p>
      <p class="small muted">Tip: open the shopkeeper view on a phone (or narrow window) and the dashboard on a laptop side by side.</p>
    </div>
    <div class="card"><b>How it works</b>
      <ol class="flow">
        <li>Shopkeeper speaks the order: <i>"Anna, pathu Parle-G, anju Surf blue one kilo…"</i></li>
        <li>OrderBol turns speech into items, using each distributor's local product names.</li>
        <li>It replies with items, prices and total — and asks only about unclear items.</li>
        <li>Shopkeeper says "OK". The order lands on the dashboard, ready to bill and export to Tally / Marg.</li>
        <li>Every staff correction teaches OrderBol a new local name.</li>
      </ol>
      <p class="small muted">Voice engine: ${S.sttServer ? 'Sarvam AI speech-to-text (server key set).' : 'browser speech recognition (no API key set — add SARVAM_API_KEY for Indian-language server STT).'}</p>
    </div>
  </section>`;
}

// ---------------- shopkeeper ----------------
const CONFIRM_WORDS = ['ok', 'okay', 'sari', 'seri', 'சரி', 'ஓகே', 'haan', 'han', 'ha', 'हाँ', 'हां', 'ठीक', 'theek', 'yes', 'confirm', 'done'];
function shopOrders() { return S.orders.filter((o) => o.shopId === ui.shopId).slice().reverse(); }
function pending() { return shopOrders().filter((o) => ['awaiting_shop', 'needs_check'].includes(o.status)).pop(); }

function orderBubble(o) {
  const rows = o.lines.map((l, i) => {
    const flags = [];
    if (l.outOfStock && l.substitute) flags.push(`<div class="flag">Out of stock → <b>${esc(prod(l.substitute).name)} ${esc(prod(l.substitute).pack)}</b> instead?</div>`);
    else if (l.outOfStock) flags.push('<div class="flag">Out of stock</div>');
    if (l.reasons.includes('unsure_product')) flags.push(`<div class="flag">"${esc(l.spoken)}" — which one?<div class="chips">${l.alternatives.slice(0, 3).map((a) => `<button class="chip" data-pick="${o.id}|${i}|${a}">${esc(prod(a).name)} ${esc(prod(a).pack)}</button>`).join('')}</div></div>`);
    if (l.reasons.includes('unusual_quantity')) flags.push(`<div class="flag">${l.qty} — that's more than usual. Correct?<div class="chips"><button class="chip" data-qty="${o.id}|${i}|${l.qty}">Yes, ${l.qty}</button><button class="chip" data-qty="${o.id}|${i}|${Math.max(1, Math.round(l.qty / 10))}">${Math.max(1, Math.round(l.qty / 10))}</button></div></div>`);
    if (l.reasons.includes('no_quantity')) flags.push(`<div class="flag">How many? (guessed ${l.qty})</div>`);
    return `<tr><td>${l.qty} × ${esc(l.name)} <span class="muted small">${esc(l.pack)}</span>${flags.join('')}</td><td class="r">${rupees(l.amount)}</td></tr>`;
  }).join('');
  const open = ['awaiting_shop', 'needs_check'].includes(o.status);
  return `<div class="bub">${o.lines.length ? `<b>Order ${o.id}</b><table>${rows}<tr><td><b>Total</b></td><td class="r"><b>${rupees(o.total)}</b></td></tr></table>` : ''}${esc(o.reply)}
    ${open && o.lines.length ? `<div class="chips"><button class="btn ok sm" data-confirm="${o.id}">Confirm ✓</button><button class="btn ghost sm" data-correct="${o.id}">Correct by voice</button><button class="btn ghost sm" data-say="${o.id}">Play aloud</button></div>` : ''}
    <div class="t">${o.status === 'billed' ? 'Billed ' + esc(o.invoice) + ' · ' : ''}${time(o.createdAt)}</div></div>`;
}

function shopPage() {
  const s = S.shops.find((x) => x.id === ui.shopId) || S.shops[0];
  const msgs = shopOrders().map((o) => `<div class="bub me"><span class="tag">${o.channel === 'call' ? 'Call' : 'Voice note'}</span>${esc(o.transcript)}${o.log.slice(1).map((l) => `<div class="small muted">↳ ${esc(l.text)}</div>`).join('')}<div class="t">${time(o.createdAt)}</div></div>${orderBubble(o)}`).join('');
  app.innerHTML = `
  <div class="grid" style="grid-template-columns:minmax(0,430px) 1fr; gap:22px;">
    <div class="phone">
      <div class="wa-head"><div class="av">OB</div><div><b>Kumar FMCG Distributors</b><div class="small">orders via OrderBol · ${esc(s.name)}</div></div></div>
      <div class="chat" id="chat">${msgs || '<div class="bub">Vanakkam! Send your stock order as a voice message — any language. Example: <i>"pathu Parle-G, anju Surf blue one kilo"</i></div>'}</div>
      <div class="compose">
        <div class="live" id="live">${ui.correcting ? 'Correcting order ' + ui.correcting + ' — say e.g. "Surf rendu illa, moonu"' : ''}</div>
        <div class="row"><input id="txt" placeholder="${ui.correcting ? 'Type the correction…' : 'Or type the order…'}" /><button class="btn sm" id="send">Send</button><button class="mic" id="mic" title="Tap to speak"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button></div>
      </div>
    </div>
    <div>
      <div class="card">
        <h2 style="margin-top:0">Shopkeeper settings</h2>
        <p><label>Shop<br><select id="shop">${S.shops.map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)} — ${esc(x.area)}</option>`).join('')}</select></label></p>
        <p><label>Speaking language<br><select id="lang">${[['ta-IN', 'Tamil (+ English)'], ['hi-IN', 'Hindi (+ English)'], ['en-IN', 'English (India)']].map(([v, n]) => `<option value="${v}" ${v === ui.lang ? 'selected' : ''}>${n}</option>`).join('')}</select></label></p>
        <p><label><input type="checkbox" id="speak" ${ui.speak ? 'checked' : ''}/> Read replies aloud</label></p>
        <p><label><input type="checkbox" id="call" /> Treat as phone call (order line)</label></p>
      </div>
      <div class="card" style="margin-top:14px">
        <h2 style="margin-top:0">Try a sample order</h2>
        <p class="small muted">For judges without a mic: each sample is sent exactly as if it was spoken.</p>
        <div class="grid">${S.demos.map((d, i) => `<button class="btn ghost" data-demo="${i}" style="text-align:left"><b>${esc(d.label)}</b><br><span class="small">"${esc(d.text)}"</span></button>`).join('')}</div>
        <p class="small muted">Then reply "OK" / "சரி" / "हाँ" — or tap Confirm.</p>
      </div>
    </div>
  </div>`;
  const chat = $('#chat'); chat.scrollTop = chat.scrollHeight;
  $('#shop').onchange = (e) => { ui.shopId = e.target.value; ui.lang = S.shops.find((x) => x.id === ui.shopId).lang; localStorage.setItem('ob_shop', ui.shopId); localStorage.setItem('ob_lang', ui.lang); ui.correcting = null; shopPage(); };
  $('#lang').onchange = (e) => { ui.lang = e.target.value; localStorage.setItem('ob_lang', ui.lang); };
  $('#speak').onchange = (e) => { ui.speak = e.target.checked; };
  $('#send').onclick = () => { const v = $('#txt').value.trim(); if (v) handleSpoken(v); };
  $('#txt').onkeydown = (e) => { if (e.key === 'Enter') $('#send').click(); };
  const mic = $('#mic');
  mic.onclick = () => {
    if (mic.classList.contains('rec')) return stopListening();
    mic.classList.add('rec'); $('#live').textContent = 'Listening… tap again to send';
    listen((t) => handleSpoken(t), (live) => ($('#live').textContent = live), () => mic.classList.remove('rec')).catch((e) => { mic.classList.remove('rec'); toast(e.message); });
  };
  app.querySelectorAll('[data-demo]').forEach((b) => (b.onclick = () => { const d = S.demos[b.dataset.demo]; ui.shopId = d.shop; ui.lang = d.lang; localStorage.setItem('ob_shop', d.shop); handleSpoken(d.text); }));
  app.querySelectorAll('[data-confirm]').forEach((b) => (b.onclick = () => confirmOrder(b.dataset.confirm)));
  app.querySelectorAll('[data-correct]').forEach((b) => (b.onclick = () => { ui.correcting = b.dataset.correct; shopPage(); $('#mic').click(); }));
  app.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => { const o = S.orders.find((x) => x.id === b.dataset.say); ui.speak = true; say(o.reply, o.lang); }));
  app.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = async () => { const [id, i, sku] = b.dataset.pick.split('|'); await api(`/orders/${id}/lines/${i}`, { method: 'PATCH', body: { sku } }); await refresh(); shopPage(); }));
  app.querySelectorAll('[data-qty]').forEach((b) => (b.onclick = async () => { const [id, i, qty] = b.dataset.qty.split('|'); await api(`/orders/${id}/lines/${i}`, { method: 'PATCH', body: { qty: Number(qty) } }); await refresh(); shopPage(); }));
}

async function handleSpoken(text) {
  try {
    const p = pending();
    const clean = text.trim().toLowerCase().replace(/[.!।]/g, '');
    let o;
    if (p && CONFIRM_WORDS.includes(clean)) { return confirmOrder(p.id); }
    if (ui.correcting) {
      o = await api(`/orders/${ui.correcting}/correct`, { method: 'POST', body: { text } }); ui.correcting = null;
    } else {
      o = await api('/orders', { method: 'POST', body: { shopId: ui.shopId, transcript: text, lang: ui.lang, channel: $('#call')?.checked ? 'call' : 'voice_note' } });
    }
    await refresh(); shopPage(); say(o.reply, o.lang);
  } catch (e) { toast(e.message); }
}
async function confirmOrder(id) {
  try { const o = await api(`/orders/${id}/confirm`, { method: 'POST', body: {} }); await refresh(); if (location.hash.includes('shop')) shopPage(); else dashboard(); say(o.reply, o.lang); toast(`${o.id} confirmed — ${rupees(o.total)}`); } catch (e) { toast(e.message); }
}

// ---------------- distributor dashboard ----------------
const STATUS = { needs_check: 'Needs check', awaiting_shop: 'Waiting for shop OK', confirmed: 'Confirmed', billed: 'Billed' };
function dashboard(quiet) {
  if (quiet && document.activeElement && ['INPUT', 'SELECT'].includes(document.activeElement.tagName)) return; // don't disturb editing
  const os = S.orders; const today = os.filter((o) => o.createdAt.slice(0, 10) === new Date().toISOString().slice(0, 10));
  const sel = os.find((o) => o.id === ui.selected) || os[0];
  const lines = os.flatMap((o) => o.lines);
  const auto = lines.length ? Math.round((100 * lines.filter((l) => l.confidence >= 0.75).length) / lines.length) : 0;
  app.innerHTML = `
  <h1>Distributor dashboard <span class="small muted">· Kumar FMCG Distributors</span></h1>
  <div class="kpis">
    <div class="kpi"><b>${today.length}</b>orders today</div>
    <div class="kpi"><b>${os.filter((o) => o.status === 'needs_check').length}</b>need a check</div>
    <div class="kpi"><b>${os.filter((o) => o.status === 'confirmed').length}</b>ready to bill</div>
    <div class="kpi"><b>${rupees(os.filter((o) => o.status === 'billed').reduce((s, o) => s + o.total, 0))}</b>billed value</div>
    <div class="kpi"><b>${auto}%</b>items matched automatically</div>
  </div>
  <p class="noprint"><a class="btn ghost sm" href="/api/export.csv" download="orderbol-billed.csv">Export billed orders (CSV for Tally / Marg)</a> <button class="btn ghost sm" id="reset">Reset demo data</button></p>
  <div class="split">
    <table class="list"><thead><tr><th>Time</th><th>Order</th><th>Shop</th><th>Status</th><th>Total</th></tr></thead><tbody>
      ${os.map((o) => `<tr class="click ${o === sel ? 'sel' : ''}" data-open="${o.id}"><td>${time(o.createdAt)}</td><td><span class="tag">${o.channel === 'call' ? 'Call' : 'Voice'}</span>${o.id}</td><td>${esc(o.shopName)}</td><td><span class="pill ${o.status}">${STATUS[o.status]}</span></td><td>${rupees(o.total)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No orders yet. Send one from the Shopkeeper screen.</td></tr>'}
    </tbody></table>
    <div class="card">${sel ? orderDetail(sel) : '<p class="muted">Select an order.</p>'}</div>
  </div>`;
  app.querySelectorAll('[data-open]').forEach((r) => (r.onclick = () => { ui.selected = r.dataset.open; dashboard(); }));
  $('#reset').onclick = async () => { if (!confirm('Reset all demo orders and learned names?')) return; await api('/reset', { method: 'POST' }); ui.selected = null; await refresh(); dashboard(); };
  if (!sel) return;
  app.querySelectorAll('[data-sku]').forEach((s) => (s.onchange = () => patchLine(sel.id, s.dataset.sku, { sku: s.value })));
  app.querySelectorAll('[data-q]').forEach((s) => (s.onchange = () => patchLine(sel.id, s.dataset.q, { qty: Number(s.value) })));
  app.querySelectorAll('[data-rm]').forEach((s) => (s.onclick = () => patchLine(sel.id, s.dataset.rm, { remove: true })));
  const c = $('#dconfirm'); if (c) c.onclick = () => confirmOrder(sel.id);
  const b = $('#dbill'); if (b) b.onclick = async () => { try { await api(`/orders/${sel.id}/bill`, { method: 'POST', body: {} }); await refresh(); dashboard(); } catch (e) { toast(e.message); } };
  const p = $('#dprint'); if (p) p.onclick = () => window.print();
}
async function patchLine(id, i, body) {
  try { await api(`/orders/${id}/lines/${i}`, { method: 'PATCH', body }); await refresh(); dashboard(); if (body.sku) toast('Saved. OrderBol learned this name for next time.'); } catch (e) { toast(e.message); }
}
function orderDetail(o) {
  const editable = o.status !== 'billed';
  const gst = o.total * 18 / 118;
  return `<h2 style="margin-top:0">${o.id} · ${esc(o.shopName)} <span class="pill ${o.status}">${STATUS[o.status]}</span></h2>
  <p class="small muted">${o.channel === 'call' ? 'Phone call' : 'WhatsApp voice note'} · ${new Date(o.createdAt).toLocaleString('en-IN')}</p>
  <p><b>What the shop said:</b><br><span style="background:#f3f6f9;display:block;padding:8px;border-radius:8px">${esc(o.transcript)}</span></p>
  ${o.unclear.length ? `<p class="flag">Not understood: ${o.unclear.map((u) => '"' + esc(u.spoken) + '"').join(', ')} — ask the shop or add it manually.</p>` : ''}
  <table class="list invoice"><thead><tr><th>Heard as</th><th>Product</th><th>Qty</th><th>Rate</th><th>Amount</th><th></th></tr></thead><tbody>
  ${o.lines.map((l, i) => `<tr class="${l.reasons.length ? 'lowconf' : ''}"><td>"${esc(l.spoken)}"<br><span class="small muted">${Math.round(l.confidence * 100)}% sure${l.reasons.length ? ' · ' + l.reasons.join(', ').replaceAll('_', ' ') : ''}</span></td>
    <td>${editable ? `<select data-sku="${i}">${S.products.map((p) => `<option value="${p.sku}" ${p.sku === l.sku ? 'selected' : ''}>${esc(p.name)} ${esc(p.pack)}${p.inStock ? '' : ' (out of stock)'}</option>`).join('')}</select>` : esc(l.name + ' ' + l.pack)}</td>
    <td>${editable ? `<input data-q="${i}" type="number" min="1" value="${l.qty}" style="width:70px">` : l.qty}</td><td>${rupees(l.rate)}</td><td>${rupees(l.amount)}</td>
    <td>${editable ? `<button class="btn ghost sm" data-rm="${i}">✕</button>` : ''}</td></tr>`).join('')}
  <tr><td colspan="4"><b>Total (incl. GST ${rupees(gst)})</b></td><td colspan="2"><b>${rupees(o.total)}</b></td></tr></tbody></table>
  <p class="noprint">${['needs_check', 'awaiting_shop'].includes(o.status) ? '<button class="btn ok" id="dconfirm">Confirm for shop</button> ' : ''}${o.status === 'confirmed' ? '<button class="btn" id="dbill">Generate bill</button> ' : ''}${o.status === 'billed' ? `<b>Invoice ${esc(o.invoice)}</b> <button class="btn ghost sm" id="dprint">Print bill</button>` : ''}</p>`;
}

// ---------------- catalog ----------------
function catalog() {
  app.innerHTML = `<h1>Products & local names</h1>
  <p class="muted">OrderBol matches what shops say against these names. Names in <b style="color:var(--ok)">green</b> were learned from corrections.</p>
  <table class="list"><thead><tr><th>Code</th><th>Product</th><th>Rate</th><th>Stock</th><th>Local names shops use</th><th>Add name</th></tr></thead><tbody>
  ${S.products.map((p) => `<tr><td>${p.sku}</td><td>${esc(p.name)} <span class="muted">${esc(p.pack)}</span></td><td>${rupees(p.rate)}</td>
    <td><button class="btn sm ${p.inStock ? 'ok' : 'warn'}" data-stock="${p.sku}">${p.inStock ? 'In stock' : 'Out'}</button></td>
    <td class="small">${p.aliases.map((a) => `<span style="${(p.learned || []).includes(a) ? 'color:var(--ok);font-weight:700' : ''}">${esc(a)}</span>`).join(', ')}</td>
    <td><input data-alias="${p.sku}" placeholder="e.g. surf blue" style="width:130px"></td></tr>`).join('')}
  </tbody></table>`;
  app.querySelectorAll('[data-alias]').forEach((i) => (i.onkeydown = async (e) => { if (e.key !== 'Enter' || !i.value.trim()) return; await api(`/products/${i.dataset.alias}/aliases`, { method: 'POST', body: { alias: i.value } }); await refresh(); catalog(); toast('Name added'); }));
  app.querySelectorAll('[data-stock]').forEach((b) => (b.onclick = async () => { await api(`/products/${b.dataset.stock}/stock`, { method: 'POST', body: {} }); await refresh(); catalog(); }));
}

route();
