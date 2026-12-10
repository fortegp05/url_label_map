'use strict';

// マインドマップの配置の計算。画面(DOM)に依存しないので、Node でもテストできる(tools/test_layout.js)。
// 「URLの文字が互いに、またラベルの文字と重ならない」ことを、置くときに調べて保つ(#58)。

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function textWidth(s, size = 13) {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 255 ? size : size * 0.55;
  return w;
}

function userRadius(userName) {
  return Math.min(80, Math.max(40, textWidth(truncate(userName, 10), 15) / 2 + 16));
}

function urlText(entry) {
  return truncate(entry.title || entry.url, 34);
}

// ---------- 当たり判定の枠 ----------
// 枠は { x0, x1, y0, y1 }。文字幅は見積もりなので、まわりに余白(PAD)を持たせる。

const PAD = 4;

function userBox(userName) {
  const r = userRadius(userName) + 18;
  return { x0: -r, x1: r, y0: -r, y1: r };
}

// ラベルの輪(外側の細い輪まで)と、その下の文字
function labelBoxes(l) {
  const w = textWidth(`${l.name} (${l.count})`, 16);
  return [
    { x0: l.x - 22, x1: l.x + 22, y0: l.y - 22, y1: l.y + 22 },
    { x0: l.x - w / 2, x1: l.x + w / 2, y0: l.y + 46 - 16, y1: l.y + 46 + 6 },
  ];
}

// URL の丸と文字。文字は、右半分なら右へ、左半分なら左へ伸びる(描画と同じ向き)
function urlBox(entry, x, y, angle) {
  const w = textWidth(urlText(entry), 15);
  const right = Math.cos(angle) >= 0;
  return {
    x0: right ? x - 9 : x - 15 - w,
    x1: right ? x + 15 + w : x + 9,
    y0: y - 10,
    y1: y + 10,
  };
}

function overlapArea(a, b) {
  const w = Math.min(a.x1 + PAD, b.x1) - Math.max(a.x0 - PAD, b.x0);
  const h = Math.min(a.y1 + PAD, b.y1) - Math.max(a.y0 - PAD, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}

// 置いたものとの重なりの合計(0 なら重ならない)。best を超えたら打ち切る
function totalOverlap(box, obstacles, best = Infinity) {
  let sum = 0;
  for (const o of obstacles) {
    sum += overlapArea(box, o);
    if (sum >= best) return sum;
  }
  return sum;
}

// ---------- 配置 ----------

// 外側へ離す刻み(px)と最大の段数、角度を振る刻み(rad)
const R_STEP = 22;
const R_STEPS = 40;
const A_STEP = 0.035;
const A_STEPS = 6; // ±A_STEP*A_STEPS まで

function layout(data, expanded, userName, { avoid = true } = {}) {
  const byLabel = new Map();
  for (const e of data.urls) {
    for (const l of e.labels) {
      if (!byLabel.has(l)) byLabel.set(l, []);
      byLabel.get(l).push(e);
    }
  }
  const names = [...byLabel.keys()].sort((a, b) => a.localeCompare(b, 'ja'));
  const n = names.length;
  const R = Math.max(190, (n * 150) / (2 * Math.PI));
  const labels = new Map();
  names.forEach((name, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    labels.set(name, { name, count: byLabel.get(name).length, angle: a, x: R * Math.cos(a), y: R * Math.sin(a) });
  });

  // ほかのものを避けるための「置いたもの」の枠。ユーザーとラベルは先に全部入れる
  const obstacles = [userBox(userName)];
  for (const l of labels.values()) obstacles.push(...labelBoxes(l));

  const placed = new Set();
  const urls = [];
  const span = Math.min((2 * Math.PI) / Math.max(n, 1), Math.PI / 2) * 0.9;
  for (const name of names) {
    if (!expanded.has(name)) continue;
    const mine = byLabel.get(name).filter((e) => !placed.has(e));
    mine.forEach((e) => placed.add(e));
    const k = mine.length;
    if (!k) continue;
    const base = labels.get(name).angle;
    const r0 = Math.max(R + 210, (28 * k) / span);
    mine.forEach((e, j) => {
      const a0 = k === 1 ? base : base + (j - (k - 1) / 2) * (span / k);
      let pick = { a: a0, r: r0, box: urlBox(e, r0 * Math.cos(a0), r0 * Math.sin(a0), a0) };
      if (avoid) pick = findSpot(e, a0, r0, obstacles);
      obstacles.push(pick.box);
      urls.push({ entry: e, angle: pick.a, x: pick.r * Math.cos(pick.a), y: pick.r * Math.sin(pick.a), box: pick.box });
    });
  }

  // 表示範囲
  const ur = userRadius(userName) + 18;
  let minX = -ur, maxX = ur, minY = -ur, maxY = ur;
  const grow = (x0, x1, y0, y1) => {
    minX = Math.min(minX, x0); maxX = Math.max(maxX, x1);
    minY = Math.min(minY, y0); maxY = Math.max(maxY, y1);
  };
  for (const l of labels.values()) {
    const w = textWidth(`${l.name} (${l.count})`, 16) + 12;
    grow(Math.min(l.x - w / 2, l.x - 30), Math.max(l.x + w / 2, l.x + 30), l.y - 32, l.y + 58);
  }
  for (const u of urls) {
    const b = u.box;
    grow(b.x0 - 9, b.x1 + 9, b.y0 - 4, b.y1 + 4);
  }
  return { labels, urls, ur: userRadius(userName), bounds: { minX: minX - 30, minY: minY - 30, maxX: maxX + 30, maxY: maxY + 30 } };
}

// 元の位置(角度 a0、半径 r0)から、近い順に候補を試し、最初に重ならない場所を返す。
// 候補の順: 半径の段(内側から外側へ)×角度のずれ(0、+、−、2倍…)。なければ重なりが最小のもの。
function findSpot(entry, a0, r0, obstacles) {
  let best = null;
  let bestOverlap = Infinity;
  for (let s = 0; s <= R_STEPS; s++) {
    const r = r0 + s * R_STEP;
    for (let i = 0; i <= A_STEPS * 2; i++) {
      const off = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * A_STEP;
      const a = a0 + off;
      const box = urlBox(entry, r * Math.cos(a), r * Math.sin(a), a);
      const ov = totalOverlap(box, obstacles, bestOverlap);
      if (ov < bestOverlap) {
        best = { a, r, box };
        bestOverlap = ov;
        if (ov === 0) return best;
      }
    }
  }
  return best;
}

// テスト用: 配置結果に含まれる、重なりを調べる対象の枠(名前つき)
function layoutBoxes(L, userName) {
  const out = [{ id: 'user', box: userBox(userName) }];
  for (const l of L.labels.values()) labelBoxes(l).forEach((box, i) => out.push({ id: `label:${l.name}:${i ? 'text' : 'ring'}`, box }));
  for (const u of L.urls) out.push({ id: `url:${u.entry.url}`, box: u.box });
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { layout, layoutBoxes, overlapArea, textWidth, truncate, urlText, userRadius };
}
