// OrderBol order parser: turns a spoken (code-mixed) kirana order transcript into line items.
// Works with no AI keys: number words in Tamil / Hindi / English (Latin + native script),
// size words, filler removal, and fuzzy matching against product names + learned aliases.

const NUM = {
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  dozen: 12, half: 0.5,
  // Tamil (romanised)
  onnu: 1, oru: 1, ondru: 1, rendu: 2, irandu: 2, randu: 2, moonu: 3, munu: 3, moondru: 3,
  naalu: 4, nalu: 4, anju: 5, ainthu: 5, aaru: 6, ezhu: 7, elu: 7, ettu: 8, ombodhu: 9, onbadhu: 9,
  pathu: 10, padhu: 10, iruvadhu: 20, irupathu: 20, aimbadhu: 50, nooru: 100,
  // Hindi (romanised)
  ek: 1, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8,
  nau: 9, das: 10, barah: 12, pandrah: 15, bees: 20, pachas: 50, sau: 100, darjan: 12,
  // Tamil script
  'ஒன்று': 1, 'ஒண்ணு': 1, 'ஒரு': 1, 'இரண்டு': 2, 'ரெண்டு': 2, 'மூன்று': 3, 'மூணு': 3, 'நான்கு': 4,
  'நாலு': 4, 'ஐந்து': 5, 'அஞ்சு': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'பத்து': 10,
  'இருபது': 20, 'ஐம்பது': 50, 'நூறு': 100, 'டஜன்': 12,
  // Devanagari
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8,
  'नौ': 9, 'दस': 10, 'बारह': 12, 'बीस': 20, 'पचास': 50, 'सौ': 100, 'दर्जन': 12,
};
// "do" is Hindi for 2 but also English filler; accept it only before a product word.
const SOFT_NUM = { do: 2 };

const SIZE_UNITS = {
  kg: 'kg', kilo: 'kg', kilos: 'kg', kgs: 'kg', 'கிலோ': 'kg', 'किलो': 'kg',
  g: 'g', gm: 'g', gram: 'g', grams: 'g', 'கிராம்': 'g', 'ग्राम': 'g',
  l: 'L', litre: 'L', liter: 'L', ltr: 'L', 'லிட்டர்': 'L', 'लीटर': 'L', ml: 'ml',
};
const QTY_UNITS = new Set(['box', 'boxes', 'packet', 'packets', 'pkt', 'pkts', 'piece', 'pieces', 'pcs',
  'pc', 'carton', 'cartons', 'strip', 'strips', 'bag', 'bags', 'bottle', 'bottles', 'peti',
  'பாக்கெட்', 'பெட்டி', 'டப்பா', 'पैकेट', 'डिब्बा', 'पीस']);
const FILLER = new Set(['anna', 'akka', 'bhaiya', 'bhai', 'sir', 'madam', 'please', 'pls', 'venum',
  'vendum', 'kudunga', 'anuppunga', 'podunga', 'chahiye', 'bhejo', 'bhej', 'dena', 'do', 'send',
  'give', 'me', 'us', 'order', 'and', 'aur', 'also', 'then', 'um', 'uh', 'umm', 'ok', 'okay', 'the',
  'a', 'of', 'ka', 'ki', 'ke', 'la', 'um', 'matrum', 'apram', 'appuram', 'innum', 'ji', 'hello',
  'அண்ணா', 'வேணும்', 'அனுப்புங்க', 'அப்புறம்', 'और', 'भैया', 'भेजो', 'चाहिए', 'करो']);
const SEPARATORS = /[,;\n।]| and | aur | matrum | appuram | apram | then | plus | அப்புறம் | और |\. /giu;

const SIZE_WORDS = { 'half kilo': '500g', 'arai kilo': '500g', 'aadha kilo': '500g', 'one kilo': '1kg',
  'oru kilo': '1kg', 'ek kilo': '1kg' };

export function normalise(text) {
  let t = ` ${String(text || '').toLowerCase()} `;
  for (const [k, v] of Object.entries(SIZE_WORDS)) t = t.replaceAll(` ${k} `, ` ${v} `);
  return t.replace(/\.{2,}|…|-/g, ' ').replace(/[“”"'!?()[\]]+/g, ' ').replace(/(\d)\s*(kg|g|gm|ml|l)\b/g, '$1$2').replace(/\s+/g, ' ').trim();
}

const toNum = (tok) => (/^\d+(\.\d+)?$/.test(tok) ? Number(tok) : NUM[tok]);

// Split one chunk into [qty, words[]] pieces. Quantity usually comes first ("10 parle"),
// but "parle 10 packet" is also common, so a trailing number attaches to the words before it.
function splitChunk(tokens) {
  const pieces = [];
  let cur = { qty: null, words: [], unit: null };
  const flush = () => { if (cur.words.length || cur.qty != null) pieces.push(cur); cur = { qty: null, words: [], unit: null }; };
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    let n = toNum(tok);
    if (n == null && SOFT_NUM[tok] != null && next && !FILLER.has(next)) n = SOFT_NUM[tok];
    if (n != null) {
      if (next && SIZE_UNITS[next]) { cur.words.push(`${n}${SIZE_UNITS[next]}`); i++; continue; }
      if (tok === 'dozen' || tok === 'darjan' || tok === 'दर्जन' || tok === 'டஜன்') {
        cur.qty = (cur.qty || 1) * 12; continue;
      }
      if (cur.qty == null && cur.words.length === 0) { cur.qty = n; continue; }
      if (cur.qty == null && cur.words.length) { cur.qty = n; continue; } // "parle 10"
      flush(); cur.qty = n; continue;
    }
    if (/^\d+(\.\d+)?(kg|g|gm|ml|l)$/.test(tok)) { cur.words.push(tok.replace('gm', 'g')); continue; }
    if (QTY_UNITS.has(tok)) { cur.unit = tok; continue; }
    if (FILLER.has(tok)) continue;
    cur.words.push(tok);
  }
  flush();
  // a piece that is only a size ("1kg") belongs to the previous piece
  return pieces.reduce((acc, p) => {
    if (acc.length && p.words.length && p.words.every((w) => /^\d/.test(w)) && p.qty == null) {
      acc[acc.length - 1].words.push(...p.words);
    } else acc.push(p);
    return acc;
  }, []);
}

// ---------- fuzzy matching ----------
function bigrams(s) {
  const t = s.replace(/\s+/g, ' ');
  const out = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
}
export function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = bigrams(a); const B = bigrams(b);
  if (!A.length || !B.length) return 0;
  const counts = new Map();
  for (const x of A) counts.set(x, (counts.get(x) || 0) + 1);
  let hit = 0;
  for (const x of B) { const c = counts.get(x); if (c) { hit++; counts.set(x, c - 1); } }
  return (2 * hit) / (A.length + B.length);
}

