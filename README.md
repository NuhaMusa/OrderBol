# OrderBol — kirana voice orders → distributor bills

Kirana shops order stock from their local FMCG distributor (biscuits, soap, atta, detergent) by **phone call or WhatsApp voice note**, in Tamil, Hindi or English mixed: *"Anna, pathu Parle-G chinna packet, anju Surf blue one kilo…"*. Distributor staff then listen and type every order into billing software. OrderBol understands the spoken order, confirms it back to the shopkeeper with prices, asks only about unclear items, and gives the distributor a ready bill. **Shopkeepers change nothing and install nothing.**

Scaler × Flow voice-first hackathon — Round 2 prototype — Team Trigram.

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000**. No API keys and no `.env` are needed.

Without Docker: `npm start` (Node 20+, no dependencies to install).

## Try it in 1 minute
1. **Shopkeeper** tab → tap 🎤 and speak an order (Chrome/Edge), type it, or tap a **sample order** (Tamil+English, Hindi+English, noisy English).
2. OrderBol replies with items, prices, total — and reads it aloud in the shop's language. Out-of-stock items get a substitute, unclear items get "which one?" chips, unusual quantities (100 instead of 10) are double-checked.
3. Reply **"OK" / "சரி" / "हाँ"**, or tap **Correct by voice** and say *"Surf anju illa, moonu"* (Surf not 5, 3).
4. **Distributor** tab → see the order, the original words, confidence per item; edit anything → **Generate bill** → **Print** or **Export CSV** for Tally / Marg.
5. **Products** tab → every staff correction is saved as a new local name, so matching improves for that distributor.

## How it works
- `src/parser.js` — order understanding with no AI key: number words in Tamil / Hindi / English (Latin and native scripts), sizes ("one kilo", "arai kilo"), filler removal ("anna", "bhejo"), pause handling, fuzzy matching on product names + local aliases, confidence scoring, unusual-quantity check, and voice corrections.
- `src/server.js` — zero-dependency Node server, JSON storage in `/data`, order lifecycle (needs check → waiting for shop → confirmed → billed), alias learning, CSV export, optional Sarvam speech-to-text.
- `public/` — WhatsApp-style shopkeeper screen (browser speech recognition + text-to-speech), distributor dashboard, product catalog.

## Voice engines
| Mode | When | Notes |
|---|---|---|
| Browser speech (default) | No key set | Web Speech API in Chrome/Edge, `ta-IN`, `hi-IN`, `en-IN` |
| Sarvam AI STT | `SARVAM_API_KEY` set | Audio recorded in browser, transcribed on server; code-mixed Indian languages |

Copy `.env.example` to `.env` to add a key (optional).

## Tests
`npm test` — parser tests on Tamil, Hindi, Tamil-script and correction inputs.
