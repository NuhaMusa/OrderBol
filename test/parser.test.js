import assert from 'node:assert/strict';
import { parseOrder, parseCorrection } from '../src/parser.js';
import { PRODUCTS } from '../src/seed.js';
const skus = (t) => parseOrder(t, PRODUCTS).items.map((i) => `${i.qty}:${i.sku}`);
assert.deepEqual(skus('Anna, pathu Parle G chinna packet, anju surf blue one kilo, rendu box Hamam, moonu tata salt'), ['10:PG50', '5:SE1K', '2:HM100', '3:TS1K']);
assert.deepEqual(skus('Bhaiya das packet Maggi, paanch Lifebuoy, do Aashirvaad atta, teen Tata chai bhejo'), ['10:MG70', '5:LB100', '2:AA5K', '3:TT250']);
assert.deepEqual(skus('பத்து பார்லே, அஞ்சு சர்ப் ஒரு கிலோ, ரெண்டு ஹமாம்'), ['10:PG50', '5:SE1K', '2:HM100']);
assert.equal(parseOrder('100 dairy milk', PRODUCTS).items[0].unusualQty, true);
assert.equal(parseOrder('surf 5', PRODUCTS).items[0].needsCheck, true); // 1kg vs 500g not said
assert.deepEqual(parseOrder('hm', PRODUCTS).notes, ['too_short']);
assert.equal(parseCorrection('Surf rendu illa, moonu', PRODUCTS).qty, 3);
console.log('parser tests passed');
