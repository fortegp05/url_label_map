'use strict';
// layout.js の重なりテスト(#58)。実行: node tools/test_layout.js
const assert = require('assert');
const { layout, layoutBoxes } = require('../layout.js');

const USER = 'FORTE gp05';
const TITLES = [
  'We promoted developers into architects', 'https://qiita.com/kskwtnk/items/9abc',
  'https://giny0.jp/articles/abcdefghij', '技術同人誌の書き方と頒布の手順まとめ',
  'Short', 'https://example.com/a/very/long/path/that/goes/on/and/on',
];

function make(nLabels, perLabel, shareEvery = 0) {
  const names = Array.from({ length: nLabels }, (_, i) => `L${String(i).padStart(2, '0')}`);
  const urls = [];
  let id = 0;
  names.forEach((nm, i) => {
    for (let j = 0; j < perLabel; j++) {
      const labels = [nm];
      if (shareEvery && id % shareEvery === 0) labels.push(names[(i + 1) % nLabels]);
      urls.push({ url: `https://example.com/${id}`, title: TITLES[id % TITLES.length] + ' ' + id, labels });
      id++;
    }
  });
  return { version: 1, urls };
}

// 先頭のラベル(真上に置かれる)に4件、そのほかに1件ずつ。画像と同じく、上向きにURLが横並びになる形
function skewed() {
  const names = Array.from({ length: 15 }, (_, i) => `L${String(i).padStart(2, '0')}`);
  const urls = [];
  names.forEach((nm, i) => {
    const k = i === 0 ? 4 : 1;
    for (let j = 0; j < k; j++) {
      const id = urls.length;
      urls.push({ url: `https://example.com/${id}`, title: TITLES[id % TITLES.length] + ' ' + id, labels: id % 3 === 0 && i ? [nm, names[0]] : [nm] });
    }
  });
  return { version: 1, urls };
}

// 重なった組の数(少なくとも一方がURL。枠は余白なしで比べる)
function overlaps(L) {
  const boxes = layoutBoxes(L, USER);
  let n = 0;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (!boxes[i].id.startsWith('url:') && !boxes[j].id.startsWith('url:')) continue;
      const a = boxes[i].box, b = boxes[j].box;
      if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0) n++;
    }
  }
  return n;
}

const cases = [
  { name: '画像に近い形(15ラベル、先頭が4URL・他は1URL、一部共有)', data: skewed(), strict: true },
  { name: 'URLが多いラベルが隣り合う(3ラベル×12URL)', data: make(3, 12), strict: true },
  { name: '全ラベル展開(20ラベル×6URL)', data: make(20, 6, 4), strict: true },
  { name: '大量(30ラベル×10URL)', data: make(30, 10, 5), strict: false },
];

let failed = 0;
for (const c of cases) {
  const expanded = new Set(c.data.urls.flatMap((u) => u.labels));
  const before = overlaps(layout(c.data, expanded, USER, { avoid: false }));
  const t0 = Date.now();
  const L = layout(c.data, expanded, USER);
  const ms = Date.now() - t0;
  const after = overlaps(L);
  const again = overlaps(layout(c.data, expanded, USER));
  const same = JSON.stringify(layout(c.data, expanded, USER).urls.map((u) => [u.x, u.y])) ===
    JSON.stringify(L.urls.map((u) => [u.x, u.y]));
  const ok = before > 0 && after <= before && same && again === after && (!c.strict || after === 0);
  if (!ok) failed++;
  console.log(`${ok ? 'OK ' : 'NG '} ${c.name}: URL ${c.data.urls.length}件、重なり 変更前 ${before} → 変更後 ${after}、${ms}ms`);
}
assert.strictEqual(failed, 0, `${failed} 件のケースが失敗`);
console.log('すべて成功');