function scoreProduct(phrase, product) {
  const sizes = phrase.split(' ').filter((w) => /^\d/.test(w));
  const words = phrase.split(' ').filter((w) => !/^\d/.test(w)).join(' ');
  const names = [product.name.toLowerCase(), ...product.aliases.map((a) => a.toLowerCase())];
  let best = 0;
  for (const n of names) {
    const nWords = n.split(' ').filter((w) => !/^\d/.test(w)).join(' ');
    let s = similarity(words, nWords);
    // whole-word containment is a strong signal ("surf blue" contains "surf")
    if (nWords && (` ${words} `.includes(` ${nWords} `) || ` ${nWords} `.includes(` ${words} `))) s = Math.max(s, 0.6 + 0.4 * Math.min(words.length, nWords.length) / Math.max(words.length, nWords.length));
    best = Math.max(best, s);
  }
  const pack = product.pack.toLowerCase().replace(/\s/g, '');
  if (sizes.length) best += sizes.some((z) => pack === z) ? 0.15 : -0.15;
  return Math.max(0, Math.min(1, best));
}

export function matchPhrase(phrase, products) {
  const ranked = products.map((p) => ({ p, s: scoreProduct(phrase, p) })).sort((a, b) => b.s - a.s);
  const [top, second] = ranked;
  let confidence = top ? top.s : 0;
  // two very close candidates (e.g. Surf 1kg vs 500g with no size spoken) → not sure
  if (top && second && top.s - second.s < 0.05) confidence = Math.min(confidence, 0.7);
  return { product: top?.p, confidence: Number(confidence.toFixed(2)), alternatives: ranked.slice(0, 3).map((r) => r.p.sku) };
}

export const CONFIDENT = 0.75;

// history: { [sku]: lastQty } for this shop, to catch misheard quantities (10 vs 100)
export function parseOrder(transcript, products, history = {}) {
  const text = normalise(transcript);
  const result = { transcript, normalised: text, items: [], unclear: [], notes: [] };
  if (text.replace(/[^\p{L}\p{N}]/gu, '').length < 3) {
    result.notes.push('too_short');
    return result;
  }
  const chunks = ` ${text} `.split(SEPARATORS).map((c) => c.trim()).filter(Boolean);
  let carryQty = null; // "4 ... gold winner oil": a quantity spoken before a pause
  for (const chunk of chunks) {
    for (const piece of splitChunk(chunk.split(' ').filter(Boolean))) {
      const phrase = piece.words.join(' ').trim();
      if (!phrase) { if (piece.qty != null) carryQty = piece.qty; continue; }
      if (piece.qty == null && carryQty != null) piece.qty = carryQty;
      carryQty = null;
      const m = matchPhrase(phrase, products);
      if (!m.product || m.confidence < 0.35) { result.unclear.push({ spoken: phrase, qty: piece.qty }); continue; }
      const qty = piece.qty ?? 1;
      const typical = history[m.product.sku] ?? m.product.typical;
      const unusualQty = qty >= Math.max(5, typical * 3);
      result.items.push({
        spoken: phrase, sku: m.product.sku, qty, unit: piece.unit,
        confidence: m.confidence, alternatives: m.alternatives,
        qtyGuessed: piece.qty == null, unusualQty,
        needsCheck: m.confidence < CONFIDENT || piece.qty == null || unusualQty,
      });
    }
  }
  if (!result.items.length && !result.unclear.length) result.notes.push('nothing_found');
  return result;
}

// "Surf rendu illa, moonu" / "surf not 2, 3" / "surf 3" → { phrase, qty }
export function parseCorrection(text, products) {
  const t = ` ${normalise(text)} `.replace(/ (illa|illai|nahi|nahin|not|no|இல்லை|नहीं)(?= )/g, ' | ');
  const parts = t.split('|').map((s) => s.trim()).filter(Boolean);
  const last = parts[parts.length - 1] || t;
  const nums = last.split(' ').map(toNum).filter((n) => n != null);
  const words = t.split(' ').filter((w) => toNum(w) == null && !FILLER.has(w) && w !== '|').join(' ');
  const qty = nums.length ? nums[nums.length - 1] : null;
  const m = words ? matchPhrase(words, products) : { product: null, confidence: 0 };
  return { qty, sku: m.confidence >= 0.5 ? m.product.sku : null, confidence: m.confidence };
}
